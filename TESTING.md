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

## 0.10.0-alpha.2 · 指定显示调整
- U01/U02：typecheck、原有 Web 149 项和新增显示偏好 2 项通过。Web 生产及离线构建、体积检查通过。Chromium 1200×780、960×600 横屏实看设置页；125% 缩放叠加 130% 字号时未产生横向溢出。
- 真实隔离 WKWebView 测试发现侧栏高度过渡导致缩放后短时超窗；修正视口单位并移除高度过渡。修正探针变量重名、专注退出步骤和按钮等待后，双进程验证侧栏、字体、字号、125% / 80% / 110% 缩放、偏好跨进程保留、重置、导入撤销、排期、计时、日历及导出通过。
- npm run desktop:build、hdiutil verify、只读挂载 APP 递归比对通过。Apple Silicon，未签名公证。DMG SHA-256：afda7b09d311d9a6c8c3794171d9480aa4624b6f398584aafc2245ae2c0bc007；主程序 SHA-256：8694fe94a82520df5bcde2efe513cc97df44adac3616cc9346a09da648b9b123。关闭状态下保留旧版和 WebKit 快照，安装后比对程序、标识和未改动的数据目录。未用日常计划运行自动化测试。

## 0.10.0-alpha.3 · macOS 一体式侧栏
- typecheck，30 个测试文件、151 项，Web 生产构建、体积门禁及离线构建通过。隔离 Chromium 横屏 1200×780、960×600 实际指针拖动通过，包含 125% 界面缩放。
- WKWebView 双进程核对：侧栏收起后内容左边缘归零，快捷键调整宽度、宽度重置、折叠状态与宽度跨进程保存、底部设置入口、缩放、导入、排期、计时、月周历和导出均通过。实机截图核对了原生红黄绿和展开/收起键对齐、顶部无独立标题栏。
- Apple Silicon APP 和 DMG 构建、镜像校验和、只读挂载 APP 逐文件比较通过。关闭旧版后备份 WebKit 数据及旧 APP，核对升级前后数据目录一致，再启动新版主窗口。未更改应用标识及计划格式。

## 0.10.0-alpha.4 · 固定毛玻璃顶栏
- typecheck、151 项测试、Web 双构建及体积门禁均通过。隔离 WKWebView 验证滚动时顶栏位置、文字不透明、操作按钮点击区域和折叠侧栏后的顶栏定位；真实窗口截图核对背景渐弱过渡。既有日历、导出及重启计时用例通过。
- APP 和 DMG 构建、镜像校验与挂载文件比对通过。安装前保留旧程序和数据快照，安装后核对存储目录未改动并启动独立版。

## 0.10.0-alpha.5 · 顶栏透度与滚动边界
- typecheck、151 项测试通过。隔离 WKWebView 验证垂直边界样式生效、主界面能滚动、起点终点侧栏与顶栏位置不变、顶部操作可点击；实机截图检查两种侧栏状态的渐变毛玻璃。系统未授予合成原生滚轮事件权限，未执行触控板手势回弹实测。
- APP 与 DMG 构建、镜像完整性及挂载比对通过。安装前备份旧程序与数据，核对存储目录未改动后启动新版。

## 0.10.0-alpha.6 · 正文独立回弹
- typecheck、151 项测试、Web 双构建与体积门禁通过。隔离 WKWebView 核对正文可滚动、顶部和底部两处侧栏与顶栏坐标不变、侧栏折叠后顶栏不偏移、切页复位、弹窗锁定以及操作可点击。真实窗口截图核对滚动时的毛玻璃；未手动操作触控板。
- APP/DMG 构建、镜像校验和挂载文件比对通过。备份旧程序与存储，验证存储在安装前后未变化，并启动新版主窗口。

## 0.10.0-alpha.7 · 布局及窗口生命周期
- typecheck 和 WK 双进程测试通过。960×600 横屏下叠加 125% 缩放及 130% 字号，任务筛选栏与收件箱由重叠 8.5 像素恢复为 20 像素间距；鼠标悬停与拖拽不产生蓝条，实际调整宽度通过。
- Rust fmt 及 3 项测试通过。隔离原生窗口使用同一关闭/重开处理：请求关闭后进程与 WebView 保留，收到 macOS Reopen 后同一窗口重新显示，正常退出。已校验 DMG 和挂载文件，备份后安装并启动主窗口。

## 0.10.0-alpha.8 · 短页面边缘回弹
- typecheck、桌面构建与隔离 WK 双进程测试通过。80% 和 125% 缩放下，短页有微小可滚动范围，侧栏与顶栏不跟随移动；长页滚动、切页和弹窗保持原行为。实际任务空页视觉核对通过，触控板手势未实测。
- APP、DMG 文件比对与镜像校验通过；备份原应用和数据后安装并启动，本机计划未修改。

## 0.10.0-alpha.9 · 中文原生菜单
- 隔离 WK 双进程通过；检查六个菜单标题、窗口/帮助系统角色及关闭、退出、粘贴等原生菜单项。已安装程序的 macOS 菜单栏确认显示中文。APP/DMG 校验与挂载内容比对通过，学习存储未改动。

## 0.10.0-alpha.10 · 侧栏过渡
- typecheck、桌面构建、隔离 WK 双进程通过。核对收起与展开中间帧正文和侧栏边缘对齐、折叠不可交互、重启状态及宽度持久化。
- 隔离 Chromium 观察了展开、中间帧、完全收起、反向切换和减弱动态效果。APP/DMG 完整校验、备份并安装，主窗口启动通过。
