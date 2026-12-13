# 验证记录
2026-12-13，Apple Silicon，macOS 27.2.1，CLT SDK 27.2，Node 24.20.0，npm 11.19.0。阶段 0：在快照解包目录执行 npm ci、npm run typecheck、npm test（27 文件 / 146 项）、npm run build、npm run build:offline 均退出 0。已有大 chunk 提醒，无独立 lint 脚本。原样保留 CSS 中空白行及部分文件 CRLF。原始日志仅存本机。测试禁止使用日常服务端口或真实数据。

## 0.10.0-alpha.1（2026-12-13）
本机同上，arm64，Rust 1.100.1 / Cargo 1.100.1，Tauri CLI 与 crate 2.13.1。产物及边界见 [验收报告](docs/ACCEPTANCE-macos-alpha.md)。下列命令在项目根目录执行，Rust 安装未修改 shell 配置，必要时先执行 `source "$HOME/.cargo/env"`。

```sh
npm ci
npm run typecheck && npm test
npm run build && npm run test:bundle && npm run build:offline
npm run build:desktop
(cd src-tauri && cargo fmt --check && cargo clippy --locked --release --features custom-protocol --all-targets -- -D warnings && cargo test --locked --release --features custom-protocol)
npm run test:wk
npm run desktop:build
```

测试时不操作日常存储。test:wk 需要 macOS 14+ 独立 WebKit profile，用内置合成样本运行两次；例程不打入产品。最终同一例程额外限制对外 TCP/UDP：
```sh
sandbox-exec -p '(version 1) (allow default) (deny network-outbound (remote tcp) (remote udp))' node scripts/test-wk.mjs
```
在干净导出目录执行 Web 验证。另在隔离 Chrome 中测试 SW 必须等 active.state 为 activated 才重载。初次仅等 active 导致接管超时，修正测试时序后确认有控制器、可离线重载，临时修改测试构建的 sw.js 后可收到等待更新提示。未操作真实用户 Chrome 配置。

## M06 · 2026-12-13 本机切换
核对同一数据归属、源版本与计时；复制表格目录并以 diff -qr 核对，保留目标快照。使用现有 decode 和 validateBackup 校验，比较导入预览。仅在本次获授权的空白目标，以临时 WK 宿主使用同一标识、桌面前端与应用的文件导入、确认覆盖流程；未直接改写数据库。宿主已移除，不分发。

导入与重启读回均比较完整状态，核对任务、组、目标、排期、进度、用时、流水及其关联、计时、版本、批次、复盘和变更记录。允许补齐默认日期和科目、更新数据修订号及更新时间；原值逐项保留。另行核对原 CSV 的稳定编号与任务关联。停用旧服务后，从应用程序目录启动与构建产物一致的 APP，确认今日页正常显示。原客户端及回退说明已归档，未执行破坏性回退、升级或卸载测试。
