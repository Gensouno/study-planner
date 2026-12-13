# 架构
同一 React App → AppContext → TypeScript 业务、排期 Worker、Recharts。Web/PWA 走 IndexedDB 和可选 Supabase；本机 Chrome 版为 local-api 模式，通过 TableSession 和比较版本写入的本地 API 使用独立 CSV 目录，local-offline 离线缓存待补写。教程与游客分区。详见 [表格维护](docs/local-plan-api.md)。不使用归档实验界面。
