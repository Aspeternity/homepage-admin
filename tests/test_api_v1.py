from __future__ import annotations

import io
import zipfile

from fastapi.testclient import TestClient

from app.main import app
from app.secrets import is_secret_key, mask_secrets
from app.store import store


def _api_login(client: TestClient) -> str:
    me = client.get("/api/v1/auth/me").json()
    csrf = me["csrf"]
    res = client.post(
        "/api/v1/auth/login",
        headers={"x-csrf-token": csrf},
        json={"username": "admin", "password": "test-password"},
    )
    assert res.status_code == 200, res.text
    return res.json()["csrf"]


def test_api_v1_unauthenticated_returns_401_json() -> None:
    client = TestClient(app)
    res = client.get("/api/v1/studio")
    assert res.status_code == 401
    assert "detail" in res.json()


def test_phase0_secrets_camelcase_and_non_empty_hmac() -> None:
    assert is_secret_key("gameToken") is True
    assert is_secret_key("appToken") is True
    assert is_secret_key("privateKey") is True
    assert is_secret_key("dbPassword") is True
    assert is_secret_key("title") is False
    masked = mask_secrets({"gameToken": "super-secret-123", "title": "My App"})
    assert masked["gameToken"].startswith("__HOMEPAGE_ADMIN_SECRET_")
    assert masked["title"] == "My App"


def test_api_v1_studio_full_lifecycle_and_undo() -> None:
    client = TestClient(app)
    csrf = _api_login(client)
    headers = {"x-csrf-token": csrf}

    studio = client.get("/api/v1/studio").json()
    assert studio["ok"] is True
    rev = studio["revision"]

    # Create group (should NOT force style=row when omitted)
    created = client.post(
        "/api/v1/studio/groups",
        headers=headers,
        json={"revision": rev, "kind": "services", "name": "Studio Test Group", "layout": {"tab": "Lab"}},
    )
    assert created.status_code == 200, created.text
    data = created.json()
    grp = next(g for g in data["groups"] if g["name"] == "Studio Test Group")
    assert grp["layout"]["tab"] == "Lab"
    assert grp["layout"]["style"] == ""
    rev = data["revision"]

    # Create service with dry_run first
    dry = client.post(
        "/api/v1/studio/services",
        headers=headers,
        json={
            "revision": rev,
            "group_index": grp["index"],
            "name": "Jellyfin Studio",
            "href": "https://jellyfin.local",
            "icon": "sh-jellyfin",
            "description": "Media",
            "widgets": [{"type": "jellyfin", "fields": {"url": "https://jellyfin.local", "key": "secret-key-abc"}}],
            "dry_run": True,
        },
    )
    assert dry.status_code == 200
    assert dry.json()["changed"] is True
    assert "secret-key-abc" not in dry.json()["diff"]

    # Commit service
    svc_res = client.post(
        "/api/v1/studio/services",
        headers=headers,
        json={
            "revision": rev,
            "group_index": grp["index"],
            "name": "Jellyfin Studio",
            "href": "https://jellyfin.local",
            "icon": "sh-jellyfin",
            "description": "Media",
            "widgets": [{"type": "jellyfin", "fields": {"url": "https://jellyfin.local", "key": "secret-key-abc"}}],
        },
    )
    assert svc_res.status_code == 200, svc_res.text
    svc_data = svc_res.json()
    grp_after = next(g for g in svc_data["groups"] if g["name"] == "Studio Test Group")
    assert len(grp_after["items"]) == 1
    assert grp_after["items"][0]["widgets"][0]["secret_saved"]["key"] is True
    assert grp_after["items"][0]["widgets"][0]["fields"]["key"] == ""
    rev = svc_data["revision"]

    # Same-origin SSRF secret guard: changing URL must refuse reusing stored secret
    ssrf = client.post(
        "/api/v1/widgets/test",
        headers=headers,
        json={
            "type": "jellyfin",
            "config": {"url": "https://evil-attacker.example.com"},
            "group_index": grp_after["index"],
            "item_index": 0,
            "original_index": 0,
        },
    )
    assert ssrf.status_code == 400
    assert "目标地址已变更" in ssrf.json()["error"]

    # Clear optional secret on update
    upd = client.put(
        f"/api/v1/studio/services/{grp_after['index']}/0",
        headers=headers,
        json={
            "revision": rev,
            "group_index": grp_after["index"],
            "name": "Jellyfin Studio",
            "href": "https://jellyfin.local",
            "icon": "sh-jellyfin",
            "widgets": [
                {
                    "type": "jellyfin",
                    "original_index": 0,
                    "fields": {"url": "https://jellyfin.local"},
                    "clear_secrets": ["key"],
                }
            ],
        },
    )
    assert upd.status_code == 200, upd.text
    grp_cleared = next(g for g in upd.json()["groups"] if g["name"] == "Studio Test Group")
    assert grp_cleared["items"][0]["widgets"][0]["secret_saved"]["key"] is False
    rev = upd.json()["revision"]

    # Delete group & undo via backup restore
    deleted = client.request(
        "DELETE",
        f"/api/v1/studio/groups/services/{grp_cleared['index']}",
        headers=headers,
        json={"revision": rev},
    )
    assert deleted.status_code == 200, deleted.text
    backup_id = deleted.json()["backup_id"]
    assert backup_id
    assert not any(g["name"] == "Studio Test Group" for g in deleted.json()["groups"])

    # Undo via backup restore!
    restored = client.post(f"/api/v1/backups/{backup_id}/restore", headers=headers, json={})
    assert restored.status_code == 200, restored.text
    studio_restored = client.get("/api/v1/studio").json()
    assert any(g["name"] == "Studio Test Group" for g in studio_restored["groups"])

    # Clean up test group
    grp_clean = next(g for g in studio_restored["groups"] if g["name"] == "Studio Test Group")
    client.request(
        "DELETE",
        f"/api/v1/studio/groups/services/{grp_clean['index']}",
        headers=headers,
        json={"revision": studio_restored["revision"]},
    )


def test_api_v1_settings_providers_kubernetes_yaml_and_backup_zip_import() -> None:
    client = TestClient(app)
    csrf = _api_login(client)
    headers = {"x-csrf-token": csrf}

    # Settings + Providers + Kubernetes
    st = client.get("/api/v1/settings").json()
    assert st["ok"] is True
    assert "options" in st

    kres = client.put(
        "/api/v1/settings/kubernetes",
        headers=headers,
        json={"revision": st["kubernetes_revision"], "mode": "cluster", "ingress": True, "traefik": False, "gateway": False},
    )
    assert kres.status_code == 200, kres.text
    assert kres.json()["kubernetes"]["mode"] == "cluster"
    # Reset kubernetes
    client.put(
        "/api/v1/settings/kubernetes",
        headers=headers,
        json={"revision": kres.json()["kubernetes_revision"], "mode": "disabled"},
    )

    # YAML editor preserves key order changes in masked mode
    yaml_get = client.get("/api/v1/yaml/settings.yaml").json()
    assert yaml_get["ok"] is True
    assert yaml_get["masked"] is True

    # Backup ZIP import
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("bookmarks.yaml", "---\n- Imported:\n    - Example:\n        - href: https://example.com\n")
        zf.writestr("../evil.txt", "should-be-ignored")
    buf.seek(0)
    imp = client.post(
        "/api/v1/backups/import",
        headers=headers,
        files={"file": ("backup.zip", buf.getvalue(), "application/zip")},
        data={"note": "pytest zip import"},
    )
    assert imp.status_code == 200, imp.text
    imp_id = imp.json()["backup_id"]
    assert any(b["id"] == imp_id for b in imp.json()["backups"])
    assert imp.json()["stats"]["size_bytes"] > 0
    bdiff = client.get(f"/api/v1/backups/{imp_id}/diff/bookmarks.yaml")
    assert bdiff.status_code == 200, bdiff.text
    assert bdiff.json()["ok"] is True

    # Audit log readable
    audit = client.get("/api/v1/audit").json()
    assert audit["ok"] is True
    assert len(audit["entries"]) > 0


def test_spa_served_when_legacy_ui_disabled(monkeypatch) -> None:
    monkeypatch.setenv("HOMEPAGE_ADMIN_LEGACY_UI", "0")
    client = TestClient(app)
    res = client.get("/compose")
    assert res.status_code == 200
    assert '<div id="root"></div>' in res.text
    assert "Content-Security-Policy" in res.headers

