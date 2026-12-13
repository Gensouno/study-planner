# 工程进度 · 2026-12-13

**阶段 0 已验收；阶段 1 已完成源码归档，仍处于预览验收。** 继续开发请先读取 [完整报告](https://github.com/Gensouno/study-planner/blob/docs/github-archive/docs/ACCEPTANCE-macos-alpha.md)，核对本地状态和远端记录。不要重复导入基线或进入阶段 2。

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
| 1 | build/macos-preview · [v0.10.0-alpha.1](https://github.com/Gensouno/study-planner/tree/v0.10.0-alpha.1) | c7c049aa2606de71cab638d2d8d566e5f11540bb |
| 1 | docs/macos-acceptance · 初次验收 | 5928462 |

- B04：[PR #1](https://github.com/Gensouno/study-planner/pull/1) 合入 main（acd83ef），文件树与 7131564 一致。后续基线记录仅更新文档。
- B05：Git 登录及工作流写入已恢复。M01–M05、验收文档及两个阶段标签均已推送并核对。[草稿 PR #2](https://github.com/Gensouno/study-planner/pull/2) 仅含 M01–M04；以 [完整草稿 PR #3](https://github.com/Gensouno/study-planner/pull/3) 为准。预览包对应 c7c049a，验收更新在 docs/github-archive。
- 阶段 1 本机验证：Web 149 项、Rust 3 项、真实 WKWebView 离线重启和 APP/DMG 核对通过。系统保存与 PDF、睡眠唤醒、升级卸载及授权云环境尚待实测。继续使用原客户端，勿迁移真实计划。
