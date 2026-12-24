# EchoLab 接口文档

- 基础路径：`/api`（公共 Webhook 接收端为 `/hook/{token}`）
- 认证方式：登录后由服务端设置 `HttpOnly` Cookie `echolab_session`；后续请求自动携带。
- 统一响应：

```json
{ "code": 0, "message": "ok", "data": {} }
```

失败响应（HTTP 状态码语义化）：

```json
{ "code": 400, "message": "参数校验失败", "data": null, "details": [{ "path": "field", "message": "..." }] }
```

- 分页 Query：`page`（默认 1）、`pageSize`（默认 20，最大 100；其中 `GET /api/admin/users` 最大 50）；分页 `data`：`{ total, page, pageSize, records }`。
- 流式接口 `GET /api/endpoints/{id}/stream` 返回 `text/event-stream`，不使用上述 JSON 包装。
- 写操作（POST/PUT/PATCH/DELETE）校验 `Origin` 与 `Host` 是否同源（无 `Origin` 的非浏览器客户端放行，依赖 `SameSite=Lax` Cookie）。

## 1. 认证与用户

| 功能 | 方法 | URI | 入口参数 | 输出 data | 备注 |
| --- | --- | --- | --- | --- | --- |
| 健康检查 | GET | `/api/health` | 无 | `{status, db, redis}` | 公开；异常返回 503 |
| 注册 | POST | `/api/auth/register` | JSON: `username`(3-32, 字母数字下划线), `password`(≥8), `nickname?`, `email?` | `{id, username}` | 201；用户名重复 409 |
| 登录 | POST | `/api/auth/login` | JSON: `{username, password}` | `{id, username, nickname, email, role, status}` + `Set-Cookie` | 失败 401；账号禁用 403；失败过多 429 |
| 登出 | POST | `/api/auth/logout` | 无 | `null` | 幂等操作；已登录时删除 Redis 会话并清除 Cookie |
| 当前用户 | GET | `/api/auth/me` | 无 | `{id, username, nickname, email, role, status}` | 未登录 401 |
| 自助注销账号 | DELETE | `/api/auth/me` | JSON: `{password}` | `null` | 校验密码后逻辑删除账号、释放用户名、清会话并停用端点 |
| 修改资料 | PUT | `/api/auth/profile` | JSON: `{nickname, email?}` | 更新后的用户信息 | 省略 `email` 保留原值，传 `""` 或 `null` 清空 |
| 修改密码 | PUT | `/api/auth/password` | JSON: `{oldPassword, newPassword}` | `null` | 旧密码错误 400；保留当前会话、撤销其他会话 |
| 会话列表 | GET | `/api/auth/sessions` | 无 | `[{id, sidMasked, ip, userAgent, createdAt, lastSeenAt, current}]` | `id` 仅在本人鉴权接口返回，用于撤销 |
| 批量撤销其他会话 | DELETE | `/api/auth/sessions` | 无 | `null` | 保留当前设备会话，撤销本人其余活跃会话 |
| 撤销指定会话 | DELETE | `/api/auth/sessions/{sid}` | Path: `sid` | `null` | 仅可撤销本人会话；当前会话撤销后清除 Cookie |

## 2. Webhook 端点与捕获

| 功能 | 方法 | URI | 入口参数 | 输出 data | 备注 |
| --- | --- | --- | --- | --- | --- |
| 端点列表 | GET | `/api/endpoints` | Query: `page, pageSize, keyword?` | 分页端点（含 `hookPath`, `requestCount`） | 仅本人端点 |
| 创建端点 | POST | `/api/endpoints` | JSON: `{name, description?, expiresAt?}`（ISO 时间） | 端点对象（含 `id, token, hookPath`） | 201；过期时间须晚于当前 |
| 端点详情 | GET | `/api/endpoints/{id}` | Path: `id` | 端点 + `hookPath, requestCount, ruleCount` | 越权返回 404 |
| 更新/启停端点 | PATCH | `/api/endpoints/{id}` | JSON: `{name?, description?, isActive?, expiresAt?}` | 更新后的端点 | — |
| 删除端点 | DELETE | `/api/endpoints/{id}` | Path: `id` | `null` | 级联删除规则、抓包与重放记录 |
| **接收 Webhook** | GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS | `/hook/{token}` 或 `/hook/{token}/*` | 任意 Query/Header/Body；Path: `token` 及可选子路径 | 命中规则时返回规则定义的状态码/响应头/响应体；未命中默认 `{received:true, requestId}` | 公开；停用/过期 404；限流 429；Body 超限 413 |
| 捕获请求列表 | GET | `/api/endpoints/{id}/requests` | Query: `page, pageSize, method?, q?` | 分页请求摘要（不含 body/headers） | `q` 模糊匹配 path/body |
| 清空端点请求 | DELETE | `/api/endpoints/{id}/requests` | Path: `id` | `null` | 清空该端点全部捕获记录，保留规则配置 |
| 捕获请求详情 | GET | `/api/requests/{id}` | Path: `id` | 完整请求（`query, headers, body, matchedRuleId, matchedRuleName, replays...`） | 越权 404 |
| 删除请求 | DELETE | `/api/requests/{id}` | Path: `id` | `null` | 级联删除重放记录 |
| 实时流 | GET | `/api/endpoints/{id}/stream` | Header: `Accept: text/event-stream` | SSE：`event: connected / request / ping / error`，`data` 为 JSON | 需登录且校验端点归属；会话撤销后心跳自动断流 |
| 重放请求 | POST | `/api/requests/{id}/replay` | JSON: `{targetUrl}` | `{replayId, createdAt, targetUrl, status, durationMs, headers, body, bodyTruncated}` | 不跟随重定向；自动剥离 `Cookie`/`Authorization` 等敏感头；内网/回环/保留地址会被 SSRF 策略拒绝（400） |

## 3. Mock 规则

| 功能 | 方法 | URI | 入口参数 | 输出 data | 备注 |
| --- | --- | --- | --- | --- | --- |
| 规则列表 | GET | `/api/endpoints/{id}/rules` | Path: `id` | 规则数组（按 priority 升序） | — |
| 创建规则 | POST | `/api/endpoints/{id}/rules` | JSON 见下 | 规则对象 | 201 |
| 更新规则 | PUT | `/api/rules/{id}` | JSON（全部字段可选；省略字段严格保留原值） | 更新后的规则 | 越权 404 |
| 删除规则 | DELETE | `/api/rules/{id}` | Path: `id` | `null` | — |

规则创建 JSON 示例：

```json
{
  "name": "订单支付成功回调",
  "priority": 10,
  "enabled": true,
  "match": {
    "method": "POST",
    "path": "/hook/demo_order_webhook01",
    "pathPrefix": null,
    "query": { "source": "checkout" },
    "headers": { "x-event": "order.paid" },
    "bodyContains": "\"order.paid\""
  },
  "response": {
    "status": 200,
    "headers": { "Content-Type": "application/json" },
    "body": "{\"code\":0}",
    "delayMs": 0
  }
}
```

- `match` 字段均可选：`method`（不区分大小写）、`path`（精确）、`pathPrefix`（前缀）、`query`（键值完全相等）、`headers`（键不区分大小写、值完全相等）、`bodyContains`（子串）。
- `response.status` 范围 200–599（`204/205/304` 自动返回空响应体）；`delayMs` 0–5000；`response.body` ≤ 64KB；自定义响应头最多 30 个，名称仅允许 `[A-Za-z0-9-]`，值不允许换行，禁止覆盖 `content-length` / `transfer-encoding` / `set-cookie`。
- 按 `priority` 升序取第一条启用的匹配规则；未命中返回默认 200 JSON。

## 4. 审计

| 功能 | 方法 | URI | 入口参数 | 输出 data |
| --- | --- | --- | --- | --- |
| 我的操作日志 | GET | `/api/audit/me` | Query: `page, pageSize, action?, startTime?, endTime?` | 分页日志 |
| 全站操作日志（管理员） | GET | `/api/admin/audit` | Query: `page, pageSize, username?, action?, startTime?, endTime?` | 分页日志 |

日志字段：`id, userId, username, action, resourceType, resourceId, method, path, ip, userAgent, result, detail, createdAt`。

常见 `action`：`auth.register`、`auth.login`、`auth.logout`、`auth.profile_update`、`auth.password_change`、`auth.session_revoke`、`auth.account_delete`、`endpoint.create/update/delete`、`rule.create/update/delete`、`request.replay/delete/clear`、`admin.user_create/user_update/user_status/user_delete`、`system.seed`。

## 5. 管理员接口（需 `role=admin`，否则 403）

| 功能 | 方法 | URI | 入口参数 | 输出 data |
| --- | --- | --- | --- | --- |
| 全站统计 | GET | `/api/admin/stats` | 无 | `{users, endpoints, requests, replays, auditLogs, trend:[{day,count}]}` |
| 用户列表 | GET | `/api/admin/users` | Query: `page, pageSize(最大50), keyword?, status?(active/disabled)` | 分页用户（含 `endpointCount`，不含密码哈希） |
| 新增用户 | POST | `/api/admin/users` | JSON: `{username, password, nickname?, email?, role?}` | 创建后的用户信息 |
| 维护用户信息/角色 | PATCH | `/api/admin/users/{id}` | JSON: `{nickname?, email?, role?}` | 更新后的用户信息；省略 `email` 保留原值；不可自行降级，保留至少一名可用管理员 |
| 启用/禁用用户 | PATCH | `/api/admin/users/{id}/status` | JSON: `{status: "active"|"disabled"}` | `null`；不能操作自己；禁用会撤销全部会话并停用该用户所有端点；保留至少一名可用管理员 |
| 删除用户 | DELETE | `/api/admin/users/{id}` | Path: `id` | `null`；逻辑删除、释放原用户名并撤会话、停用端点；不能删除自己；保留至少一名可用管理员 |
