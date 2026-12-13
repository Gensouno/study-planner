# 学习计划 · 阶段 0 / 1 验收报告
2026-12-13 · 仅 Apple Silicon 本地测试版，非正式发布。

**阶段 0 验收通过，已合入 Fork 的 main。阶段 1 独立预览包及核心离线链路通过本机测试；源码和验收记录已上传，系统操作及云端仍待实测。** 本机数据迁移已通过，Chrome 版已归档。

## 交付与版本
- 交付目录相对本机下载目录：`学习计划备份/工程基线-20261213-122513/macOS-0.10.0-alpha.1/`。该目录保留构建产物。已切换设备从「应用程序 → 学习计划」启动，不要打开同标识副本做测试。
- 产物来自 `c7c049a`，源码标签 [v0.10.0-alpha.1](https://github.com/Gensouno/study-planner/tree/v0.10.0-alpha.1)。arm64，配置最低系统 13.0，仅实测 macOS 27.2.1。CLI --no-sign；仅 Mach-O 链接器 ad-hoc 标记，无 Developer ID、无公证，无正式 Release。
- `学习计划_0.10.0-alpha.1_aarch64.dmg` SHA-256：`1e86c1e33cc9b2187ab34ffe9b5a05c51e94bbb6f4118a43b14724fc5de7e4d8`。
- `学习计划.app/Contents/MacOS/study-planner` 主程序 SHA-256：`c1b0d7150635300cbb42fdcea5c31e40dc96b529d7c2ffe4c47c34dbd7a50af4`。目录不是单个文件，另以只读挂载和递归比较核对完整 APP。
- 上层目录保留工作区原始快照、baseline.bundle、日志及独立启动截图，仅本机保存。源码、构建命令和回滚见 [测试](../TESTING.md) 与 [迁移](../MIGRATION.md)。

## 基线和提交
原工作区无 Git 仓库，无原项目级 AGENTS.md。原样留存未纳管的本机配置及修改后，读取上游 main 061094f 的 237 个提交，直接以现有树建基线，不检出上游覆盖工程。指导包 8 份文件已归档；项目规则合并原有桌面、数据及质量约束，未改用户全局规则。审查了引入文件、上游差异和历史敏感模式；本机用户名和迁移统计从对外文档去除，真实 CSV/日志、凭证、个人配置、应用备份及编译输出不进 Git。LICENSE 与上游一致，版权 yhwlwl，AGPL-3.0-or-later。核对 npm 锁及本机目标 Cargo 依赖许可元数据；非正式发行合规审定。

| 任务 | 分支 / 提交 | 范围与证据 |
|---|---|---|
| B01 | chore/local-baseline · dd76d09 | 工作树快照，v0.9.3-fork.1；独立解包通过 146 项测试、类型和双构建，git bundle verify 通过 |
| B02 | docs/project-charter · 7131564 | 根级规则、总纲、进度和验收记录，包清点及 diff 审查。[PR #1](https://github.com/Gensouno/study-planner/pull/1) 已合入 main，合并提交 acd83ef 与此提交文件树一致 |
| M01 | feat/tauri-macos · c1ebc33 | src-tauri、Vite desktop、TableSession、App 条件入口、WK 测试宿主；类型、146 项、WK、clippy 通过 |
| M02 | feat/macos-documents · af387c5 | 文档 IPC、打印、导出调用及降级提示；13 项 Web 回归、3 项 Rust、WK 文件验证通过 |
| M03 | test/macos-acceptance · e4769b4 | 仅验收窗口处理后台节流，验证进程重启及离线 |
| M04 | feat/macos-migration · 4cf24b0 | 备份输入边界、历史保留、陈旧预览保护；2 项专测、WK 导入与撤销通过 |
| M05 | build/macos-preview · c7c049a | APP、DMG、许可资源、PR 只读工作流；本机验收如下 |
| 交接 | docs/macos-acceptance | 5928462 · 首次本机验收报告 |

## GitHub 归档 · 2026-12-13
- [Gensouno/study-planner](https://github.com/Gensouno/study-planner) 是 yhwlwl/study-planner 的公开 Fork。仅向 origin 推送；未改上游。基线标签 [v0.9.3-fork.1](https://github.com/Gensouno/study-planner/tree/v0.9.3-fork.1) 对应工作区快照，不包含后续文档提交。
- 阶段 0：[PR #1](https://github.com/Gensouno/study-planner/pull/1) 归档基线，[PR #4](https://github.com/Gensouno/study-planner/pull/4) 更新验收记录。主线 e4c542f 与已测试基线 7131564 仅有 Markdown 文档差异。
- 阶段 1：以 [完整草稿 PR #3](https://github.com/Gensouno/study-planner/pull/3) 为准，包含 [PR #2](https://github.com/Gensouno/study-planner/pull/2) 的 M01–M04、M05 及交接记录。构建请检出 c7c049a；之后只更新文档。APP 主程序与 DMG 按交付清单复核通过。
- Git 登录与工作流权限问题已解决。用 git ls-remote 核对首次归档时 Fork 上的 11 个分支、两个阶段标签对象与目标提交。上游历史标签 v0.8.15 不属于本次衍生版归档。具体分支见 [进度](PROGRESS.md)。

## 验收矩阵
下列 PASS 命令均退出 0，原始日志仅在本机。门槛源自[总纲](../study-planner-development-kit/ACCEPTANCE.md)，实测不等同于未执行的系统级检查。

| 项目 | 状态 | 环境、方法和结果 |
|---|---|---|
| Web、PWA | PASS | 干净 git archive 后 npm ci、typecheck、29 文件 149 项测试、build、build:offline、test:bundle。隔离 Chromium 验证 manifest、SW 接管、离线重载和更新等待提示。未在用户配置安装 PWA。web-final.log、pwa2.log |
| 原 UI 与入口 | PASS | 实际 .app 冷启动截图：原产品名、图标、横屏、录入和导航；无品牌改版。保留 Web 与原本机工作流。desktop 构建无 manifest、SW、PWA 提示或开发服务依赖 |
| 独立冷启动 | PASS | Chrome 完全退出、原服务未运行且 1420 空闲时打开打包 APP，核对窗口。同期 WK 测试进程禁出站 TCP/UDP，保存和重启通过。最后一版重复了断网 WK 回归；Chrome 退出实测在导入保护增量前完成。wk-offline.log、wk-final.log |
| WKWebView | PASS | 实际 WebKit 引擎、内嵌资源，隔离 profile，合成任务/组/目标、手工录入、今日编辑、月/周、目标、统计热力图、版本差异、Worker 计算、启动计时、进程退出重启及暂停。未用 Chromium 替代 WK |
| 存储与备份 | PASS | 业务 schema 11，应用版本与 schema 分开。旧版输入校验、过新版本拒绝且原计划未变；同一份合成备份重复确认不追加，替换后撤销，历史超出普通归一化窗口仍保留，任务改名和计时重启后可读。JSON 不携带认证会话。真实归属核查与冲突合并不在此通过范围 |
| 文件与权限 | PASS | 本地 main 两条权限，导航白名单、CSP 与出站边界审查。WK 原始 IPC 数据和同一文件写入函数在临时目录验证 JSON、CSV、ICS、HTML、PNG。测试接收器替代用户选址；PDF 验证月历打印内容和 IPC 请求 |
| 原生构建 | PASS | Rust fmt、clippy -D warnings、cargo test 3 项、desktop:build。hdiutil verify、只读挂载、diff -qr、plutil、架构核验通过；final-mac.log、rust-final.log、dmg-check.log |
| lint / 云端 | N/A / BLOCKED | 工程没有独立 JS lint 命令。未配置获授权的 Supabase 测试环境；登录登出、云同步、账号切换和断线重连未实测。Web 的已有实现保留，当前独立包仅本机使用 |
| 系统操作 | NOT RUN | 系统文件选择/覆盖面板、实际另存 PDF、物理睡眠唤醒、跨版本覆盖安装和卸载未实测。不得用进程重启替代睡眠或升级。签名公证和正式发布不在当前范围 |
| M06 本机迁移 | PASS | 双端已备份，空白目标经应用导入预览及确认写入。逐项核对、WK 重启回读和安装版冷启动通过。详见[验证记录](../TESTING.md)。旧启动器与表格保留用于回退，未进行云端迁移。 |
| GitHub 基线 | PASS | 公开 Fork、来源、分支及版本标签均已核对；PR #1 已合并。 |
| GitHub 预览版 | PASS | M01–M05、工作流、验收记录及 alpha 标签均已推送。草稿 PR #3 未合入主线，未发布安装包。 |
| 远端 CI | NOT RUN | 核对时 Actions 未返回工作流运行记录。本机测试及工作流 YAML 检查不能代替远端 CI。 |

## 后续接手
1. 检查本机改动、[草稿 PR #3](https://github.com/Gensouno/study-planner/pull/3) 与 [Actions](https://github.com/Gensouno/study-planner/actions) 的最新状态。若需启用 Fork 的 Actions，先确认仓库设置变更权限。预览版保持草稿，等待剩余验收。
2. 系统保存面板和打印需用户在不同标识的隔离测试包用合成计划试存；后续按授权补充云端、睡眠和升级验证。既有打包体积与动态导入警告列为待评估，不在本阶段重构。
3. 手工回退：先导出最新计划，再按[回退步骤](../MIGRATION.md)恢复归档的启动器与按需服务。如需恢复源码，在新目录检出阶段标签，禁止覆盖当前树。等待用户指示，不进入阶段 2。
