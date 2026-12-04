from __future__ import annotations

import json
import hashlib
import os
import re
import shutil
import tempfile
import uuid
import zipfile
from io import BytesIO
from contextlib import contextmanager
from datetime import datetime, timezone
from io import StringIO
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import urlparse
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from filelock import FileLock
from ruamel.yaml import YAML
from ruamel.yaml.comments import CommentedMap, CommentedSeq

from .settings import settings

ALLOWED_FILES = {
    "services.yaml": list,
    "bookmarks.yaml": list,
    "settings.yaml": dict,
    "widgets.yaml": list,
    "docker.yaml": dict,
    "proxmox.yaml": dict,
    "kubernetes.yaml": dict,
    "custom.css": str,
    "custom.js": str,
}


def _yaml() -> YAML:
    y = YAML(typ="rt")
    y.preserve_quotes = True
    y.indent(mapping=2, sequence=4, offset=2)
    y.width = 4096
    return y


class ConfigError(RuntimeError):
    pass


class HomepageStore:
    def __init__(self, config_dir: Path | None = None, data_dir: Path | None = None) -> None:
        self.config_dir = Path(config_dir or settings.config_dir)
        self.data_dir = Path(data_dir or settings.data_dir)
        self.backup_dir = self.data_dir / "backups"
        self.lock_path = self.data_dir / ".write.lock"
        self.audit_path = self.data_dir / "audit.jsonl"
        self.preferences_path = self.data_dir / "admin-settings.json"
        self.config_dir.mkdir(parents=True, exist_ok=True)
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        self.data_dir.mkdir(parents=True, exist_ok=True)

    def path(self, filename: str) -> Path:
        if filename not in ALLOWED_FILES:
            raise ConfigError(f"不允许访问文件：{filename}")
        return self.config_dir / filename

    def read_text(self, filename: str) -> str:
        path = self.path(filename)
        if not path.exists():
            return "" if filename.endswith((".css", ".js")) else "---\n"
        return path.read_text(encoding="utf-8")

    def load(self, filename: str) -> Any:
        text = self.read_text(filename)
        if filename.endswith((".css", ".js")):
            return text
        try:
            data = _yaml().load(text)
        except Exception as exc:
            raise ConfigError(f"{filename} YAML 解析失败：{exc}") from exc
        if data is None:
            expected = ALLOWED_FILES[filename]
            return CommentedSeq() if expected is list else CommentedMap()
        expected = ALLOWED_FILES[filename]
        if expected is list and not isinstance(data, list):
            raise ConfigError(f"{filename} 顶层必须是数组列表。")
        if expected is dict and not isinstance(data, dict):
            raise ConfigError(f"{filename} 顶层必须是对象映射。")
        return data

    def dump(self, data: Any) -> str:
        stream = StringIO()
        stream.write("---\n")
        _yaml().dump(data, stream)
        return stream.getvalue()

    def dump_fragment(self, data: Any) -> str:
        stream = StringIO()
        _yaml().dump(data, stream)
        return stream.getvalue().rstrip()

    def parse_fragment(self, text: str, expected: type = dict) -> Any:
        if not text.strip():
            return CommentedMap() if expected is dict else CommentedSeq()
        try:
            data = _yaml().load(text)
        except Exception as exc:
            raise ConfigError(f"YAML 片段解析失败：{exc}") from exc
        if data is None:
            return CommentedMap() if expected is dict else CommentedSeq()
        if not isinstance(data, expected):
            name = "对象" if expected is dict else "列表"
            raise ConfigError(f"这里需要 YAML {name}。")
        return data

    def parse_any(self, text: str) -> Any:
        if not text.strip():
            return CommentedMap()
        try:
            data = _yaml().load(text)
        except Exception as exc:
            raise ConfigError(f"YAML 片段解析失败：{exc}") from exc
        return CommentedMap() if data is None else data

    def validate_text(self, filename: str, text: str) -> Any:
        if filename.endswith((".css", ".js")):
            return text
        try:
            data = _yaml().load(text)
        except Exception as exc:
            raise ConfigError(f"YAML 语法错误：{exc}") from exc
        if data is None:
            data = CommentedSeq() if ALLOWED_FILES[filename] is list else CommentedMap()
        expected = ALLOWED_FILES[filename]
        if expected is list and not isinstance(data, list):
            raise ConfigError(f"{filename} 顶层必须是列表。")
        if expected is dict and not isinstance(data, dict):
            raise ConfigError(f"{filename} 顶层必须是映射。")
        return data

    @contextmanager
    def locked(self) -> Iterator[None]:
        with FileLock(str(self.lock_path), timeout=15):
            yield

    def _new_backup_id(self) -> str:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        return f"{stamp}-{uuid.uuid4().hex[:8]}"

    def _backup_manifest_path(self, directory: Path) -> Path:
        return directory / ".backup.json"

    def _write_backup_manifest(
        self,
        directory: Path,
        *,
        kind: str,
        actor: str,
        action: str,
        files: list[str],
        note: str = "",
        pinned: bool = False,
    ) -> None:
        payload = {
            "version": 1,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "kind": kind,
            "actor": actor,
            "action": action,
            "files": sorted(files),
            "note": note.strip()[:240],
            "pinned": bool(pinned),
        }
        self._atomic_write(self._backup_manifest_path(directory), json.dumps(payload, ensure_ascii=False, indent=2) + "\n")

    def _read_backup_manifest(self, directory: Path) -> dict[str, Any]:
        path = self._backup_manifest_path(directory)
        if not path.exists():
            return {}
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}
        return data if isinstance(data, dict) else {}

    def _create_backup(self, filename: str, *, actor: str = "", action: str = "") -> str | None:
        source = self.path(filename)
        if not source.exists():
            return None
        backup_id = self._new_backup_id()
        target_dir = self.backup_dir / backup_id
        target_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target_dir / filename)
        self._write_backup_manifest(
            target_dir, kind="auto", actor=actor, action=action, files=[filename]
        )
        return backup_id

    def create_snapshot(self, actor: str, note: str = "") -> str:
        """Create a manual full-config snapshot. Manual snapshots are never auto-pruned."""
        with self.locked():
            backup_id = self._new_backup_id()
            target_dir = self.backup_dir / backup_id
            target_dir.mkdir(parents=True, exist_ok=True)
            files: list[str] = []
            for filename in ALLOWED_FILES:
                source = self.path(filename)
                if not source.exists():
                    continue
                shutil.copy2(source, target_dir / filename)
                files.append(filename)
            if not files:
                shutil.rmtree(target_dir, ignore_errors=True)
                raise ConfigError("当前没有可备份的 Homepage 配置文件。")
            self._write_backup_manifest(
                target_dir,
                kind="manual",
                actor=actor,
                action="manual snapshot",
                files=files,
                note=note,
            )
            self._audit(actor, f"manual snapshot:{backup_id}", "backups", backup_id)
            return backup_id

    def _atomic_write(self, path: Path, text: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        existing_mode: int | None = None
        if path.exists():
            try:
                existing_mode = os.stat(path).st_mode & 0o777
            except OSError:
                existing_mode = None
        fd, temp_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=str(path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(text)
                handle.flush()
                os.fsync(handle.fileno())
            # Preserve existing file mode or apply readable default (0644) for shared /config files,
            # while keeping admin data files private (0600).
            try:
                is_config = path.resolve().parent == self.config_dir.resolve()
            except OSError:
                is_config = False
            target_mode = existing_mode if existing_mode is not None else (0o644 if is_config else 0o600)
            try:
                os.chmod(temp_name, target_mode)
            except OSError:
                pass
            os.replace(temp_name, path)
            if hasattr(os, "O_DIRECTORY"):
                try:
                    dir_fd = os.open(str(path.parent), os.O_RDONLY | os.O_DIRECTORY)
                    try:
                        os.fsync(dir_fd)
                    finally:
                        os.close(dir_fd)
                except OSError:
                    pass
        finally:
            if os.path.exists(temp_name):
                os.unlink(temp_name)

    def write_data(self, filename: str, data: Any, actor: str, action: str) -> str | None:
        text = data if filename.endswith((".css", ".js")) else self.dump(data)
        return self.write_text(filename, text, actor=actor, action=action)

    def revision(self, filenames: tuple[str, ...]) -> str:
        digest = hashlib.sha256()
        for filename in filenames:
            digest.update(hashlib.sha256(self.read_text(filename).encode()).digest())
        return digest.hexdigest()

    def commit_edit(self, changes: dict[str, str], filenames: tuple[str, ...],
                    revision: str, actor: str, action: str) -> str | None:
        """Check the editor's snapshot and restore prior files if a later write fails."""
        for filename, content in changes.items():
            self.validate_text(filename, content)
        with self.locked():
            if revision != self.revision(filenames):
                raise ConfigError("配置已被其他操作更新，请刷新后重新编辑。")
            originals = {name: self.read_text(name) if self.path(name).exists() else None for name in changes}
            effective = {name: content for name, content in changes.items() if originals[name] != content}
            if not effective:
                return None
            # Create a single unified auto-backup snapshot covering all modified existing files.
            backup_id: str | None = None
            existing_targets = [name for name in effective if originals[name] is not None]
            if existing_targets:
                backup_id = self._new_backup_id()
                target_dir = self.backup_dir / backup_id
                target_dir.mkdir(parents=True, exist_ok=True)
                for name in existing_targets:
                    shutil.copy2(self.path(name), target_dir / name)
                self._write_backup_manifest(
                    target_dir,
                    kind="auto",
                    actor=actor,
                    action=action,
                    files=existing_targets,
                )
            written: list[str] = []
            try:
                for name, content in effective.items():
                    self._atomic_write(self.path(name), content)
                    written.append(name)
            except Exception:
                for name in reversed(written):
                    try:
                        if originals[name] is None:
                            self.path(name).unlink(missing_ok=True)
                        else:
                            self._atomic_write(self.path(name), originals[name])
                    except OSError:
                        pass
                raise
            for name in written:
                self._audit(actor, action, name, backup_id)
            self._prune_backups()
            return backup_id

    def write_text(self, filename: str, text: str, actor: str, action: str) -> str | None:
        self.validate_text(filename, text)
        with self.locked():
            backup_id = self._create_backup(filename, actor=actor, action=action)
            self._atomic_write(self.path(filename), text)
            self._audit(actor, action, filename, backup_id)
            self._prune_backups()
        return backup_id

    def audit(self, actor: str, action: str, filename: str, backup_id: str | None = None) -> None:
        with self.locked():
            self._audit(actor, action, filename, backup_id)

    def list_audit_log(self, limit: int = 200) -> list[dict[str, Any]]:
        if not self.audit_path.exists():
            return []
        try:
            lines = self.audit_path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            return []
        rows: list[dict[str, Any]] = []
        for line in reversed(lines[-max(1, min(limit, 1000)):]):
            line = line.strip()
            if not line:
                continue
            try:
                item = json.loads(line)
                if isinstance(item, dict):
                    rows.append(item)
            except json.JSONDecodeError:
                continue
        return rows

    def _audit(self, actor: str, action: str, filename: str, backup_id: str | None) -> None:
        row = {
            "time": datetime.now(timezone.utc).isoformat(),
            "actor": actor,
            "action": action,
            "filename": filename,
            "backup_id": backup_id,
        }
        with self.audit_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")

    def _backup_path(self, backup_id: str) -> Path:
        if not backup_id or backup_id != Path(backup_id).name or "/" in backup_id or ".." in backup_id:
            raise ConfigError("无效备份 ID。")
        path = self.backup_dir / backup_id
        try:
            path.resolve().relative_to(self.backup_dir.resolve())
        except ValueError as exc:
            raise ConfigError("无效备份 ID。") from exc
        return path

    @staticmethod
    def _backup_kind_label(kind: str) -> str:
        return {
            "manual": "手动快照",
            "pre_restore": "恢复前保护",
            "auto": "自动备份",
        }.get(kind, "历史备份")

    @staticmethod
    def _size_label(total_bytes: int) -> str:
        if total_bytes < 1024:
            return f"{total_bytes} B"
        if total_bytes < 1024 * 1024:
            return f"{total_bytes / 1024:.1f} KB"
        return f"{total_bytes / (1024 * 1024):.1f} MB"

    def _legacy_created_at(self, backup_id: str, directory: Path) -> str:
        try:
            parts = backup_id.split("-")
            parsed = datetime.strptime("-".join(parts[:2]), "%Y%m%d-%H%M%S").replace(tzinfo=timezone.utc)
            return parsed.isoformat()
        except (ValueError, IndexError):
            return datetime.fromtimestamp(directory.stat().st_mtime, tz=timezone.utc).isoformat()

    def list_backups(self) -> list[dict[str, Any]]:
        rows: list[dict[str, Any]] = []
        if not self.backup_dir.exists():
            return rows
        for directory in sorted(self.backup_dir.iterdir(), reverse=True):
            if not directory.is_dir():
                continue
            file_paths = sorted(x for x in directory.iterdir() if x.is_file() and x.name in ALLOWED_FILES)
            files = [x.name for x in file_paths]
            if not files:
                continue
            total_bytes = sum(x.stat().st_size for x in file_paths)
            manifest = self._read_backup_manifest(directory)
            kind = str(manifest.get("kind") or "auto")
            created_at = str(manifest.get("created_at") or self._legacy_created_at(directory.name, directory))
            rows.append({
                "id": directory.name,
                "files": files,
                "total_bytes": total_bytes,
                "size_label": self._size_label(total_bytes),
                "kind": kind,
                "kind_label": self._backup_kind_label(kind),
                "created_at": created_at,
                "actor": str(manifest.get("actor") or ""),
                "action": str(manifest.get("action") or ""),
                "note": str(manifest.get("note") or ""),
                "pinned": bool(manifest.get("pinned", False)),
                "legacy": not bool(manifest),
            })
        return rows

    def backup_stats(self, backups: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        rows = backups if backups is not None else self.list_backups()
        total_bytes = sum(int(row.get("total_bytes", 0)) for row in rows)
        return {
            "count": len(rows),
            "auto": sum(1 for row in rows if row.get("kind") == "auto"),
            "manual": sum(1 for row in rows if row.get("kind") == "manual"),
            "protected": sum(1 for row in rows if row.get("pinned") or row.get("kind") == "pre_restore"),
            "total_bytes": total_bytes,
            "size_label": self._size_label(total_bytes),
        }

    def read_backup_text(self, backup_id: str, filename: str) -> str:
        if filename not in ALLOWED_FILES:
            raise ConfigError("不允许访问该备份文件。")
        source = self._backup_path(backup_id) / filename
        if not source.exists() or not source.is_file():
            raise ConfigError("备份文件不存在。")
        return source.read_text(encoding="utf-8")

    def backup_archive(self, backup_id: str) -> tuple[BytesIO, str]:
        directory = self._backup_path(backup_id)
        if not directory.exists() or not directory.is_dir():
            raise ConfigError("备份不存在或已经删除。")
        buffer = BytesIO()
        with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for path in sorted(directory.iterdir()):
                if path.is_file() and path.name in ALLOWED_FILES:
                    archive.write(path, arcname=path.name)
            manifest = self._backup_manifest_path(directory)
            if manifest.exists():
                archive.write(manifest, arcname="backup.json")
        buffer.seek(0)
        return buffer, f"homepage-backup-{backup_id}.zip"

    def set_backup_pinned(self, backup_id: str, pinned: bool, actor: str) -> bool:
        directory = self._backup_path(backup_id)
        if not directory.exists() or not directory.is_dir():
            raise ConfigError("备份不存在或已经删除。")
        with self.locked():
            manifest = self._read_backup_manifest(directory)
            files = [p.name for p in directory.iterdir() if p.is_file() and p.name in ALLOWED_FILES]
            kind = str(manifest.get("kind") or "auto")
            self._write_backup_manifest(
                directory,
                kind=kind,
                actor=str(manifest.get("actor") or actor),
                action=str(manifest.get("action") or "legacy backup"),
                files=files,
                note=str(manifest.get("note") or ""),
                pinned=bool(pinned),
            )
            self._audit(actor, f"{'pin' if pinned else 'unpin'} backup:{backup_id}", "backups", backup_id)
        return bool(pinned)

    def restore(self, backup_id: str, filename: str, actor: str) -> None:
        source = self._backup_path(backup_id) / filename
        if not source.exists() or filename not in ALLOWED_FILES:
            raise ConfigError("备份文件不存在。")
        text = source.read_text(encoding="utf-8")
        self.write_text(filename, text, actor=actor, action=f"restore:{backup_id}")

    def import_backup_zip(self, raw_bytes: bytes, actor: str, note: str = "") -> str:
        """Import a Homepage Admin backup ZIP archive as a protected manual snapshot."""
        if len(raw_bytes) > 10 * 1024 * 1024:
            raise ConfigError("备份压缩包体积超过 10 MB 限制。")
        try:
            archive = zipfile.ZipFile(BytesIO(raw_bytes), "r")
        except zipfile.BadZipFile as exc:
            raise ConfigError("上传的文件不是有效的 ZIP 压缩包。") from exc
        extracted: dict[str, str] = {}
        with archive:
            total_uncompressed = 0
            for info in archive.infolist():
                if info.is_dir():
                    continue
                basename = Path(info.filename).name
                if basename != info.filename or basename not in ALLOWED_FILES:
                    continue
                total_uncompressed += info.file_size
                if total_uncompressed > 10 * 1024 * 1024:
                    raise ConfigError("压缩包解压后超过 10 MB 限制。")
                content = archive.read(info).decode("utf-8")
                self.validate_text(basename, content)
                extracted[basename] = content
        if not extracted:
            raise ConfigError("ZIP 压缩包中未包含有效的 Homepage 配置文件（如 services.yaml、settings.yaml）。")
        with self.locked():
            backup_id = self._new_backup_id()
            target_dir = self.backup_dir / backup_id
            target_dir.mkdir(parents=True, exist_ok=True)
            for name, content in extracted.items():
                self._atomic_write(target_dir / name, content)
            self._write_backup_manifest(
                target_dir,
                kind="manual",
                actor=actor,
                action="import backup zip",
                files=sorted(extracted.keys()),
                note=note or "通过 ZIP 导入的快照",
                pinned=True,
            )
            self._audit(actor, f"import backup zip:{backup_id}", "backups", backup_id)
            return backup_id

    def restore_all(self, backup_id: str, actor: str) -> str | None:
        source_dir = self._backup_path(backup_id)
        with self.locked():
            if not source_dir.exists() or not source_dir.is_dir():
                raise ConfigError("备份不存在或已经删除。")
            payload: dict[str, str] = {}
            for path in source_dir.iterdir():
                if not path.is_file() or path.name not in ALLOWED_FILES:
                    continue
                text = path.read_text(encoding="utf-8")
                self.validate_text(path.name, text)
                payload[path.name] = text
            if not payload:
                raise ConfigError("该备份中没有可恢复的配置文件。")
            originals = {name: self.read_text(name) if self.path(name).exists() else None for name in payload}
            protection_id = self._new_backup_id()
            protection_dir = self.backup_dir / protection_id
            protection_dir.mkdir(parents=True, exist_ok=True)
            protected_files: list[str] = []
            for filename in payload:
                current = self.path(filename)
                if current.exists():
                    shutil.copy2(current, protection_dir / filename)
                    protected_files.append(filename)
            if protected_files:
                self._write_backup_manifest(
                    protection_dir,
                    kind="pre_restore",
                    actor=actor,
                    action=f"protect before restore-all:{backup_id}",
                    files=protected_files,
                    note=f"恢复 {backup_id} 前自动创建",
                    pinned=True,
                )
            else:
                shutil.rmtree(protection_dir, ignore_errors=True)
                protection_id = None
            written: list[str] = []
            try:
                for filename, text in payload.items():
                    self._atomic_write(self.path(filename), text)
                    written.append(filename)
            except Exception:
                for filename in reversed(written):
                    try:
                        if originals[filename] is None:
                            self.path(filename).unlink(missing_ok=True)
                        else:
                            self._atomic_write(self.path(filename), originals[filename])
                    except OSError:
                        pass
                raise
            for filename in written:
                self._audit(actor, f"restore-all:{backup_id}", filename, protection_id)
        return protection_id

    def delete_backup(self, backup_id: str, actor: str) -> None:
        target = self._backup_path(backup_id)
        with self.locked():
            if not target.exists() or not target.is_dir():
                raise ConfigError("备份不存在或已经删除。")
            manifest = self._read_backup_manifest(target)
            if bool(manifest.get("pinned", False)):
                raise ConfigError("该备份已保护，请先取消保护后再删除。")
            shutil.rmtree(target)
            self._audit(actor, f"delete backup:{backup_id}", "backups", None)

    def delete_all_backups(self, actor: str) -> int:
        with self.locked():
            directories = [p for p in self.backup_dir.iterdir() if p.is_dir()]
            deleted = 0
            for directory in directories:
                manifest = self._read_backup_manifest(directory)
                if bool(manifest.get("pinned", False)):
                    continue
                shutil.rmtree(directory, ignore_errors=True)
                deleted += 1
            if deleted:
                self._audit(actor, f"delete all unprotected backups:{deleted}", "backups", None)
            return deleted

    def _read_preferences(self) -> dict[str, Any]:
        if not self.preferences_path.exists():
            return {}
        try:
            payload = json.loads(self.preferences_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}
        return payload if isinstance(payload, dict) else {}

    def homepage_compatibility_preferences(self) -> dict[str, Any]:
        prefs = self._read_preferences()
        raw = prefs.get("homepage_compatibility")
        if not isinstance(raw, dict):
            return {"version_override": "", "target": "", "custom": False}
        return {
            "version_override": str(raw.get("version_override") or "").strip(),
            "target": str(raw.get("target") or "").strip(),
            "custom": bool(str(raw.get("version_override") or "").strip()),
        }

    def set_homepage_version_override(self, version: str, actor: str, target: str = "") -> dict[str, Any]:
        from .homepage_compat import normalize_version

        normalized = normalize_version(version)
        if version.strip() and not normalized:
            raise ConfigError("Homepage 版本格式无效，请填写例如 2.2.0。")
        target = target.strip()
        if len(target) > 256 or any(c in target for c in "\r\n"):
            raise ConfigError("检测目标格式无效。")
        with self.locked():
            prefs = self._read_preferences()
            if normalized or target:
                prefs["homepage_compatibility"] = {"version_override": normalized, "target": target}
            else:
                prefs.pop("homepage_compatibility", None)
            if prefs:
                self._atomic_write(self.preferences_path, json.dumps(prefs, ensure_ascii=False, indent=2) + "\n")
            elif self.preferences_path.exists():
                self.preferences_path.unlink()
            self._audit(actor, f"set homepage version override:{normalized or 'auto'}", "admin-settings.json", None)
        return self.homepage_compatibility_preferences()

    def homepage_compatibility_check(self) -> dict[str, Any]:
        try:
            result = json.loads((self.data_dir / "homepage-compatibility-check.json").read_text(encoding="utf-8"))
            return result if isinstance(result, dict) else {}
        except (OSError, ValueError):
            return {}

    def save_homepage_compatibility_check(self, result: dict[str, Any]) -> None:
        with self.locked():
            self._atomic_write(self.data_dir / "homepage-compatibility-check.json", json.dumps(result, ensure_ascii=False, indent=2) + "\n")

    def _widget_schema_sync_defaults(self) -> dict[str, Any]:
        mode = str(getattr(settings, "widget_schema_sync_mode", "interval") or "interval").strip().lower()
        if mode not in {"interval", "daily"}:
            mode = "interval"
        try:
            interval = int(getattr(settings, "widget_schema_sync_interval_hours", 24))
        except (TypeError, ValueError):
            interval = 24
        interval = max(1, min(interval, 720))
        sync_time = str(getattr(settings, "widget_schema_sync_time", "03:00") or "03:00").strip()
        if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", sync_time):
            sync_time = "03:00"
        timezone_name = str(getattr(settings, "widget_schema_timezone", "UTC") or "UTC").strip()
        try:
            ZoneInfo(timezone_name)
        except (ZoneInfoNotFoundError, ValueError):
            timezone_name = "UTC"
        return {
            "auto_sync": bool(getattr(settings, "widget_schema_auto_sync", True)),
            "mode": mode,
            "interval_hours": interval,
            "daily_time": sync_time,
            "timezone": timezone_name,
        }

    def widget_schema_sync_preferences(self) -> dict[str, Any]:
        defaults = self._widget_schema_sync_defaults()
        prefs = self._read_preferences()
        raw = prefs.get("widget_schema_sync")
        if not isinstance(raw, dict):
            return {**defaults, "custom": False}
        result = dict(defaults)
        if "auto_sync" in raw:
            result["auto_sync"] = bool(raw.get("auto_sync"))
        mode = str(raw.get("mode", result["mode"]) or result["mode"]).strip().lower()
        if mode in {"interval", "daily"}:
            result["mode"] = mode
        try:
            result["interval_hours"] = max(1, min(int(raw.get("interval_hours", result["interval_hours"])), 720))
        except (TypeError, ValueError):
            pass
        daily_time = str(raw.get("daily_time", result["daily_time"]) or result["daily_time"]).strip()
        if re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", daily_time):
            result["daily_time"] = daily_time
        timezone_name = str(raw.get("timezone", result["timezone"]) or result["timezone"]).strip()
        try:
            ZoneInfo(timezone_name)
            result["timezone"] = timezone_name
        except (ZoneInfoNotFoundError, ValueError):
            pass
        result["custom"] = True
        return result

    def set_widget_schema_sync_preferences(
        self,
        *,
        auto_sync: bool,
        mode: str,
        interval_hours: int,
        daily_time: str,
        timezone_name: str,
        actor: str,
    ) -> dict[str, Any]:
        mode = str(mode).strip().lower()
        if mode not in {"interval", "daily"}:
            raise ConfigError("自动同步方式必须是固定间隔或每天固定时间。")
        if interval_hours < 1 or interval_hours > 720:
            raise ConfigError("自动同步间隔必须在 1 到 720 小时之间。")
        daily_time = str(daily_time).strip()
        if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", daily_time):
            raise ConfigError("每天同步时间必须是 HH:MM 格式。")
        timezone_name = str(timezone_name).strip() or "UTC"
        try:
            ZoneInfo(timezone_name)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ConfigError("时区无效，请填写 IANA 时区，例如 Asia/Shanghai、Asia/Tokyo 或 UTC。") from exc
        payload = {
            "auto_sync": bool(auto_sync),
            "mode": mode,
            "interval_hours": int(interval_hours),
            "daily_time": daily_time,
            "timezone": timezone_name,
        }
        with self.locked():
            prefs = self._read_preferences()
            prefs["widget_schema_sync"] = payload
            self._atomic_write(self.preferences_path, json.dumps(prefs, ensure_ascii=False, indent=2) + "\n")
            self._audit(actor, f"set widget schema sync:{json.dumps(payload, ensure_ascii=False, sort_keys=True)}", "admin-settings.json", None)
        return {**payload, "custom": True}

    def reset_widget_schema_sync_preferences(self, actor: str) -> dict[str, Any]:
        with self.locked():
            prefs = self._read_preferences()
            prefs.pop("widget_schema_sync", None)
            if prefs:
                self._atomic_write(self.preferences_path, json.dumps(prefs, ensure_ascii=False, indent=2) + "\n")
            elif self.preferences_path.exists():
                self.preferences_path.unlink()
            self._audit(actor, "reset widget schema sync settings", "admin-settings.json", None)
        return self.widget_schema_sync_preferences()

    def _docker_yaml_remote_url(self, server_name: str) -> str:
        try:
            data = self.load("docker.yaml")
        except ConfigError:
            return ""
        cfg = data.get(server_name) if isinstance(data, dict) else None
        if not isinstance(cfg, dict) or not cfg.get("host"):
            return ""
        host = str(cfg.get("host") or "").strip()
        protocol = str(cfg.get("protocol") or ("https" if cfg.get("tls") else "http")).strip().lower()
        if protocol not in {"http", "https"}:
            protocol = "http"
        try:
            port = int(cfg.get("port", 443 if protocol == "https" else 2375))
        except (TypeError, ValueError):
            port = 443 if protocol == "https" else 2375
        display_host = f"[{host}]" if ":" in host and not host.startswith("[") else host
        return f"{protocol}://{display_host}:{port}"

    @staticmethod
    def _validate_docker_host_metadata(server_name: str, payload: dict[str, Any]) -> dict[str, str]:
        server_name = str(server_name or "").strip()
        if not server_name or len(server_name) > 120 or any(ch in server_name for ch in "\r\n"):
            raise ConfigError("Homepage Docker Server 名称不能为空。")
        display_name = str(payload.get("display_name", payload.get("name", "")) or "").strip()
        if len(display_name) > 80:
            raise ConfigError("Docker 主机显示名称不能超过 80 个字符。")
        public_host = str(payload.get("public_host", "") or "").strip()
        if len(public_host) > 255 or any(ch.isspace() for ch in public_host):
            raise ConfigError("Public Host 格式无效。")
        override = str(payload.get("discovery_override", "") or "").strip().rstrip("/")
        if override:
            parsed = urlparse(override)
            if parsed.scheme not in {"http", "https"} or not parsed.hostname:
                raise ConfigError("Admin Discovery Override 必须是 http:// 或 https:// 地址。")
            if parsed.username or parsed.password:
                raise ConfigError("Admin Discovery Override 不允许嵌入用户名或密码。")
            if parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
                raise ConfigError("Admin Discovery Override 必须指向 Docker API 根地址，不能包含路径、查询参数或锚点。")
            try:
                _ = parsed.port
            except ValueError as exc:
                raise ConfigError("Admin Discovery Override 端口无效。") from exc
        return {
            "display_name": display_name,
            "public_host": public_host,
            "discovery_override": override,
        }

    def docker_host_metadata(self) -> dict[str, dict[str, str]]:
        prefs = self._read_preferences()
        raw = prefs.get("docker_host_metadata")
        if not isinstance(raw, dict):
            return {}
        result: dict[str, dict[str, str]] = {}
        for raw_server, raw_meta in raw.items():
            if not isinstance(raw_meta, dict):
                continue
            server_name = str(raw_server or "").strip()
            if not server_name:
                continue
            try:
                meta = self._validate_docker_host_metadata(server_name, raw_meta)
            except ConfigError:
                continue
            cleaned = {key: value for key, value in meta.items() if value}
            if cleaned:
                result[server_name] = cleaned
        return result

    def migrate_legacy_docker_host_preferences(self, actor: str = "system") -> bool:
        """Migrate v0.4.0-v0.4.2 duplicated Docker host rows into metadata-only settings.

        docker.yaml remains the single source of truth for the Docker connection.
        A legacy URL is retained only when it differs from docker.yaml, in which case it
        becomes an explicit Admin discovery override.
        """
        quick_prefs = self._read_preferences()
        if not isinstance(quick_prefs.get("docker_discovery_hosts"), list):
            return False
        with self.locked():
            prefs = self._read_preferences()
            legacy = prefs.get("docker_discovery_hosts")
            if not isinstance(legacy, list):
                return False
            existing = prefs.get("docker_host_metadata")
            metadata = dict(existing) if isinstance(existing, dict) else {}
            changed = False
            for item in legacy:
                if not isinstance(item, dict):
                    continue
                server_name = str(item.get("homepage_server", "") or "").strip()
                if not server_name:
                    continue
                current = dict(metadata.get(server_name) or {})
                name = str(item.get("name", "") or "").strip()
                public_host = str(item.get("public_host", "") or "").strip()
                legacy_url = str(item.get("url", "") or "").strip().rstrip("/")
                yaml_url = self._docker_yaml_remote_url(server_name).rstrip("/")
                if name and name != server_name:
                    current["display_name"] = name
                if public_host:
                    current["public_host"] = public_host
                if legacy_url and legacy_url != yaml_url:
                    current["discovery_override"] = legacy_url
                elif current.get("discovery_override") == legacy_url:
                    current.pop("discovery_override", None)
                current = {k: v for k, v in current.items() if v}
                if current:
                    metadata[server_name] = current
                changed = True
            if not changed:
                return False
            prefs.pop("docker_discovery_hosts", None)
            if metadata:
                prefs["docker_host_metadata"] = metadata
            else:
                prefs.pop("docker_host_metadata", None)
            if prefs:
                self._atomic_write(self.preferences_path, json.dumps(prefs, ensure_ascii=False, indent=2) + "\n")
            elif self.preferences_path.exists():
                self.preferences_path.unlink()
            self._audit(actor, "migrate legacy docker host settings to metadata-only model", "admin-settings.json", None)
        return True

    def save_docker_host_metadata(self, server_name: str, payload: dict[str, Any], actor: str) -> dict[str, str]:
        metadata = self._validate_docker_host_metadata(server_name, payload)
        cleaned = {key: value for key, value in metadata.items() if value}
        with self.locked():
            prefs = self._read_preferences()
            raw = prefs.get("docker_host_metadata")
            rows = dict(raw) if isinstance(raw, dict) else {}
            if cleaned:
                rows[server_name] = cleaned
            else:
                rows.pop(server_name, None)
            if rows:
                prefs["docker_host_metadata"] = rows
            else:
                prefs.pop("docker_host_metadata", None)
            prefs.pop("docker_discovery_hosts", None)
            if prefs:
                self._atomic_write(self.preferences_path, json.dumps(prefs, ensure_ascii=False, indent=2) + "\n")
            elif self.preferences_path.exists():
                self.preferences_path.unlink()
            self._audit(actor, f"save docker host metadata:{server_name}", "admin-settings.json", None)
        return cleaned

    def delete_docker_host_metadata(self, server_name: str, actor: str) -> None:
        server_name = str(server_name or "").strip()
        with self.locked():
            prefs = self._read_preferences()
            raw = prefs.get("docker_host_metadata")
            rows = dict(raw) if isinstance(raw, dict) else {}
            rows.pop(server_name, None)
            if rows:
                prefs["docker_host_metadata"] = rows
            else:
                prefs.pop("docker_host_metadata", None)
            prefs.pop("docker_discovery_hosts", None)
            if prefs:
                self._atomic_write(self.preferences_path, json.dumps(prefs, ensure_ascii=False, indent=2) + "\n")
            elif self.preferences_path.exists():
                self.preferences_path.unlink()
            self._audit(actor, f"delete docker host metadata:{server_name}", "admin-settings.json", None)

    # Compatibility helpers for v0.4.0-v0.4.2 callers. They no longer persist
    # duplicate Docker connection data; they synthesize the legacy shape from
    # docker.yaml plus Admin-only metadata.
    def docker_discovery_hosts(self) -> list[dict[str, str]]:
        """Legacy compatibility view of Admin metadata rows only.

        v0.4.3 discovery itself no longer consumes this method; docker.yaml is
        authoritative. Older callers still receive the former row shape.
        """
        self.migrate_legacy_docker_host_preferences()
        metadata = self.docker_host_metadata()
        result: list[dict[str, str]] = []
        for server_name, meta in metadata.items():
            yaml_url = self._docker_yaml_remote_url(server_name)
            url = str(meta.get("discovery_override") or yaml_url)
            if not url:
                continue
            result.append({
                "id": server_name.casefold(),
                "name": str(meta.get("display_name") or server_name),
                "url": url,
                "homepage_server": server_name,
                "public_host": str(meta.get("public_host") or ""),
            })
        return result

    @staticmethod
    def _validate_docker_discovery_host_payload(payload: dict[str, Any]) -> dict[str, str]:
        host_id = str(payload.get("id", "")).strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{0,63}", host_id):
            raise ConfigError("Docker 主机 ID 只能包含小写字母、数字、点、下划线和连字符，长度 1-64。")
        name = str(payload.get("name", "")).strip()
        if not name or len(name) > 80:
            raise ConfigError("Docker 主机显示名称不能为空，且不能超过 80 个字符。")
        raw_url = str(payload.get("url", "")).strip().rstrip("/")
        parsed = urlparse(raw_url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ConfigError("Docker Discovery URL 必须是 http:// 或 https:// 地址。")
        if parsed.username or parsed.password:
            raise ConfigError("Docker Discovery URL 不允许嵌入用户名或密码。")
        if parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
            raise ConfigError("Docker Discovery URL 必须指向 Docker API 根地址，不能包含路径、查询参数或锚点。")
        try:
            _ = parsed.port
        except ValueError as exc:
            raise ConfigError("Docker Discovery URL 端口无效。") from exc
        homepage_server = str(payload.get("homepage_server", "")).strip()
        if not homepage_server or len(homepage_server) > 120 or any(ch in homepage_server for ch in "\r\n"):
            raise ConfigError("Homepage Docker Server 名称不能为空。")
        public_host = str(payload.get("public_host", "")).strip()
        if len(public_host) > 255 or any(ch.isspace() for ch in public_host):
            raise ConfigError("Public Host 格式无效。")
        return {
            "id": host_id,
            "name": name,
            "url": raw_url,
            "homepage_server": homepage_server,
            "public_host": public_host,
        }

    def save_docker_discovery_host(self, payload: dict[str, Any], actor: str, *, original_id: str = "") -> dict[str, str]:
        host = self._validate_docker_discovery_host_payload(payload)
        yaml_url = self._docker_yaml_remote_url(host["homepage_server"]).rstrip("/")
        override = host["url"] if host["url"].rstrip("/") != yaml_url else ""
        self.save_docker_host_metadata(host["homepage_server"], {
            "display_name": host["name"],
            "public_host": host["public_host"],
            "discovery_override": override,
        }, actor)
        return host

    def delete_docker_discovery_host(self, host_id: str, actor: str) -> None:
        host_id = str(host_id or "").strip().casefold()
        metadata = self.docker_host_metadata()
        server_name = next((name for name in metadata if name.casefold() == host_id), "")
        if not server_name:
            raise ConfigError("未找到要删除的 Docker 主机元数据。")
        self.delete_docker_host_metadata(server_name, actor)

    def backup_limit(self) -> int:
        default = max(1, min(int(settings.backup_limit), 500))
        value = self._read_preferences().get("backup_limit")
        try:
            parsed = int(value)
        except (TypeError, ValueError):
            return default
        return max(1, min(parsed, 500))

    def backup_limit_is_custom(self) -> bool:
        return "backup_limit" in self._read_preferences()

    def set_backup_limit(self, limit: int, actor: str) -> int:
        if limit < 1 or limit > 500:
            raise ConfigError("备份保留数量必须在 1 到 500 之间。")
        with self.locked():
            prefs = self._read_preferences()
            prefs["backup_limit"] = int(limit)
            self._atomic_write(
                self.preferences_path,
                json.dumps(prefs, ensure_ascii=False, indent=2) + "\n",
            )
            self._audit(actor, f"set backup limit:{limit}", "admin-settings.json", None)
            self._prune_backups()
        return limit

    def reset_backup_limit(self, actor: str) -> int:
        with self.locked():
            prefs = self._read_preferences()
            prefs.pop("backup_limit", None)
            if prefs:
                self._atomic_write(
                    self.preferences_path,
                    json.dumps(prefs, ensure_ascii=False, indent=2) + "\n",
                )
            elif self.preferences_path.exists():
                self.preferences_path.unlink()
            self._audit(actor, "reset backup limit", "admin-settings.json", None)
            self._prune_backups()
        return self.backup_limit()

    def _prune_backups(self) -> None:
        # Retention applies only to ordinary automatic backups. Manual snapshots,
        # restore protection points and explicitly pinned backups are preserved.
        limit = self.backup_limit()
        candidates: list[Path] = []
        for directory in self.backup_dir.iterdir():
            if not directory.is_dir():
                continue
            manifest = self._read_backup_manifest(directory)
            kind = str(manifest.get("kind") or "auto")
            if kind != "auto" or bool(manifest.get("pinned", False)):
                continue
            candidates.append(directory)
        candidates.sort(reverse=True)
        for old in candidates[limit:]:
            shutil.rmtree(old, ignore_errors=True)


store = HomepageStore()


def deep_plain(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(k): deep_plain(v) for k, v in value.items()}
    if isinstance(value, list):
        return [deep_plain(v) for v in value]
    return value
