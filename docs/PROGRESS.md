# 工程进度 · 2026-12-13

**阶段 0 已验收；阶段 1 已完成源码归档，仍处于预览验收。** 继续开发请先读取 [完整报告](ACCEPTANCE-macos-alpha.md)，核对本地状态和远端记录。不要重复导入基线或进入阶段 2。

授权：阶段 0 和 1，公开 Fork 并推送审核后的源码；已按单次授权完成本机迁移和 Chrome 版归档。未授权 Release 或阶段 2。
- B01：基线 dd76d09 / v0.9.3-fork.1，本机快照与 Git bundle 可恢复。测试见 ../TESTING.md。无凭据模式扫描命中，第三方 JS 锁文件许可已核对，保留 AGPL-3.0-or-later、原版权及修改说明。
- B02：docs/project-charter 合入指导包 8 个文件与项目规则；原工作区没有项目 AGENTS.md，不改全局规则。
- B03：已核对公开 [Fork](https://github.com/Gensouno/study-planner) 的 parent 为 [上游](https://github.com/yhwlwl/study-planner)。origin 为该 Fork；upstream 只读。基线测试 146 项、类型检查及两种 Web 构建通过，见 [验证记录](../TESTING.md)。上游与工作区差异见 [决策 D01](../DECISIONS.md)。

## 远端验收记录
2026-12-13，使用 git ls-remote 核对分支和附注标签解引用，以下对象与本机一致。主线仅接收阶段 0；阶段 1 单独评审。版本标签不是 Release。

| 阶段 | 远端分支 | 提交 |
|---|---|---|
| 0 | chore/local-baseline · [v0.9.3-fork.1](https://github.com/Gensouno/study-planner/tree/v0.9.3-fork.1) | dd76d0980aac60795c0e7e40339320cf88b8e090 |
| 0 | docs/project-charter | 7131564ccab035a0e68dfde06e0720b8a9f5693c |
| 1 | feat/tauri-macos | c1ebc33 |
| 1 | feat/macos-documents | af387c5 |
| 1 | test/macos-acceptance | e4769b4 |
| 1 | feat/macos-migration | 4cf24b0 |
| 1 | build/macos-preview · [v0.10.0-alpha.1](https://github.com/Gensouno/study-planner/tree/v0.10.0-alpha.1) | c7c049aa2606de71cab638d2d8d566e5f11540bb |
| 1 | docs/macos-acceptance · 初次验收 | 5928462 |

- B04：[PR #1](https://github.com/Gensouno/study-planner/pull/1) 合入 main（acd83ef），文件树与 7131564 一致。[PR #4](https://github.com/Gensouno/study-planner/pull/4) 更新主线归档文档（e4c542f），未引入桌面代码。
- B05：Git 登录及工作流写入已恢复。M01–M05、验收文档及两个阶段标签均已推送并核对。[草稿 PR #2](https://github.com/Gensouno/study-planner/pull/2) 仅含 M01–M04；以 [完整草稿 PR #3](https://github.com/Gensouno/study-planner/pull/3) 为准。预览包对应 c7c049a，验收更新在 docs/github-archive。
- 阶段 1 本机验证：Web 149 项、Rust 3 项、真实 WKWebView 离线重启和 APP/DMG 核对通过。系统保存与 PDF、睡眠唤醒、升级卸载及授权云环境尚待实测。独立版是唯一日常入口，勿重复导入。

## macOS 封装记录
- M01：feat/tauri-macos，桌面离线壳及独立存储。WK 原生双进程验收已验证 JSON 导入、历史、月周历、目标、统计热力图、编辑、排期 Worker、重启计时与暂停。首次预编译因桌面资源尚未生成而失败，补齐独立构建后通过。文件导出与打印见 M02。
- M02：feat/macos-documents（前置 M01 c1ebc33），仅主窗口文档保存与打印命令。测试宿主宏重名与按钮文案定位已修正。Rust 3 项、clippy、类型、Web 13 项及真实 WK 双进程测试通过；打印在请求边界使用测试接收器，未操作系统面板。
- M03：test/macos-acceptance，Chrome 已完全退出、开发端口及原计划服务未运行时实启原生包，核对原 UI。隐藏测试窗口首次重测超时；仅测试宿主禁用后台节流并输出步骤，限制出站 TCP/UDP 后 WK 双进程重启通过。CLI 自动补全 Cargo 依赖空特性列表。
- M04：feat/macos-migration，桌面导入先验证版本/引用，保留完整历史，防止在过时预览上覆盖；不自动读取任何个人数据。合成导入拒绝、重复导入、确认覆盖后撤销、版本差异和手动录入通过。
- M05：build/macos-preview；PR 限只读权限，分 Web 和 macOS 验证，不发布；打包含 LICENSE，不调用签名身份。干净源码安装 Web 29 文件 149 项、双构建及体积门禁通过；Rust fmt、clippy、3 项、禁止 TCP/UDP 外连的 WK 双进程验证、APP/DMG 生成和镜像只读挂载核对通过。工作流 YAML 解析通过；首次核对 PR #3 时，GitHub Actions 未返回运行记录。
- M06：docs/macos-cutover，已核对源表格和目标空间、导入后逐项比对、WK 进程重启回读及安装版冷启动。旧按需服务已停用，Chrome 启动器与回退说明已归档。实验归档另行移除。仅本机保存迁移证据。
- U01：按指定范围移除侧栏仓库入口，保留同步状态、折叠按钮及使用教程中的源码链接。
- U02：feat/display-settings，按指定范围更新独立版至 0.10.0-alpha.2。颜色模式保持原有行为，字号、字体与缩放按设备记忆。已核对安装包和旧版回退副本；具体测试见 TESTING.md。没有变更计划 schema 或进入下一开发阶段。
- U03：feat/macos-sidebar，按指定范围实现 macOS 一体式侧栏和系统窗口控制；可调宽、完全折叠、底部设置。版本 0.10.0-alpha.3，保持独立版标识、存储与业务功能。验收见 TESTING.md，未开启下一阶段。
- U04：feat/macos-frosted-topbar，独立版共用顶栏在滚动时固定，渐弱毛玻璃仅作用于背景；0.10.0-alpha.4。侧栏布局和计划数据不变。
- U05：fix/macos-scroll-edges，降低顶栏底色不透明度并禁用滚动边界回弹；0.10.0-alpha.5。学习数据及原有滚动、侧栏和顶栏操作不变。
- U06：fix/macos-content-elasticity，正文使用独立滚动区，恢复区内边缘弹性，系统窗口、侧栏和顶栏不参与回弹；0.10.0-alpha.6。
- U07：fix/macos-task-toolbar-layout，侧栏拖拽不再显示蓝条或悬停提示；任务筛选栏按真实顶栏定位，修复与任务收件箱重叠。隔离 WK 与横屏放大验证通过。
- U08：fix/macos-window-lifecycle，原生关闭事件只隐藏主窗口；Dock 的重新打开事件恢复原窗口，保留显式退出。与 U07 随 0.10.0-alpha.7 交付。
- U09：fix/macos-short-page-bounce，共用正文滚动区在短页保留最小滚动距离，以启用 WebKit 区内回弹。不改变长页、窗口、侧栏和顶栏的滚动范围；0.10.0-alpha.8。
- U10：fix/macos-chinese-menu，macOS 原生菜单使用简体中文标签，保留系统命令角色、窗口生命周期与快捷键。0.10.0-alpha.9。
- U11：feat/macos-sidebar-animation，250 毫秒侧栏折叠/展开过渡，正文和开关同步；折叠后保留零占位，拖动调宽与减弱动态效果不走动画。0.10.0-alpha.10。
- U12：feat/xujin-brand，按用户指定将应用和项目品牌更名「序进 · XUJIN」，同步 App/Dock、菜单及 Web/PWA。应用标识、存储路径、上游来源及许可保留。0.10.0-alpha.11。
- U13：GitHub 首页通过 PR #5 更新为「序进 · XUJIN」，默认主线仍保留基线代码。独立 macOS 品牌更新保留在预览分支与现有草稿 PR。
- U14：按用户指定替换为极简黑白图标。原生、应用内、网页与 GitHub 首页使用同一图形；应用标识和存储不变。
- U15：侧栏采用放大的黑白图标和「序进XUJIN」字标；保留计划名、侧栏折叠与宽度设置。应用、网页及 GitHub 首页同步名称和图标，仓库地址与本机应用标识不变。
- U16：macOS 侧栏开关按原生窗口按钮的实际中心定位。启动、移动到不同缩放的屏幕和调整窗口时重读坐标。
- U17：「设置 → 外观」包含显示和侧栏布局。布局自定义单独存本机，不进入计划、同步或导出；颜色模式和现有缩放、字体的保存行为不变。
- U18：README 改为先展示 Fork 的改进，区分预览源码、本地浏览器运行和原作者在线体验。Fork 尚未启用 GitHub Pages。已在临时目录以 `/xujin/` 为基路径构建：资源与 PWA scope 指向子路径，但 manifest 的启动入口仍为 `/`；上线前需校正入口，并处理静态站点不可用的访问日志接口。未创建或部署任何公开站点。
- U19：README 补充以开放表格协作的两条路径：聊天 AI 生成清单后预览导入；有本机权限的 Agent 在表格模式中读版本、预览和提交。明确独立版不跟旧 CSV 同步。
- U20：macOS 首次运行及重置使用最窄侧栏（184）和 90% 缩放；升级时不改写用户偏好。0.10.0-alpha.15。
- U21：README 加入 v0.10.0-alpha.15 的 macOS 今日页实截。截图来自独立 WebKit 测试配置，使用合成任务和学习记录。
- U22：侧栏首次使用及恢复默认时图标居上，应用名称和计划名称在下；保留已保存的布局。0.10.0-alpha.16。
- U23：README 更新 macOS 今日和月历预览。使用 v0.10.0-alpha.16 隔离 WebKit 与示例计划，合成窗口时保留原生红黄绿按钮；已目视核对页面、导航和按钮。
