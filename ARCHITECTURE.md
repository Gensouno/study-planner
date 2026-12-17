# 架构
同一 React App → AppContext → TypeScript 业务、排期 Worker、Recharts。Web/PWA 走 IndexedDB 和可选 Supabase；本机 Chrome 版为 local-api 模式，通过 TableSession 和比较版本写入的本地 API 使用独立 CSV 目录，local-offline 离线缓存待补写。教程与游客分区。详见 [表格维护](docs/local-plan-api.md)。不使用归档实验界面。

## macOS 测试版 0.10.0-alpha.1
- 入口：`src-tauri/src/main.rs` → `shell.rs` → WKWebView，Tauri 2.13.1，单实例。产品名与启动图标沿用现用版本，独立 ID `io.github.gensouno.studyplanner`。Vite desktop 模式将 `dist-desktop` 嵌入可执行文件；`tauri://localhost/` 是内置协议，不监听 TCP。开发地址 127.0.0.1:1420，dev.json 使用 .dev 后缀。
- `src/main.tsx` 继续渲染原 App。desktop 沿用 localTables 分支，`TableSession` 直接写 WKWebView IndexedDB，单次事务存整个 AppState，不调用浏览器表格接口；不安装 SW、不显示 PWA 安装与更新入口、不发送访问埋点。仍使用原排期模块和 Worker。计时来自持久化的起始时间和累计秒数，而非后台常驻进程。
- 数据库 study-planner-db v1，app 对象仓库，桌面游客键 local-tables:v1，业务 schema 11。Web 游客及 user:<id>、教程数据按 namespace 拆为 state/history/backups/versions，安全副本为 recovery:<namespace>。同名 IndexedDB 在 Chrome 和 WKWebView 中不是同一存储。存储由 WebKit 管理，勿手工操作其目录。
- Web 保留密码认证和可选 Supabase 同步，portableState 排除 replanHistory、conflictBackups、planVersions。桌面构建隔离 VITE_* 配置，未绑定云服务；没有授权的真实账号、反馈附件后端或生产回调配置。桌面不上传游客计划，不把 Web 相对路径指向新服务器。
- `src/platform/documents.ts` 是文件和打印边界。仅本地 main 窗口具有 save_document、print_report；限定后缀、原生保存面板选择位置、同目录临时文件再原子替换。打印报告使用隔离的打印 DOM 和系统打印面板。无通用文件系统、shell、HTTP 插件授权。限制导航、脚本、网络及新窗口；仅固定上游链接可由系统浏览器打开。测试宿主独立于产品，固定合成 profile，禁止用不可信脚本作为其输入。
- macOS 一体式侧栏使用 Tauri Overlay 标题栏与 AppKit 原生红黄绿按钮。仅主窗口的指定空白区域用于拖窗和双击缩放，不增设其他系统权限。宽度及显隐保存在设备本地，不进入学习数据。Web/PWA 不采用此窗体布局。
- macOS 的右侧正文使用独立滚动区，顶栏是其同层的覆盖层。正文通过 [WebKit 的垂直 overscroll containment](https://bugs.webkit.org/show_bug.cgi?id=220139#c29) 保留区内弹性，不把滚动传播给窗口。切换页面重置正文滚动，模态对话框打开时锁定正文。Web 仍使用文档滚动。
