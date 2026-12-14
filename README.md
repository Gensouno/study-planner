# 序进XUJIN

<img src="docs/images/xujin.png" width="152" alt="序进XUJIN 黑白阶梯图标">

把课程、练习和备考目标拆成每天能执行的任务。序进XUJIN 从 [yhwlwl/study-planner](https://github.com/yhwlwl/study-planner) 分叉，延续原项目「先收集、再排期、按真实进度修复计划」的做法，着重改进录入、日常执行和 macOS 本机体验。

## 在原项目基础上改进了什么

- **macOS 独立版。** 使用 Tauri 2 和系统 WebKit 打包，打开应用就能用，不需要启动 Chrome 或本地服务。原生中文菜单、可调宽并完全收起的侧栏、固定毛玻璃顶栏；关窗后可从 Dock 重新打开，`⌘Q` 完全退出。
- **导入时就分清任务、任务组和目标。** 一节网课、一次练习是可以单独打卡和计时的任务；一个单元可以先建为空任务组；「完成第一轮复习」则记录为目标。粘贴清单或导入表格时可逐行选类型，独立任务不用先建组。确认后再纳入计划。
- **在执行现场改任务。** 独立版「今日」可从任务标题或齿轮进入设置，调整日期、预计时长和所属任务组。「已完成」单独收起。月历和周历保留每日负载条，点任务打开居中设置窗口，点外侧空白关闭。
- **用热力图复盘。** 按月切换查看实际学习时长或工作量完成率；点某天可查看当日明细，区分未安排、已计划和已发生的学习。
- **外观按设备调整。** 在「设置 → 外观」修改界面缩放、文字大小和字体，或调整图标、应用名称和计划名称的布局、大小和显隐。侧栏预览实时更新，布局不会改写计划名称。
- **独立版本地备份与恢复。** 导入 JSON 前可预览将受影响的数据，确认后才覆盖；同版本备份保留计划版本和执行历史，并可撤销本次覆盖。详见[迁移与回退](MIGRATION.md)。

批量录入、容量和期限约束、尽量少改动已有排期、锁定与手动安排保护，以及先预览再确认，都是沿用的原项目能力。序进XUJIN 没有用另一套排期流程取代它们。

## 从哪里开始

| 想做什么 | 从这里开始 |
| --- | --- |
| 构建序进XUJIN 的 macOS 预览版 | 使用 [`v0.10.0-alpha.14` 源码](https://github.com/Gensouno/xujin/tree/v0.10.0-alpha.14) 或 [开发预览分支](https://github.com/Gensouno/xujin/tree/docs/github-archive)。`main` 保留已验收的基线，桌面源码在预览分支。 |
| 在浏览器里试用序进XUJIN | 本 Fork 尚未发布在线演示，可用下面的命令本地运行。 |
| 体验原作者的在线版 | [原项目在线体验](https://study-planner.yhwlwl.xyz)，由上游维护，与本 Fork 的版本和数据独立。 |

### 浏览器本地运行

在[预览源码](https://github.com/Gensouno/xujin/tree/v0.10.0-alpha.14)的根目录运行：

```sh
npm ci
npm run dev
```

打开终端显示的地址，用游客模式或「使用教程」试用，无需配置 Supabase。要预览生产构建，运行 `npm run build` 后再运行 `npm run preview`。

### 构建 macOS 应用

需要 macOS、Node.js、Rust stable 和 Xcode Command Line Tools。在预览源码根目录运行：

```sh
npm ci
npm run desktop:build
```

APP 和 DMG 位于 `src-tauri/target/release/bundle/{macos,dmg}`。当前是 Apple Silicon 本地预览，未使用 Developer ID 签名或公证；没有正式安装包发布。开发调试可用 `npm run desktop:dev`。

## 学习数据放在哪里

- **独立版和浏览器各存各的。** macOS 预览将数据保存在本机 WebKit 存储中，浏览器游客计划保存在当前站点的 IndexedDB。全新安装不会自动读取 Chrome 中的旧表格；请先备份，再按[迁移与回退](MIGRATION.md)操作。
- **网页同步是可选的。** 接入独立 Supabase 后端是另一项部署工作。独立版预览未绑定线上账号服务，游客计划不会自动上传。
- **只测试时用演示数据。** 在线试用如果开放，也应使用独立站点和合成数据，不放入个人计划、备份或密钥。

## 开发文档

[进度](https://github.com/Gensouno/xujin/blob/docs/github-archive/docs/PROGRESS.md) · [变更日志](https://github.com/Gensouno/xujin/blob/docs/github-archive/CHANGELOG.md) · [开发路线](ROADMAP.md) · [架构](https://github.com/Gensouno/xujin/blob/docs/github-archive/ARCHITECTURE.md) · [测试记录](https://github.com/Gensouno/xujin/blob/docs/github-archive/TESTING.md)

## 来源与许可

原项目：[Study Planner](https://github.com/yhwlwl/study-planner)，Copyright (c) 2026 yhwlwl。序进XUJIN 保留原作者版权声明，按 [AGPL-3.0-or-later](LICENSE) 分发。
