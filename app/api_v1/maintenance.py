from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from ..compatibility_checks import inspect_configuration
from ..homepage_compat import (
    SUPPORTED_THROUGH,
    compatibility_summary,
    detect_homepage_version_from_hosts,
    latest_homepage_release,
    schema_ref_for_version,
)
from ..secrets import mask_secrets, restore_masked_secrets
from ..settings import settings
from ..store import ALLOWED_FILES, ConfigError, store
from ..widget_catalog import public_catalog, widget_schema_status
from .deps import api_actor, api_auth, api_csrf, run_io, unified_diff_text
from .discovery import _docker_client_for, _docker_servers_map, _list_docker_hosts_state

router = APIRouter(tags=["maintenance"])


class YamlSavePayload(BaseModel):
    revision: str
    content: str
    masked: bool = True


class YamlDiffPayload(BaseModel):
    content: str
    masked: bool = True


class SnapshotPayload(BaseModel):
    note: str = Field(default="", max_length=240)


class BackupPolicyPayload(BaseModel):
    backup_limit: int = Field(..., ge=1, le=500)


class BackupPinPayload(BaseModel):
    pinned: bool


class BackupRestorePayload(BaseModel):
    filename: str | None = None


class CompatVersionPayload(BaseModel):
    version: str = ""
    target: str = ""
    reset: bool = False


# --- YAML Editor ---

@router.get("/yaml")
async def list_yaml_files(_: None = Depends(api_auth)) -> dict[str, Any]:
    def _op() -> dict[str, Any]:
        files = []
        for name in ALLOWED_FILES:
            p = store.path(name)
            exists = p.exists()
            stat = p.stat() if exists else None
            files.append(
                {
                    "name": name,
                    "exists": exists,
                    "size": stat.st_size if stat else 0,
                    "mtime": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat() if stat else None,
                    "is_yaml": name.endswith((".yaml", ".yml")),
                }
            )
        return {"ok": True, "files": files}

    return await run_io(_op)


@router.get("/yaml/{filename}")
async def get_yaml_file(filename: str, request: Request, reveal: bool = False, _: None = Depends(api_auth)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        if filename not in ALLOWED_FILES:
            raise ConfigError(f"不支持的文件：{filename}")
        revision = store.revision((filename,))
        if filename.endswith((".yaml", ".yml")) and not reveal:
            data = store.load(filename)
            content = store.dump(mask_secrets(data))
            masked = True
        else:
            content = store.read_text(filename)
            masked = False
            if reveal and filename.endswith((".yaml", ".yml")):
                store.audit(user, "reveal secrets in yaml editor", filename)
        return {
            "ok": True,
            "filename": filename,
            "revision": revision,
            "content": content,
            "masked": masked,
            "is_yaml": filename.endswith((".yaml", ".yml")),
        }

    return await run_io(_op)


@router.post("/yaml/{filename}/diff")
async def diff_yaml_file(filename: str, payload: YamlDiffPayload, _: None = Depends(api_csrf)) -> dict[str, Any]:
    def _op() -> dict[str, Any]:
        if filename not in ALLOWED_FILES:
            raise ConfigError(f"不支持的文件：{filename}")
        if filename.endswith((".yaml", ".yml")):
            current = store.load(filename)
            edited = store.validate_text(filename, payload.content)
            if payload.masked:
                try:
                    proposed = restore_masked_secrets(edited, current)
                except ValueError as exc:
                    raise ConfigError(str(exc)) from exc
            else:
                proposed = edited
            before = store.dump(mask_secrets(current))
            after = store.dump(mask_secrets(proposed))
        else:
            store.validate_text(filename, payload.content)
            before = store.read_text(filename)
            after = payload.content
        changed, diff = unified_diff_text(before, after, filename)
        return {"ok": True, "changed": changed, "diff": diff}

    return await run_io(_op)


@router.put("/yaml/{filename}")
async def save_yaml_file(filename: str, payload: YamlSavePayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        if filename not in ALLOWED_FILES:
            raise ConfigError(f"不支持的文件：{filename}")
        if filename.endswith((".yaml", ".yml")) and payload.masked:
            original = store.load(filename)
            edited = store.validate_text(filename, payload.content)
            try:
                restored = restore_masked_secrets(edited, original)
            except ValueError as exc:
                raise ConfigError(str(exc)) from exc
            new_text = store.dump(restored)
            if new_text == store.dump(original):
                return {"ok": True, "changed": False, "backup_id": None, "revision": store.revision((filename,))}
            backup_id = store.commit_edit({filename: new_text}, (filename,), payload.revision, user, "yaml editor save (masked)")
        else:
            store.validate_text(filename, payload.content)
            if payload.content == store.read_text(filename):
                return {"ok": True, "changed": False, "backup_id": None, "revision": store.revision((filename,))}
            backup_id = store.commit_edit({filename: payload.content}, (filename,), payload.revision, user, "yaml editor save")
        return {"ok": True, "changed": True, "backup_id": backup_id, "revision": store.revision((filename,))}

    return await run_io(_op)


# --- Backups ---

def _format_bytes(size: int) -> str:
    if size < 1024:
        return f"{size} B"
    if size < 1024 * 1024:
        return f"{size / 1024:.1f} KB"
    return f"{size / (1024 * 1024):.2f} MB"


def _backups_state() -> dict[str, Any]:
    items = store.list_backups()
    total_size = sum(int(b.get("size_bytes") or 0) for b in items)
    protected = sum(1 for b in items if b.get("pinned"))
    prefs = {
        "limit": store.backup_limit(),
        "default_limit": max(1, min(int(settings.backup_limit), 500)),
        "custom": store.backup_limit_is_custom(),
    }
    return {
        "ok": True,
        "backups": items,
        "stats": {
            "count": len(items),
            "protected": protected,
            "size_bytes": total_size,
            "size_label": _format_bytes(total_size),
        },
        "policy": prefs,
        "allowed_files": list(ALLOWED_FILES.keys()),
    }


@router.get("/backups")
async def get_backups(_: None = Depends(api_auth)) -> dict[str, Any]:
    return await run_io(_backups_state)


@router.post("/backups/snapshot")
async def create_snapshot(payload: SnapshotPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)
    backup_id = await run_io(store.create_snapshot, user, payload.note.strip())
    return {"backup_id": backup_id, **(await run_io(_backups_state))}


@router.post("/backups/import")
async def import_backup(
    request: Request,
    file: UploadFile = File(...),
    note: str = Form(default=""),
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    raw = await file.read()
    backup_id = await run_io(store.import_backup_zip, raw, api_actor(request), note.strip())
    return {"backup_id": backup_id, **(await run_io(_backups_state))}


@router.post("/backups/policy")
async def set_backup_policy(payload: BackupPolicyPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    await run_io(store.set_backup_limit, payload.backup_limit, api_actor(request))
    return await run_io(_backups_state)


@router.post("/backups/policy/reset")
async def reset_backup_policy(request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    await run_io(store.reset_backup_limit, api_actor(request))
    return await run_io(_backups_state)


@router.post("/backups/{backup_id}/pin")
async def pin_backup(backup_id: str, payload: BackupPinPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    await run_io(store.set_backup_pinned, backup_id, payload.pinned, api_actor(request))
    return await run_io(_backups_state)


@router.get("/backups/{backup_id}/diff/{filename}")
async def diff_backup_file(backup_id: str, filename: str, _: None = Depends(api_auth)) -> dict[str, Any]:
    def _op() -> dict[str, Any]:
        backup_text = store.read_backup_file(backup_id, filename)
        current_text = store.read_text(filename)
        if filename.endswith((".yaml", ".yml")):
            b_data = store.validate_text(filename, backup_text)
            c_data = store.load(filename)
            before = store.dump(mask_secrets(c_data))
            after = store.dump(mask_secrets(b_data))
        else:
            before = current_text
            after = backup_text
        changed, diff = unified_diff_text(before, after, filename)
        return {"ok": True, "changed": changed, "diff": diff}

    return await run_io(_op)


@router.post("/backups/{backup_id}/restore")
async def restore_backup(
    backup_id: str,
    payload: BackupRestorePayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    user = api_actor(request)
    if payload.filename:
        await run_io(store.restore, backup_id, payload.filename, user)
        return {"ok": True, "message": f"已恢复 {payload.filename}。", **(await run_io(_backups_state))}
    protection_id = await run_io(store.restore_all, backup_id, user)
    return {"ok": True, "protection_id": protection_id, "message": f"已恢复快照 {backup_id}。", **(await run_io(_backups_state))}


@router.delete("/backups/{backup_id}")
async def delete_backup(backup_id: str, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    await run_io(store.delete_backup, backup_id, api_actor(request))
    return await run_io(_backups_state)


@router.delete("/backups")
async def delete_all_unprotected(request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    count = await run_io(store.delete_all_backups, api_actor(request))
    return {"deleted_count": count, **(await run_io(_backups_state))}


@router.get("/backups/{backup_id}/download")
async def download_backup(backup_id: str, request: Request, _: None = Depends(api_auth)):
    user = api_actor(request)
    buffer, filename = await run_io(store.backup_archive, backup_id)
    await run_io(store.audit, user, f"download backup zip:{backup_id}", "backups", backup_id)
    return StreamingResponse(
        buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# --- Compatibility ---

def _build_compat_state(run_live_check: bool = False) -> dict[str, Any]:
    prefs = store.homepage_compatibility_preferences()
    stored_report = store.homepage_compatibility_check()
    if run_live_check:
        hosts_state = _list_docker_hosts_state()["hosts"]
        servers_map = _docker_servers_map()
        host_objs = []
        for h in hosts_state:
            if h["discoverable"]:
                client = _docker_client_for(h["effective_url"], servers_map.get(h["server"]))
                if client:
                    host_objs.append({"name": h["display_name"], "homepage_server": h["server"], "client": client})
        auto_det = detect_homepage_version_from_hosts(host_objs, target=prefs.get("target", ""))
        latest = latest_homepage_release(previous=stored_report.get("latest"))
        current_ver = prefs.get("version_override") or auto_det.get("version", "")
        compat = compatibility_summary(current_ver)
        findings = inspect_configuration(
            services=store.load("services.yaml"),
            settings_data=store.load("settings.yaml"),
            widgets=store.load("widgets.yaml"),
            custom_css=store.read_text("custom.css"),
            version=current_ver,
            catalog=public_catalog(),
        )
        report = {
            "checked_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
            "current_version": current_ver,
            "auto_detection": auto_det,
            "latest": latest,
            "findings": findings,
        }
        store.save_homepage_compatibility_check(report)
    else:
        report = stored_report
        auto_det = report.get("auto_detection") or {}
        latest = report.get("latest") or {}
        current_ver = prefs.get("version_override") or auto_det.get("version") or report.get("current_version", "")
        compat = compatibility_summary(current_ver)

    schema_status = widget_schema_status()
    return {
        "ok": True,
        "supported_through": SUPPORTED_THROUGH,
        "prefs": prefs,
        "compatibility": compat,
        "report": report,
        "auto_detection": auto_det,
        "latest": latest,
        "schema_status": schema_status,
        "schema_target_ref": schema_ref_for_version(settings.widget_schema_ref, compat.get("version", "")),
        "homepage_url": settings.homepage_url,
    }


@router.get("/compatibility")
async def get_compatibility(_: None = Depends(api_auth)) -> dict[str, Any]:
    return await run_io(_build_compat_state, False)


@router.post("/compatibility/check")
async def run_compatibility_check(_: None = Depends(api_csrf)) -> dict[str, Any]:
    return await run_io(_build_compat_state, True)


@router.post("/compatibility/version")
async def set_compatibility_version(payload: CompatVersionPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)
    version = "" if payload.reset else payload.version.strip()
    await run_io(store.set_homepage_version_override, version, user, payload.target.strip())
    return await run_io(_build_compat_state, False)


# --- Audit Log ---

@router.get("/audit")
async def get_audit_log(limit: int = 200, _: None = Depends(api_auth)) -> dict[str, Any]:
    rows = await run_io(store.list_audit_log, limit)
    return {"ok": True, "entries": rows}
