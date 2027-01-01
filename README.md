<p align="center"><img src="docs/icon.jpg" width="96" height="96" alt="Archipelago 图标" /></p>

# Archipelago · 群岛集控

> ClassIsland 集控平台 —— 让全校每一块教室大屏，都听你指挥

[![CI](https://github.com/ZRL4142142/classisland-archipelago/actions/workflows/ci.yml/badge.svg)](https://github.com/ZRL4142142/classisland-archipelago/actions/workflows/ci.yml)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub](https://img.shields.io/badge/GitHub-ZRL4142142%2Fclassisland--archipelago-181717?logo=github)](https://github.com/ZRL4142142/classisland-archipelago)

**Archipelago（群岛集控）**：每台 ClassIsland 终端是一座「岛」，集控平台把这些岛连成一片，统一课表、策略、通知与配置。

> 面向 ClassIsland 课堂多媒体屏的**功能齐全的开源集控平台**：NestJS 实现 Cyrene MSP 2.0.0.0 协议（gRPC + HTTP 清单分发），React + Vite + Tailwind CSS 手写 **Material 3 Expressive** 界面，MySQL 8 存储，MIT 开源。

## 界面预览

| 仪表盘 | 实例管理 | 命令下发 |
| --- | --- | --- |
| ![仪表盘](screenshots/02-dashboard.png) | ![实例管理](screenshots/03-instances.png) | ![命令下发](screenshots/08-commands.png) |

<details>
<summary>更多截图（登录 / 分组 / 档案 / 分发配置 / 集控文件 / 审计 / 上传 / 用户 / 设置）</summary>

| | |
| --- | --- |
| ![登录](screenshots/01-login.png) | ![分组](screenshots/04-groups.png) |
| ![档案](screenshots/05-profiles.png) | ![分发配置](screenshots/06-distribution.png) |
| ![集控文件](screenshots/07-management-files.png) | ![审计](screenshots/09-audits.png) |
| ![上传](screenshots/10-uploads.png) | ![用户](screenshots/11-users.png) |
| ![设置](screenshots/12-settings.png) | |

</details>

## 三个护城河：为什么不是「又一个集控平台」

> 传统集控卖的是「开箱即用的封闭系统」；Archipelago 把**可验证、可编程、可被 AI 操作**做成开源底座。下面三点都是本仓库里真实存在、可当场复现的能力，不是路线图。

| 护城河 | Archipelago 的做法（可当场验证） | 带来的差异 |
| --- | --- | --- |
| **① 官方 proto，原样入库** | `apps/server/src/proto/Protobuf/**` 是 ClassIsland 官方 proto 的逐文件拷贝（30 个文件）；`Handshake` / `ClientRegister` / `ClientCommandDeliver` / `ConfigUpload` / `Audit` 五个 gRPC service 按官方定义实现，协议名 `Cyrene_MSP`、版本 `2.0.0.0` 固化在共享常量里；清单模板 `{host}/api/v1/client/{cuid}/<path>` 与官方一致 | 协议与数据格式跟着客户端源码走，可读、可改、可自行适配新版本；不用等排期，也不被私有协议锁死 |
| **② 客户端模拟器，端到端可验证** | `apps/server/tools/sim-client.ts` 复刻真实客户端全流程：注册 → 拉清单与 7 个数据文件 → PGP 握手（服务端公钥加密挑战令牌）→ 命令双向流（Ping/Pong、通知、DataUpdated、GetClientConfig）→ ConfigUpload 回传 → Audit 上报；一条 `npx tsx tools/sim-client.ts` 跑通全链路 | 不用等教室终端到场：协议行为、版本递增、投递结果都能在本机或 CI 复现，不依赖真实终端现场排障 |
| **③ 内置 MCP 服务器，AI 可直接管理集控** | `POST /api/v1/mcp`（Streamable HTTP + stdio 桥接），19 个工具：查终端、发通知/命令（写操作需二次确认）、读取并覆盖每台实例的 7 个集控文件、还原与推送、查审计与上传、**读取运行日志快照**、**考前巡检**、控制面操作审计；「设置 → MCP 接入」直接给出可粘贴的客户端配置；`npx tsx tools/mcp-smoke.ts --with-stdio` 一键自测 | 把集控平台变成 AI 可调用的工具集，MCode / Claude Desktop / Cursor 等 AI 客户端接入即用；传统集控以人工控制台为主，没有这类开放接口 |

> 上表列出的是 Archipelago 仓库内可验证的事实及其带来的定位差异。

## 能力一览

- **MCP 服务器（面向 AI）**：内置 Model Context Protocol 服务器（Streamable HTTP + stdio 桥接），19 个工具，AI 客户端可直接查询终端、下发通知/命令、读写每台实例的集控文件、读取运行日志快照；**写操作走二次确认令牌 + 全量操作审计**，另有 `pre_exam_inspection` 考前巡检工作流（详见 [docs/MCP.md](docs/MCP.md)）
- **运行日志快照**：实例详情一键「拉取运行日志」（`GetClientConfig` → `Logs`），客户端回传后在「客户端上传」里解析成结构化条目（时间 / 级别 / 来源 / 消息），支持级别过滤与关键字搜索；MCP `get_instance_logs` 可直接读取，AI 排障不用再盯原始 JSON
- **账号安全与成员协作**：TOTP 两步验证（含 10 枚一次性恢复码）、成员邀请链接（带角色与有效期自助注册）、按角色发放的 API Key（`ak_` 前缀，只存哈希，支持轮换 / 停用 / 过期，REST 与 MCP 通用）
- **客户端模拟器**：复刻真实客户端的注册 → 拉取清单/文件 → PGP 握手 → 命令流 → 上传 → 审计全流程（[apps/server/tools/sim-client.ts](apps/server/tools/sim-client.ts)）
- **官方 proto 原样入库**：`apps/server/src/proto/Protobuf/**`，30 个文件逐文件拷贝，见上方护城河 ①
- **实例管理**：预登记、分组、在线状态、会话、MAC 校验、生效对象一览
- **档案对象**：科目 / 时间表 / 课表 的增删改查，支持分发范围（全部 / 分组 / 实例）；支持 **Excel 表格批量导入（科目 / 时间表 / 课表，带解析预览、行级报错与同范围同名更新）** 与 ClassIsland 档案 JSON 导入导出（Excel 规范见 [docs/EXCEL.md](docs/EXCEL.md)）
- **分发配置**：限制策略、凭据、默认设置、组件设置，按 实例 › 分组 › 全局 优先级解析并自动递增版本
- **集控文件配置（UI 化修改客户端拉取的文件）**：直接编辑清单模板与每实例的 7 个数据文件（策略/凭据用表单，其余用 JSON 编辑器），可覆盖为实例专属文件、还原、下载，并一键推送更新
- **命令下发**：通知、重启、数据更新、获取客户端配置，记录每个实例的投递结果（送达 / 离线 / 失败）
- **审计与上传**：客户端上报的审计事件、ConfigUpload 回传的配置（解析并归档）
- **用户与权限**：admin / teacher / viewer，JWT 登录
- **实时刷新**：SSE 推送实例上下线、命令、审计、上传、版本变化

## 可信基建：能验证、能追溯、能拦得住

| 项 | 现状 |
| --- | --- |
| **CI** | `.github/workflows/ci.yml`：`npm ci` → 构建 shared → `typecheck` → `build` → 单元测试，每次 push / PR 自动跑 |
| **测试** | `npm test`（Vitest）：二次确认令牌（签发/参数绑定/身份绑定/过期/篡改）、环境变量校验（端口、布尔值、生产环境默认密钥拦截） |
| **环境变量校验** | 启动即校验（`zod`），`NODE_ENV=production` 下拒绝默认 `JWT_SECRET` 与默认管理员密码，避免带病上线 |
| **写操作二次确认** | MCP 所有写工具必须先拿 `confirmToken`（HMAC 绑定工具 + 身份 + 参数 + 3 分钟）再调用才执行；身份或参数被改动令牌立即失效 |
| **全量操作审计** | `operation_logs` 表记录每一次写操作的发起者、角色、动作、参数摘要与结果（待确认 / 被拒 / 成功 / 失败）：REST 的实例、分组、档案（含 Excel 导入）、分发、集控文件、命令、上传、用户、设置、API Key、邀请等全部 POST/PUT/PATCH/DELETE 由全局拦截器记录（口令/令牌字段自动脱敏），MCP 写工具按工具记录（含二次确认与参数摘要）；`GET /api/v1/operation-logs`（仅管理员）或 MCP `list_operation_logs` 可查 |
| **账号安全** | TOTP 两步验证（RFC 6238，兼容 Google Authenticator 等，带 10 枚一次性恢复码）；成员邀请链接（角色 + 有效期，使用一次即失效）；API Key（`ak_` 前缀、只存 SHA-256 哈希、可设过期与轮换） |


## 技术栈

| 层 | 选型 |
| --- | --- |
| 后端 | NestJS 12、TypeORM 0.3、MySQL 8（mysql2）、@grpc/grpc-js + @grpc/proto-loader、openpgp 6、@modelcontextprotocol/sdk 1.x |
| 前端 | React 19、Vite 8、React Router、TanStack Query、Tailwind CSS 4、@material/material-color-utilities |
| 共享 | `packages/shared`：协议常量、ClassIsland 档案/清单类型、管理后台 DTO、SSE 事件类型 |
| 设计 | Material 3 Expressive：动态配色（light/dark）、大圆角形状、Expressive 排版尺度与运动曲线 |

## 目录结构

```
classisland-archipelago/
├── apps/
│   ├── server/                 NestJS 服务（HTTP 50050 / gRPC 50051）
│   │   ├── src/modules/        grpc、session、push、versions、resolution、settings、auth、users、
│   │   │                       instances、profiles、distribution、commands、audits、uploads、
│   │   │                       dashboard、events、management-files
│   │   ├── src/proto/          ClassIsland 官方 proto（30 个文件，原样引入）
│   │   ├── src/database/       实体与种子数据（SEED_DEMO）
│   │   └── tools/sim-client.ts 客户端模拟器
│   └── web/                    React + Vite 前端（构建产物由后端托管）
├── packages/shared/            前后端共享类型与协议常量
├── docs/API.md                 REST 契约
├── docs/DESIGN.md              视觉与交互规范
├── scripts/                    截图与端到端验证脚本
└── screenshots/                界面截图（本仓库验证产物）
```

## 快速开始

前置：Node.js ≥ 22、MySQL 8（MariaDB 10.11 亦兼容）。

```bash
# 1. 安装依赖（monorepo，npm workspaces）
npm install

# 2. 准备数据库（示例）
mysql -uroot -p -e "CREATE DATABASE archipelago CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 3. 配置环境变量
cp apps/server/.env.example apps/server/.env
#   至少修改：DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME
#   可选：JWT_SECRET、PUBLIC_HTTP_URL、PUBLIC_GRPC_URL、SEED_DEMO=true（写入演示数据）

# 4. 构建并启动（构建后由后端直接托管前端）
npm run build
npm start
#   打开 http://localhost:50050 ，默认账号 admin / admin12345（可用 ADMIN_USERNAME / ADMIN_PASSWORD 修改）
```

开发模式（后端 watch + Vite 热更新，前端 5173 代理 /api 到 50050）：

```bash
npm run dev
```

> 前端不使用 Mock 模式，始终对接真实后端。需要演示数据时设置 `SEED_DEMO=true` 后重启即可（已有实例时会跳过）。

## 客户端接入

1. 在「设置 → 客户端接入预设」填写客户端的 ClassIdentity（可留空使用占位符），复制或下载生成的预配置 JSON，填入 ClassIsland 的集控设置。
2. 把同页展示的 `ServerKey.asc`（服务端 PGP 公钥）交给客户端用于握手。
3. 客户端地址：
   - 清单：`{Host}/api/v1/client/{cuid}/manifest`
   - 数据文件：`{Host}/api/v1/client/{cuid}/<path>`（path 由「集控文件」页的清单模板决定）
   - gRPC：`50051`，协议 `Cyrene_MSP` / 版本 `2.0.0.0`
4. 未安装真实客户端时，可用模拟器验证：

```bash
cd apps/server
npx tsx tools/sim-client.ts --client-id sim-101 --duration 120
# 已有实例：npx tsx tools/sim-client.ts --cuid <cuid> --client-id 1-101 --mac <该实例登记的 MAC> --duration 120
```

模拟器会打印清单、7 个数据文件的拉取结果、握手校验结果、命令流收到的每条命令，并响应「获取配置」命令回传配置。

## UI 化修改集控文件配置

「集控文件」页面分两块：

- **清单模板（全局）**：选择 ServerKind，逐个数据源开关启用并配置路径；保存后所有实例的 manifest 立即变化。
- **实例文件**：左侧选择实例，右侧展示该实例的清单与 7 个文件卡片（课表 / 时间表 / 科目 / 限制策略 / 凭据 / 默认设置 / 组件设置），显示来源（实例覆盖 / 平台生成 / 默认内容）、版本号、大小与 URL。可执行：
  - **编辑**：策略用开关表单、凭据用表单（凭据 + 7 项授权级别），两者都可切到 JSON 源码；其余 6 类用带校验与格式化的 JSON 编辑器
  - **保存为实例覆盖**：写入 `instance_file_overrides`，该数据源版本 +1，客户端清单 Version 随之增大，并自动推送 `DataUpdated`
  - **还原**：删除覆盖，回到由档案/分发数据自动生成的内容
  - **查看 / 下载 / 推送更新**：查看或下载客户端实际收到的 JSON，或手动触发一次数据更新通知

## MCP 服务器（面向 AI）

集控平台内置一个 **MCP（Model Context Protocol）服务器**，让 AI 客户端（MCode、Claude Desktop、Cursor 等）直接操作集控：

- 端点：`POST http://<host>:50050/api/v1/mcp`，Streamable HTTP、无状态（每次请求独立建连，仅接受 POST）
- 认证：`Authorization: Bearer <MCP 访问令牌>`（设置页可查看/复制/重新生成，等效管理员）或登录 JWT（按角色限制写操作）
- 只支持 stdio 的客户端可用仓库内桥接：`apps/server/tools/mcp-stdio.ts`
- 「设置 → MCP 接入」卡片会直接给出端点、令牌、工具清单与可粘贴的客户端配置 JSON

19 个工具：`get_console_overview`、`list_instances`、`get_instance`、`list_groups`、`get_management_files`、`list_profiles`、`list_distribution_sets`、`list_commands`、`list_audits`、`list_uploads`、`get_upload`、`get_instance_logs`、`pre_exam_inspection`、`list_operation_logs`（只读）；`send_notification`、`send_command`、`update_management_file`、`reset_management_file`、`push_management_files`（写，需要 admin/teacher，且必须二次确认）。

**写操作二次确认**：不带 `confirmToken` 的首次调用只返回令牌、不执行；令牌 HMAC 绑定「工具 + 调用身份 + 参数摘要 + 3 分钟有效期」，带令牌且参数一致才会真正执行。每一次写操作（待确认 / 被拒 / 成功 / 失败）都会写入 `operation_logs`，可用 `list_operation_logs` 或 `GET /api/v1/operation-logs`（仅管理员）查询。

**考前巡检**：`pre_exam_inspection` 一次调用汇总离线/失联终端、近 24h 命令失败明细、崩溃审计与处置建议，纯只读。

`update_management_file` 就是「UI 化修改集控文件」的 AI 版本：AI 覆盖某台实例的 `policy` / `credentials` / `subjects` / `timelayouts` / `classplans` / `defaultSettings` / `components` 文件后，版本自动 +1、在线客户端立刻收到 `DataUpdated`；`reset_management_file` 还原为平台生成。

自测：`cd apps/server && npx tsx tools/mcp-smoke.ts --with-stdio`。完整说明见 [docs/MCP.md](docs/MCP.md)。

## 协议与实现要点

- gRPC 使用原生 `@grpc/grpc-js` server 注册 5 个 service：`Handshake`、`ClientRegister`、`ClientCommandDeliver`（双向流）、`ConfigUpload`、`Audit`。所有调用都强制校验协议 metadata：`protocol_name` 必须为 `Cyrene_MSP`、`protocol_version` 必须为 `2.0.0.0`，不匹配直接拒绝（不再只打日志）。握手要求实例已登记 MAC 且与请求的 `ClientMac` 一致（空 MAC 不再放行）；`UnRegister` / `UploadConfig` / `LogEvent` / `ListenCommand` 必须携带与 `cuid` 匹配的有效会话 `session`，`UnRegister` 还会再次复核 MAC，只有有效会话 + MAC 一致才能注销。
- 握手：客户端用服务端 PGP 公钥（RSA 4096）加密挑战令牌 → `BeginHandshake` 解密回传并返回公钥 → 客户端比对后 `CompleteHandshake` → 服务端签发 `SessionId`。服务端密钥保存在 `app_settings`，可在「设置」页重新生成。
- 命令类型：`Ping=10` / `Pong=11` / `RestartApp=101` / `SendNotification=102` / `DataUpdated=103` / `GetClientConfig=104`；客户端每 10 秒 Ping，服务端回 Pong，并通过同一双向流推送命令。
- 版本语义：每个实例每个数据源独立版本号（`instance_versions`）。客户端只在清单 Version 大于本地版本时重新拉取；因此**新实例注册/预登记时会把 7 个数据源初始化为 1**，编辑档案、分发集合、覆盖文件、修改模板都会触发相应实例的版本递增。
- 清单中的地址使用 `{host}/api/v1/client/{cuid}/<path>` 模板，与官方服务端一致，由客户端用自身配置的 host 替换。
- 时间点同时输出 `StartTime`/`EndTime`（`"HH:mm:ss"`）与旧版兼容字段 `StartSecond`/`EndSecond`（ISO 日期时间字符串，如 `2024-01-01T08:00:00`）。

## 验证记录

| 验证项 | 结果 |
| --- | --- |
| `npm test`（Vitest：二次确认令牌 / 环境校验（含端口边界）/ TOTP（RFC 6238 向量）/ 日志快照解析 / API Key 工具 / gRPC 鉴权工具（MAC 与协议 metadata）/ 操作审计脱敏） | 31 项通过 |
| `npm run typecheck`（前后端） | 通过 |
| `npm run build`（shared / server / web） | 通过 |
| 全部 REST 接口冒烟（登录、实例、分组、档案 CRUD 与导入、分发 CRUD 与版本递增、命令、审计、上传、用户、设置、模板） | 通过（v1.2.0 发布前手工验证；本次修复新增的行为由 CI 的类型检查 / 构建 / 单元测试覆盖） |
| 集控文件 UI 端到端：编辑策略 → 保存为实例覆盖 → 客户端接口版本 +1 且内容生效 → 还原 | 通过（`scripts/test_mgmt_files_ui.py`） |
| 客户端模拟器：注册 → 清单与 7 个文件（含 `default-settings`）→ PGP 握手 → 命令流 → 通知 / 获取配置 / 上传 / 审计 | 通过 |
| MCP 服务器：`npx tsx tools/mcp-smoke.ts --with-stdio`（未认证 401、GET 405、19 个工具、读写工具、JWT/角色限制、stdio 桥接） | 全部通过（`MCP_SMOKE_OK`） |
| 账号安全与成员联动：`npx tsx tools/security-smoke.ts`（2FA 绑定 → 质询 → 动态口令/恢复码登录 → 停用；邀请链接注册与一次性失效；API Key 创建 → REST/MCP 认证 → 轮换 → 停用） | 全部通过（`SECURITY_SMOKE_OK`） |
| Excel 表格导入：`npx tsx tools/excel-smoke.ts`（模板生成、三表解析与校验报错、预览不落库、正式写入与引用解析、二次导入按范围更新、非法输入） | 全部通过（`EXCEL_SMOKE_OK`） |
| 界面截图（登录、仪表盘、实例、分组、档案、分发、集控文件、命令、审计、上传、用户、设置含 MCP 卡片、在线状态、实例详情、上传详情） | 见 `screenshots/`，控制台无报错 |

复现脚本：

```bash
python3 scripts/screenshot_web.py        # 登录并截取全部页面
python3 scripts/test_mgmt_files_ui.py    # 集控文件编辑/还原端到端
python3 scripts/screenshot_live.py       # 在线实例、实例详情、命令、审计、上传
cd apps/server && npx tsx tools/mcp-smoke.ts --with-stdio   # MCP 端到端冒烟（含 stdio 桥接）
cd apps/server && npx tsx tools/excel-smoke.ts             # Excel 导入服务级冒烟（不依赖数据库）
```

> 说明：开发沙箱里没有 MySQL 8 与 Docker，验证是在 **MariaDB 10.11（MySQL 协议兼容）** 上完成的，生产请使用 MySQL 8。官方 `ClassIsland/ManagementServer` 目前处于暂停开发/预览状态，因此实现以客户端 proto 与源码为准，并锁定协议版本 `2.0.0.0`。

## 文档

- [docs/API.md](docs/API.md)：REST 契约（含集控文件配置）
- [docs/MCP.md](docs/MCP.md)：MCP 服务器接入、工具清单与配置示例
- [docs/EXCEL.md](docs/EXCEL.md)：Excel 表格导入规范（工作表、列定义、校验规则、接口）
- [docs/DESIGN.md](docs/DESIGN.md)：Material 3 Expressive 设计规范与组件约定
- [LICENSE](LICENSE)：MIT 开源许可证

## 声明

本项目（Archipelago · 群岛集控）是独立开发的第三方开源项目，**与 ClassIsland 及其维护组（ClassIsland 组织与项目维护者）没有任何隶属、合作、赞助或官方关联**。

- ClassIsland 是其对应权利人的项目与名称；本项目只是兼容 ClassIsland 客户端所用 Cyrene MSP 协议（`2.0.0.0`）的集控服务端实现，协议定义取自官方公开仓库，用于互操作与学习。
- 本项目的功能、发布与言论均由本项目作者负责，不代表 ClassIsland 官方立场；问题反馈请提交到本项目仓库，而非 ClassIsland 官方渠道。
- 本项目以 MIT 许可开源，与 ClassIsland 的许可无关；使用、部署与分发请自行评估合规性。

## 许可证

以 [MIT License](LICENSE) 开源，Copyright © 2026 ZRL4142142。
