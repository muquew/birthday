# 贡献与维护

星星生日墙：React 19 + Hono Worker + D1，挂在 `birthday.muquew.com/xingxing`（同域名给其他站点留位）。产品基准见 [docs/product.md](docs/product.md)，设计系统见 [docs/design.md](docs/design.md)。

## 快速开始

```bash
npm ci
cp .dev.vars.example .dev.vars   # 本地管理员密码与会话密钥
npm run build && npm run dev:worker   # http://127.0.0.1:8787/xingxing/
```

## 命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | Vite 前端开发（API 代理到 8787） |
| `npm run dev:worker` | wrangler 本地 Worker + D1 |
| `npm run check` | typecheck + lint + 单元/集成测试 + 版本同步校验 + 构建 |
| `npm run assets:brand` | 运行 `scripts/generate-brand-assets.mjs`，从 B2d 星尘蜡滴 SVG 母版重新生成 favicon/PWA/OG/海报/社交预览全套（勿手改图片；改 logo 改脚本 + BrandMark 几何并保持同步） |
| `npm run assets:screenshots` | 运行 `scripts/generate-screenshots.mjs`，本地起 Worker+虚构数据重生成 README hero/年册/移动截图（改 UI/logo 后必跑） |
| `npm run test:e2e` | Playwright 桌面/移动 + 三主题 axe + 关键交互流 |
| `npm run build` | 构建前端并嵌套到 `dist/xingxing/` |
| `npm run deploy` | 构建后 `wrangler deploy`（手动） |
| `npm run db:migrate:local` / `:remote` | 应用 D1 迁移 |
| `npm run version:sync -- --check` | 校验 CHANGELOG 有与 package.json 版本一致的章节（CI 跑） |

## 架构

- `src/shared/` 前后端共享契约：模型类型、公历/农历计算（唯一出处）、zod 校验与默认设置。
- `src/worker/` Hono API：路由、D1 存取与版本号、PBKDF2 + HMAC 会话与限流、导入导出、巡检、ICS 订阅源、冷启动建表。
- `src/client/` React 前端：公开页只吃 snapshot 本地计算；`styles.css` 单一设计系统（三主题 token）；后台路由懒加载；lunar/vendor 分包。

## 缓存红线（别改坏）

公开读路径不许逐请求查 D1。`data_version`（site_settings）是唯一版本源：任何后台写操作必须递增版本并清除 snapshot/ICS 边缘缓存；snapshot/ICS 必须带 ETag `"v{n}"` 与 `max-age=300, s-maxage=3600, stale-while-revalidate=86400`，客户端与 service worker 以 `no-cache` 重校验（设置保存后立即生效）；条件请求版本相同返回 304 且至多读 1 行版本号；后台/鉴权响应一律 `no-store`。

额度账（2026-12 核对 Cloudflare 免费档）：D1 每天 500 万行读、Worker 每天 10 万请求。几十条记录即使完全不缓存、每天 1 万次刷新也只读约 6% 的行数额度；加版本化缓存后，日常 D1 读基本只剩边缘回填与后台操作。

## 数据与安全

- 数据只进 D1；schema 变更走 `migrations/` 新文件，不改旧迁移；冷启动 `CREATE TABLE IF NOT EXISTS` 与迁移保持一致。
- 公开端只展示 `visible` 记录，且不下发备注/审计字段；年份仅在 `displayAge` 时下发。
- 密码 PBKDF2-SHA256（`pbkdf2$迭代$盐$哈希`），会话 cookie `xingxing_admin_session`（HttpOnly、SameSite=Lax、Path=/xingxing）；登录失败限流落 D1。
- secrets 只走 `wrangler secret put` / GitHub Secrets：`ADMIN_PASSWORD`、`SESSION_SECRET`，不进仓库。安全问题见 [SECURITY.md](SECURITY.md)。

## 发版

推 `main` 自动部署（GitHub Actions：检查 + E2E 门禁 → D1 迁移 → 设置 secrets → `wrangler deploy`）。发版时：

1. 改 `package.json` 版本，`CHANGELOG.md` 写面向用户的变化，`npm run version:sync -- --check` 通过。
2. 推 `main`，等部署绿、线上验证。
3. 打标签 `vX.Y.Z` 并建 Release（说明取 CHANGELOG 对应段 + 截图）；只保留当前大版本的标签，旧标签与 Release 清理掉。

提交用 Conventional Commits，按块提交。dependabot 每月分组 minor/patch，major 单独评估。

## 文案与设计

中文单语（受众是中文社群，农历为核心）。Clean page：页面文字只帮使用当前界面，逻辑与限制收进文档；不复述标题、不重复同一信息。改视觉后桌面 + 移动、三主题截图自查（清单见 docs/design.md），再跑 E2E。

## 许可

个人非商用，见 [LICENSE](LICENSE)。贡献即同意你的改动按同一许可发布。
