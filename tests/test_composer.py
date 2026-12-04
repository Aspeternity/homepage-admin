import pytest

from app import composer
from app.store import ConfigError, HomepageStore


@pytest.fixture
def config(tmp_path, monkeypatch):
    store = HomepageStore(tmp_path / "config", tmp_path / "data")
    monkeypatch.setattr(composer, "store", store)
    store.path("services.yaml").write_text("- Media: []\n", encoding="utf-8")
    store.path("settings.yaml").write_text(
        "title: Home\nlayout:\n  - Media:\n      customKey: keep\n  - External: null\n", encoding="utf-8")
    return store


def rename_form(config):
    return {"action": "update", "kind": "services", "index": "0", "name": "Video",
            "columns": "3", "header": "on", "tab": "Library",
            "revision": config.revision(composer.STRUCTURE_FILES)}


def test_rename_preserves_list_layout_and_rejects_stale_form(config):
    form = rename_form(config)
    composer.edit_group(form, "test", lambda data: None)
    assert config.load("services.yaml") == [{"Video": []}]
    assert config.load("settings.yaml") == {
        "title": "Home", "layout": [{"Video": {"customKey": "keep", "columns": 3, "tab": "Library"}}, {"External": None}]}
    with pytest.raises(ConfigError, match="刷新"):
        composer.edit_group(form, "test", lambda data: None)


def test_second_file_failure_restores_content(config, monkeypatch):
    original = {name: config.read_text(name) for name in composer.STRUCTURE_FILES}
    write = config._atomic_write

    def fail_settings(path, content):
        if path.name == "settings.yaml":
            raise OSError("simulated write failure")
        write(path, content)

    monkeypatch.setattr(config, "_atomic_write", fail_settings)
    with pytest.raises(OSError):
        composer.edit_group(rename_form(config), "test", lambda data: None)
    assert original == {name: config.read_text(name) for name in composer.STRUCTURE_FILES}
