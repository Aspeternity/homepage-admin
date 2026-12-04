from __future__ import annotations

import copy
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from ruamel.yaml.comments import CommentedMap

from ..docker_client import (
    DockerDiscoveryClient,
    dedupe_ports,
    first_published_port,
    homepage_labels_to_values,
    infer_service_profile,
    public_host_from_url,
    recommend_group_index,
)
from ..proxmox_client import (
    ProxmoxConnection,
    ProxmoxDiscoveryClient,
    ProxmoxDiscoveryError,
    normalize_proxmox_url,
)
from ..settings import settings
from ..store import ConfigError, store
from .deps import api_actor, api_auth, api_csrf, first_pair, run_io, safe_config_file_path, same_origin_url

router = APIRouter(tags=["discovery"])
_proxmox_client = ProxmoxDiscoveryClient()


class DockerHostPayload(BaseModel):
    original_server: str = ""
    homepage_server: str = Field(..., min_length=1, max_length=120)
    display_name: str = ""
    url: str = ""
    socket: str = ""
    public_host: str = ""
    discovery_override: str = ""


class DockerHostTestPayload(BaseModel):
    server: str = ""
    url: str = ""
    discovery_override: str = ""


class DockerDeletePayload(BaseModel):
    clear_references: bool = False


class DockerUnbindPayload(BaseModel):
    group_index: int = Field(..., ge=0)
    item_index: int = Field(..., ge=0)


class ProxmoxNodePayload(BaseModel):
    original_name: str = ""
    name: str = Field(..., min_length=1, max_length=120)
    url: str = Field(..., min_length=1)
    token: str = Field(..., min_length=1)
    secret: str = ""


class ProxmoxNodeTestPayload(BaseModel):
    original_name: str = ""
    name: str = ""
    url: str = ""
    token: str = ""
    secret: str = ""


class ProxmoxDeletePayload(BaseModel):
    clear_references: bool = False


class ProxmoxBindPayload(BaseModel):
    group_index: int = Field(..., ge=0)
    item_index: int = Field(..., ge=0)
    node: str = Field(..., min_length=1)
    vmid: int = Field(..., ge=1)
    resource_type: str = "qemu"


def _iter_service_dicts(data: Any):
    """Yield (group_index, group_name, item_index, service_name, details_dict, is_nested) including nested subgroups."""
    if not isinstance(data, list):
        return
    for gi, g_entry in enumerate(data):
        if not isinstance(g_entry, dict) or not g_entry:
            continue
        gname, items = first_pair(g_entry)
        if not isinstance(items, list):
            continue
        for ii, entry in enumerate(items):
            if not isinstance(entry, dict) or not entry:
                continue
            sname, details = first_pair(entry)
            if isinstance(details, dict):
                yield gi, gname, ii, sname, details, False
            elif isinstance(details, list):
                for sub in details:
                    if isinstance(sub, dict) and sub:
                        sub_name, sub_det = first_pair(sub)
                        if isinstance(sub_det, dict):
                            yield gi, gname, ii, f"{sname} / {sub_name}", sub_det, True


def _docker_servers_map() -> dict[str, dict[str, Any]]:
    raw = store.load("docker.yaml")
    if not isinstance(raw, dict):
        return {}
    result: dict[str, dict[str, Any]] = {}
    for server_name, cfg in raw.items():
        if not isinstance(cfg, dict):
            continue
        socket_path = str(cfg.get("socket") or "").strip()
        host = str(cfg.get("host") or "").strip()
        port = cfg.get("port")
        protocol = str(cfg.get("protocol") or "http").strip() or "http"
        url = ""
        if host:
            if "://" in host:
                url = host.rstrip("/")
            else:
                url = f"{protocol}://{host}:{port}" if port else f"{protocol}://{host}"
        result[str(server_name)] = {
            "server": str(server_name),
            "mode": "socket" if socket_path and not host else "remote",
            "socket": socket_path,
            "host": host,
            "port": port,
            "protocol": protocol,
            "url": url,
            "raw": cfg,
        }
    return result


def _docker_client_for(url: str, server_cfg: dict[str, Any] | None = None) -> DockerDiscoveryClient | None:
    if not url:
        return None
    raw = server_cfg.get("raw") if isinstance(server_cfg, dict) and isinstance(server_cfg.get("raw"), dict) else {}
    headers = {str(k): str(v) for k, v in (raw.get("headers") or {}).items()} if isinstance(raw.get("headers"), dict) else {}
    verify: bool | str = True
    cert: tuple[str, str] | None = None
    tls = raw.get("tls") if isinstance(raw.get("tls"), dict) else {}
    if tls:
        ca = str(tls.get("caFile") or "").strip()
        cf = str(tls.get("certFile") or "").strip()
        kf = str(tls.get("keyFile") or "").strip()
        if ca:
            verify = safe_config_file_path(ca)
        if cf and kf:
            cert = (safe_config_file_path(cf), safe_config_file_path(kf))
    return DockerDiscoveryClient(url, headers=headers, verify=verify, cert=cert)


def _list_docker_hosts_state() -> dict[str, Any]:
    servers = _docker_servers_map()
    meta = store.docker_host_metadata()
    meta_ci = {k.casefold(): v for k, v in meta.items()}
    services = store.load("services.yaml")

    refs_by_server: dict[str, list[dict[str, Any]]] = {}
    for gi, gname, ii, sname, details, is_nested in _iter_service_dicts(services):
        srv = str(details.get("server") or "").strip()
        if srv:
            refs_by_server.setdefault(srv, []).append(
                {
                    "group": gname,
                    "group_index": gi,
                    "item_index": ii,
                    "service": sname,
                    "container": str(details.get("container") or ""),
                    "nested": is_nested,
                }
            )

    hosts: list[dict[str, Any]] = []
    for srv_name, info in servers.items():
        m = meta_ci.get(srv_name.casefold(), {})
        discovery_url = str(m.get("discovery_override") or "").strip() or info["url"]
        hosts.append(
            {
                "server": srv_name,
                "display_name": str(m.get("display_name") or srv_name),
                "mode": info["mode"],
                "url": info["url"],
                "socket": info["socket"],
                "public_host": str(m.get("public_host") or (public_host_from_url(info["url"]) if info["url"] else "")),
                "discovery_override": str(m.get("discovery_override") or ""),
                "effective_url": discovery_url,
                "discoverable": bool(discovery_url),
                "references": refs_by_server.get(srv_name, []),
            }
        )
    return {"ok": True, "hosts": hosts}


@router.get("/docker/hosts")
async def get_docker_hosts(_: None = Depends(api_auth)) -> dict[str, Any]:
    return await run_io(_list_docker_hosts_state)


@router.post("/docker/hosts")
async def save_docker_host(payload: DockerHostPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        srv_name = payload.homepage_server.strip()
        orig_name = payload.original_server.strip()
        docker_data = store.load("docker.yaml")
        if not isinstance(docker_data, dict):
            docker_data = CommentedMap()

        entry = copy.deepcopy(docker_data.get(orig_name)) if orig_name and isinstance(docker_data.get(orig_name), dict) else CommentedMap()
        if payload.socket.strip() and not payload.url.strip():
            entry.pop("host", None)
            entry.pop("port", None)
            entry.pop("protocol", None)
            entry["socket"] = payload.socket.strip()
        else:
            raw_url = payload.url.strip().rstrip("/")
            parsed = urlparse(raw_url)
            if parsed.scheme not in {"http", "https"} or not parsed.hostname:
                raise ConfigError("Docker Proxy URL 必须是有效的 http:// 或 https:// 地址。")
            entry.pop("socket", None)
            entry["host"] = parsed.hostname
            if parsed.port:
                entry["port"] = parsed.port
            else:
                entry.pop("port", None)
            if parsed.scheme == "https":
                entry["protocol"] = "https"
            else:
                entry.pop("protocol", None)

        if orig_name and orig_name != srv_name:
            if srv_name in docker_data:
                raise ConfigError(f"Docker 主机「{srv_name}」已存在。")
            docker_data.pop(orig_name, None)
            # Cascade rename in services.yaml (including nested subgroups)
            services = store.load("services.yaml")
            services_changed = False
            for _, _, _, _, details, _ in _iter_service_dicts(services):
                if str(details.get("server") or "").strip() == orig_name:
                    details["server"] = srv_name
                    services_changed = True
            if services_changed:
                store.write_data("services.yaml", services, user, f"cascade rename docker server {orig_name} -> {srv_name}")
            store.delete_docker_host_metadata(orig_name, user)

        docker_data[srv_name] = entry
        store.write_data("docker.yaml", docker_data, user, f"save docker host {srv_name}")
        store.save_docker_host_metadata(
            srv_name,
            {
                "display_name": payload.display_name.strip(),
                "public_host": payload.public_host.strip(),
                "discovery_override": payload.discovery_override.strip().rstrip("/"),
            },
            user,
        )
        return _list_docker_hosts_state()

    return await run_io(_op)


@router.delete("/docker/hosts/{server}")
async def delete_docker_host(
    server: str,
    payload: DockerDeletePayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        docker_data = store.load("docker.yaml")
        if not isinstance(docker_data, dict) or server not in docker_data:
            raise ConfigError("找不到指定的 Docker 主机。")
        docker_data.pop(server, None)
        store.write_data("docker.yaml", docker_data, user, f"delete docker host {server}")
        store.delete_docker_host_metadata(server, user)
        if payload.clear_references:
            services = store.load("services.yaml")
            changed = False
            for _, _, _, _, details, _ in _iter_service_dicts(services):
                if str(details.get("server") or "").strip() == server:
                    details.pop("server", None)
                    details.pop("container", None)
                    changed = True
            if changed:
                store.write_data("services.yaml", services, user, f"clear docker references for {server}")
        return _list_docker_hosts_state()

    return await run_io(_op)


@router.post("/docker/hosts/test")
async def test_docker_host(payload: DockerHostTestPayload, _: None = Depends(api_csrf)) -> dict[str, Any]:
    def _op() -> dict[str, Any]:
        servers = _docker_servers_map()
        meta = store.docker_host_metadata()
        existing = servers.get(payload.server.strip()) if payload.server.strip() else None
        test_url = (payload.discovery_override or payload.url).strip().rstrip("/")
        if not test_url and existing:
            m = meta.get(existing["server"], {})
            test_url = str(m.get("discovery_override") or existing["url"]).strip().rstrip("/")
        parsed = urlparse(test_url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ConfigError("请填写有效的 http:// 或 https:// Docker Proxy 地址。")
        # Only attach stored headers/mTLS certs if testing the exact same stored origin!
        if existing and same_origin_url(existing["url"], test_url):
            client = _docker_client_for(test_url, existing)
        else:
            client = DockerDiscoveryClient(test_url)
        if not client or not client.ping():
            raise ConfigError("Docker API /_ping 不可达。")
        containers = client.list_containers()
        running = sum(1 for c in containers if str(c.get("state")) == "running")
        return {
            "ok": True,
            "message": f"连接成功：发现 {len(containers)} 个容器，{running} 个运行中。",
            "total": len(containers),
            "running": running,
        }

    return await run_io(_op)


@router.post("/docker/setup-default")
async def setup_default_docker(request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        docker_data = store.load("docker.yaml")
        if not isinstance(docker_data, dict):
            docker_data = CommentedMap()
        if "local-docker" not in docker_data:
            docker_data["local-docker"] = CommentedMap(
                {"host": settings.homepage_docker_proxy_host, "port": settings.homepage_docker_proxy_port}
            )
            store.write_data("docker.yaml", docker_data, user, "setup default local-docker")
        return _list_docker_hosts_state()

    return await run_io(_op)


@router.get("/docker/containers")
async def discover_docker_containers(
    server: str = "all",
    show_internal: bool = False,
    _: None = Depends(api_auth),
) -> dict[str, Any]:
    def _op() -> dict[str, Any]:
        hosts_state = _list_docker_hosts_state()["hosts"]
        servers_map = _docker_servers_map()
        services = store.load("services.yaml")
        group_names = [first_pair(g)[0] for g in (services if isinstance(services, list) else []) if isinstance(g, dict) and g]

        bindings: dict[tuple[str, str], list[dict[str, Any]]] = {}
        for gi, gname, ii, sname, details, is_nested in _iter_service_dicts(services):
            srv = str(details.get("server") or "").strip()
            ctn = str(details.get("container") or "").strip()
            if srv and ctn:
                bindings.setdefault((srv, ctn), []).append(
                    {"group": gname, "group_index": gi, "item_index": ii, "service": sname, "nested": is_nested}
                )

        targets = [h for h in hosts_state if h["discoverable"] and (server == "all" or h["server"] == server)]
        containers_out: list[dict[str, Any]] = []
        errors: list[dict[str, str]] = []
        hidden_internal = 0

        def _fetch(host_item: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]] | None, str]:
            try:
                client = _docker_client_for(host_item["effective_url"], servers_map.get(host_item["server"]))
                if not client:
                    return host_item, [], ""
                return host_item, client.list_containers(), ""
            except Exception as exc:
                return host_item, None, str(exc)

        if targets:
            with ThreadPoolExecutor(max_workers=min(6, len(targets))) as pool:
                futures = [pool.submit(_fetch, h) for h in targets]
                for fut in as_completed(futures):
                    host_item, raw_list, err = fut.result()
                    if err:
                        errors.append({"server": host_item["server"], "name": host_item["display_name"], "error": err})
                        continue
                    for c in raw_list or []:
                        img_lower = str(c.get("image") or "").lower()
                        name_lower = str(c.get("name") or "").lower()
                        is_proxy = "socket-proxy" in img_lower or "docker-proxy" in name_lower
                        if is_proxy and not show_internal:
                            hidden_internal += 1
                            continue
                        profile = infer_service_profile(c)
                        label_vals = homepage_labels_to_values(c)
                        ports = dedupe_ports(c.get("ports") or [])
                        pub_port = first_published_port(c)
                        pub_host = host_item["public_host"] or "localhost"
                        suggested_href = str(label_vals.get("href") or (f"http://{pub_host}:{pub_port}" if pub_port else ""))
                        rec_group = recommend_group_index(group_names, profile)
                        matches = bindings.get((host_item["server"], str(c.get("name") or "")), [])
                        containers_out.append(
                            {
                                "id": c["id"],
                                "name": c["name"],
                                "image": c["image"],
                                "state": c["state"],
                                "status": c["status"],
                                "ports": ports,
                                "server": host_item["server"],
                                "host_name": host_item["display_name"],
                                "is_internal": is_proxy,
                                "homepage_labeled": bool(label_vals),
                                "configured": bool(matches),
                                "configured_matches": matches,
                                "suggestion": {
                                    "name": str(label_vals.get("name") or c["name"]),
                                    "href": suggested_href,
                                    "icon": str(label_vals.get("icon") or profile.get("icon") or ""),
                                    "description": str(label_vals.get("description") or profile.get("description") or ""),
                                    "widget": str(profile.get("widget") or ""),
                                    "kind": str(profile.get("kind") or "Docker 服务"),
                                    "group_index": rec_group if rec_group is not None else 0,
                                },
                            }
                        )

        containers_out.sort(key=lambda x: (x["state"] != "running", x["configured"], x["name"].casefold()))
        return {
            "ok": True,
            "hosts": hosts_state,
            "containers": containers_out,
            "errors": errors,
            "hidden_internal_count": hidden_internal,
            "service_groups": group_names,
        }

    return await run_io(_op)


@router.post("/docker/unbind")
async def unbind_docker(payload: DockerUnbindPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        services = store.load("services.yaml")
        if payload.group_index >= len(services):
            raise ConfigError("服务分组不存在。")
        _, items = first_pair(services[payload.group_index])
        if not isinstance(items, list) or payload.item_index >= len(items):
            raise ConfigError("服务条目不存在。")
        sname, details = first_pair(items[payload.item_index])
        if not isinstance(details, dict):
            raise ConfigError("该条目不支持直接解绑。")
        details.pop("server", None)
        details.pop("container", None)
        store.write_data("services.yaml", services, user, f"unbind docker from {sname}")
        return {"ok": True}

    return await run_io(_op)


def _list_proxmox_nodes_state() -> dict[str, Any]:
    raw = store.load("proxmox.yaml")
    if not isinstance(raw, dict):
        raw = {}
    services = store.load("services.yaml")
    refs_by_node: dict[str, list[dict[str, Any]]] = {}
    for gi, gname, ii, sname, details, is_nested in _iter_service_dicts(services):
        node = str(details.get("proxmoxNode") or "").strip()
        if node:
            refs_by_node.setdefault(node, []).append(
                {
                    "group": gname,
                    "group_index": gi,
                    "item_index": ii,
                    "service": sname,
                    "vmid": str(details.get("proxmoxVMID") or ""),
                    "type": str(details.get("proxmoxType") or "qemu"),
                    "nested": is_nested,
                }
            )
    nodes = []
    for name, cfg in raw.items():
        if not isinstance(cfg, dict):
            continue
        nodes.append(
            {
                "name": str(name),
                "url": str(cfg.get("url") or ""),
                "token": str(cfg.get("token") or ""),
                "secret_saved": bool(cfg.get("secret")),
                "references": refs_by_node.get(str(name), []),
            }
        )
    return {"ok": True, "nodes": nodes}


@router.get("/proxmox/nodes")
async def get_proxmox_nodes(_: None = Depends(api_auth)) -> dict[str, Any]:
    return await run_io(_list_proxmox_nodes_state)


@router.post("/proxmox/nodes")
async def save_proxmox_node(payload: ProxmoxNodePayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        name = payload.name.strip()
        orig = payload.original_name.strip()
        url = normalize_proxmox_url(payload.url)
        parsed = urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ConfigError("Proxmox URL 必须是有效的 http:// 或 https:// 地址。")
        data = store.load("proxmox.yaml")
        if not isinstance(data, dict):
            data = CommentedMap()
        old_cfg = data.get(orig) if orig and isinstance(data.get(orig), dict) else {}
        secret = payload.secret.strip() or str(old_cfg.get("secret") or "")
        if not secret:
            raise ConfigError("请填写 Proxmox API Token Secret。")

        if orig and orig != name:
            if name in data:
                raise ConfigError(f"Proxmox 节点「{name}」已存在。")
            data.pop(orig, None)
            services = store.load("services.yaml")
            changed = False
            for _, _, _, _, details, _ in _iter_service_dicts(services):
                if str(details.get("proxmoxNode") or "").strip() == orig:
                    details["proxmoxNode"] = name
                    changed = True
            if changed:
                store.write_data("services.yaml", services, user, f"cascade rename proxmox node {orig} -> {name}")

        data[name] = CommentedMap({"url": url, "token": payload.token.strip(), "secret": secret})
        store.write_data("proxmox.yaml", data, user, f"save proxmox node {name}")
        return _list_proxmox_nodes_state()

    return await run_io(_op)


@router.delete("/proxmox/nodes/{name}")
async def delete_proxmox_node(
    name: str,
    payload: ProxmoxDeletePayload,
    request: Request,
    _: None = Depends(api_csrf),
) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        data = store.load("proxmox.yaml")
        if not isinstance(data, dict) or name not in data:
            raise ConfigError("找不到指定的 Proxmox 节点。")
        data.pop(name, None)
        store.write_data("proxmox.yaml", data, user, f"delete proxmox node {name}")
        if payload.clear_references:
            services = store.load("services.yaml")
            changed = False
            for _, _, _, _, details, _ in _iter_service_dicts(services):
                if str(details.get("proxmoxNode") or "").strip() == name:
                    details.pop("proxmoxNode", None)
                    details.pop("proxmoxVMID", None)
                    details.pop("proxmoxType", None)
                    changed = True
            if changed:
                store.write_data("services.yaml", services, user, f"clear proxmox references for {name}")
        return _list_proxmox_nodes_state()

    return await run_io(_op)


@router.post("/proxmox/nodes/test")
async def test_proxmox_node(payload: ProxmoxNodeTestPayload, _: None = Depends(api_csrf)) -> dict[str, Any]:
    raw_data = await run_io(store.load, "proxmox.yaml")
    existing = raw_data.get(payload.original_name.strip()) if payload.original_name.strip() and isinstance(raw_data, dict) else None
    name = payload.name.strip() or payload.original_name.strip() or "pve"
    url = normalize_proxmox_url(payload.url or (existing.get("url") if isinstance(existing, dict) else ""))
    token = payload.token.strip() or (str(existing.get("token") or "") if isinstance(existing, dict) else "")
    secret = payload.secret.strip()
    if not secret and isinstance(existing, dict) and existing.get("secret"):
        if same_origin_url(str(existing.get("url") or ""), url):
            secret = str(existing.get("secret"))
        else:
            raise ConfigError("Proxmox 地址已变更；出于安全考虑不会自动向新地址发送已保存的 Secret，请重新填写。")
    if not url or not token or not secret:
        raise ConfigError("请填写完整的 Proxmox URL、Token ID 和 Secret。")
    conn = ProxmoxConnection(name=name, url=url, token=token, secret=secret)
    try:
        nodes = await _proxmox_client.list_nodes(conn)
        resources = await _proxmox_client.discover(conn)
    except ProxmoxDiscoveryError as exc:
        raise ConfigError(str(exc)) from exc
    node_names = [n["name"] for n in nodes]
    return {
        "ok": True,
        "message": f"连接成功：发现 {len(nodes)} 个 PVE 节点、{len(resources)} 个 VM/LXC。",
        "nodes": node_names,
        "resources": len(resources),
        "name_matches": name in node_names,
    }


@router.get("/proxmox/resources")
async def discover_proxmox_resources(node: str = "all", _: None = Depends(api_auth)) -> dict[str, Any]:
    raw_proxmox = await run_io(store.load, "proxmox.yaml")
    services = await run_io(store.load, "services.yaml")
    nodes_state = (await run_io(_list_proxmox_nodes_state))["nodes"]

    bindings: dict[tuple[str, str], list[dict[str, Any]]] = {}
    service_choices: list[dict[str, Any]] = []
    for gi, gname, ii, sname, details, is_nested in _iter_service_dicts(services):
        if not is_nested:
            service_choices.append(
                {
                    "group": gname,
                    "group_index": gi,
                    "item_index": ii,
                    "service": sname,
                    "has_docker": bool(details.get("server") and details.get("container")),
                }
            )
        pnode = str(details.get("proxmoxNode") or "").strip()
        pvmid = str(details.get("proxmoxVMID") or "").strip()
        if pnode and pvmid:
            bindings.setdefault((pnode, pvmid), []).append(
                {"group": gname, "group_index": gi, "item_index": ii, "service": sname, "nested": is_nested}
            )

    resources_out: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    if isinstance(raw_proxmox, dict):
        for conn_name, cfg in raw_proxmox.items():
            if not isinstance(cfg, dict):
                continue
            if node != "all" and conn_name != node:
                continue
            conn = ProxmoxConnection(
                name=str(conn_name),
                url=normalize_proxmox_url(str(cfg.get("url") or "")),
                token=str(cfg.get("token") or ""),
                secret=str(cfg.get("secret") or ""),
            )
            try:
                found = await _proxmox_client.discover(conn)
                for r in found:
                    r_node = str(r.get("node") or conn_name)
                    matches = bindings.get((r_node, str(r["vmid"])), []) or bindings.get((str(conn_name), str(r["vmid"])), [])
                    resources_out.append({**r, "connection": str(conn_name), "configured": bool(matches), "configured_matches": matches})
            except ProxmoxDiscoveryError as exc:
                errors.append({"node": str(conn_name), "error": str(exc)})

    return {
        "ok": True,
        "nodes": nodes_state,
        "resources": resources_out,
        "errors": errors,
        "service_choices": service_choices,
    }


@router.post("/proxmox/bind")
async def bind_proxmox(payload: ProxmoxBindPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        services = store.load("services.yaml")
        if payload.group_index >= len(services):
            raise ConfigError("服务分组不存在。")
        _, items = first_pair(services[payload.group_index])
        if not isinstance(items, list) or payload.item_index >= len(items):
            raise ConfigError("服务条目不存在。")
        sname, details = first_pair(items[payload.item_index])
        if not isinstance(details, dict):
            raise ConfigError("该条目不支持绑定。")
        details["proxmoxNode"] = payload.node.strip()
        details["proxmoxVMID"] = payload.vmid
        details["proxmoxType"] = payload.resource_type if payload.resource_type in {"qemu", "lxc"} else "qemu"
        store.write_data("services.yaml", services, user, f"bind proxmox {payload.node}/{payload.vmid} to {sname}")
        return {"ok": True}

    return await run_io(_op)


@router.post("/proxmox/unbind")
async def unbind_proxmox(payload: DockerUnbindPayload, request: Request, _: None = Depends(api_csrf)) -> dict[str, Any]:
    user = api_actor(request)

    def _op() -> dict[str, Any]:
        services = store.load("services.yaml")
        if payload.group_index >= len(services):
            raise ConfigError("服务分组不存在。")
        _, items = first_pair(services[payload.group_index])
        if not isinstance(items, list) or payload.item_index >= len(items):
            raise ConfigError("服务条目不存在。")
        sname, details = first_pair(items[payload.item_index])
        if not isinstance(details, dict):
            raise ConfigError("该条目不支持解绑。")
        details.pop("proxmoxNode", None)
        details.pop("proxmoxVMID", None)
        details.pop("proxmoxType", None)
        store.write_data("services.yaml", services, user, f"unbind proxmox from {sname}")
        return {"ok": True}

    return await run_io(_op)
