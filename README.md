<p align="center">
  <img src="docs/assets/homepage-admin.png" width="160" alt="Homepage Admin Logo">
</p>

<h1 align="center">Homepage Admin</h1>

<p align="center">
  一个面向 <a href="https://gethomepage.dev/">Homepage</a> 的可视化配置后台。<br>
  直接管理官方 YAML 配置，不修改 Homepage 本体，不引入额外配置数据库。
</p>

<p align="center">
  <a href="https://github.com/Aspeternity/homepage-admin/actions/workflows/docker-publish.yml"><img src="https://github.com/Aspeternity/homepage-admin/actions/workflows/docker-publish.yml/badge.svg?branch=main" alt="Build"></a>
  <a href="https://github.com/Aspeternity/homepage-admin/releases"><img src="https://img.shields.io/github/v/release/Aspeternity/homepage-admin?display_name=tag&sort=semver" alt="Release"></a>
  <a href="https://github.com/Aspeternity/homepage-admin/pkgs/container/homepage-admin"><img src="https://img.shields.io/badge/GHCR-homepage--admin-2496ED?logo=docker&logoColor=white" alt="GHCR"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Aspeternity/homepage-admin" alt="License"></a>
</p>

> [!NOTE]
> Homepage Admin 是社区项目，不是 Homepage 官方项目，与 `gethomepage/homepage` 没有隶属关系。

## 项目简介

Homepage Admin 与 Homepage **共享同一个配置目录**，直接读取和写入 Homepage 官方 YAML。Homepage 配置始终是唯一事实来源，因此可以随时在可视化后台和手工 YAML 编辑之间切换。

它适合已经使用 Homepage、但希望更方便地管理服务、Widget、书签、页面设置、Docker / Proxmox 发现和备份恢复的用户。

## 主要功能

| 模块 | 能力 |
| --- | --- |
| 服务管理 | 可视化管理 `services.yaml`，分组、排序、多 Widget、连接测试、保存前 Diff |
| Widget 中心 | 同步 Homepage 官方 Service Widget Schema，动态生成表单并显示 Schema Diff |
| 书签管理 | 可视化管理 `bookmarks.yaml`，支持分组与拖拽排序 |
| 页面设置 | 管理 `settings.yaml` 的主题、背景、Quick Launch、布局等 |
| 顶部组件 | 管理 `widgets.yaml`，提供 Information Widget 专属表单 |
| Docker 发现 | 多 Docker 主机、容器发现、导入向导、`server + container` 绑定 |
| Proxmox 发现 | 多节点聚合、QEMU/LXC 发现、已有服务关联、节点管理 |
| Homepage 兼容性 | Homepage 2.x 版本检测、v2.1.1 警告、Auth / OIDC / MCP Compose 生成器 |
| 高级编辑 | 直接编辑 YAML / CSS / JS，并在保存前校验与预览 Diff |
| 备份中心 | 自动备份、完整快照、保护、ZIP 导出、单文件/整组恢复 |
| 安全 | Session、CSRF、登录限流、Secret 掩码、原子写入、文件锁、审计日志 |

## 工作方式

```text
Homepage Admin
      │
      ├── /config ──────> Homepage 配置目录
      │                   ├── services.yaml
      │                   ├── bookmarks.yaml
      │                   ├── settings.yaml
      │                   ├── widgets.yaml
      │                   ├── docker.yaml
      │                   ├── proxmox.yaml
      │                   └── ...
      │
      ├── /data ────────> Admin 数据
      │                   ├── auth.json（管理员账号 / Session Secret）
      │                   ├── 备份
      │                   ├── 审计日志
      │                   └── 管理偏好
      │
      └── 可选网络 API ─> Docker / Proxmox 发现
```

**Homepage Admin 的核心依赖只有 Homepage 配置目录。** 运行 Admin 不要求 Docker Socket、不要求 Docker Socket Proxy，也不要求与 Homepage 或 Proxy 创建共享 Docker Network。

---

# 快速部署

## Docker Compose（推荐）

Homepage Admin 的标准部署只需要 **一个容器、一个 Homepage 配置目录和一个宿主机数据目录**。

> [!IMPORTANT]
> v0.5.3 起，首次部署**不需要**在 Compose 中填写用户名、密码或 `SESSION_SECRET`。第一次打开网页时会进入初始化页面，由你创建管理员账号。v0.5.4 进一步优化了首次引导页面并默认使用宿主机目录持久化 `/data`；v0.5.5 新增 Homepage 2.x 兼容中心；v0.5.6 完成 v2.8.0 专项适配并重构兼容性页面；v0.5.7 升级至 Homepage v2.9.1 兼容基线并重构可视化分组布局。

### 1. 创建 `compose.yml`

把 `/path/to/homepage/config` 改成 Homepage 实际的配置目录：

```yaml
services:
  homepage-admin:
    image: ghcr.io/aspeternity/homepage-admin:latest
    container_name: homepage-admin
    restart: unless-stopped
    network_mode: bridge
    ports:
      - "3001:3001"
    volumes:
      - /path/to/homepage/config:/config
      - ./data:/data
```

这就是完整的标准部署。默认不需要 `.env`，也不需要配置：

```text
ADMIN_USERNAME
ADMIN_PASSWORD
ADMIN_PASSWORD_HASH
SESSION_SECRET
PUID / PGID
共享 Docker Network
Docker Socket
Docker Socket Proxy
```

镜像本身以非 root 用户运行。`./data:/data` 会把管理员账号、Session Secret、备份、审计日志与 Admin 偏好直接保存在 Compose 文件旁边的宿主机 `data` 目录中，迁移和备份都更直观。

> [!NOTE]
> `/config` 和 `/data` 都需要允许容器内 UID/GID `1000:1000` 读写。若宿主机目录权限不兼容，请先调整目录所有者或权限。

### 2. 启动

```bash
docker compose pull
docker compose up -d
```

检查：

```bash
docker ps --filter name=homepage-admin
curl -s http://127.0.0.1:3001/healthz ; echo
```

正常返回类似：

```json
{"status":"ok","version":"0.5.7"}
```

### 3. 第一次打开网页创建账号

浏览器访问：

```text
http://<服务器地址>:3001
```

第一次运行时不会出现登录框，而是进入：

```text
第一次运行
创建管理员账号

管理员用户名
管理员密码
确认密码
```

创建成功后会自动登录。之后再次访问才显示普通登录页面。

账号信息保存在：

```text
/data/auth.json
```

其中密码只保存 bcrypt 哈希，不保存明文；Session Secret 也自动生成并持久化，因此重建/升级容器不会要求重新创建账号。

> [!WARNING]
> 首次初始化完成以前，只应在可信局域网中开放 3001 端口。不要先把一个尚未创建管理员账号的实例暴露到公网。

## Portainer Stack

Portainer 中也只需要粘贴同一份 Compose，并把：

```text
/path/to/homepage/config
```

替换为 Homepage 的真实配置目录，然后 Deploy the stack。**不需要再创建一长串 Environment variables。**

## 从旧版本升级

如果 v0.5.2 或更早版本仍在 Compose 中使用：

```text
ADMIN_USERNAME
ADMIN_PASSWORD / ADMIN_PASSWORD_HASH
SESSION_SECRET
```

v0.5.7 会继续兼容 v0.5.3 的首次账号机制；从 v0.5.2 或更早版本升级时，第一次启动会把旧账号安全迁移到 `/data/auth.json`：明文密码会转换为 bcrypt 哈希，已有密码哈希直接保留。确认新版本可以正常登录后，即可从 Compose 中删除这些旧认证环境变量。

原来的 `/data` **必须继续挂载**，否则账号、Session Secret、备份与 Admin 设置不会持久化。

## 可选高级环境变量

正常部署完全不需要 `.env`。只有有特殊需求时才添加，例如：

```yaml
environment:
  HOMEPAGE_URL: https://homepage.example.com
  ADMIN_COOKIE_SECURE: "true"
  ADMIN_ALLOWED_HOSTS: admin.example.com
  TZ: UTC
```

通过 HTTPS 反向代理访问时建议启用 `ADMIN_COOKIE_SECURE=true`。

---

# Docker 发现（可选）

Docker 发现不是 Homepage Admin 的安装依赖。如果不需要发现容器，到这里已经部署完成。

如果要使用 Docker 发现，推荐在**每一台需要被发现的 Docker 主机**上运行一个只读 Docker Socket Proxy。Homepage Admin 通过主机 IP / DNS 访问它，不需要与 Proxy 位于同一个 Docker Network。

项目提供了独立示例：

```text
docker-compose.docker-proxy.example.yml
```

示例内容：

```yaml
services:
  docker-socket-proxy:
    image: ghcr.io/tecnativa/docker-socket-proxy:latest
    container_name: docker-socket-proxy
    restart: unless-stopped
    network_mode: bridge

    environment:
      CONTAINERS: "1"
      PING: "1"
      SERVICES: "1"
      TASKS: "1"
      POST: "0"

    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro

    ports:
      - "2375:2375"
```

`2375:2375` 默认绑定宿主机端口，不在 Compose 中固定某一个 IP。请使用宿主机防火墙限制 2375 只允许可信局域网来源访问，不要把未加密的 Docker API 暴露到公网。

部署 Proxy 后进入：

```text
Homepage Admin
→ Docker 发现
→ Docker 主机管理
→ 添加 Docker 主机
```

例如：

```text
Homepage Docker Server: docker-node
Docker API URL:          http://192.0.2.20:2375
Public Host:             192.0.2.20
```

保存后连接信息写入 Homepage 的 `docker.yaml`，例如：

```yaml
docker-node:
  host: 192.0.2.20
  port: 2375
```

从该主机导入服务时会自动使用：

```yaml
server: docker-node
container: example-service
```

## 多 Docker 主机

多主机不需要跨主机 Docker Network。每台 Docker 主机各自提供一个可达的只读 API 即可：

```text
Homepage Admin
      │
      ├── http://192.0.2.20:2375 → Docker Host A
      ├── http://192.0.2.21:2375 → Docker Host B
      └── http://192.0.2.22:2375 → Docker Host C
```

把它们分别加入 **Docker 主机管理** 后，Docker 发现页面可以聚合浏览和导入所有主机的容器。

> [!IMPORTANT]
> 如果希望 Homepage 自己在服务卡片上显示 Docker 状态，**Homepage 容器本身也必须能够访问 `docker.yaml` 中对应的 host/port**。使用宿主机 LAN IP / DNS 时通常不需要额外共享网络。

---

# Proxmox 多节点发现

`proxmox.yaml` 是 Proxmox 连接的配置源。Homepage Admin 支持聚合多个 PVE 节点 / Cluster，发现 QEMU VM 与 LXC，并绑定到已有 Homepage 服务。

```yaml
pve-node1:
  url: https://pve.example.com:8006
  token: homepage@pve!homepage
  secret: your-token-secret

pve-node2:
  url: https://pve.example.com:8006
  token: homepage@pve!homepage
  secret: your-token-secret
```

也可以直接在：

```text
Homepage Admin
→ Proxmox 发现
→ Proxmox 节点管理
```

添加、测试、编辑和删除连接。建议使用只读 API Token，并只授予发现 VM/LXC 与读取资源状态所需权限。

---

# 管理的 Homepage 文件

```text
services.yaml
bookmarks.yaml
settings.yaml
widgets.yaml
docker.yaml
proxmox.yaml
kubernetes.yaml
custom.css
custom.js
```

所有保存操作都会先校验，再进行原子写入；支持的操作同时生成备份和审计记录。

## Widget Schema

Service Widget 表单不是固定维护一份旧列表。Homepage Admin 可以同步 Homepage 官方 Service Widget 文档与注册表，动态生成 Schema，并把缓存保存到 `/data`。

v0.5.5 起，同步完成后还会显示 **Schema Diff**：新增/移除 Widget、配置字段变化、Allowed fields 变化和分类变化都会直接列出，方便判断 Homepage 官方这次更新对现有配置是否有影响。

外网不可用时可以继续使用镜像内置 Schema，或导入离线 Schema JSON。

---

# Homepage 2.x 兼容中心

**Homepage 兼容性** 页面采用“概览 / 升级检查 / 配置助手”布局，当前兼容基线为 Homepage **v2.9.1**，并保留 v2.8.0 容器回归。兼容中心分别显示超出基线的版本、预发布版本和当前配置命中的问题。

它不会修改 Homepage 容器，而是提供只读检测与配置辅助：

- 尝试从已配置的只读 Docker 主机识别 Homepage 容器版本；使用 `:latest` 无法解析实际版本时可手动指定。
- 点击“检查兼容性”识别版本、检查当前配置并读取官方 Release；再次进入页面使用缓存，联网失败保留上次成功的发布信息。
- 按版本提示 v2.1.1 YAML 解析问题，以及 v2.0.0–v2.5.0 的内置认证安全公告（v2.6.0 修复）。
- 生成 Password Auth / OIDC Compose 示例，支持 Scope、自动登录、回调地址、Host 校验及字面量 `$` 转义。密钥按需生成，预览默认掩码。
- 生成 Homepage MCP 只读 / 可写 Compose 示例；MCP 默认只读。
- 高级编辑 `custom.css` 时提示：Homepage 2.x 开启认证后该文件仍会公开加载，不应包含 Secret。
- 内置 v2.9.1 稳定版 Widget Schema。默认匹配手动指定或已检测到的运行版本，源码运行和离线部署均可使用内置目录。环境变量 `WIDGET_SCHEMA_REF=dev` 可显式选择开发分支。
- Widget Schema 同步后显示字段新增、移除、类型、必填、选项及模式变化；FileFlows 和 Beszel 按版本 / 模式提供显示字段。
- 页面设置支持 `cardStyle`、`blockStyle`、`font`、`quicklaunch.disabled`；顶部组件支持 Custom API 的认证、请求参数和字段映射。
- 对 Homepage 2.x 新 Widget / 字段做友好适配，包括 Maintainerr、Sportarr、Syncthing、Duplicati、Pulse、Jellyfin `albums` 与 qBittorrent API Key。

> [!IMPORTANT]
> Homepage 的认证和 MCP 都由 Homepage 官方环境变量控制。Homepage Admin **不会**为了修改这些变量而申请 Docker 写权限；生成器只提供可以复制到 Homepage Compose / Stack 的配置片段。

# 备份与恢复

备份中心支持自动文件备份、完整配置快照、备注、保护、ZIP 导出、恢复前 Diff、单文件恢复与整组恢复。

完整恢复前还会自动创建一个受保护的“恢复前保护点”。

Admin 数据默认保存在 `/data`，请务必持久化这个目录。

---

# 安全建议

- 不要把 `/var/run/docker.sock` 直接挂载到 Homepage Admin。
- 使用 Docker 发现时推荐只读 Docker Socket Proxy，并保持 `POST=0`。
- 对外提供 2375 时只允许可信内网访问，并使用防火墙限制来源。
- 公网访问 Homepage Admin 时建议放在 HTTPS 反向代理后，并设置 `ADMIN_COOKIE_SECURE=true`。
- 首次运行时在可信局域网完成管理员账号初始化，再配置公网反向代理。
- 管理员密码只以 bcrypt 哈希形式保存在 `/data/auth.json`；Session Secret 由程序自动生成并持久化。
- 请可靠持久化 `/data`，并保护其访问权限。
- 不要把 API Token、密码或真实 `proxmox.yaml` 上传到公开仓库。

---

# 升级

使用 `latest`：

```bash
docker compose pull
docker compose up -d
```

建议升级前在 **备份中心 → 立即创建完整快照**。

也可以固定版本：

```yaml
image: ghcr.io/aspeternity/homepage-admin:0.5.7
```

版本变化请查看 [`CHANGELOG.md`](CHANGELOG.md)。

---

# 从源码运行

```bash
git clone https://github.com/Aspeternity/homepage-admin.git
cd homepage-admin
docker compose up -d --build
```

运行测试：

```bash
pip install -r requirements-dev.txt
python -m pytest -q
```

浏览器回归与官方 Homepage 容器验证（使用独立临时配置，测试结束后清理容器）：

```bash
pip install -r requirements-browser.txt
python -m playwright install --with-deps chromium
python -m pytest tests/test_browser.py -q
docker pull ghcr.io/gethomepage/homepage:v2.9.1
python scripts/smoke_homepage.py
```

Compose 生成器的独立 JavaScript 检查可运行 `node tests/compose_generator.cjs`。

GitHub Actions 会在发布 GHCR 镜像前执行测试，并构建 `linux/amd64` 与 `linux/arm64` 镜像。

---

# 项目原则

- **Homepage YAML 是唯一事实来源**：不把服务配置迁移到额外数据库。
- **不修改 Homepage 本体**：通过挂载 Homepage 配置目录工作。
- **部署保持独立**：Homepage Admin 不要求与 Homepage / Docker Proxy 共享 Docker Network。
- **Docker / Proxmox 发现是可选能力**：不影响基础配置管理功能。
- **优先可逆操作**：保存前 Diff、自动备份、完整快照、恢复保护点。
- **Secret 不回显**：Token、API Key、Password 默认掩码。
- **兼容未来字段**：可视化表单无法识别的 YAML 字段尽量原样保留。
- **发现默认只读**：不提供停止、删除、重启容器或 VM 的接口。

## License

[MIT](LICENSE)
