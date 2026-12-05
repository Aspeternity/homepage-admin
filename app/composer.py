"""Homepage structure navigation and focused group edits."""
from typing import Any
from urllib.parse import urlencode

from ruamel.yaml.comments import CommentedMap, CommentedSeq

from .store import ConfigError, store

STRUCTURE_FILES = ("services.yaml", "bookmarks.yaml", "settings.yaml", "custom.js", "custom.css")
KINDS = ("services", "bookmarks")


def layout_mapping(value: Any) -> dict:
    if isinstance(value, dict):
        return value
    if isinstance(value, list):
        return CommentedMap(pair for entry in value if isinstance(entry, dict) for pair in list(entry.items())[:1])
    return CommentedMap()


def set_layout(data: dict, layout: dict) -> None:
    if isinstance(data.get("layout"), list):
        data["layout"] = [CommentedMap([(name, config)]) for name, config in layout.items()]
    else:
        data["layout"] = layout


def group_url(kind, index):
    return "/compose?" + urlencode({"kind": kind, "group": index})


def structure(rows, sources):
    """Keep duplicate content groups distinct, even when a layout key is shared."""
    by_name = {}
    for kind, groups in sources.items():
        for group in groups:
            by_name.setdefault(group["name"], []).append(dict(group, kind=kind))
    result = []
    seen = set()
    for row in rows:
        name = row["name"]
        if name in seen:
            continue
        seen.add(name)
        matches = by_name.get(name, [])
        for group in matches or [{"name": name, "kind": "layout", "index": -1, "items": []}]:
            kind = group["kind"]
            url = group_url(kind, group["index"]) if kind in KINDS else "/compose?" + urlencode({"layout": name})
            result.append(dict(group, layout=row, ambiguous=len(matches) > 1, url=url))
    return result


def edit_group(form, user, navigation_script):
    action = form.get("action", "")
    kind = form.get("kind", "")
    if kind not in KINDS or action not in {"create", "update", "delete", "move"}:
        raise ConfigError("无效的分组操作。")
    revision = str(form.get("revision", ""))
    if revision != store.revision(STRUCTURE_FILES):
        raise ConfigError("配置已更新，请刷新后重试。")

    filename = f"{kind}.yaml"
    groups = store.load(filename)
    settings = store.load("settings.yaml")
    raw_layout = settings.get("layout")
    if isinstance(raw_layout, list):
        names = [next(iter(entry)) for entry in raw_layout if isinstance(entry, dict) and len(entry) == 1]
        if len(names) != len(raw_layout) or len(set(names)) != len(names):
            raise ConfigError("布局列表包含重复名称或特殊条目，请在高级编辑中检查。")
    elif raw_layout is not None and not isinstance(raw_layout, dict):
        raise ConfigError("布局格式无法解析，请在高级编辑中检查 settings.yaml。")
    layout = layout_mapping(raw_layout)
    original_layout = store.dump(layout)
    all_names = [str(name) for source in KINDS for entry in store.load(f"{source}.yaml")
                 if isinstance(entry, dict) for name in entry]
    original_settings = store.dump(settings)
    original_groups = store.dump(groups)
    if action == "create":
        index = len(groups)
    else:
        try:
            index = int(form["index"])
        except (KeyError, TypeError, ValueError) as exc:
            raise ConfigError("无效的分组索引。") from exc
    if action != "create" and not 0 <= index < len(groups):
        raise ConfigError("找不到要编辑的分组。")
    if action == "create":
        old_name = None
    else:
        entry = groups[index]
        if not isinstance(entry, dict) or len(entry) != 1:
            raise ConfigError("请在高级编辑中检查此分组。")
        old_name = next(iter(entry))
        if all_names.count(old_name) > 1:
            raise ConfigError("多个分组共用此名称，请先在高级编辑中消除重名。")
    name = str(form.get("name", "")).strip() if action in {"create", "update"} else old_name
    if action in {"create", "update"}:
        if not name:
            raise ConfigError("请填写分组名称。")
        if name != old_name and any(n.casefold() == name.casefold() for n in [*all_names, *layout] if n != old_name):
            raise ConfigError("分组名称已被使用。")
        if action == "create":
            groups.append(CommentedMap({name: CommentedSeq()}))
        elif old_name != name:
            groups[index][name] = groups[index].pop(old_name)
            if old_name in layout:
                position = list(layout).index(old_name)
                layout.insert(position, name, layout.pop(old_name))
    if action == "delete":
        if groups[index][old_name] and form.get("confirm") != old_name:
            raise ConfigError("请输入完整分组名称以确认删除。")
        groups.pop(index)
        layout.pop(old_name, None)
    else:
        existing = layout.get(name)
        if existing is not None and not isinstance(existing, dict):
            raise ConfigError("此布局包含特殊配置，请使用高级编辑。")
        cfg = existing if existing is not None else CommentedMap()
        tab = str(form.get("tab", "")).strip()
        if tab != str(cfg.get("tab", "")):
            if tab:
                cfg["tab"] = tab
            else:
                cfg.pop("tab", None)
            cfg.pop("tabIcon", None)
            for other in layout.values():
                if isinstance(other, dict) and other.get("tab") == tab and other.get("tabIcon"):
                    cfg["tabIcon"] = other["tabIcon"]
                    break
        if action != "move":
            style = str(form.get("style", ""))
            if style not in {"", "row", "column"}:
                raise ConfigError("无效的排列方式。")
            columns = str(form.get("columns", "")).strip()
            col_int: int | None = None
            if columns:
                try:
                    col_int = int(columns)
                except ValueError as exc:
                    raise ConfigError("列数必须是 1 到 12 的整数。") from exc
                if not 1 <= col_int <= 12:
                    raise ConfigError("列数应介于 1 和 12。")
            for key, value in (("style", style), ("columns", col_int)):
                if value:
                    cfg[key] = value
                else:
                    cfg.pop(key, None)
            for key in ("header", "useEqualHeights", "initiallyCollapsed"):
                enabled = form.get(key) == "on"
                if enabled != cfg.get(key, key == "header"):
                    cfg[key] = enabled
        if cfg or name in layout or action == "move":
            layout[name] = cfg if cfg or existing is not None else None
        if action == "move":
            before = form.get("before", "")
            if before and before != name and before not in layout:
                if before not in all_names:
                    raise ConfigError("目标分组已不存在。")
                layout[before] = None
            if before and before != name:
                target = layout.get(before)
                target_tab = target.get("tab", "") if isinstance(target, dict) else ""
                if target_tab != tab:
                    raise ConfigError("请选择同一标签下的目标分组。")
            if before != name:
                value = layout.pop(name)
                layout.insert(list(layout).index(before) if before else len(layout), name, value)
    changes = {}
    if store.dump(layout) != original_layout:
        set_layout(settings, layout)
    if store.dump(groups) != original_groups:
        changes[filename] = store.dump(groups)
    if store.dump(settings) != original_settings:
        changes["settings.yaml"] = store.dump(settings)
        script = navigation_script(settings)
        if script is not None:
            changes["custom.js"] = script
        from .api_v1.deps import navigation_css_for_settings

        css = navigation_css_for_settings(settings, store.load("custom.css"))
        if css is not None:
            changes["custom.css"] = css
    store.commit_edit(changes, STRUCTURE_FILES, revision, user, f"compose {action} {name}")
    return "/compose" if action == "delete" else group_url(kind, index)
