from __future__ import annotations

import asyncio
import difflib
from functools import lru_cache
import re
from pathlib import Path
from typing import Any, Callable, TypeVar
from urllib.parse import quote, urlparse

from fastapi import Depends, HTTPException, Request

from ..security import ensure_csrf, require_api_auth, verify_csrf
from ..settings import settings
from ..store import ConfigError

T = TypeVar("T")

NAVIGATION_ICONS: dict[str, str] = {
    "home": "首页",
    "grid": "网格",
    "star": "常用",
    "sparkles": "AI",
    "bot": "智能体",
    "brain": "模型",
    "server": "服务器",
    "cpu": "算力",
    "database": "存储",
    "cloud": "云服务",
    "wifi": "网络",
    "shield": "安全",
    "activity": "监控",
    "terminal": "终端",
    "code": "开发",
    "wrench": "工具",
    "folder": "文件",
    "download": "下载",
    "globe": "网页",
    "film": "影音",
    "music": "音乐",
    "image": "相册",
    "book": "阅读",
    "gamepad": "游戏",
    "mail": "邮件",
    "chat": "聊天",
    "bookmark": "书签",
    "compass": "导航",
    "zap": "自动化",
}


async def run_io(func: Callable[..., T], *args: Any, **kwargs: Any) -> T:
    return await asyncio.to_thread(func, *args, **kwargs)


def api_auth(request: Request) -> None:
    require_api_auth(request)


def api_csrf(request: Request, _: None = Depends(api_auth)) -> None:
    token = request.headers.get("x-csrf-token", "")
    verify_csrf(request, token)


def api_actor(request: Request) -> str:
    return str(request.session.get("username") or "admin")


def validate_safe_url(value: str, *, allow_relative: bool = True, field_label: str = "URL") -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    parsed = urlparse(text)
    if parsed.scheme:
        if parsed.scheme.lower() not in {"http", "https"}:
            raise ConfigError(f"{field_label} 仅支持 http:// 或 https:// 协议。")
        return text
    if allow_relative:
        lower = text.lower().lstrip()
        if lower.startswith(("javascript:", "vbscript:", "data:")):
            raise ConfigError(f"{field_label} 包含不安全的协议前缀。")
        return text
    raise ConfigError(f"{field_label} 必须是完整的 http:// 或 https:// 地址。")


def same_origin_url(left: str, right: str) -> bool:
    if not left or not right:
        return False
    a = urlparse(left.strip())
    b = urlparse(right.strip())
    if a.scheme.lower() != b.scheme.lower():
        return False
    if (a.hostname or "").lower() != (b.hostname or "").lower():
        return False
    default_ports = {"http": 80, "https": 443}
    return (a.port or default_ports.get(a.scheme.lower())) == (b.port or default_ports.get(b.scheme.lower()))


def safe_config_file_path(rel_path: str) -> str:
    raw = str(rel_path or "").strip()
    if not raw or Path(raw).is_absolute():
        raise ConfigError("TLS 证书路径必须是配置目录内的相对路径。")
    config_root = settings.config_dir.resolve()
    resolved = (config_root / raw).resolve()
    try:
        resolved.relative_to(config_root)
    except ValueError as exc:
        raise ConfigError("TLS 证书路径不能越出 Homepage 配置目录。") from exc
    return str(resolved)


def first_pair(entry: Any) -> tuple[str, Any]:
    if not isinstance(entry, dict) or not entry:
        raise ConfigError("YAML 条目必须是单键映射。")
    key = next(iter(entry))
    return str(key), entry[key]


def unified_diff_text(before: str, after: str, filename: str) -> tuple[bool, str]:
    before_lines = before.splitlines()
    after_lines = after.splitlines()
    changed = before_lines != after_lines
    diff = "\n".join(
        difflib.unified_diff(
            before_lines,
            after_lines,
            fromfile=f"{filename} (当前)",
            tofile=f"{filename} (保存后)",
            lineterm="",
        )
    )
    return changed, diff or "无实际变化。"


@lru_cache(maxsize=1)
def _navigation_icon_paths() -> dict[str, str]:
    helper_path = Path(__file__).resolve().parent.parent / "static" / "homepage-navigation.js"
    text = helper_path.read_text(encoding="utf-8")
    block = re.search(r"const paths = \{([\s\S]*?)\};", text)
    if not block:
        return {}
    return dict(re.findall(r'^\s*([a-z0-9_]+)\s*:\s*"([^"]+)"', block.group(1), flags=re.MULTILINE))


def _escape_css_attr(value: str) -> str:
    cleaned = value.replace("\r", "").replace("\n", "")
    return cleaned.replace("\\", "\\\\").replace('"', '\\"')


def _svg_mask_data_uri(path_d: str) -> str:
    svg = (
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' "
        "stroke='black' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'>"
        f"<path d='{path_d}'/></svg>"
    )
    return "data:image/svg+xml," + quote(svg, safe=",:;=/'-_.")


def navigation_css_for_settings(data: dict[str, Any], current_custom_css: str) -> str | None:
    from ..composer import layout_mapping

    start = "/* Homepage Admin navigation icons: begin */"
    end = "/* Homepage Admin navigation icons: end */"
    paths = _navigation_icon_paths()
    tab_icons: dict[str, str] = {}
    for cfg in layout_mapping(data.get("layout")).values():
        if not isinstance(cfg, dict):
            continue
        tab_name = str(cfg.get("tab") or "").strip()
        icon_key = str(cfg.get("tabIcon") or "").strip()
        if tab_name and icon_key in NAVIGATION_ICONS and icon_key in paths and tab_name not in tab_icons:
            tab_icons[tab_name] = icon_key

    if not tab_icons:
        if (
            start in current_custom_css
            and end in current_custom_css
            and current_custom_css.count(start) == 1
            and current_custom_css.count(end) == 1
            and current_custom_css.index(start) < current_custom_css.index(end)
        ):
            cleaned = (
                current_custom_css[: current_custom_css.index(start)].rstrip()
                + "\n"
                + current_custom_css[current_custom_css.index(end) + len(end) :].lstrip()
            ).strip()
            return (cleaned + "\n") if cleaned else ""
        return None

    selectors = [f'#tabs button[role=tab][id="{_escape_css_attr(tab)}-tab"]::before' for tab in tab_icons]
    lines = [
        start,
        ",".join(selectors)
        + '{content:""!important;display:inline-block!important;width:1.18em!important;height:1.18em!important;'
        "vertical-align:-.2em!important;flex:none!important;margin-inline-end:.35em!important;"
        "background:currentColor!important;-webkit-mask-position:center!important;mask-position:center!important;"
        "-webkit-mask-size:contain!important;mask-size:contain!important;"
        "-webkit-mask-repeat:no-repeat!important;mask-repeat:no-repeat!important}",
    ]
    for tab, icon_key in tab_icons.items():
        uri = _svg_mask_data_uri(paths[icon_key])
        sel = f'#tabs button[role=tab][id="{_escape_css_attr(tab)}-tab"]::before'
        lines.append(f'{sel}{{-webkit-mask-image:url("{uri}")!important;mask-image:url("{uri}")!important}}')
    lines.append(end)
    helper = "\n".join(lines)

    if helper in current_custom_css:
        return None
    if start in current_custom_css or end in current_custom_css:
        if (
            current_custom_css.count(start) != 1
            or current_custom_css.count(end) != 1
            or current_custom_css.index(start) >= current_custom_css.index(end)
        ):
            raise ConfigError("custom.css 中的导航图标标记不完整，请在配置文件编辑器中检查。")
        return (
            current_custom_css[: current_custom_css.index(start)]
            + helper
            + current_custom_css[current_custom_css.index(end) + len(end) :]
        )
    separator = "\n\n" if current_custom_css and not current_custom_css.endswith("\n") else ("\n" if current_custom_css else "")
    return current_custom_css + separator + helper + "\n"


def layout_needs_navigation_script(data: dict[str, Any]) -> bool:
    from ..composer import layout_mapping

    for cfg in layout_mapping(data.get("layout")).values():
        if not isinstance(cfg, dict):
            continue
        if cfg.get("useGroupColumns") is True:
            return True
        if cfg.get("tab") and str(cfg.get("tabIcon")) in NAVIGATION_ICONS:
            return True
        cols = cfg.get("columns")
        if isinstance(cols, int) and not isinstance(cols, bool) and 1 <= cols <= 12:
            return True
        if cfg.get("style") == "column":
            return True
    return False


def navigation_script_for_settings(data: dict[str, Any], current_custom_js: str) -> str | None:
    start = "/* Homepage Admin navigation icons: begin */"
    end = "/* Homepage Admin navigation icons: end */"
    needs_helper = layout_needs_navigation_script(data)
    if not needs_helper:
        if (
            start in current_custom_js
            and end in current_custom_js
            and current_custom_js.count(start) == 1
            and current_custom_js.count(end) == 1
            and current_custom_js.index(start) < current_custom_js.index(end)
        ):
            cleaned = (
                current_custom_js[: current_custom_js.index(start)].rstrip()
                + "\n"
                + current_custom_js[current_custom_js.index(end) + len(end) :].lstrip()
            ).strip()
            return (cleaned + "\n") if cleaned else ""
        return None
    helper_path = Path(__file__).resolve().parent.parent / "static" / "homepage-navigation.js"
    helper = helper_path.read_text(encoding="utf-8").strip()
    if helper in current_custom_js:
        return None
    if start in current_custom_js or end in current_custom_js:
        if (
            current_custom_js.count(start) != 1
            or current_custom_js.count(end) != 1
            or current_custom_js.index(start) >= current_custom_js.index(end)
        ):
            raise ConfigError("custom.js 中的导航图标标记不完整，请在配置文件编辑器中检查。")
        return (
            current_custom_js[: current_custom_js.index(start)]
            + helper
            + current_custom_js[current_custom_js.index(end) + len(end) :]
        )
    separator = "\n\n" if current_custom_js and not current_custom_js.endswith("\n") else ("\n" if current_custom_js else "")
    return current_custom_js + separator + helper + "\n"


def session_info(request: Request) -> dict[str, Any]:
    from .. import __version__
    from ..auth_store import auth_store
    from ..security import _session_valid

    configured = auth_store.is_configured()
    authenticated = configured and _session_valid(request)
    if not authenticated and request.session.get("authenticated"):
        request.session.clear()
    csrf = ensure_csrf(request)
    return {
        "configured": configured,
        "authenticated": authenticated,
        "username": str(request.session.get("username") or "") if authenticated else "",
        "csrf": csrf,
        "version": __version__,
        "homepage_url": settings.homepage_url,
        "legacy_env_auth": bool(auth_store.legacy_password or auth_store.legacy_password_hash),
    }


def raise_bad_request(message: str, status_code: int = 400) -> None:
    raise HTTPException(status_code=status_code, detail=message)
