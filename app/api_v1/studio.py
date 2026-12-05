from __future__ import annotations

import copy
from typing import Any, Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from ruamel.yaml.comments import CommentedMap, CommentedSeq

from ..composer import KINDS, STRUCTURE_FILES, layout_mapping, set_layout
from ..secrets import mask_secrets
from ..settings import settings
from ..store import ConfigError, deep_plain, store
from ..widget_catalog import catalog_field_names, catalog_secret_names, public_catalog
from .deps import (
    NAVIGATION_ICONS,
    api_actor,
    api_auth,
    api_csrf,
    first_pair,
    navigation_script_for_settings,
    run_io,
    unified_diff_text,
    validate_safe_url,
)

router = APIRouter(prefix="/studio", tags=["studio"])

SERVICE_KNOWN_KEYS = {
    "href",
    "icon",
    "description",
    "target",
    "siteMonitor",
    "ping",
    "server",
    "container",
    "proxmoxNode",
    "proxmoxVMID",
    "proxmoxType",
    "widget",
    "widgets",
}

BOOKMARK_KNOWN_KEYS = {"href", "abbr", "icon", "description"}

LAYOUT_KNOWN_KEYS = {
    "tab",
    "tabIcon",
    "style",
    "columns",
    "header",
    "useEqualHeights",
    "initiallyCollapsed",
    "icon",
    "iconsOnly",
    "useGroupColumns",
}


class GroupLayoutPayload(BaseModel):
    tab: str = ""
    tabIcon: str = ""
    style: Literal["", "row", "column"] = ""
    columns: int | None = Field(default=None, ge=1, le=12)
    header: bool = True
    useEqualHeights: bool = False
    initiallyCollapsed: bool = False
    icon: str = ""
    iconsOnly: bool = False
    useGroupColumns: bool = False
    extra: str = ""


class CreateGroupPayload(BaseModel):
    revision: str
    kind: Literal["services", "bookmarks"]
    name: str = Field(..., min_length=1, max_length=120)
    layout: GroupLayoutPayload = Field(default_factory=GroupLayoutPayload)


class UpdateGroupPayload(BaseModel):
    revision: str
    name: str = Field(..., min_length=1, max_length=120)
    layout: GroupLayoutPayload = Field(default_factory=GroupLayoutPayload)


class DeleteGroupPayload(BaseModel):
    revision: str


class ReorderGroupsPayload(BaseModel):
    revision: str
    ordered_names: list[str]
    moved_name: str | None = None
    target_tab: str | None = None


class TabActionPayload(BaseModel):
    revision: str
    action: Literal["create", "delete", "rename", "icon", "reorder"]
    tab: str = ""
    new_name: str = ""
    icon: str = ""
    ordered_tabs: list[str] = Field(default_factory=list)
    create_initial_group: bool | None = None
    initial_group_name: str = ""
    initial_group_kind: Literal["services", "bookmarks"] = "services"
    initial_columns: int | None = Field(default=4, ge=1, le=12)
    delete_groups: bool = False


class WidgetInput(BaseModel):
    type: str = ""
    original_index: int = -1
    fields: dict[str, Any] = Field(default_factory=dict)
    selected_fields: list[str] = Field(default_factory=list)
    clear_secrets: list[str] = Field(default_factory=list)
    extra: str = ""


class ServiceItemPayload(BaseModel):
    revision: str
    group_index: int = Field(..., ge=0)
    name: str = Field(..., min_length=1, max_length=160)
    href: str = ""
    icon: str = ""
    description: str = ""
    target: str = ""
    siteMonitor: str = ""
    ping: str = ""
    server: str = ""
    container: str = ""
    proxmoxNode: str = ""
    proxmoxVMID: str = ""
    proxmoxType: str = ""
    widgets: list[WidgetInput] = Field(default_factory=list)
    extra: str = ""
    dry_run: bool = False


class BookmarkLinkInput(BaseModel):
    href: str = ""
    abbr: str = ""
    icon: str = ""
    description: str = ""


class BookmarkItemPayload(BaseModel):
    revision: str
    group_index: int = Field(..., ge=0)
    name: str = Field(..., min_length=1, max_length=160)
    href: str = ""
    abbr: str = ""
    icon: str = ""
    description: str = ""
    extra_links: list[BookmarkLinkInput] = Field(default_factory=list)
    extra: str = ""
    dry_run: bool = False


class MoveItemPayload(BaseModel):
    revision: str
    source_group: int = Field(..., ge=0)
    source_index: int = Field(..., ge=0)
    target_group: int = Field(..., ge=0)
    target_index: int = Field(..., ge=0)


class BatchItemRef(BaseModel):
    kind: Literal["services", "bookmarks"]
    group_index: int = Field(..., ge=0)
    item_index: int = Field(..., ge=0)


class BatchItemsPayload(BaseModel):
    revision: str
    action: Literal["delete", "move"]
    items: list[BatchItemRef]
    target_group: int | None = Field(default=None, ge=0)


def _extract_widgets(details: dict[str, Any]) -> list[dict[str, Any]]:
    raw_list: list[dict[str, Any]] = []
    if isinstance(details.get("widgets"), list):
        raw_list = [w for w in details["widgets"] if isinstance(w, dict)]
    elif isinstance(details.get("widget"), dict):
        raw_list = [details["widget"]]
    catalog = public_catalog()
    result: list[dict[str, Any]] = []
    for idx, widget in enumerate(raw_list):
        wtype = str(widget.get("type") or "").strip().lower()
        schema = catalog.get(wtype, {})
        known = catalog_field_names(wtype) | {"type"}
        secrets_set = catalog_secret_names(wtype)
        fields_out: dict[str, Any] = {}
        secret_saved: dict[str, bool] = {}
        for field in schema.get("fields", []):
            fname = str(field.get("name") or "")
            if not fname:
                continue
            kind = str(field.get("kind") or "text")
            val = widget.get(fname)
            if kind == "secret" or fname in secrets_set:
                secret_saved[fname] = val not in (None, "")
                fields_out[fname] = ""
            elif val is None:
                fields_out[fname] = ""
            elif kind == "bool":
                fields_out[fname] = bool(val)
            elif kind == "yaml":
                fields_out[fname] = store.dump(mask_secrets(val)).removeprefix("---\n").strip()
            else:
                fields_out[fname] = val
        raw_selected = widget.get("fields")
        selected = [str(f) for f in raw_selected] if isinstance(raw_selected, list) else []
        extra_map = CommentedMap({k: v for k, v in widget.items() if k not in known})
        extra_yaml = store.dump(mask_secrets(extra_map)).removeprefix("---\n").strip() if extra_map else ""
        result.append(
            {
                "type": wtype,
                "original_index": idx,
                "fields": fields_out,
                "secret_saved": secret_saved,
                "selected_fields": selected,
                "extra": extra_yaml,
            }
        )
    return result


def _serialize_service_item(index: int, entry: Any) -> dict[str, Any]:
    if not isinstance(entry, dict) or not entry:
        return {"index": index, "name": f"无效条目 #{index + 1}", "invalid": True, "nested": False, "widgets": []}
    name, details = first_pair(entry)
    if isinstance(details, list):
        nested_children = []
        for sub_idx, sub in enumerate(details):
            if isinstance(sub, dict) and sub:
                sub_name, sub_det = first_pair(sub)
                nested_children.append(
                    {
                        "index": sub_idx,
                        "name": sub_name,
                        "href": str(sub_det.get("href") or "") if isinstance(sub_det, dict) else "",
                        "icon": str(sub_det.get("icon") or "") if isinstance(sub_det, dict) else "",
                        "description": str(sub_det.get("description") or "") if isinstance(sub_det, dict) else "",
                    }
                )
        return {
            "index": index,
            "name": name,
            "nested": True,
            "nested_items": nested_children,
            "invalid": False,
            "href": "",
            "icon": "",
            "description": f"嵌套子分组（{len(nested_children)} 项）",
            "widgets": [],
            "extra": "",
        }
    if not isinstance(details, dict):
        return {"index": index, "name": name, "invalid": True, "nested": False, "widgets": []}
    extra_map = CommentedMap({k: v for k, v in details.items() if k not in SERVICE_KNOWN_KEYS})
    extra_yaml = store.dump(mask_secrets(extra_map)).removeprefix("---\n").strip() if extra_map else ""
    return {
        "index": index,
        "name": name,
        "nested": False,
        "invalid": False,
        "href": str(details.get("href") or ""),
        "icon": str(details.get("icon") or ""),
        "description": str(details.get("description") or ""),
        "target": str(details.get("target") or ""),
        "siteMonitor": str(details.get("siteMonitor") or ""),
        "ping": str(details.get("ping") or ""),
        "server": str(details.get("server") or ""),
        "container": str(details.get("container") or ""),
        "proxmoxNode": str(details.get("proxmoxNode") or ""),
        "proxmoxVMID": str(details.get("proxmoxVMID") or "") if details.get("proxmoxVMID") is not None else "",
        "proxmoxType": str(details.get("proxmoxType") or ""),
        "widgets": _extract_widgets(details),
        "extra": extra_yaml,
    }


def _serialize_bookmark_item(index: int, entry: Any) -> dict[str, Any]:
    if not isinstance(entry, dict) or not entry:
        return {"index": index, "name": f"无效书签 #{index + 1}", "invalid": True}
    name, raw_list = first_pair(entry)
    if not isinstance(raw_list, list) or not raw_list or not isinstance(raw_list[0], dict):
        return {"index": index, "name": name, "invalid": True}
    primary = raw_list[0]
    extra_links = []
    for link in raw_list[1:]:
        if isinstance(link, dict):
            extra_links.append(
                {
                    "href": str(link.get("href") or ""),
                    "abbr": str(link.get("abbr") or ""),
                    "icon": str(link.get("icon") or ""),
                    "description": str(link.get("description") or ""),
                }
            )
    extra_map = CommentedMap({k: v for k, v in primary.items() if k not in BOOKMARK_KNOWN_KEYS})
    extra_yaml = store.dump(mask_secrets(extra_map)).removeprefix("---\n").strip() if extra_map else ""
    return {
        "index": index,
        "name": name,
        "invalid": False,
        "href": str(primary.get("href") or ""),
        "abbr": str(primary.get("abbr") or ""),
        "icon": str(primary.get("icon") or ""),
        "description": str(primary.get("description") or ""),
        "extra_links": extra_links,
        "extra": extra_yaml,
    }


def _serialize_layout_cfg(raw_cfg: Any) -> dict[str, Any]:
    cfg = raw_cfg if isinstance(raw_cfg, dict) else {}
    extra_map = CommentedMap({k: v for k, v in cfg.items() if k not in LAYOUT_KNOWN_KEYS})
    extra_yaml = store.dump(mask_secrets(extra_map)).removeprefix("---\n").strip() if extra_map else ""
    columns = cfg.get("columns")
    try:
        col_val = int(columns) if columns not in (None, "") else None
    except (TypeError, ValueError):
        col_val = None
    return {
        "tab": str(cfg.get("tab") or ""),
        "tabIcon": str(cfg.get("tabIcon") or ""),
        "style": str(cfg.get("style") or "") if str(cfg.get("style") or "") in {"row", "column"} else "",
        "columns": col_val,
        "header": cfg.get("header", True) is not False,
        "useEqualHeights": bool(cfg.get("useEqualHeights", False)),
        "initiallyCollapsed": bool(cfg.get("initiallyCollapsed", False)),
        "icon": str(cfg.get("icon") or ""),
        "iconsOnly": bool(cfg.get("iconsOnly", False)),
        "useGroupColumns": bool(cfg.get("useGroupColumns", False)),
        "extra": extra_yaml,
    }


def build_studio_state() -> dict[str, Any]:
    revision = store.revision(STRUCTURE_FILES)
    services_raw = store.load("services.yaml")
    bookmarks_raw = store.load("bookmarks.yaml")
    settings_raw = store.load("settings.yaml")
    docker_raw = store.load("docker.yaml")
    proxmox_raw = store.load("proxmox.yaml")

    layout = layout_mapping(settings_raw.get("layout"))
    sources: dict[str, list[dict[str, Any]]] = {"services": [], "bookmarks": []}
    for kind, raw_groups, serializer in (
        ("services", services_raw, _serialize_service_item),
        ("bookmarks", bookmarks_raw, _serialize_bookmark_item),
    ):
        for g_idx, g_entry in enumerate(raw_groups if isinstance(raw_groups, list) else []):
            if not isinstance(g_entry, dict) or not g_entry:
                continue
            g_name, g_items = first_pair(g_entry)
            items_list = [serializer(i, item) for i, item in enumerate(g_items)] if isinstance(g_items, list) else []
            sources[kind].append({"name": g_name, "index": g_idx, "kind": kind, "items": items_list})

    by_name: dict[str, list[dict[str, Any]]] = {}
    for kind in KINDS:
        for group in sources[kind]:
            by_name.setdefault(group["name"], []).append(group)

    ordered_names: list[str] = []
    seen: set[str] = set()
    for name in layout:
        if name not in seen:
            ordered_names.append(str(name))
            seen.add(str(name))
    for kind in KINDS:
        for group in sources[kind]:
            if group["name"] not in seen:
                ordered_names.append(group["name"])
                seen.add(group["name"])

    groups_out: list[dict[str, Any]] = []
    tabs_map: dict[str, dict[str, Any]] = {}
    for name in ordered_names:
        layout_info = _serialize_layout_cfg(layout.get(name))
        tab_name = layout_info["tab"]
        if tab_name:
            if tab_name not in tabs_map:
                tabs_map[tab_name] = {"name": tab_name, "icon": layout_info["tabIcon"], "group_count": 0}
            elif not tabs_map[tab_name]["icon"] and layout_info["tabIcon"]:
                tabs_map[tab_name]["icon"] = layout_info["tabIcon"]
        matches = by_name.get(name, [])
        if matches:
            for g in matches:
                if tab_name:
                    tabs_map[tab_name]["group_count"] += 1
                groups_out.append(
                    {
                        "id": f"{g['kind']}:{g['index']}",
                        "kind": g["kind"],
                        "index": g["index"],
                        "name": g["name"],
                        "ambiguous": len(matches) > 1,
                        "layout": layout_info,
                        "items": g["items"],
                    }
                )
        else:
            if tab_name:
                tabs_map[tab_name]["group_count"] += 1
            groups_out.append(
                {
                    "id": f"layout:{name}",
                    "kind": "layout",
                    "index": -1,
                    "name": name,
                    "ambiguous": False,
                    "layout": layout_info,
                    "items": [],
                }
            )

    docker_servers = sorted(str(k) for k in docker_raw.keys()) if isinstance(docker_raw, dict) else []
    proxmox_nodes = sorted(str(k) for k in proxmox_raw.keys()) if isinstance(proxmox_raw, dict) else []

    merged_tabs: list[dict[str, Any]] = list(tabs_map.values())
    real_tab_cf = {t["name"].casefold() for t in merged_tabs}
    for empty_tab in store.studio_empty_tabs():
        if empty_tab["name"].casefold() in real_tab_cf:
            continue
        tab_obj = {
            "name": empty_tab["name"],
            "icon": empty_tab["icon"] if empty_tab["icon"] in NAVIGATION_ICONS else "",
            "group_count": 0,
        }
        before = empty_tab.get("before", "")
        inserted = False
        if before:
            for idx, existing_tab in enumerate(merged_tabs):
                if existing_tab["name"] == before or existing_tab["name"].casefold() == before.casefold():
                    merged_tabs.insert(idx, tab_obj)
                    inserted = True
                    break
        if not inserted:
            merged_tabs.append(tab_obj)

    return {
        "ok": True,
        "revision": revision,
        "config_dir": str(settings.config_dir),
        "tabs": merged_tabs,
        "groups": groups_out,
        "navigation_icons": NAVIGATION_ICONS,
        "docker_servers": docker_servers,
        "proxmox_nodes": proxmox_nodes,
        "global_settings": {
            "title": str(settings_raw.get("title") or "Homepage"),
            "maxGroupColumns": settings_raw.get("maxGroupColumns"),
            "maxBookmarkGroupColumns": settings_raw.get("maxBookmarkGroupColumns"),
            "headerStyle": str(settings_raw.get("headerStyle") or "underlined"),
            "useEqualHeights": bool(settings_raw.get("useEqualHeights", False)),
            "bookmarksStyle": str(settings_raw.get("bookmarksStyle") or ""),
        },
    }


def _find_empty_tab(tab_name: str) -> dict[str, str] | None:
    target = tab_name.strip()
    if not target:
        return None
    empty_tabs = store.studio_empty_tabs()
    for item in empty_tabs:
        if item["name"] == target:
            return item
    target_cf = target.casefold()
    for item in empty_tabs:
        if item["name"].casefold() == target_cf:
            return item
    return None


def _consume_empty_tab(tab_name: str) -> dict[str, str] | None:
    target = tab_name.strip()
    if not target:
        return None
    empty_tabs = store.studio_empty_tabs()
    target_cf = target.casefold()
    removed: dict[str, str] | None = None
    remaining: list[dict[str, str]] = []
    for item in empty_tabs:
        if item["name"].casefold() == target_cf and removed is None:
            removed = item
        else:
            remaining.append(item)
    if removed is not None:
        store.save_studio_empty_tabs(remaining)
    return removed


def _position_group_before_tab(layout: CommentedMap, group_name: str, before_tab: str) -> None:
    if not before_tab or group_name not in layout:
        return
    keys = list(layout.keys())
    target_pos: int | None = None
    for idx, key in enumerate(keys):
        if key == group_name:
            continue
        cfg = layout.get(key)
        if isinstance(cfg, dict) and str(cfg.get("tab") or "") == before_tab:
            target_pos = idx
            break
    if target_pos is None:
        return
    entry = layout.pop(group_name)
    # Recompute target_pos after pop in case group_name was earlier than target_pos
    keys_after = list(layout.keys())
    insert_pos = next(
        (
            idx
            for idx, key in enumerate(keys_after)
            if isinstance(layout.get(key), dict) and str(layout[key].get("tab") or "") == before_tab
        ),
        len(keys_after),
    )
    layout.insert(insert_pos, group_name, entry)


def _apply_group_layout(layout: dict[str, Any], name: str, lp: GroupLayoutPayload) -> None:
    existing = layout.get(name)
    if existing is not None and not isinstance(existing, dict):
        raise ConfigError("此分组布局包含特殊非映射配置，请在配置文件编辑器中调整。")
    cfg = existing if isinstance(existing, dict) else CommentedMap()

    tab = lp.tab.strip()
    if tab:
        cfg["tab"] = tab
        if lp.tabIcon and lp.tabIcon in NAVIGATION_ICONS:
            cfg["tabIcon"] = lp.tabIcon
        elif not lp.tabIcon:
            # Inherit existing tabIcon from sibling group on same tab or matching empty tab
            cfg.pop("tabIcon", None)
            inherited = ""
            for other_name, other in layout.items():
                if other_name != name and isinstance(other, dict) and other.get("tab") == tab and other.get("tabIcon"):
                    inherited = str(other["tabIcon"])
                    break
            if not inherited:
                empty_match = _find_empty_tab(tab)
                if empty_match and empty_match.get("icon") in NAVIGATION_ICONS:
                    inherited = empty_match["icon"]
            if inherited:
                cfg["tabIcon"] = inherited
    else:
        cfg.pop("tab", None)
        cfg.pop("tabIcon", None)

    if lp.style in {"row", "column"}:
        cfg["style"] = lp.style
    elif lp.columns is not None:
        # Homepage requires `style: row` for per-group `columns` to take effect natively
        cfg["style"] = "row"
    else:
        cfg.pop("style", None)

    if lp.columns is not None and cfg.get("style") != "column":
        cfg["columns"] = lp.columns
    else:
        cfg.pop("columns", None)

    icon = validate_safe_url(lp.icon, allow_relative=True, field_label="分组图标")
    if icon:
        cfg["icon"] = icon
    else:
        cfg.pop("icon", None)

    if lp.header is False:
        cfg["header"] = False
    else:
        cfg.pop("header", None)

    for bool_key, val in (
        ("useEqualHeights", lp.useEqualHeights),
        ("initiallyCollapsed", lp.initiallyCollapsed),
        ("iconsOnly", lp.iconsOnly),
        ("useGroupColumns", lp.useGroupColumns),
    ):
        if val:
            cfg[bool_key] = True
        else:
            cfg.pop(bool_key, None)

    # Remove old extra keys not in new extra
    for k in list(cfg.keys()):
        if k not in LAYOUT_KNOWN_KEYS:
            cfg.pop(k, None)
    if lp.extra.strip():
        extra_map = store.parse_mapping(lp.extra)
        for k, v in extra_map.items():
            if k not in LAYOUT_KNOWN_KEYS:
                cfg[k] = v

    if cfg or name in layout:
        layout[name] = cfg if cfg else None


def _coerce_widget_value(kind: str, raw: Any) -> Any:
    if raw is None or raw == "":
        return None
    if kind == "bool":
        if isinstance(raw, bool):
            return raw
        text = str(raw).strip().lower()
        if text in {"1", "true", "yes", "on"}:
            return True
        if text in {"0", "false", "no", "off"}:
            return False
        return None
    if kind == "number":
        if isinstance(raw, (int, float)) and not isinstance(raw, bool):
            return raw
        text = str(raw).strip()
        try:
            return int(text) if text.lstrip("-").isdigit() else float(text)
        except ValueError as exc:
            raise ConfigError(f"数字字段值无效：{text}") from exc
    if kind == "yaml":
        if isinstance(raw, (dict, list)):
            return raw
        text = str(raw).strip()
        if not text:
            return None
        parsed = store._yaml().load(text)
        return parsed
    return str(raw).strip()


def _build_widgets_list(inputs: list[WidgetInput], old_details: dict[str, Any] | None) -> list[CommentedMap]:
    old_widgets: list[dict[str, Any]] = []
    if isinstance(old_details, dict):
        if isinstance(old_details.get("widgets"), list):
            old_widgets = [w for w in old_details["widgets"] if isinstance(w, dict)]
        elif isinstance(old_details.get("widget"), dict):
            old_widgets = [old_details["widget"]]

    catalog = public_catalog()
    built: list[CommentedMap] = []
    for item in inputs:
        wtype = item.type.strip().lower()
        if not wtype:
            continue
        schema = catalog.get(wtype, {})
        old_w = (
            old_widgets[item.original_index]
            if 0 <= item.original_index < len(old_widgets)
            and str(old_widgets[item.original_index].get("type") or "").strip().lower() == wtype
            else {}
        )
        clear_set = set(item.clear_secrets)
        secrets_set = catalog_secret_names(wtype)
        wmap = CommentedMap()
        wmap["type"] = wtype

        for field in schema.get("fields", []):
            fname = str(field.get("name") or "")
            if not fname:
                continue
            kind = str(field.get("kind") or "text")
            raw_val = item.fields.get(fname)
            if kind == "secret" or fname in secrets_set:
                if fname in clear_set:
                    continue
                str_val = str(raw_val or "").strip()
                if str_val:
                    wmap[fname] = str_val
                elif old_w.get(fname) not in (None, ""):
                    wmap[fname] = old_w[fname]
            else:
                coerced = _coerce_widget_value(kind, raw_val)
                if coerced is not None:
                    if fname == "url" and isinstance(coerced, str):
                        validate_safe_url(coerced, allow_relative=False, field_label=f"{wtype} URL")
                    wmap[fname] = coerced

        if item.selected_fields:
            wmap["fields"] = CommentedSeq([str(f).strip() for f in item.selected_fields if str(f).strip()])

        if item.extra.strip():
            extra_map = store.parse_mapping(item.extra)
            from ..secrets import restore_masked_secrets

            try:
                restored_extra = restore_masked_secrets(extra_map, old_w)
            except ValueError as exc:
                raise ConfigError(str(exc)) from exc
            for k, v in restored_extra.items():
                if k not in wmap:
                    wmap[k] = v

        built.append(wmap)
    return built


def _commit_structure(changes: dict[str, str], revision: str, actor: str, action: str) -> str | None:
    return store.commit_edit(changes, STRUCTURE_FILES, revision, actor, action)


@router.get("")
async def get_studio(_: None = Depends(api_auth)) -> dict[str, Any]:
    return await run_io(build_studio_state)


@router.post("/seed-demo")
async def seed_demo_config(request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    """Populate a curated Homelab starter template when the workspace is empty."""
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        services_raw = store.load("services.yaml")
        bookmarks_raw = store.load("bookmarks.yaml")
        if services_raw or bookmarks_raw:
            raise ConfigError("当前配置目录已有服务或书签，为避免覆盖现有配置已取消填充示例模板。")

        revision = store.revision(STRUCTURE_FILES)
        demo_services = """---
- 影音与媒体:
    - Jellyfin:
        icon: sh-jellyfin
        href: https://jellyfin.example.com
        description: 家庭影音媒体中心
        widget:
          type: jellyfin
          url: https://jellyfin.example.com
          fields: ["movies", "series", "episodes"]
    - Immich:
        icon: sh-immich
        href: https://photos.example.com
        description: 自托管 AI 私有相册
        widget:
          type: immich
          url: https://photos.example.com
    - qBittorrent:
        icon: sh-qbittorrent
        href: https://qb.example.com
        description: BT / PT 下载管理
        widget:
          type: qbittorrent
          url: https://qb.example.com
- 基础设施:
    - Proxmox VE:
        icon: sh-proxmox
        href: https://pve.example.com:8006
        description: 虚拟化集群管理
        widget:
          type: proxmox
          url: https://pve.example.com:8006
    - Portainer:
        icon: sh-portainer
        href: https://portainer.example.com:9443
        description: Docker 容器编排面板
        widget:
          type: portainer
          url: https://portainer.example.com:9443
          env: 1
    - Home Assistant:
        icon: sh-home-assistant
        href: https://hass.example.com:8123
        description: 全屋智能家居中枢
"""
        demo_bookmarks = """---
- 常用工具:
    - GitHub:
        - abbr: GH
          icon: sh-github
          href: https://github.com
          description: 代码托管与开源社区
    - Homepage 文档:
        - abbr: HP
          icon: sh-homepage
          href: https://gethomepage.dev
          description: Homepage 官方配置文档
    - Cloudflare:
        - abbr: CF
          icon: sh-cloudflare
          href: https://dash.cloudflare.com
          description: DNS 与边缘网络控制台
"""
        demo_settings = """---
title: My Homelab
headerStyle: boxed
layout:
  影音与媒体:
    tab: 本地服务
    tabIcon: server
    style: row
    columns: 4
  基础设施:
    tab: 本地服务
    tabIcon: server
    style: row
    columns: 4
  常用工具:
    tab: 服务导航
    tabIcon: grid
    style: row
    columns: 4
"""
        demo_widgets = """---
- greeting:
    text_size: xl
    text: Welcome back!
- datetime:
    text_size: xl
    format:
      dateStyle: medium
      timeStyle: short
- search:
    provider: google
    target: _blank
"""
        updates: dict[str, str] = {
            "services.yaml": demo_services,
            "bookmarks.yaml": demo_bookmarks,
            "settings.yaml": demo_settings,
        }
        if not store.load("widgets.yaml"):
            updates["widgets.yaml"] = demo_widgets
        backup_id = store.commit_edit(
            updates,
            STRUCTURE_FILES,
            revision,
            user,
            "studio seed homelab starter template",
        )
        return {"backup_id": backup_id, **build_studio_state()}

    return await run_io(_op)


@router.post("/groups")
async def create_group(payload: CreateGroupPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        filename = f"{payload.kind}.yaml"
        groups = store.load(filename)
        settings_data = store.load("settings.yaml")
        layout = layout_mapping(settings_data.get("layout"))
        orig_groups = store.dump(groups)
        orig_settings = store.dump(settings_data)
        orig_layout = store.dump(layout)

        all_names = [
            str(n)
            for src in KINDS
            for entry in (store.load(f"{src}.yaml") or [])
            if isinstance(entry, dict)
            for n in entry
        ]
        name = payload.name.strip()
        if any(n.casefold() == name.casefold() for n in [*all_names, *layout]):
            raise ConfigError("分组名称已被使用。")

        groups.append(CommentedMap({name: CommentedSeq()}))
        target_tab = payload.layout.tab.strip()
        empty_match = _find_empty_tab(target_tab) if target_tab else None
        _apply_group_layout(layout, name, payload.layout)
        if empty_match and empty_match.get("before") and isinstance(layout, CommentedMap):
            _position_group_before_tab(layout, name, empty_match["before"])

        changes: dict[str, str] = {}
        if store.dump(layout) != orig_layout:
            set_layout(settings_data, layout)
        if store.dump(groups) != orig_groups:
            changes[filename] = store.dump(groups)
        if store.dump(settings_data) != orig_settings:
            changes["settings.yaml"] = store.dump(settings_data)
        script = navigation_script_for_settings(settings_data, store.load("custom.js"))
        if script is not None:
            changes["custom.js"] = script

        backup_id = _commit_structure(changes, payload.revision, user, f"studio create group {name}")
        if empty_match:
            _consume_empty_tab(target_tab)
        return {"backup_id": backup_id, **build_studio_state()}

    return await run_io(_op)


@router.put("/groups/{kind}/{index}")
async def update_group(
    kind: Literal["services", "bookmarks"],
    index: int,
    payload: UpdateGroupPayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        filename = f"{kind}.yaml"
        groups = store.load(filename)
        if index < 0 or index >= len(groups):
            raise ConfigError("找不到要编辑的分组。")
        entry = groups[index]
        if not isinstance(entry, dict) or len(entry) != 1:
            raise ConfigError("此分组结构较复杂，请在配置文件编辑器中修改。")
        old_name = next(iter(entry))
        new_name = payload.name.strip()

        settings_data = store.load("settings.yaml")
        layout = layout_mapping(settings_data.get("layout"))
        orig_groups = store.dump(groups)
        orig_settings = store.dump(settings_data)
        orig_layout = store.dump(layout)

        all_names = [
            str(n)
            for src in KINDS
            for e in (store.load(f"{src}.yaml") or [])
            if isinstance(e, dict)
            for n in e
        ]
        if all_names.count(old_name) > 1:
            raise ConfigError("多个分组共用此名称，请先在配置文件编辑器中消除重名。")
        if new_name != old_name and any(n.casefold() == new_name.casefold() for n in [*all_names, *layout] if n != old_name):
            raise ConfigError("目标分组名称已被使用。")

        if new_name != old_name:
            groups[index][new_name] = groups[index].pop(old_name)
            if old_name in layout:
                pos = list(layout).index(old_name)
                layout.insert(pos, new_name, layout.pop(old_name))

        target_tab = payload.layout.tab.strip()
        empty_match = _find_empty_tab(target_tab) if target_tab else None
        _apply_group_layout(layout, new_name, payload.layout)
        if empty_match and empty_match.get("before") and isinstance(layout, CommentedMap):
            _position_group_before_tab(layout, new_name, empty_match["before"])

        changes: dict[str, str] = {}
        if store.dump(layout) != orig_layout:
            set_layout(settings_data, layout)
        if store.dump(groups) != orig_groups:
            changes[filename] = store.dump(groups)
        if store.dump(settings_data) != orig_settings:
            changes["settings.yaml"] = store.dump(settings_data)
        script = navigation_script_for_settings(settings_data, store.load("custom.js"))
        if script is not None:
            changes["custom.js"] = script

        backup_id = _commit_structure(changes, payload.revision, user, f"studio update group {new_name}")
        if empty_match:
            _consume_empty_tab(target_tab)
        return {"backup_id": backup_id, **build_studio_state()}

    return await run_io(_op)


@router.delete("/groups/{kind}/{index}")
async def delete_group(
    kind: Literal["services", "bookmarks"],
    index: int,
    payload: DeleteGroupPayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        filename = f"{kind}.yaml"
        groups = store.load(filename)
        if index < 0 or index >= len(groups):
            raise ConfigError("找不到要删除的分组。")
        entry = groups[index]
        if not isinstance(entry, dict) or len(entry) != 1:
            raise ConfigError("此分组结构较复杂，请在配置文件编辑器中删除。")
        old_name = next(iter(entry))
        settings_data = store.load("settings.yaml")
        layout = layout_mapping(settings_data.get("layout"))
        orig_settings = store.dump(settings_data)
        orig_layout = store.dump(layout)

        groups.pop(index)
        layout.pop(old_name, None)

        changes: dict[str, str] = {filename: store.dump(groups)}
        if store.dump(layout) != orig_layout:
            set_layout(settings_data, layout)
        if store.dump(settings_data) != orig_settings:
            changes["settings.yaml"] = store.dump(settings_data)
        script = navigation_script_for_settings(settings_data, store.load("custom.js"))
        if script is not None:
            changes["custom.js"] = script

        backup_id = _commit_structure(changes, payload.revision, user, f"studio delete group {old_name}")
        return {"backup_id": backup_id, "deleted_name": old_name, **build_studio_state()}

    return await run_io(_op)


@router.post("/groups/reorder")
async def reorder_groups(payload: ReorderGroupsPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        settings_data = store.load("settings.yaml")
        layout = layout_mapping(settings_data.get("layout"))
        orig_settings = store.dump(settings_data)

        new_layout = CommentedMap()
        seen: set[str] = set()
        promoted_empty_tab: dict[str, str] | None = None
        for name in payload.ordered_names:
            if name in seen:
                continue
            seen.add(name)
            existing = layout.get(name)
            cfg = existing if isinstance(existing, dict) else (CommentedMap() if existing is None else existing)
            if payload.moved_name and name == payload.moved_name and payload.target_tab is not None:
                if not isinstance(cfg, dict):
                    cfg = CommentedMap()
                target_tab = payload.target_tab.strip()
                if target_tab:
                    cfg["tab"] = target_tab
                    cfg.pop("tabIcon", None)
                    inherited = ""
                    for other_name, other_cfg in layout.items():
                        if other_name != name and isinstance(other_cfg, dict) and other_cfg.get("tab") == target_tab and other_cfg.get("tabIcon"):
                            inherited = str(other_cfg["tabIcon"])
                            break
                    empty_match = _find_empty_tab(target_tab)
                    if empty_match:
                        promoted_empty_tab = empty_match
                        if not inherited and empty_match.get("icon") in NAVIGATION_ICONS:
                            inherited = empty_match["icon"]
                    if inherited:
                        cfg["tabIcon"] = inherited
                else:
                    cfg.pop("tab", None)
                    cfg.pop("tabIcon", None)
            new_layout[name] = cfg if (isinstance(cfg, dict) and cfg) or existing is not None else None

        for name, cfg in layout.items():
            if name not in seen:
                new_layout[name] = cfg

        if promoted_empty_tab and promoted_empty_tab.get("before") and payload.moved_name:
            _position_group_before_tab(new_layout, payload.moved_name, promoted_empty_tab["before"])

        set_layout(settings_data, new_layout)
        changes: dict[str, str] = {}
        if store.dump(settings_data) != orig_settings:
            changes["settings.yaml"] = store.dump(settings_data)
        script = navigation_script_for_settings(settings_data, store.load("custom.js"))
        if script is not None:
            changes["custom.js"] = script

        backup_id = _commit_structure(changes, payload.revision, user, "studio reorder groups")
        if promoted_empty_tab:
            _consume_empty_tab(promoted_empty_tab["name"])
        return {"backup_id": backup_id, **build_studio_state()}

    return await run_io(_op)


@router.post("/tabs")
async def update_tabs(payload: TabActionPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        settings_data = store.load("settings.yaml")
        layout = layout_mapping(settings_data.get("layout"))
        orig_settings = store.dump(settings_data)
        changes: dict[str, str] = {}
        extra_meta: dict[str, Any] = {}

        empty_tabs = store.studio_empty_tabs()
        empty_tabs_dirty = False

        if payload.action == "create":
            tab_name = payload.tab.strip()
            if not tab_name:
                raise ConfigError("请填写标签名称。")
            existing_tabs = {
                str(cfg.get("tab") or "").casefold()
                for cfg in layout.values()
                if isinstance(cfg, dict) and str(cfg.get("tab") or "").strip()
            } | {et["name"].casefold() for et in empty_tabs}
            if tab_name.casefold() in existing_tabs:
                raise ConfigError("该标签名称已存在。")
            icon = payload.icon.strip()
            if icon and icon not in NAVIGATION_ICONS:
                raise ConfigError("不支持的标签图标。")

            should_create_group = (
                payload.create_initial_group
                if payload.create_initial_group is not None
                else bool(payload.initial_group_name.strip())
            )
            if not should_create_group:
                empty_tabs.append({"name": tab_name, "icon": icon, "before": ""})
                empty_tabs_dirty = True
                extra_meta["created_tab"] = tab_name
                extra_meta["created_group"] = None
                extra_meta["is_empty"] = True
            else:
                kind = payload.initial_group_kind
                filename = f"{kind}.yaml"
                groups = store.load(filename)
                orig_groups = store.dump(groups)
                all_names = {
                    str(n).casefold()
                    for src in KINDS
                    for entry in (store.load(f"{src}.yaml") or [])
                    if isinstance(entry, dict)
                    for n in entry
                } | {str(k).casefold() for k in layout}

                requested_group = payload.initial_group_name.strip()
                if requested_group:
                    if requested_group.casefold() in all_names:
                        raise ConfigError(f"分组名称「{requested_group}」已被使用，请换一个初始分组名。")
                    group_name = requested_group
                else:
                    group_name = tab_name
                    if group_name.casefold() in all_names:
                        candidate = f"{tab_name} · 默认"
                        idx = 2
                        while candidate.casefold() in all_names:
                            candidate = f"{tab_name} · 分组 {idx}"
                            idx += 1
                        group_name = candidate

                groups.append(CommentedMap({group_name: CommentedSeq()}))
                cfg = CommentedMap()
                cfg["tab"] = tab_name
                if icon:
                    cfg["tabIcon"] = icon
                cfg["style"] = "row"
                cfg["columns"] = payload.initial_columns or 4
                layout[group_name] = cfg

                if store.dump(groups) != orig_groups:
                    changes[filename] = store.dump(groups)
                extra_meta["created_tab"] = tab_name
                extra_meta["created_group"] = group_name
                extra_meta["is_empty"] = False

        elif payload.action == "delete":
            tab_name = payload.tab.strip()
            if not tab_name:
                raise ConfigError("请指定要删除的标签。")
            matched_group_names = [
                name for name, cfg in list(layout.items())
                if isinstance(cfg, dict) and str(cfg.get("tab") or "") == tab_name
            ]
            empty_match_idx = next(
                (i for i, et in enumerate(empty_tabs) if et["name"] == tab_name or et["name"].casefold() == tab_name.casefold()),
                None,
            )
            if not matched_group_names and empty_match_idx is None:
                raise ConfigError("找不到指定的标签。")

            if empty_match_idx is not None:
                empty_tabs.pop(empty_match_idx)
                empty_tabs_dirty = True

            if matched_group_names:
                # Preserve relative position of any empty tabs anchored before the deleted real tab
                real_tab_order: list[str] = []
                for cfg in layout.values():
                    if isinstance(cfg, dict):
                        t = str(cfg.get("tab") or "").strip()
                        if t and t not in real_tab_order:
                            real_tab_order.append(t)
                next_real_tab = ""
                if tab_name in real_tab_order:
                    pos = real_tab_order.index(tab_name)
                    if pos + 1 < len(real_tab_order):
                        next_real_tab = real_tab_order[pos + 1]
                for et in empty_tabs:
                    if et.get("before") == tab_name:
                        et["before"] = next_real_tab
                        empty_tabs_dirty = True

                if payload.delete_groups:
                    matched_set = set(matched_group_names)
                    for src in KINDS:
                        fname = f"{src}.yaml"
                        src_groups = store.load(fname)
                        orig_src = store.dump(src_groups)
                        filtered = CommentedSeq(
                            entry for entry in src_groups
                            if not (isinstance(entry, dict) and len(entry) == 1 and next(iter(entry)) in matched_set)
                        )
                        if store.dump(filtered) != orig_src:
                            changes[fname] = store.dump(filtered)
                    for gname in matched_group_names:
                        layout.pop(gname, None)
                else:
                    for gname in matched_group_names:
                        cfg = layout.get(gname)
                        if isinstance(cfg, dict):
                            cfg.pop("tab", None)
                            cfg.pop("tabIcon", None)
                            if not cfg:
                                layout.pop(gname, None)

        elif payload.action == "rename":
            old_tab = payload.tab.strip()
            new_tab = payload.new_name.strip()
            if not old_tab or not new_tab:
                raise ConfigError("请填写原标签名和新标签名。")
            if old_tab.casefold() != new_tab.casefold():
                other_tabs = {
                    str(cfg.get("tab") or "").casefold()
                    for cfg in layout.values()
                    if isinstance(cfg, dict)
                    and str(cfg.get("tab") or "").strip()
                    and str(cfg.get("tab") or "").casefold() != old_tab.casefold()
                } | {et["name"].casefold() for et in empty_tabs if et["name"].casefold() != old_tab.casefold()}
                if new_tab.casefold() in other_tabs:
                    raise ConfigError("目标标签名称已存在。")
            for name, cfg in list(layout.items()):
                if isinstance(cfg, dict) and str(cfg.get("tab") or "") == old_tab:
                    cfg["tab"] = new_tab
            for et in empty_tabs:
                if et["name"] == old_tab or et["name"].casefold() == old_tab.casefold():
                    et["name"] = new_tab
                    empty_tabs_dirty = True
                if et.get("before") == old_tab:
                    et["before"] = new_tab
                    empty_tabs_dirty = True
        elif payload.action == "icon":
            tab_name = payload.tab.strip()
            if not tab_name:
                raise ConfigError("请指定要设置图标的标签。")
            icon = payload.icon.strip()
            if icon and icon not in NAVIGATION_ICONS:
                raise ConfigError("不支持的标签图标。")
            for name, cfg in list(layout.items()):
                if isinstance(cfg, dict) and str(cfg.get("tab") or "") == tab_name:
                    if icon:
                        cfg["tabIcon"] = icon
                    else:
                        cfg.pop("tabIcon", None)
            for et in empty_tabs:
                if et["name"] == tab_name or et["name"].casefold() == tab_name.casefold():
                    et["icon"] = icon
                    empty_tabs_dirty = True
        elif payload.action == "reorder":
            order_map = {t: idx for idx, t in enumerate(payload.ordered_tabs)}
            all_items = list(layout.items())
            # Also include groups from services/bookmarks not yet in layout
            for src in KINDS:
                for entry in store.load(f"{src}.yaml") or []:
                    if isinstance(entry, dict) and entry:
                        gname = next(iter(entry))
                        if gname not in layout:
                            all_items.append((gname, None))

            def _sort_key(pair: tuple[str, Any]) -> tuple[int, int]:
                _, cfg = pair
                tab_val = str(cfg.get("tab") or "") if isinstance(cfg, dict) else ""
                if not tab_val:
                    return (0, 0)
                return (1, order_map.get(tab_val, 10_000))

            sorted_items = sorted(all_items, key=_sort_key)
            layout = CommentedMap(sorted_items)

            real_tab_set = {
                str(cfg.get("tab") or "").strip()
                for cfg in layout.values()
                if isinstance(cfg, dict) and str(cfg.get("tab") or "").strip()
            }
            empty_by_name = {et["name"]: et for et in empty_tabs if et["name"] not in real_tab_set}
            if empty_by_name:
                full_order = list(payload.ordered_tabs) + [n for n in empty_by_name if n not in payload.ordered_tabs]
                new_empty_tabs: list[dict[str, str]] = []
                for idx, tname in enumerate(full_order):
                    if tname not in empty_by_name:
                        continue
                    next_real = ""
                    for cand in full_order[idx + 1 :]:
                        if cand in real_tab_set:
                            next_real = cand
                            break
                    new_empty_tabs.append(
                        {
                            "name": tname,
                            "icon": empty_by_name[tname].get("icon", ""),
                            "before": next_real,
                        }
                    )
                if new_empty_tabs != empty_tabs:
                    empty_tabs = new_empty_tabs
                    empty_tabs_dirty = True

        set_layout(settings_data, layout)
        if store.dump(settings_data) != orig_settings:
            changes["settings.yaml"] = store.dump(settings_data)
        script = navigation_script_for_settings(settings_data, store.load("custom.js"))
        if script is not None:
            changes["custom.js"] = script

        backup_id = _commit_structure(changes, payload.revision, user, f"studio tab {payload.action}")
        if empty_tabs_dirty:
            store.save_studio_empty_tabs(empty_tabs)
        return {"backup_id": backup_id, **extra_meta, **build_studio_state()}

    return await run_io(_op)


def _save_service_op(
    payload: ServiceItemPayload,
    source_group: int | None,
    source_index: int | None,
    user: str,
) -> dict[str, Any]:
    groups = store.load("services.yaml")
    if payload.group_index < 0 or payload.group_index >= len(groups):
        raise ConfigError("所选服务分组不存在。")
    before_text = store.dump(mask_secrets(groups))

    old_details: dict[str, Any] | None = None
    if source_group is not None and source_index is not None:
        if source_group < 0 or source_group >= len(groups):
            raise ConfigError("原服务分组不存在。")
        _, src_items = first_pair(groups[source_group])
        if not isinstance(src_items, list) or source_index < 0 or source_index >= len(src_items):
            raise ConfigError("找不到要编辑的服务条目。")
        _, raw_det = first_pair(src_items[source_index])
        if not isinstance(raw_det, dict):
            raise ConfigError("嵌套子分组请在配置文件编辑器中修改。")
        old_details = raw_det

    # Mutate in place when updating to preserve YAML comments where possible.
    details = copy.deepcopy(old_details) if isinstance(old_details, CommentedMap) else CommentedMap()
    for k in list(details.keys()):
        if k in SERVICE_KNOWN_KEYS:
            details.pop(k, None)

    href = validate_safe_url(payload.href, allow_relative=True, field_label="访问地址")
    icon = validate_safe_url(payload.icon, allow_relative=True, field_label="图标")
    site_monitor = validate_safe_url(payload.siteMonitor, allow_relative=False, field_label="站点监控 URL")

    for key, val in (
        ("icon", icon),
        ("href", href),
        ("description", payload.description.strip()),
        ("target", payload.target.strip()),
        ("siteMonitor", site_monitor),
        ("ping", payload.ping.strip()),
        ("server", payload.server.strip()),
        ("container", payload.container.strip()),
        ("proxmoxNode", payload.proxmoxNode.strip()),
        ("proxmoxType", payload.proxmoxType.strip()),
    ):
        if val:
            details[key] = val

    if payload.proxmoxVMID.strip():
        vmid_text = payload.proxmoxVMID.strip()
        details["proxmoxVMID"] = int(vmid_text) if vmid_text.isdigit() else vmid_text

    widgets_built = _build_widgets_list(payload.widgets, old_details)
    if len(widgets_built) == 1:
        details["widget"] = widgets_built[0]
    elif len(widgets_built) > 1:
        details["widgets"] = CommentedSeq(widgets_built)

    # Extra fields
    for k in list(details.keys()):
        if k not in SERVICE_KNOWN_KEYS:
            details.pop(k, None)
    if payload.extra.strip():
        extra_map = store.parse_mapping(payload.extra)
        from ..secrets import restore_masked_secrets

        try:
            restored_extra = restore_masked_secrets(extra_map, old_details or {})
        except ValueError as exc:
            raise ConfigError(str(exc)) from exc
        for k, v in restored_extra.items():
            if k not in SERVICE_KNOWN_KEYS:
                details[k] = v

    new_entry = CommentedMap({payload.name.strip(): details})
    _, dst_items = first_pair(groups[payload.group_index])
    if not isinstance(dst_items, list):
        raise ConfigError("目标分组格式无效。")

    if source_group is not None and source_index is not None:
        if source_group == payload.group_index:
            dst_items[source_index] = new_entry
        else:
            _, src_items = first_pair(groups[source_group])
            src_items.pop(source_index)
            dst_items.append(new_entry)
    else:
        dst_items.append(new_entry)

    after_masked = store.dump(mask_secrets(groups))
    changed, diff = unified_diff_text(before_text, after_masked, "services.yaml")
    if payload.dry_run:
        return {"ok": True, "changed": changed, "diff": diff}

    backup_id = _commit_structure(
        {"services.yaml": store.dump(groups)},
        payload.revision,
        user,
        f"studio {'update' if source_index is not None else 'create'} service {payload.name.strip()}",
    )
    return {"backup_id": backup_id, "changed": changed, **build_studio_state()}


@router.post("/services")
async def create_service(payload: ServiceItemPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    return await run_io(_save_service_op, payload, None, None, api_actor(request))


@router.put("/services/{group_index}/{item_index}")
async def update_service(
    group_index: int,
    item_index: int,
    payload: ServiceItemPayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    return await run_io(_save_service_op, payload, group_index, item_index, api_actor(request))


def _save_bookmark_op(
    payload: BookmarkItemPayload,
    source_group: int | None,
    source_index: int | None,
    user: str,
) -> dict[str, Any]:
    groups = store.load("bookmarks.yaml")
    if payload.group_index < 0 or payload.group_index >= len(groups):
        raise ConfigError("所选书签分组不存在。")
    before_text = store.dump(mask_secrets(groups))

    href = validate_safe_url(payload.href, allow_relative=True, field_label="书签地址")
    if not href:
        raise ConfigError("请填写书签访问地址。")
    icon = validate_safe_url(payload.icon, allow_relative=True, field_label="书签图标")

    primary = CommentedMap()
    if payload.abbr.strip():
        primary["abbr"] = payload.abbr.strip()
    if icon:
        primary["icon"] = icon
    primary["href"] = href
    if payload.description.strip():
        primary["description"] = payload.description.strip()
    if payload.extra.strip():
        extra_map = store.parse_mapping(payload.extra)
        for k, v in extra_map.items():
            if k not in BOOKMARK_KNOWN_KEYS:
                primary[k] = v

    links = CommentedSeq([primary])
    for extra_link in payload.extra_links:
        ehref = validate_safe_url(extra_link.href, allow_relative=True, field_label="附加链接地址")
        if not ehref:
            continue
        emap = CommentedMap()
        if extra_link.abbr.strip():
            emap["abbr"] = extra_link.abbr.strip()
        eicon = validate_safe_url(extra_link.icon, allow_relative=True, field_label="附加图标")
        if eicon:
            emap["icon"] = eicon
        emap["href"] = ehref
        if extra_link.description.strip():
            emap["description"] = extra_link.description.strip()
        links.append(emap)

    new_entry = CommentedMap({payload.name.strip(): links})
    _, dst_items = first_pair(groups[payload.group_index])
    if not isinstance(dst_items, list):
        raise ConfigError("目标书签分组格式无效。")

    if source_group is not None and source_index is not None:
        if source_group < 0 or source_group >= len(groups):
            raise ConfigError("原书签分组不存在。")
        _, src_items = first_pair(groups[source_group])
        if not isinstance(src_items, list) or source_index < 0 or source_index >= len(src_items):
            raise ConfigError("找不到要编辑的书签。")
        if source_group == payload.group_index:
            dst_items[source_index] = new_entry
        else:
            src_items.pop(source_index)
            dst_items.append(new_entry)
    else:
        dst_items.append(new_entry)

    after_masked = store.dump(mask_secrets(groups))
    changed, diff = unified_diff_text(before_text, after_masked, "bookmarks.yaml")
    if payload.dry_run:
        return {"ok": True, "changed": changed, "diff": diff}

    backup_id = _commit_structure(
        {"bookmarks.yaml": store.dump(groups)},
        payload.revision,
        user,
        f"studio {'update' if source_index is not None else 'create'} bookmark {payload.name.strip()}",
    )
    return {"backup_id": backup_id, "changed": changed, **build_studio_state()}


@router.post("/bookmarks")
async def create_bookmark(payload: BookmarkItemPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    return await run_io(_save_bookmark_op, payload, None, None, api_actor(request))


@router.put("/bookmarks/{group_index}/{item_index}")
async def update_bookmark(
    group_index: int,
    item_index: int,
    payload: BookmarkItemPayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    return await run_io(_save_bookmark_op, payload, group_index, item_index, api_actor(request))


@router.delete("/items/{kind}/{group_index}/{item_index}")
async def delete_item(
    kind: Literal["services", "bookmarks"],
    group_index: int,
    item_index: int,
    payload: DeleteGroupPayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        filename = f"{kind}.yaml"
        groups = store.load(filename)
        if group_index < 0 or group_index >= len(groups):
            raise ConfigError("分组不存在。")
        _, items = first_pair(groups[group_index])
        if not isinstance(items, list) or item_index < 0 or item_index >= len(items):
            raise ConfigError("条目不存在。")
        item_name, _ = first_pair(items[item_index])
        items.pop(item_index)
        backup_id = _commit_structure({filename: store.dump(groups)}, payload.revision, user, f"studio delete {kind[:-1]} {item_name}")
        return {"backup_id": backup_id, "deleted_name": item_name, **build_studio_state()}

    return await run_io(_op)


@router.post("/items/{kind}/{group_index}/{item_index}/duplicate")
async def duplicate_item(
    kind: Literal["services", "bookmarks"],
    group_index: int,
    item_index: int,
    payload: DeleteGroupPayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        filename = f"{kind}.yaml"
        groups = store.load(filename)
        if group_index < 0 or group_index >= len(groups):
            raise ConfigError("分组不存在。")
        _, items = first_pair(groups[group_index])
        if not isinstance(items, list) or item_index < 0 or item_index >= len(items):
            raise ConfigError("条目不存在。")
        orig_name, orig_val = first_pair(items[item_index])
        clone = CommentedMap({f"{orig_name} (副本)": copy.deepcopy(orig_val)})
        items.insert(item_index + 1, clone)
        backup_id = _commit_structure({filename: store.dump(groups)}, payload.revision, user, f"studio duplicate {kind[:-1]} {orig_name}")
        return {"backup_id": backup_id, **build_studio_state()}

    return await run_io(_op)


@router.post("/items/{kind}/move")
async def move_item(
    kind: Literal["services", "bookmarks"],
    payload: MoveItemPayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        filename = f"{kind}.yaml"
        groups = store.load(filename)
        if payload.source_group >= len(groups) or payload.target_group >= len(groups):
            raise ConfigError("分组索引超出范围。")
        _, src_items = first_pair(groups[payload.source_group])
        _, dst_items = first_pair(groups[payload.target_group])
        if not isinstance(src_items, list) or not isinstance(dst_items, list):
            raise ConfigError("分组格式无效。")
        if payload.source_index >= len(src_items):
            raise ConfigError("源条目索引超出范围。")
        entry = src_items.pop(payload.source_index)
        insert_at = max(0, min(payload.target_index, len(dst_items)))
        dst_items.insert(insert_at, entry)
        backup_id = _commit_structure({filename: store.dump(groups)}, payload.revision, user, f"studio move {kind[:-1]}")
        return {"backup_id": backup_id, **build_studio_state()}

    return await run_io(_op)


@router.post("/items/batch")
async def batch_items(payload: BatchItemsPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        if not payload.items:
            raise ConfigError("请至少选择一个条目。")
        by_kind: dict[str, list[BatchItemRef]] = {}
        for ref in payload.items:
            by_kind.setdefault(ref.kind, []).append(ref)

        changes: dict[str, str] = {}
        if payload.action == "move":
            if len(by_kind) > 1:
                raise ConfigError("批量移动只能选择同一种类型（服务或书签）的条目。")
            if payload.target_group is None:
                raise ConfigError("请指定目标分组。")
            kind = next(iter(by_kind))
            filename = f"{kind}.yaml"
            groups = store.load(filename)
            if payload.target_group >= len(groups):
                raise ConfigError("目标分组不存在。")
            # Collect entries in stable order, remove in reverse index order
            unique_refs = sorted({(r.group_index, r.item_index) for r in by_kind[kind]})
            moved_entries = []
            for gi, ii in reversed(unique_refs):
                if gi >= len(groups):
                    raise ConfigError("分组不存在。")
                _, items = first_pair(groups[gi])
                if not isinstance(items, list) or ii >= len(items):
                    raise ConfigError("条目不存在。")
                moved_entries.append(items.pop(ii))
            moved_entries.reverse()
            _, dst_items = first_pair(groups[payload.target_group])
            dst_items.extend(moved_entries)
            changes[filename] = store.dump(groups)
        else:
            for kind, refs in by_kind.items():
                filename = f"{kind}.yaml"
                groups = store.load(filename)
                unique_refs = sorted({(r.group_index, r.item_index) for r in refs}, reverse=True)
                for gi, ii in unique_refs:
                    if gi >= len(groups):
                        raise ConfigError("分组不存在。")
                    _, items = first_pair(groups[gi])
                    if not isinstance(items, list) or ii >= len(items):
                        raise ConfigError("条目不存在。")
                    items.pop(ii)
                changes[filename] = store.dump(groups)

        backup_id = _commit_structure(changes, payload.revision, user, f"studio batch {payload.action} ({len(payload.items)})")
        return {"backup_id": backup_id, **build_studio_state()}

    return await run_io(_op)
