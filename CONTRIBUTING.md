# 维护

React + Hono Worker + D1，挂在 `birthday.muquew.com/xingxing`。产品与设计判断见 [docs/product.md](docs/product.md)、[docs/design.md](docs/design.md)，这里只写动手要知道的。

## 跑起来

```bash
npm ci
cp .dev.vars.example .dev.vars
npm run build && npm run dev:worker   # http://127.0.0.1:8787/xingxing/
```

## 命令

| 命令 | 做什么 |
| --- | --- |
| `npm run dev` | 前端开发，API 代理到 8787 |
| `npm run dev:worker` | 本地 Worker + D1 |
| `npm run check` | 类型、lint、测试、版本校验、构建 |
| `npm run test:e2e` | 桌面与手机端到端，含三主题无障碍 |
| `npm run assets:brand` | 从脚本母版重生成 logo 全套图 |
| `npm run assets:screenshots` | 重生成 README 截图（虚构数据） |
| `npm run deploy` | 手动部署 |
| `npm run db:migrate:local` / `:remote` | D1 迁移 |

改了界面或 logo，截图重跑一遍。图片不要手改，改生成脚本。

## 代码在哪

- `src/shared/` 模型、历法计算、校验——前后端共用，历法只此一处。
- `src/worker/` API、D1 存取、登录会话、导入导出、巡检、订阅源。
- `src/client/` 前端。公开页只吃一份快照，在浏览器里算日子。

## 不能改坏的

公开读路径不逐请求查 D1。后台每次写入递增 `data_version` 并清边缘缓存；快照与订阅源带 ETag，版本没变就 304，刷新基本不耗额度。后台与登录响应一律不缓存。

- 数据只进 D1；改表结构加新迁移，不改旧的。
- 公开端只下发公开记录，不带备注；年份只在显示年龄时下发。
- 密钥只走 GitHub Secrets / `wrangler secret put`，不进仓库。

## 上线

推 `main` 自动部署，这就是上线。不发 GitHub Release。改动值得记一笔时，升 `package.json` 版本并在 `CHANGELOG.md` 写用户能感知到的变化；`vX.Y.Z` 标签可打可不打，只作版本标记。

提交按块来，Conventional Commits。依赖每月分组更新，大版本单独看。

个人非商用，见 [LICENSE](LICENSE)。
