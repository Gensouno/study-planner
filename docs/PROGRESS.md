# 工程进度 · 2026-12-13
当前停在阶段 1 测试版，版本 v0.10.0-alpha.1，分支 docs/github-archive；本地和远端 main 为已测试的阶段 0，未将部分验收的预览版合入。下次先查 git status -sb、git log --oneline -10、git branch -vv、git remote -v 和实际 Fork 权限。不得重复导入基线或擅自开启阶段 2。

授权：阶段 0 和 1，公开 Fork 并推送审核后的源码；未授权 Release、真实迁移、替换客户端或阶段 2。
- B01：基线 dd76d09 / v0.9.3-fork.1，本机快照与 Git bundle 可恢复。测试见 ../TESTING.md。常见密钥模式扫描无命中，第三方 JS 锁文件许可已核对，保留 AGPL-3.0-or-later、原版权及修改说明。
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

- B04：[PR #1](https://github.com/Gensouno/study-planner/pull/1) 合入 main（acd83ef），树与 7131564 完全一致。[草稿 PR #2](https://github.com/Gensouno/study-planner/pull/2) 仅含 M01–M04，不合入主线。详见 [验收报告](ACCEPTANCE-macos-alpha.md)。
- 待上传：B03 记录 e0c17bd、M05 c7c049a 及标签 v0.10.0-alpha.1、原报告 5928462、本分支 docs/github-archive。GitHub 先拒绝工作流权限，随后本机 Git 登录失效。待恢复有工作流写权限的登录后，核对远端分支再推送；不改写提交或移动标签。

## macOS 封装记录
- M01：feat/tauri-macos，桌面离线壳及独立存储。WK 原生双进程验收已验证 JSON 导入、历史、月周历、目标、统计热力图、编辑、排期 Worker、重启计时与暂停。首次预编译因桌面资源尚未生成而失败，补齐独立构建后通过。文件导出与打印见 M02。
- M02：feat/macos-documents（前置 M01 c1ebc33），仅主窗口文档保存与打印命令。测试宿主宏重名与按钮文案定位已修正。Rust 3 项、clippy、类型、Web 13 项及真实 WK 双进程测试通过；打印在请求边界使用测试接收器，未操作系统面板。
- M03：test/macos-acceptance，Chrome 已完全退出、开发端口及原计划服务未运行时实启原生包，核对原 UI。隐藏测试窗口首次重测超时；仅测试宿主禁用后台节流并输出步骤，限制出站 TCP/UDP 后 WK 双进程重启通过。CLI 自动补全 Cargo 依赖空特性列表。
- M04：feat/macos-migration，桌面导入先验证版本/引用，保留完整历史，防止在过时预览上覆盖；不自动读取任何个人数据。合成导入拒绝、重复导入、确认覆盖后撤销、版本差异和手动录入通过。
- M05：build/macos-preview；PR 限只读权限，分 Web 和 macOS 验证，不发布；打包含 LICENSE，不调用签名身份。干净源码安装 Web 29 文件 149 项、双构建及体积门禁通过；Rust fmt、clippy、3 项、禁止 TCP/UDP 外连的 WK 双进程验证、APP/DMG 生成和镜像只读挂载核对通过。工作流 YAML 解析通过，未在 GitHub 执行。
