# 最新项目开发约束（合并片段）

- 以用户已修改的工作树为唯一基线；保留原作者提交历史、版权、许可证及用户修改。不得未经授权 reset/clean/stash、强推、删除历史或覆盖未提交工作。
- 顺序：基线 → Tauri 2 macOS 封装 → Bug 修复 → 功能改进 → UI/品牌 → macOS 稳定版 → Windows → 其他平台。一次只执行当前阶段；封装阶段只做必要兼容性改动，不提前换 UI/品牌/数据库或接入其他平台。阶段验收后由用户决定何时继续。
- 采用 Tauri 2/Rust、现有 React/TypeScript/Vite，保留 IndexedDB、Supabase、Web Worker、PWA 和业务核心。原生能力和 Web 实现隔离；避免为未开始的平台过度抽象。桌面生产包使用本地资源，不依赖 Chrome、开发服务器或在线网页外壳。
- 数据安全优先：先备份再迁移，验证 schema、账号归属、冲突、数据完整性与回滚。Chrome 与原生 WebView 存储独立；禁止直接修改 Chrome 私有数据库、静默覆盖或默认上传游客数据。原应用未通过迁移验收前不得卸载。
- 不弱化类型检查、测试、安全边界或核心功能以换取构建通过；遵循最小 Tauri capabilities、严格 CSP、受限 IPC、敏感配置隔离。Web 和原生端均应回归测试；实际 WKWebView 测试不能用 Chromium/jsdom 结果替代。
- 每个独立修改：任务记录 → 分支 → 实施 → 测试 → diff/敏感信息审查 → Commit → 授权范围内 Push；验收后合并 main。阶段里程碑记录版本标签、变更日志和 Release（适合发布且已授权时）。未通过的任务可在授权分支保留，不得标记稳定。
- 首次公开、远程仓库变更、正式发布、生产数据/配置变更和不可逆操作需明确授权；不得将个人学习记录、备份、环境变量、签名凭据或私密信息上传。发现历史泄漏先停止上传并报告；不得自行改写历史。
- 每次结束更新进度、实际测试及阻塞，区分已完成、未验证、失败、待授权。新会话先读项目记录恢复上下文，不重复已验收任务。
- 最新路线详见本包 ROADMAP.md、TECH_STACK.md、GITHUB_WORKFLOW.md、ACCEPTANCE.md。如之前指导包与新阶段顺序冲突，以本包为准；原安全、数据和回归约束保留。

## 本仓库执行细则
- 恢复顺序：先读 docs/PROGRESS.md、ROADMAP.md、DECISIONS.md、TESTING.md、MIGRATION.md 和最近 Git 记录，再核实实际工作树。总纲位于 study-planner-development-kit/；历史交接和规划不改变阶段顺序。
- 每项有独立意义的任务单独编号、分支、自审、测试、Conventional Commit、授权推送。检查正确性、数据、兼容、性能、稳定性、维护性、自动化测试、平台及许可证。通过验收再合入 main；按 SemVer 归档，Release 单独取得授权。
- upstream 只读；origin 仅为已确认的用户 Fork。不得上传本机路径、个人记录、密钥、真实迁移样本或原始诊断日志。只在隔离数据、端口和浏览器配置下测试；不要停止用户服务或改动日常客户端。
- 保持产品名「序进 · XUJIN」（原「学习计划」）、原应用标识、横屏、居中弹窗及点外关闭；保留任务/任务组/目标区别、手动排期、计时和历史。禁止用实验版 LocalWorkspace 替换。当前只做 0、1，未获新指示不得开始阶段 2。
- 同步维护 README、ROADMAP、CHANGELOG、ARCHITECTURE、DECISIONS、TESTING、MIGRATION、进度及真实 GitHub 交付状态。每阶段报告列出验证、问题、回滚、产物及授权条件。
- 已切换的 Mac 以独立版 WKWebView 为唯一日常数据源。旧 CSV、Chrome 缓存和 plan CLI 不与其同步，不可用来改现行计划或重放迁移。同标识副本可能共享日常数据，回归必须使用隔离标识及 profile。
