# 星星生日墙

把生日这件小事认真放好。星星生日墙是给共同社群的公共生日网站：访客看今天谁生日、接下来谁生日；管理员在后台维护记录。支持公历和农历（含闰月），公开端温暖，后台端冷静。

线上：<https://birthday.muquew.com/xingxing/>

## 它有什么

- **公开端**：今日星历与今日生日、复制祝福语、未来 30 天提醒、全部生日（列表/日历）、月份视图、五套主题、日历订阅（ICS，提前一天提醒）。手机优先。
- **后台**（`/xingxing/admin`）：记录新增/编辑/隐藏/删除、批量分组打标签、CSV/JSON 导入预览与导出备份、数据巡检、操作日志、站点设置与祝福模板。
- **农历**：闰月生日可选「只在闰月年份展示」或「无闰月时按普通同月展示」；年份可选填，只用于显示年龄。

产品边界和设计规范见 [PRODUCT.md](PRODUCT.md) 与 [DESIGN.md](DESIGN.md)。

## 怎么运行

一个 Cloudflare Worker 全包：Hono API（`/xingxing/api`）+ D1 数据库 + Workers Assets 托管前端。没有自有服务器，免费额度足够。

```bash
npm ci
cp .dev.vars.example .dev.vars   # 本地管理员密码与会话密钥
npm run build
npm run dev:worker               # http://127.0.0.1:8787/xingxing/
```

只改前端时用 `npm run dev`（Vite，API 代理到本地 Worker）。

常用命令：

| 命令 | 作用 |
| --- | --- |
| `npm test` | 单元 + API 集成测试（内存 D1 适配器跑真实 SQL） |
| `npm run typecheck` | 前端与 Worker 两套类型检查 |
| `npm run build` | 构建前端并嵌套到 `dist/xingxing/` |
| `npm run db:migrate:local` | 本地 D1 执行迁移 |
| `npm run deploy` | 构建并部署 Worker（见下） |

## 部署

首次：

```bash
npx wrangler d1 create xingxing-birthday   # 把输出的 database_id 填进 wrangler.toml
npm run db:migrate:remote
npx wrangler secret put ADMIN_PASSWORD    # 只用于创建第一个管理员
npx wrangler secret put SESSION_SECRET    # 长随机字符串
npm run deploy
```

`wrangler.toml` 已把 `birthday.muquew.com` 绑为 custom domain；站点挂在 `/xingxing` 下，给同域名留出其他站点的空间。之后更新就是 `npm run deploy`，或在 GitHub Actions 手动跑 Deploy 工作流（需要仓库 secrets `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`）。Checks 工作流在每次 push/PR 跑类型、测试和构建。

从旧服务器迁移数据：后台导出 JSON，在新站后台导入（替换模式）即可；管理员账号不随数据迁移，由 `ADMIN_PASSWORD` 重新创建。站点设置需在新站后台重新填写。D1 备份用 `wrangler d1 export xingxing-birthday --remote --output backup.sql`。

## 仓库结构

```text
src/client/    React 前端（app/ 按页面拆分，styles/ 分层样式）
src/worker/    Worker：Hono 路由、D1 repository、WebCrypto 鉴权
src/shared/    前后端共享：生日/农历计算、校验、类型、默认设置
migrations/    D1 数据库迁移
wrangler.toml  Worker、Assets、D1 与域名绑定
```

## 许可

个人项目，未声明开源许可。
