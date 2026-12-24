# EchoLab — 可编程 Webhook 调试与 Mock 响应平台

EchoLab 是一个面向开发者的 Webhook 调试工作台：创建端点获得唯一接收地址，实时（SSE）查看捕获到的请求，用规则声明 Mock 响应，并一键重放历史请求、记录完整操作审计。项目同时包含一个隔离的 **CVE-2026-44578** 安全攻防实验靶场。

- 技术栈：**Next.js 16.5.2 (App Router) / React 19.3.1 / Node.js 26.15 LTS / TypeScript 5.9 / Tailwind CSS 4.3.5 / Drizzle ORM / PostgreSQL 19 / Redis 8.12 / Nginx 1.30.9 / Docker Compose**
- 安全实验：**CVE-2026-44578 / GHSA-c4j6-fc7j-m34r** — Next.js 自托管服务器 WebSocket Upgrade SSRF（高危，CVSS 8.6）
- 漏洞靶场固定 `next@16.2.4`，默认生产镜像使用修复版 `next@16.5.2`

---

## 功能特性

| 模块 | 功能 |
| --- | --- |
| 用户与会话 | 自助注册、登录、登出、个人资料维护、修改密码、活跃会话列表、单设备踢下线与一键清理其他设备、验证密码自助注销账号；Argon2id 密码哈希；JWT 签名 Cookie + Redis 服务端会话（30 分钟滑动过期、可即时撤销）；登录失败限流 |
| Webhook 端点 | 创建/编辑/启停/删除端点、过期时间、唯一 token 地址 `ANY /hook/{token}` 及任意子路径 `/hook/{token}/*`、请求频率限制与请求体体积上限 |
| 实时捕获 | 记录方法、路径、Query、Header（同源会话令牌自动脱敏）、Body、来源 IP、大小、响应状态与命中的规则；内置**在线 Webhook 回调模拟器**一键构造发包，通过 SSE + Redis Pub/Sub 毫秒级推送到面板 |
| Mock 规则 | 支持一键套用常用规则模板；按优先级匹配 Method / 精确路径 / 路径前缀 / Query / Header / Body 子串；自定义状态码、响应头、响应体与延迟（0–5000ms） |
| 重放与对比 | 将历史请求一键重放到目标 URL 并持久化重放历史，支持**双捕获报文 Header/Body 差异对比（Diff）**；**SSRF 防护**：解析后 IP 校验、禁止内网/回环/链路本地/保留地址、连接时二次校验防 DNS Rebinding、不跟随重定向 |
| 审计日志 | 注册、登录成败、登出、资料/密码修改、会话撤销、自助销户、端点/规则增删改、请求重放（含安全拦截失败记录）、管理员治理动作全量入库；支持按用户/动作/时间筛选 |
| 管理员后台 | 全站核心指标统计与近 7 天捕获流量趋势、全站用户检索、管理员新增用户、编辑用户资料与系统角色、启用/禁用用户（禁用即踢下线并停用其端点）、逻辑删除用户（自动归档释放原用户名）、全站操作审计日志 |
| 安全基线 | 容器非 root、只读根文件系统、`cap_drop: ALL`、`no-new-privileges`；Nginx 安全响应头、绝对 URI/Upgrade 入口清洗；DB/Redis 仅内部网络；HttpOnly/SameSite Cookie，HTTPS 下动态加 Secure |

---

## 系统架构

```mermaid
flowchart LR
    U[浏览器 Chrome/Firefox/Edge] -->|HTTP :80 / HTTPS :443| N[Nginx 1.30.9]
    C[外部调用方 / sender] -->|ANY /hook/{token}| N
    N -->|反代 :3000<br/>拒绝绝对 URI / Upgrade| W["Next.js 16.5.2 全栈容器<br/>RSC · Route Handlers · SSE"]
    W -->|Drizzle ORM| PG[(PostgreSQL 19)]
    W -->|会话 / 限流 / PubSub| R[(Redis 8.12)]
    S[worker 容器] --> PG
```

- 前端与后端同一 Next.js 应用：页面为 Server/Client Components，接口为 Route Handlers。
- **会话机制**：Cookie 中保存 `jose` 签名的 JWT（含会话 `sid`），真正的会话状态存于 Redis `sess:{sid}`，支持滑动过期、会话列表、单会话撤销、改密/禁用时批量失效。所有受保护页面与接口在数据层调用 `requirePageUser` / `requirePageAdmin` / `requireApiUser` / `requireApiAdmin`；`src/proxy.ts` 仅做匿名跳转的 UX 优化，不作为安全边界。
- **SSE**：`GET /api/endpoints/{id}/stream` 返回 `text/event-stream`，后端订阅 Redis `hook:new:{endpointId}`；Nginx 对 SSE 关闭缓冲与缓存并关闭 gzip。

---

## 快速开始（Docker）

前置要求：Docker Engine + Docker Compose v2，宿主机 80/443 端口空闲。

```bash
# 1. 准备环境变量
cp .env.example .env
# 建议替换 SESSION_SECRET（32 字节以上随机串）：
sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -base64 48 | tr -d '\n')|" .env

# 2. 生成自签 TLS 证书（可追加本机局域网 IP / 域名）
./deploy/certs/gen-certs.sh 192.168.1.100
# 或：make certs CERTS_ARGS="192.168.1.100"

# 3. 构建并启动（Nginx + web + worker + PostgreSQL + Redis + 一次性迁移）
make up

# 4. 写入演示数据（管理员、普通用户、示例端点/规则/请求）
docker compose run --rm migrate node scripts/seed.mjs

# 5. 验证
make smoke
```

访问：

- HTTP：<http://localhost>
- HTTPS：<https://localhost>（自签证书，浏览器需确认信任；`curl -k https://localhost/api/health`）
- 局域网：`http://<宿主机IP>` / `https://<宿主机IP>`（证书 SAN 需包含该 IP）

演示账号（`scripts/seed.mjs` 创建，仅用于本地实验）：

| 角色 | 用户名 | 密码 |
| --- | --- | --- |
| 管理员 | `admin` | `Admin@12345` |
| 普通用户 | `demo` | `Demo@12345` |

常用命令：

```bash
make ps          # 查看容器状态
make logs        # 查看日志
make down        # 停止（保留数据卷）
make clean       # 停止并删除数据卷（重置全部数据）
make test        # Vitest 单测 + TypeScript 类型检查
make smoke       # API 冒烟测试（默认 BASE_URL=http://localhost）
```

### 开发模式（热重载）

```bash
# 全部容器化：PostgreSQL/Redis + Next.js dev 容器（自动 migrate/seed，源码挂载热重载）
make dev
# 访问 http://localhost:3000 ，日志：docker compose -f docker-compose.yml -f docker-compose.dev.yml logs -f web-dev

# 或宿主机直接跑 Next.js，仅用容器跑 PostgreSQL/Redis：
make dev-local
```

开发模式下 `.env` 中的 `DATABASE_URL` / `REDIS_URL` 使用 `localhost`；Docker 开发覆盖文件会把容器内的连接地址改为 `db` / `redis` 服务名。

---

## Web 安全攻防实验：CVE-2026-44578

### 漏洞简介

- **CVE-2026-44578 / GHSA-c4j6-fc7j-m34r**（2026-05-06 发布，CVSS 3.1 **8.6 高危**，CWE-918 SSRF）
- 受影响：Next.js `>=13.4.13 <15.5.16`、`>=16.0.0 <16.2.5`（自托管、使用内置 Node.js 服务器）；修复：`15.5.16`、`16.2.5`
- 根因：`router-server.ts` 的 WebSocket Upgrade 处理器只检查 `parsedUrl.protocol` 就调用 `proxyRequest()`，未检查路由解析结果的 `finished` / `statusCode`。攻击者发送绝对 URL 形式请求行并带 `Connection: Upgrade` / `Upgrade: websocket`，即可让 Next.js 将升级连接代理到任意内网地址（本项目模拟为与 Web 容器共享网络命名空间的 `127.0.0.1:80` 假元数据服务）。
- 修复：升级 Next.js ≥ 16.2.5（本项目 16.5.2）；Nginx 在入口拒绝绝对 URI 与 Upgrade 请求（防御纵深）；生产禁止使用 `network_mode: "service:*"` 将内部服务并入 Web 命名空间；应用层重放 SSRF 校验保持生效。

### 复现与验证

```bash
# 启动隔离靶场：vuln(16.2.4):13000、fixed(16.5.2):13001、假内部服务共享各自网络命名空间
make vuln-up

# 一键断言：vuln 必须泄露假凭证、fixed 必须阻断、Nginx 入口必须阻断
make verify-all

# 查看版本与证据
docker run --rm --entrypoint node echolab-web:vuln -e "console.log(require('next/package.json').version)"   # 16.2.4
docker compose -f docker-compose.vuln.yml --profile vuln logs internal-secret-vuln   # 来源 127.0.0.1 的访问日志

# 也可在 attacker 容器内发起（不依赖宿主机端口）
docker compose -f docker-compose.vuln.yml --profile vuln exec attacker \
  python3 /lab/poc.py --target web-vuln:3000 --path /internal/config

# 结束并移除靶场
make vuln-down
```

- 靶场仅通过 `127.0.0.1:13000` / `127.0.0.1:13001` 暴露到宿主机，默认 `docker compose up` 不会启动任何靶场服务。
- 假凭据均为 `LAB-FAKE-*` 标记，仅用于证明数据泄露，不连接真实云或真实密钥。
- 实测发现：Next.js 16.2.4 + Node 26.15 下应使用绝对 URL 变体 `GET http://127.0.0.1:80/<path>`；`GET http:///path` 变体会被解析为主机名。详见 `docs/security/spike.md`。

---

## 目录结构

```text
.
├── src/
│   ├── app/                       # 页面与 Route Handlers
│   │   ├── api/                   # auth / endpoints / requests / rules / audit / admin / health
│   │   ├── app/                   # 用户工作台（端点列表、详情、设置、审计）
│   │   ├── admin/                 # 管理后台
│   │   ├── hook/[token]/          # 公共 Webhook 接收端（主路径与 [...subpath] 任意子路径）
│   │   └── page.tsx               # 产品首页
│   ├── components/                # Logo、NavLinks、LogoutButton、Modal 等
│   ├── db/schema.ts               # Drizzle 表结构
│   ├── lib/                       # auth、client-ip、ssrf、hook-match、hook-processing、rate-limit、api、audit、validators
│   └── proxy.ts                   # Next.js 16 Proxy（仅匿名跳转 UX）
├── drizzle/                       # SQL 迁移
├── scripts/                       # migrate.mjs / seed.mjs / worker.mjs / smoke.mjs
├── deploy/
│   ├── nginx/conf.d/default.conf  # HTTP 80 + HTTPS 443 入口
│   ├── nginx/snippets/            # 反向代理、SSE、入口清洗配置
│   └── certs/gen-certs.sh         # 自签证书生成脚本
├── security-lab/
│   ├── Dockerfile.vuln            # next@16.2.4 漏洞镜像
│   ├── internal-secret/           # 假内部元数据/管理服务（Python）
│   ├── poc.py                     # 原始 socket PoC
│   ├── verify.sh                  # vuln / fixed / nginx 验证脚本
│   └── evidence/                  # 验证日志输出
├── tests/                         # Vitest 单元测试
├── docs/                          # 接口文档、实验记录、报告
├── Dockerfile                     # 生产多阶段构建（standalone）
├── docker-compose.yml             # 生产形态
├── docker-compose.dev.yml         # 开发热重载覆盖
├── docker-compose.vuln.yml        # CVE 隔离靶场
├── Makefile
└── .env.example
```

---

## 接口文档

完整接口清单见 [`docs/api.md`](docs/api.md)。统一约定：

- 成功：`{ "code": 0, "message": "ok", "data": ... }`；失败：`{ "code": <非0>, "message": "...", "data": null, "details"?: ... }`，HTTP 状态码语义化（400/401/403/404/409/413/429/500）。
- 分页响应：`{ total, page, pageSize, records }`，Query 参数 `page`（默认 1）、`pageSize`（默认 20，最大 100）。
- 认证：`echolab_session` Cookie；写操作校验同源 `Origin`。

快速体验：

```bash
# 登录保存 cookie
curl -c /tmp/echolab.cookies -X POST http://localhost/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"demo","password":"Demo@12345"}'

# 创建端点
curl -b /tmp/echolab.cookies -X POST http://localhost/api/endpoints \
  -H 'Content-Type: application/json' \
  -d '{"name":"我的第一个端点"}'

# 发送 Webhook（将 <hookPath> 替换为上一步返回的 hookPath）
curl -X POST "http://localhost<hookPath>" \
  -H 'Content-Type: application/json' -H 'X-Event: order.paid' \
  -d '{"event":"order.paid","orderId":10086}'

# 查看捕获的请求
curl -b /tmp/echolab.cookies "http://localhost/api/endpoints/<id>/requests?page=1&pageSize=20"
```

---

## 测试

```bash
make test        # Vitest: hook-match (8) + validators (7) + ssrf (6) + client-ip (5) + rate-limit (4) + proxy-config (2) 共 32 个单测用例 + tsc --noEmit
make smoke       # 端到端 API 与 SSE 冒烟（54 项断言）：认证/会话/SSE 实时流/端点与子路径捕获/Mock 规则启停保真与 205 空体/SSRF/越权/用户全生命周期治理
make verify-all  # CVE-2026-44578 三场景严格验证（需先 make vuln-up，nginx 需 make up；区分 PASS/FAIL/ERROR 并校验 Nginx 400）
```

已验证项（本地 Docker 环境）：

- 生产栈 `make up` 全部服务健康，`http://localhost` 与 `https://localhost` 均可访问；HTTPS 登录 Cookie 含 `Secure`，HTTP 无 `Secure` 仍可登录；
- SSE 经 Nginx 实时收到新请求事件；
- 普通用户无法访问 `/admin`（数据层重定向）与 `/api/admin/*`（403）；跨用户访问端点/重放返回 404；
- 漏洞镜像 `echolab-web:vuln` 内 `next` 为 16.2.4，成功泄露假凭证 `LAB-FAKE-*`；修复镜像 16.5.2 阻断；Nginx 入口返回 400 阻断。

---

## 后续可扩展

- 主流平台 Webhook 签名自动验签器（HMAC-SHA256 / Stripe / GitHub 签名模板）
- 定时/批量重放编排与只读调试快照分享链接
- OpenAPI 3.1 规范自动导出与在线交互式文档
- 多副本水平扩展部署与团队空间细粒度 RBAC

## 安全声明

`security-lab/` 与 `docker-compose.vuln.yml` 中的漏洞环境**仅用于本地授权教学实验**，请勿将 `web-vuln` 暴露到公网或用于未授权目标。默认部署 `make up` 始终使用修复版依赖。
