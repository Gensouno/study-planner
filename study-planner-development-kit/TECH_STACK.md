# 技术栈与架构决策

## 当前技术选择

| 层 | 技术 | 当前决策 |
|---|---|---|
| 原生容器 | Tauri 2 | 当前采用 |
| 原生代码 | Rust | 按需使用，保持薄层 |
| macOS 渲染 | 系统 WKWebView | 当前采用，不依赖 Chrome |
| 前端 | 现有 React、TypeScript | 保留实际项目版本 |
| 构建 | Vite、现有包管理器 | 保留 Web/PWA 构建 |
| 调度 | 现有 TypeScript 算法、Web Worker | 不重写 |
| 数据 | IndexedDB、现有访问层 | 保留，先验证持久化 |
| 云端 | 现有 Supabase Auth/PostgreSQL/同步 | 保留，核实具体实现 |
| 图表 | 现有 Recharts（以实仓为准） | 保留 |
| UI | 现有组件及样式 | 封装阶段冻结 |
| 测试 | 项目现有测试、Rust 测试 | 增量补足；真实 WebView 测试 |
| 版本管理 | Git、GitHub | 每个独立修改提交与授权上传 |
| CI | GitHub Actions | 按阶段接入，不擅自发布 |

不强行固定未经兼容性验证的次版本、不升级无关依赖。SQLite、Zod、Playwright、新组件库、Design Tokens、原生插件等仅在已有或阶段需求明确时保留/引入。Tauri Updater 暂不强制引入，移动端 Capacitor 为备选而非并行架构。

## 架构

```text
现有 React/TypeScript 业务与 UI
  ├─ 调度引擎、Web Worker、任务/目标/计划、统计
  ├─ IndexedDB、现有同步层 → Supabase（可选联网）
  └─ 小型平台适配边界（按实际需求增量建设）
        ├─ Web / PWA：Vite + Service Worker
        └─ Tauri 2：本地前端资源 + Rust + 系统 WebView
              ├─ macOS WKWebView（当前）
              ├─ Windows WebView2（后续）
              ├─ Linux WebKitGTK（后续）
              ├─ iOS/iPadOS WKWebView（后续）
              └─ Android System WebView（后续）
```

建议增加 `src-tauri/` 与必要的 `src/platform/`，不强制移动现有业务文件。复用同一数据模型、业务规则和调度，不为每个平台建独立业务实现。Web 端不得无条件调用 Tauri IPC；原生窗口/菜单/文件/通知/计时等平台功能通过窄接口按需接入。不要预先安装尚未使用的移动插件或生成多平台项目。

## macOS 封装实施边界

1. 检查 macOS、CPU 架构、Xcode CLI、Rust stable、Node 与锁文件，按项目实际包管理器接入 Tauri 2 CLI/API/crates。若环境不是 Mac，明确不能完成 Mac 实机验证。
2. 在原项目初始化 `src-tauri`，避免脚手架覆盖。使用独立 desktop build mode/目录；`frontendDist` 指向真实输出；`devUrl` 仅用于开发。保留原 Web 命令语义，桌面模式禁用 PWA 注册与更新入口。静态资源、路由、Worker、相对 API 逐项验证。
3. 采用稳定 bundle identifier、固定生产数据位置与原生版本号；真实开发/正式数据隔离。仅因品牌名称更改不得更换标识。验证跨版本覆盖安装不丢数据。
4. 生产包不依赖远程 UI、Chrome 或本地开发服务；只允许必要网络访问（例如 Supabase）；支持游客离线核心业务。初期尽量保持原有页面外观。
5. 最小 capabilities、严格 CSP、有限 IPC 和文件权限。外链使用默认浏览器，禁止任意远程页面获得原生 IPC；认证回调如有，按实际认证方式验证 PKCE、回调来源与会话。前端不得包含 service_role、私钥、真实凭据。
6. Chrome PWA 与原生 WebView 存储隔离；使用应用级备份/导入，不读取或修改 Chrome 私有数据文件。验证完整历史、游客/账号空间、冲突及恢复；真实迁移由用户授权。
7. 专注计时先保持当前功能并验证睡眠/唤醒、进程退出、重启，必要时以持久化状态和时间戳修复；后续系统集成阶段再考虑后台/tray/系统通知。不能假设移动系统后台持续运行，也不能假设退出进程后 Rust timer 继续。

## 后续跨平台技术与产物

| 平台 | 运行层 | 目标产物 | 特别风险 |
|---|---|---|---|
| macOS | Tauri 2 / WKWebView | .app / .dmg | WebKit、签名公证、数据隔离 |
| Windows | Tauri 2 / WebView2 | .msi / .exe | WebView2、DPI、路径、安装权限 |
| Linux | Tauri 2 / WebKitGTK | AppImage / DEB / RPM（按需） | 发行版依赖、系统 WebKit |
| iOS/iPadOS | Tauri 2 / WKWebView | TestFlight / App Store | 签名、生命周期、触控和商店条款 |
| Android | Tauri 2 / Android WebView | APK / AAB | 系统版本、权限、后台限制 |
| Web | React/Vite/PWA | Web 构建 | Service Worker、存储与浏览器差异 |

每个平台按阶段单独验证。Tauri 插件并非全部支持所有平台；引入前查对应官方文档及锁定版本。若移动端关键瓶颈无法合理解决，可另行评估 Capacitor；仍共享业务核心。AGPL 与应用商店条款兼容性须在发布前专项核实。

## 官方技术入口（实施时核对对应版本）

- https://v2.tauri.app/start/prerequisites/
- https://v2.tauri.app/start/create-project/
- https://v2.tauri.app/start/frontend/vite/
- https://v2.tauri.app/security/capabilities/
- https://v2.tauri.app/reference/webview-versions/
- https://v2.tauri.app/distribute/
- https://v2.tauri.app/plugin/
- https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks
- https://www.gnu.org/licenses/agpl-3.0.html
