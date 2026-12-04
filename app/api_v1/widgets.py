from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from ruamel.yaml.comments import CommentedMap

from ..info_widget_catalog import (
    INFO_WIDGET_BY_ID,
    SEARCH_PROVIDERS,
    TARGETS,
    TEXT_SIZES,
    catalog_categories as info_catalog_categories,
    public_catalog as public_info_catalog,
)
from ..secrets import is_secret_key, mask_secrets, restore_masked_secrets
from ..store import ConfigError, deep_plain, store
from ..widget_catalog import (
    catalog_categories,
    catalog_secret_names,
    effective_schema_ref,
    import_widget_schema_json,
    public_catalog,
    reset_widget_schema_cache,
    start_widget_schema_sync_job,
    widget_schema_status,
    widget_schema_sync_job_status,
)
from ..widget_tester import WidgetTestError, test_widget
from .deps import api_actor, api_auth, api_csrf, first_pair, run_io, same_origin_url

router = APIRouter(prefix="/widgets", tags=["widgets"])


class InfoWidgetPayload(BaseModel):
    revision: str
    type: str = Field(..., min_length=1, max_length=64)
    config: dict[str, Any] = Field(default_factory=dict)
    extra_yaml: str = ""
    clear_secrets: list[str] = Field(default_factory=list)


class ReorderInfoWidgetsPayload(BaseModel):
    revision: str
    order: list[int]


class DeleteRevisionPayload(BaseModel):
    revision: str


class WidgetTestPayload(BaseModel):
    type: str
    config: dict[str, Any] = Field(default_factory=dict)
    extra: str = ""
    group_index: int | None = None
    item_index: int | None = None
    original_index: int = -1


class SchemaSchedulePayload(BaseModel):
    auto_sync: bool = True
    mode: str = "interval"
    interval_hours: int = Field(default=24, ge=1, le=720)
    daily_time: str = "03:00"
    timezone: str = "UTC"


class SchemaImportPayload(BaseModel):
    raw_json: str = Field(..., min_length=2)


def _info_widget_summary(wtype: str, cfg: dict[str, Any]) -> str:
    if wtype == "greeting":
        return str(cfg.get("text") or "欢迎语")
    if wtype == "datetime":
        fmt = cfg.get("format") if isinstance(cfg.get("format"), dict) else {}
        parts = [str(cfg.get("locale") or ""), str(fmt.get("timeZone") or ""), str(fmt.get("dateStyle") or "")]
        return " · ".join(p for p in parts if p) or "日期与时间"
    if wtype == "search":
        prov = cfg.get("provider")
        if isinstance(prov, list):
            return "多引擎：" + ", ".join(str(p) for p in prov)
        return f"搜索引擎：{prov or 'google'}"
    if wtype == "resources":
        enabled = [k for k in ("cpu", "memory", "cputemp", "uptime") if cfg.get(k)]
        return ", ".join(enabled) or "容器资源监控"
    if wtype == "glances":
        return str(cfg.get("url") or "Glances 监控")
    if wtype in {"openmeteo", "openweathermap"}:
        return str(cfg.get("label") or f"天气 ({wtype})")
    if wtype == "stocks":
        wl = cfg.get("watchlist")
        return f"{len(wl)} 支股票" if isinstance(wl, list) else "股票行情"
    if wtype == "customapi":
        return str(cfg.get("label") or cfg.get("url") or "Custom API")
    return INFO_WIDGET_BY_ID.get(wtype, {}).get("description", wtype)


def _info_prerequisites() -> dict[str, bool]:
    settings_data = store.load("settings.yaml")
    providers = settings_data.get("providers") if isinstance(settings_data, dict) else {}
    providers = providers if isinstance(providers, dict) else {}
    kube = store.load("kubernetes.yaml")
    return {
        "openweathermap": bool(providers.get("openweathermap")),
        "finnhub": bool(providers.get("finnhub")),
        "longhorn": bool(providers.get("longhorn")),
        "kubernetes": bool(isinstance(kube, dict) and kube.get("mode") and str(kube.get("mode")) != "disabled"),
    }


def _list_info_widgets_state() -> dict[str, Any]:
    raw_list = store.load("widgets.yaml")
    if not isinstance(raw_list, list):
        raw_list = []
    revision = store.revision(("widgets.yaml",))
    counts: dict[str, int] = {}
    items: list[dict[str, Any]] = []
    for idx, entry in enumerate(raw_list):
        if not isinstance(entry, dict) or not entry:
            continue
        wtype, raw_cfg = first_pair(entry)
        counts[wtype] = counts.get(wtype, 0) + 1
        cfg = raw_cfg if isinstance(raw_cfg, dict) else {}
        masked_cfg = deep_plain(mask_secrets(cfg))
        secret_saved = {str(k): True for k, v in cfg.items() if is_secret_key(k) and v not in (None, "")}
        # Blank out secret values in editable config payload while keeping secret_saved flags
        for sk in secret_saved:
            masked_cfg[sk] = ""
        meta = INFO_WIDGET_BY_ID.get(wtype, {})
        items.append(
            {
                "index": idx,
                "type": wtype,
                "title": str(meta.get("title_zh") or meta.get("title") or wtype),
                "category": str(meta.get("category") or "其他"),
                "right_aligned": bool(meta.get("right_aligned", False)),
                "summary": _info_widget_summary(wtype, cfg),
                "config": masked_cfg,
                "secret_saved": secret_saved,
                "yaml": store.dump(mask_secrets(cfg)).removeprefix("---\n").strip() if cfg else "",
            }
        )
    catalog = [dict(item, count=counts.get(item["id"], 0)) for item in public_info_catalog()]
    return {
        "ok": True,
        "revision": revision,
        "items": items,
        "catalog": catalog,
        "categories": info_catalog_categories(),
        "prerequisites": _info_prerequisites(),
        "options": {
            "text_sizes": list(TEXT_SIZES),
            "targets": list(TARGETS),
            "search_providers": list(SEARCH_PROVIDERS),
        },
    }


def _merge_info_config(payload: InfoWidgetPayload, old_cfg: dict[str, Any]) -> CommentedMap:
    result = CommentedMap()
    clear_set = set(payload.clear_secrets)
    for k, v in payload.config.items():
        if v is None or v == "":
            if is_secret_key(k) and k not in clear_set and old_cfg.get(k) not in (None, ""):
                result[k] = old_cfg[k]
            continue
        result[k] = v
    # Preserve existing secrets omitted from payload unless explicitly cleared
    for k, v in old_cfg.items():
        if is_secret_key(k) and k not in result and k not in clear_set and v not in (None, ""):
            result[k] = v
    if payload.extra_yaml.strip():
        extra_map = store.parse_mapping(payload.extra_yaml)
        try:
            restored = restore_masked_secrets(extra_map, old_cfg)
        except ValueError as exc:
            raise ConfigError(str(exc)) from exc
        for k, v in restored.items():
            if k not in result:
                result[k] = v
    return result


@router.get("/info")
async def get_info_widgets(_: None = Depends(api_auth)) -> dict[str, Any]:
    return await run_io(_list_info_widgets_state)


@router.post("/info")
async def create_info_widget(payload: InfoWidgetPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        items = store.load("widgets.yaml")
        if not isinstance(items, list):
            items = []
        cfg = _merge_info_config(payload, {})
        items.append(CommentedMap({payload.type.strip(): cfg}))
        backup_id = store.commit_edit({"widgets.yaml": store.dump(items)}, ("widgets.yaml",), payload.revision, user, f"create info widget {payload.type}")
        return {"backup_id": backup_id, **_list_info_widgets_state()}

    return await run_io(_op)


@router.put("/info/{index}")
async def update_info_widget(index: int, payload: InfoWidgetPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        items = store.load("widgets.yaml")
        if not isinstance(items, list) or index < 0 or index >= len(items):
            raise ConfigError("找不到要编辑的顶部组件。")
        _, raw_old = first_pair(items[index])
        old_cfg = raw_old if isinstance(raw_old, dict) else {}
        cfg = _merge_info_config(payload, old_cfg)
        items[index] = CommentedMap({payload.type.strip(): cfg})
        backup_id = store.commit_edit({"widgets.yaml": store.dump(items)}, ("widgets.yaml",), payload.revision, user, f"update info widget {payload.type}")
        return {"backup_id": backup_id, **_list_info_widgets_state()}

    return await run_io(_op)


@router.delete("/info/{index}")
async def delete_info_widget(index: int, payload: DeleteRevisionPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        items = store.load("widgets.yaml")
        if not isinstance(items, list) or index < 0 or index >= len(items):
            raise ConfigError("找不到要删除的顶部组件。")
        wtype, _ = first_pair(items[index])
        items.pop(index)
        backup_id = store.commit_edit({"widgets.yaml": store.dump(items)}, ("widgets.yaml",), payload.revision, user, f"delete info widget {wtype}")
        return {"backup_id": backup_id, **_list_info_widgets_state()}

    return await run_io(_op)


@router.post("/info/reorder")
async def reorder_info_widgets(payload: ReorderInfoWidgetsPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        items = store.load("widgets.yaml")
        if not isinstance(items, list):
            raise ConfigError("widgets.yaml 格式无效。")
        if sorted(payload.order) != list(range(len(items))):
            raise ConfigError("排序索引与组件数量不匹配。")
        reordered = [items[i] for i in payload.order]
        backup_id = store.commit_edit({"widgets.yaml": store.dump(reordered)}, ("widgets.yaml",), payload.revision, user, "reorder info widgets")
        return {"backup_id": backup_id, **_list_info_widgets_state()}

    return await run_io(_op)


@router.get("/catalog")
async def get_service_widget_catalog(_: None = Depends(api_auth)) -> dict[str, Any]:
    def _op() -> dict[str, Any]:
        return {
            "ok": True,
            "catalog": public_catalog(),
            "categories": catalog_categories(),
            "schema_status": widget_schema_status(),
        }

    return await run_io(_op)


@router.post("/test")
async def test_service_widget(payload: WidgetTestPayload, _: None = Depends(api_csrf)) -> dict[str, Any]:
    wtype = payload.type.strip().lower()
    catalog = public_catalog()
    schema = catalog.get(wtype, {})
    config: dict[str, Any] = {}
    for field in schema.get("fields", []):
        fname = str(field.get("name") or "")
        if not fname:
            continue
        raw = payload.config.get(fname)
        if raw is None or raw == "":
            continue
        config[fname] = raw
    if payload.extra.strip():
        extra_map = store.parse_mapping(payload.extra)
        for k, v in extra_map.items():
            if k not in config:
                config[k] = v

    if payload.group_index is not None and payload.item_index is not None and payload.original_index >= 0:
        if payload.group_index < 0 or payload.item_index < 0:
            raise ConfigError("无效的服务索引。")

        def _load_old_widget() -> dict[str, Any] | None:
            data = store.load("services.yaml")
            if payload.group_index >= len(data):
                return None
            _, items = first_pair(data[payload.group_index])
            if not isinstance(items, list) or payload.item_index >= len(items):
                return None
            _, details = first_pair(items[payload.item_index])
            if not isinstance(details, dict):
                return None
            old_list = details.get("widgets") if isinstance(details.get("widgets"), list) else ([details["widget"]] if isinstance(details.get("widget"), dict) else [])
            if payload.original_index < len(old_list) and isinstance(old_list[payload.original_index], dict):
                return old_list[payload.original_index]
            return None

        old_w = await run_io(_load_old_widget)
        if old_w and str(old_w.get("type") or "").strip().lower() == wtype:
            stored_url = str(old_w.get("url") or "").strip()
            req_url = str(config.get("url") or "").strip()
            same_target = (not stored_url and not req_url) or same_origin_url(stored_url, req_url)
            if same_target:
                for sname in catalog_secret_names(wtype):
                    if sname not in config and old_w.get(sname):
                        config[sname] = old_w[sname]
            else:
                if any(sname not in config and old_w.get(sname) for sname in catalog_secret_names(wtype)):
                    raise ConfigError("目标地址已变更；出于安全考虑不会自动向新地址发送已保存的密钥，请重新填写后再测试。")

    try:
        result = await test_widget(wtype, config)
        return {"ok": True, **result}
    except WidgetTestError as exc:
        raise ConfigError(str(exc)) from exc


@router.get("/schema")
async def get_schema_state(_: None = Depends(api_auth)) -> dict[str, Any]:
    def _op() -> dict[str, Any]:
        return {
            "ok": True,
            "status": widget_schema_status(),
            "job": widget_schema_sync_job_status(),
            "target_ref": effective_schema_ref(),
        }

    return await run_io(_op)


@router.post("/schema/sync")
async def trigger_schema_sync(_: None = Depends(api_csrf)) -> dict[str, Any]:
    job = await run_io(start_widget_schema_sync_job)
    return {"ok": True, "job": job}


@router.post("/schema/schedule")
async def save_schema_schedule(payload: SchemaSchedulePayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)
    prefs = await run_io(
        store.set_widget_schema_sync_preferences,
        auto_sync=payload.auto_sync,
        mode=payload.mode,
        interval_hours=payload.interval_hours,
        daily_time=payload.daily_time,
        timezone_name=payload.timezone,
        actor=user,
    )
    return {"ok": True, "preferences": prefs, "status": await run_io(widget_schema_status)}


@router.post("/schema/schedule/reset")
async def reset_schema_schedule(request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    prefs = await run_io(store.reset_widget_schema_sync_preferences, api_actor(request))
    return {"ok": True, "preferences": prefs, "status": await run_io(widget_schema_status)}


@router.post("/schema/import")
async def import_schema(payload: SchemaImportPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    try:
        status = await run_io(import_widget_schema_json, payload.raw_json)
    except ValueError as exc:
        raise ConfigError(str(exc)) from exc
    await run_io(store.audit, api_actor(request), "import widget schema json", "widget-schema-cache.json")
    return {"ok": True, "status": status}


@router.post("/schema/reset")
async def reset_schema(request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    status = await run_io(reset_widget_schema_cache)
    await run_io(store.audit, api_actor(request), "reset widget schema cache", "widget-schema-cache.json")
    return {"ok": True, "status": status}
