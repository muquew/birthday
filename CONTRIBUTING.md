# 贡献与维护

星星生日墙 6.0.0：React 19 + Hono Worker + D1，挂在 `birthday.muquew.com/xingxing`（同域名给其他站点留位）。

## 快速开始

```bash
npm ci
cp .dev.vars.example .dev.vars
npm run build && npm run dev:worker   # http://127.0.0.1:8787/xingxing/
npm run check                         # typecheck + lint + 单元测试 + 构建
npm run test:e2e                      # Playwright 桌面/移动 + axe
```

## 架构

- `src/shared/` 前后端共享契约：`model.ts` 类型、`calendar.ts` 公历/农历计算（唯一出处）、`validate.ts` zod 校验与默认设置。
- `src/worker/` Hono API：`routes.ts` 路由、`store.ts` D1 存取与版本号、`auth.ts` PBKDF2+HMAC 会话+限流、`transfer.ts` 导入导出、`audit.ts` 巡检、`ics.ts` 订阅源、`db.ts` 冷启动建表与首个管理员。
- `src/client/` React 前端：公开页只吃 snapshot 本地计算；`styles.css` 单一设计系统（三主题 token）；后台路由懒加载。

## 缓存红线（别改坏）

公开读路径不许逐请求查 D1。`data_version`（site_settings）是唯一版本源：任何后台写操作必须递增版本并清除 snapshot/ICS 边缘缓存；snapshot/ICS 必须带 ETag `"v{n}"` 与 `max-age=300, s-maxage=3600, stale-while-revalidate=86400`；条件请求版本相同返回 304 且至多读 1 行版本号；后台/鉴权响应一律 `no-store`。额度推算见 README。

## 数据与安全

- 数据只进 D1；schema 变更走 `migrations/` 新文件，不改旧迁移；冷启动 `CREATE TABLE IF NOT EXISTS` 与迁移保持一致。
- 公开端只展示 `visible` 记录，且不下发备注/审计字段；年份仅在 `displayAge` 时下发。
- 密码 PBKDF2-SHA256（`pbkdf2$迭代$盐$哈希`），会话 cookie `xingxing_admin_session`（HttpOnly、SameSite=Lax、Path=/xingxing）；登录失败限流落 D1。
- secrets 只走 `wrangler secret put` / GitHub Secrets：`ADMIN_PASSWORD`、`SESSION_SECRET`，不进仓库。

## 发版

推 `main` 自动部署（检查+E2E 门禁、迁移、secrets、deploy）。打标签 `vX.Y.Z` 前同步 `package.json` 版本与 `CHANGELOG.md`。

## 文案与设计

中文单语（受众是中文社群，农历为核心）。页面文字只帮使用当前界面，逻辑与限制收进文档；改视觉后桌面+移动截图自查。设计 token 与主题见 DESIGN.md。
