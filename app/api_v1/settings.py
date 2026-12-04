from __future__ import annotations

import copy
from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from ruamel.yaml.comments import CommentedMap

from ..secrets import mask_secrets, restore_masked_secrets
from ..store import ConfigError, deep_plain, store
from .deps import api_actor, api_auth, api_csrf, run_io, unified_diff_text, validate_safe_url

router = APIRouter(prefix="/settings", tags=["settings"])

COLORS = [
    "slate", "gray", "zinc", "neutral", "stone", "amber", "yellow", "lime",
    "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet",
    "purple", "fuchsia", "pink", "rose", "red", "white",
]
LANGUAGES = [
    "zh-Hans", "zh-Hant", "en", "ja", "ko", "de", "fr", "es", "it", "pt", "ru", "nl", "pl", "tr", "vi",
]
HEADER_STYLES = ["underlined", "boxed", "clean", "boxedWidgets"]
ICON_STYLES = ["gradient", "theme", "flat"]
CARD_BLURS = ["xs", "sm", "md", "lg", "xl", "2xl", "3xl"]
BACKGROUND_BLURS = ["xs", "sm", "md", "lg", "xl", "2xl", "3xl"]
STATUS_STYLES = ["dot", "basic"]
QUICKLAUNCH_PROVIDERS = ["google", "duckduckgo", "bing", "baidu", "brave", "custom"]
MOBILE_BUTTON_POSITIONS = ["top-left", "top-right", "bottom-left", "bottom-right"]
KNOWN_PROVIDERS = [
    {"id": "openweathermap", "label": "OpenWeatherMap", "placeholder": "API Key", "help": "用于 OpenWeatherMap 顶部天气组件"},
    {"id": "weatherapi", "label": "WeatherAPI", "placeholder": "API Key", "help": "用于 WeatherAPI 顶部天气组件"},
    {"id": "finnhub", "label": "Finnhub", "placeholder": "API Key", "help": "用于 Stocks 顶部股票组件"},
    {"id": "longhorn", "label": "Longhorn", "placeholder": "Longhorn API URL", "help": "用于 Longhorn 顶部存储组件"},
]

SETTINGS_MANAGED_KEYS = {
    "title", "description", "language", "favicon", "startUrl", "base",
    "theme", "color", "headerStyle", "iconStyle", "cardBlur", "bookmarksStyle",
    "background", "cardStyle", "blockStyle", "font",
    "target", "statusStyle", "maxGroupColumns", "maxBookmarkGroupColumns",
    "fullWidth", "useEqualHeights", "groupsInitiallyCollapsed", "disableCollapse",
    "showStats", "hideErrors", "hideVersion", "disableUpdateCheck", "disableIndexing",
    "quicklaunch", "providers", "layout",
}


class BackgroundPayload(BaseModel):
    image: str = ""
    blur_mode: str = "__unset__"
    opacity: int | None = Field(default=None, ge=0, le=100)
    saturate: int | None = Field(default=None, ge=0, le=200)
    brightness: int | None = Field(default=None, ge=0, le=200)


class QuicklaunchPayload(BaseModel):
    disabled: bool = False
    provider: str = ""
    mobileButtonPosition: str = ""
    searchDescriptions: bool = False
    hideInternetSearch: bool = False
    showSearchSuggestions: bool = False
    hideVisitURL: bool = False
    url: str = ""
    suggestionUrl: str = ""
    target: str = ""


class SettingsPayload(BaseModel):
    revision: str
    title: str = ""
    description: str = ""
    language: str = ""
    favicon: str = ""
    startUrl: str = ""
    base: str = ""
    theme: str = ""
    color: str = ""
    headerStyle: str = ""
    iconStyle: str = ""
    cardBlur: str = ""
    bookmarksStyle: str = ""
    cardStyle: str = ""
    blockStyle: str = ""
    font: str = ""
    background: BackgroundPayload = Field(default_factory=BackgroundPayload)
    target: str = ""
    statusStyle: str = ""
    maxGroupColumns: int | None = Field(default=None, ge=1, le=8)
    maxBookmarkGroupColumns: int | None = Field(default=None, ge=1, le=8)
    fullWidth: bool = False
    useEqualHeights: bool = False
    groupsInitiallyCollapsed: bool = False
    disableCollapse: bool = False
    showStats: bool = False
    hideErrors: bool = False
    hideVersion: bool = False
    disableUpdateCheck: bool = False
    disableIndexing: bool = False
    quicklaunch: QuicklaunchPayload = Field(default_factory=QuicklaunchPayload)
    providers: dict[str, str] = Field(default_factory=dict)
    clear_providers: list[str] = Field(default_factory=list)
    extra: str = ""
    dry_run: bool = False


class KubernetesPayload(BaseModel):
    revision: str
    mode: str = "disabled"
    ingress: bool = False
    traefik: bool = False
    gateway: bool = False
    extra: str = ""


def _read_settings_state() -> dict[str, Any]:
    data = store.load("settings.yaml")
    if not isinstance(data, dict):
        data = {}
    kube = store.load("kubernetes.yaml")
    if not isinstance(kube, dict):
        kube = {}

    raw_bg = data.get("background")
    if isinstance(raw_bg, str):
        bg = {"image": raw_bg, "blur_mode": "__unset__", "opacity": None, "saturate": None, "brightness": None}
    elif isinstance(raw_bg, dict):
        if "blur" not in raw_bg:
            blur_mode = "__unset__"
        elif raw_bg.get("blur") == "":
            blur_mode = "__empty__"
        else:
            blur_mode = str(raw_bg.get("blur") or "")
        bg = {
            "image": str(raw_bg.get("image") or ""),
            "blur_mode": blur_mode,
            "opacity": raw_bg.get("opacity"),
            "saturate": raw_bg.get("saturate"),
            "brightness": raw_bg.get("brightness"),
        }
    else:
        bg = {"image": "", "blur_mode": "__unset__", "opacity": None, "saturate": None, "brightness": None}

    raw_ql = data.get("quicklaunch")
    ql = raw_ql if isinstance(raw_ql, dict) else {}
    raw_providers = data.get("providers") if isinstance(data.get("providers"), dict) else {}
    provider_saved = {str(k): bool(v) for k, v in raw_providers.items()}

    extra_map = CommentedMap({k: v for k, v in data.items() if k not in SETTINGS_MANAGED_KEYS})
    extra_yaml = store.dump(mask_secrets(extra_map)).removeprefix("---\n").strip() if extra_map else ""

    kube_extra_map = CommentedMap({k: v for k, v in kube.items() if k not in {"mode", "ingress", "traefik", "gateway"}})
    kube_extra = store.dump(mask_secrets(kube_extra_map)).removeprefix("---\n").strip() if kube_extra_map else ""

    return {
        "ok": True,
        "revision": store.revision(("settings.yaml",)),
        "kubernetes_revision": store.revision(("kubernetes.yaml",)),
        "values": {
            "title": str(data.get("title") or ""),
            "description": str(data.get("description") or ""),
            "language": str(data.get("language") or ""),
            "favicon": str(data.get("favicon") or ""),
            "startUrl": str(data.get("startUrl") or ""),
            "base": str(data.get("base") or ""),
            "theme": str(data.get("theme") or ""),
            "color": str(data.get("color") or ""),
            "headerStyle": str(data.get("headerStyle") or ""),
            "iconStyle": str(data.get("iconStyle") or ""),
            "cardBlur": str(data.get("cardBlur") or ""),
            "bookmarksStyle": str(data.get("bookmarksStyle") or ""),
            "cardStyle": str(data.get("cardStyle") or ""),
            "blockStyle": str(data.get("blockStyle") or ""),
            "font": str(data.get("font") or ""),
            "background": bg,
            "target": str(data.get("target") or ""),
            "statusStyle": str(data.get("statusStyle") or ""),
            "maxGroupColumns": data.get("maxGroupColumns"),
            "maxBookmarkGroupColumns": data.get("maxBookmarkGroupColumns"),
            "fullWidth": bool(data.get("fullWidth", False)),
            "useEqualHeights": bool(data.get("useEqualHeights", False)),
            "groupsInitiallyCollapsed": bool(data.get("groupsInitiallyCollapsed", False)),
            "disableCollapse": bool(data.get("disableCollapse", False)),
            "showStats": bool(data.get("showStats", False)),
            "hideErrors": bool(data.get("hideErrors", False)),
            "hideVersion": bool(data.get("hideVersion", False)),
            "disableUpdateCheck": bool(data.get("disableUpdateCheck", False)),
            "disableIndexing": bool(data.get("disableIndexing", False)),
            "quicklaunch": {
                "disabled": bool(ql.get("disabled", False)),
                "provider": str(ql.get("provider") or ""),
                "mobileButtonPosition": str(ql.get("mobileButtonPosition") or ""),
                "searchDescriptions": bool(ql.get("searchDescriptions", False)),
                "hideInternetSearch": bool(ql.get("hideInternetSearch", False)),
                "showSearchSuggestions": bool(ql.get("showSearchSuggestions", False)),
                "hideVisitURL": bool(ql.get("hideVisitURL", False)),
                "url": str(ql.get("url") or ""),
                "suggestionUrl": str(ql.get("suggestionUrl") or ""),
                "target": str(ql.get("target") or ""),
            },
            "providers_saved": provider_saved,
            "extra": extra_yaml,
        },
        "kubernetes": {
            "mode": str(kube.get("mode") or "disabled"),
            "ingress": bool(kube.get("ingress", False)),
            "traefik": bool(kube.get("traefik", False)),
            "gateway": bool(kube.get("gateway", False)),
            "extra": kube_extra,
        },
        "options": {
            "colors": COLORS,
            "languages": LANGUAGES,
            "header_styles": HEADER_STYLES,
            "icon_styles": ICON_STYLES,
            "card_blurs": CARD_BLURS,
            "background_blurs": BACKGROUND_BLURS,
            "status_styles": STATUS_STYLES,
            "quicklaunch_providers": QUICKLAUNCH_PROVIDERS,
            "mobile_button_positions": MOBILE_BUTTON_POSITIONS,
            "known_providers": KNOWN_PROVIDERS,
        },
    }


@router.get("")
async def get_settings(_: None = Depends(api_auth)) -> dict[str, Any]:
    return await run_io(_read_settings_state)


@router.put("")
async def save_settings(payload: SettingsPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        orig = store.load("settings.yaml")
        if not isinstance(orig, dict):
            orig = CommentedMap()
        before_masked = store.dump(mask_secrets(orig))
        data = copy.deepcopy(orig) if isinstance(orig, CommentedMap) else CommentedMap(orig)

        # Preserve layout untouched here (managed in Studio)
        def _set_str(key: str, val: str) -> None:
            v = val.strip()
            if v:
                data[key] = v
            else:
                data.pop(key, None)

        _set_str("title", payload.title)
        _set_str("description", payload.description)
        _set_str("language", payload.language)
        _set_str("favicon", validate_safe_url(payload.favicon, allow_relative=True, field_label="Favicon"))
        _set_str("startUrl", validate_safe_url(payload.startUrl, allow_relative=True, field_label="Start URL"))
        _set_str("base", validate_safe_url(payload.base, allow_relative=False, field_label="Base URL"))
        _set_str("theme", payload.theme)
        _set_str("color", payload.color)
        _set_str("headerStyle", payload.headerStyle)
        _set_str("iconStyle", payload.iconStyle)
        _set_str("cardBlur", payload.cardBlur)
        _set_str("bookmarksStyle", payload.bookmarksStyle)
        _set_str("cardStyle", payload.cardStyle)
        _set_str("blockStyle", payload.blockStyle)
        _set_str("font", payload.font)
        _set_str("target", payload.target)
        _set_str("statusStyle", payload.statusStyle)

        for key, num in (
            ("maxGroupColumns", payload.maxGroupColumns),
            ("maxBookmarkGroupColumns", payload.maxBookmarkGroupColumns),
        ):
            if num is not None:
                data[key] = num
            else:
                data.pop(key, None)

        for key, flag in (
            ("fullWidth", payload.fullWidth),
            ("useEqualHeights", payload.useEqualHeights),
            ("groupsInitiallyCollapsed", payload.groupsInitiallyCollapsed),
            ("disableCollapse", payload.disableCollapse),
            ("showStats", payload.showStats),
            ("hideErrors", payload.hideErrors),
            ("hideVersion", payload.hideVersion),
            ("disableUpdateCheck", payload.disableUpdateCheck),
            ("disableIndexing", payload.disableIndexing),
        ):
            if flag:
                data[key] = True
            else:
                data.pop(key, None)

        # Background
        bg_image = validate_safe_url(payload.background.image, allow_relative=True, field_label="背景图片")
        bg_map = CommentedMap()
        if bg_image:
            bg_map["image"] = bg_image
        if payload.background.blur_mode == "__empty__":
            bg_map["blur"] = ""
        elif payload.background.blur_mode not in {"", "__unset__"}:
            bg_map["blur"] = payload.background.blur_mode
        for bk, bv in (
            ("opacity", payload.background.opacity),
            ("saturate", payload.background.saturate),
            ("brightness", payload.background.brightness),
        ):
            if bv is not None:
                bg_map[bk] = bv
        if bg_map:
            data["background"] = bg_map
        else:
            data.pop("background", None)

        # Quicklaunch
        ql = payload.quicklaunch
        ql_map = CommentedMap()
        if ql.disabled:
            ql_map["disabled"] = True
        if ql.provider.strip():
            ql_map["provider"] = ql.provider.strip()
        if ql.mobileButtonPosition.strip():
            ql_map["mobileButtonPosition"] = ql.mobileButtonPosition.strip()
        for qk, qv in (
            ("searchDescriptions", ql.searchDescriptions),
            ("hideInternetSearch", ql.hideInternetSearch),
            ("showSearchSuggestions", ql.showSearchSuggestions),
            ("hideVisitURL", ql.hideVisitURL),
        ):
            if qv:
                ql_map[qk] = True
        if ql.provider.strip() == "custom":
            ql_url = validate_safe_url(ql.url, allow_relative=False, field_label="自定义搜索 URL")
            if not ql_url:
                raise ConfigError("选择 custom 搜索提供商时必须填写搜索 URL。")
            ql_map["url"] = ql_url
            if ql.suggestionUrl.strip():
                ql_map["suggestionUrl"] = validate_safe_url(ql.suggestionUrl, allow_relative=False, field_label="搜索建议 URL")
            if ql.target.strip():
                ql_map["target"] = ql.target.strip()
        if ql_map:
            data["quicklaunch"] = ql_map
        else:
            data.pop("quicklaunch", None)

        # Providers (secret-safe)
        old_providers = orig.get("providers") if isinstance(orig.get("providers"), dict) else {}
        prov_map = CommentedMap(copy.deepcopy(old_providers))
        for clear_key in payload.clear_providers:
            prov_map.pop(clear_key, None)
        for pk, pv in payload.providers.items():
            val = str(pv or "").strip()
            if val:
                prov_map[pk] = val
        if prov_map:
            data["providers"] = prov_map
        else:
            data.pop("providers", None)

        # Extra fields
        for k in list(data.keys()):
            if k not in SETTINGS_MANAGED_KEYS:
                data.pop(k, None)
        if payload.extra.strip():
            extra_map = store.parse_mapping(payload.extra)
            try:
                restored = restore_masked_secrets(extra_map, orig)
            except ValueError as exc:
                raise ConfigError(str(exc)) from exc
            for k, v in restored.items():
                if k not in SETTINGS_MANAGED_KEYS:
                    data[k] = v

        after_masked = store.dump(mask_secrets(data))
        changed, diff = unified_diff_text(before_masked, after_masked, "settings.yaml")
        if payload.dry_run:
            return {"ok": True, "changed": changed, "diff": diff}

        backup_id = store.commit_edit({"settings.yaml": store.dump(data)}, ("settings.yaml",), payload.revision, user, "settings save")
        return {"backup_id": backup_id, "changed": changed, **_read_settings_state()}

    return await run_io(_op)


@router.put("/kubernetes")
async def save_kubernetes(payload: KubernetesPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        mode = payload.mode.strip()
        if mode not in {"disabled", "cluster", "default"}:
            raise ConfigError("Kubernetes 模式必须是 disabled、cluster 或 default。")
        kmap = CommentedMap()
        if mode != "disabled":
            kmap["mode"] = mode
            if payload.ingress:
                kmap["ingress"] = True
            if payload.traefik:
                kmap["traefik"] = True
            if payload.gateway:
                kmap["gateway"] = True
        if payload.extra.strip():
            extra_map = store.parse_mapping(payload.extra)
            for k, v in extra_map.items():
                if k not in {"mode", "ingress", "traefik", "gateway"}:
                    kmap[k] = v
        backup_id = store.commit_edit(
            {"kubernetes.yaml": store.dump(kmap)},
            ("kubernetes.yaml",),
            payload.revision,
            user,
            "kubernetes settings save",
        )
        return {"backup_id": backup_id, **_read_settings_state()}

    return await run_io(_op)
