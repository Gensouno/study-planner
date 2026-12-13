# GitHub 开发、上传与发布规范

## 仓库与来源

优先 Fork `yhwlwl/study-planner`，保留 Git 历史与上游关系。默认保持当前项目名；仓库名称由用户确认，后续品牌阶段可调整。origin 为用户自己的仓库，upstream 为原仓库。先 `git status`、`git remote -v`、`git log --oneline -10`、`git branch -vv`、`git diff`、`git diff --cached`，确认所有现有修改与远程关系。若尚无仓库或远程关系不同，给出不覆盖工作树的操作方案，经授权再修改。不要将上游远程当作推送目的地；不强推。

上游此前查明为 AGPL-3.0-or-later，上传前以当前仓库 LICENSE、文件头和依赖许可证复核。保留原版权和许可证，README 注明原项目链接与非官方衍生版身份；按许可证要求保留修改声明和相关日期。分发安装包提供对应完整源码和构建说明；网络服务按许可证提供相应源码入口。商店分发条款单独检查。不得自行将整个衍生项目改为闭源/MIT。

## 每个独立开发步骤的循环

任务记录/Issue → 从正确基线创建任务分支 → 修改 → 测试/构建 → 审查 diff、隐私与许可 → 明确范围 Commit → 授权范围内 Push → PR/自审 → 通过验收合并 main → 更新 CHANGELOG 与进度。

每一步上传 GitHub 的含义：每个可独立理解、可回退的代码增量均提交并推送；不是每次保存文件都发布安装包。未通过测试但需要远程保存的 WIP 可以在授权的任务分支推送，明确标为未验收，不合并稳定分支。阶段结束创建可定位 tag/commit，适合发布且授权时建立 Release；如果尚无远程权限则记录本地 commit 和阻塞，不伪造上传成功。

分支：`main` 为可构建稳定线；`feat/tauri-macos`、`fix/<issue>`、`feat/<feature>`、`design/<scope>`、`feat/windows`、`docs/<topic>`、`refactor/<scope>`、`upstream-sync/<date>`。不要求复杂 Git Flow。合并方式遵循现有仓库规范，保留可追踪历史。

## Conventional Commits

| 类型 | 示例 |
|---|---|
| feat | `feat(desktop): add Tauri macOS target` |
| fix | `fix(timer): restore elapsed time after wake` |
| refactor | `refactor(platform): isolate file export` |
| perf | `perf(scheduler): reduce redundant calculations` |
| style | `style: normalize formatting`（仅格式；用户可见 UI 用 feat/fix 等准确描述） |
| test | `test(storage): cover backup restore` |
| docs | `docs: record macOS migration limitations` |
| build | `build(macos): configure app bundling` |
| ci | `ci: validate desktop builds` |

建议按 SemVer：patch 修复，minor 向后兼容功能，major 不兼容重大变化；0.x 阶段接口与版本仍需明确约定。不要机械套用路线示例版本或覆盖已有 tag。

## 上传前安全检查

- 检查 staged 文件与拟上传历史，排除个人学习数据、真实数据库、备份、截图隐私、`.env` 私密值、Supabase 高权限凭据、签名私钥、证书密码、访问 token、缓存、生成目录等。
- `.gitignore` 不能移除已被追踪的文件或历史泄漏；发现问题停止上传，提示轮换凭据，历史清理方案须授权。保留安全 `.env.example`，不把真实密钥写入日志或文档。
- 首次公开、仓库创建/可见性/remote 更改、正式 Release、生产环境及签名相关操作须用户授权。后续常规 push 仅在已授权仓库、分支与操作范围内进行；权限失效立即报告。

## CI 与 Release

先建立现有 Web 测试构建和 macOS 构建验证，按实际工具链设置 CI；Windows 阶段再加入 Windows runner，其他平台逐步接入。PR 运行适用测试，tag/release 构建与正式发布区分。CI 不能替代真实 Mac/Windows/移动设备验证。Release 记录版本、commit、适用系统和 CPU、已知问题、升级/备份方法、源码、许可证、安装包校验值及签名状态。未签名测试包不得称为正式签名发行版。不要把生产密钥写入 workflow；使用受限凭据和 secrets。

## 长期仓库文档

README（实际实现与安装）、AGENTS（长期规则）、ROADMAP（当前阶段）、CHANGELOG（每版本）、LICENSE（原许可）、CONTRIBUTING（贡献规范），以及 docs/ 下架构、上游来源、技术决策、测试、迁移、后期设计系统。优先更新已有同类文档，不制造多份冲突的路线。
