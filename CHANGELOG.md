# Changelog

## 4.0.0 — 2026-12-12

运行底座迁移，外观与路径不变（`birthday.muquew.com/xingxing`）。

- 自有服务器（Nginx + systemd + Express + SQLite）退役，改为单个 Cloudflare Worker：Hono API + D1 数据库 + Workers Assets 托管前端，免费额度运行。
- 现有 28 条生日记录完整迁移到 D1。
- 鉴权改为 WebCrypto PBKDF2 + HMAC 会话 cookie；登录限流落 D1，跨实例有效。
- 前端拆分：`App.tsx` 与 `styles.css` 按页面/区块拆开，构建 CSS 哈希不变，视觉零变化。
- 新增 CI：push/PR 跑 typecheck + 测试 + 构建；push main 自动部署（也可手动触发）。
- README 按访客/维护者重写；部署、数据迁移与备份路径更新为 Cloudflare。

## 5.0.0 - 2026-12-12

- 日历订阅：公开 ICS 源（未来三次生日、提前一天提醒），页脚订阅入口
- PWA manifest、分享 meta、安全响应头
- 首页标题去重复（今日生日动态标题）、副题收短、卡片/间距/焦点/动效细节打磨
- ESLint、Playwright E2E（桌面+移动）与 axe 无障碍门禁进 CI
- CONTRIBUTING 新增；README 更新
- 暂缓：英文版（受众与农历核心决定中文单语）、通知/评论/账号（非目标）
