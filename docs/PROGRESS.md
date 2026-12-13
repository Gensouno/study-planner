# 工程进度 · 2026-12-13
授权：阶段 0 和 1，公开 Fork 并推送审核后的源码；未授权 Release、真实迁移、替换客户端或阶段 2。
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

阶段 1 的本机 Apple Silicon 预览包对应 c7c049a，验收报告对应 5928462。首次推送这两个提交和 v0.10.0-alpha.1 时，GitHub 拒绝写入 Actions 工作流。恢复开发前先核对远端标签、[本仓库 PR](https://github.com/Gensouno/study-planner/pulls) 和本地验收分支；不要重复初始化或覆盖已有修改。未完成原生实测及云端验收前，继续使用原客户端，勿迁移真实数据。
