# 星星生日墙

把生日认真放好。给共同社群的公共生日网站：今天谁生日、接下来谁生日、按月份找人，公历与农历（含闰月）一处安放。

线上：<https://birthday.muquew.com/xingxing/>

## 它有什么

- **公开端**：今日星历（公历+农历+星期）、今日生日与一键复制祝福、接下来 N 天、全部生日（搜索/筛选，列表与日历双视图）、按月份浏览、北斗七星、暖纸/清透/夜空三主题、日历订阅（webcal，提前一天提醒）。手机优先，可安装为 PWA。
- **后台**（`/xingxing/admin`）：记录新增/编辑/隐藏/删除、批量分组打标签、CSV/JSON 导入预览与导出备份、数据巡检、操作日志、站点设置与祝福模板。
- **农历**：闰月生日可选「只在闰月年份」或「无闰月按普通同月」；农历三十在小月年份按廿九展示；公历 2 月 29 日非闰年按 2 月 28 日。年份选填，只用于显示年龄。

产品边界见 [PRODUCT.md](PRODUCT.md)，设计系统见 [DESIGN.md](DESIGN.md)，维护见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 怎么运行

一个 Cloudflare Worker 全包：API（`/xingxing/api`）+ D1 + Workers Assets。没有自有服务器，免费额度运行。

```bash
npm ci
cp .dev.vars.example .dev.vars   # 本地管理员密码与会话密钥
npm run build
npm run dev:worker               # http://127.0.0.1:8787/xingxing/
npm run check                    # typecheck + lint + 单元测试 + 构建
npm run test:e2e                 # Playwright 桌面/移动 + axe
```

推 `main` 自动部署（GitHub Actions：检查与 E2E 门禁 → D1 迁移 → 设置 secrets → `wrangler deploy`）。

## 缓存与 D1 额度（刷新不查库）

公开数据只有一个快照接口 `GET /xingxing/api/public/snapshot`，浏览器拿到后本地计算今日/近期/月份，不再逐页请求。

- 每次后台写入（记录/批量/导入/设置）递增 `data_version`，快照带 `ETag: "v{n}"` 与 `Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=86400`。
- 浏览器 5 分钟内刷新：零请求（HTTP 缓存）；过期后带 ETag 条件请求，版本没变返回 304。
- Cloudflare 边缘缓存（`caches.default`）命中时零 D1 查询；未命中先只读 1 行版本号，ETag 相同直接 304；只有版本变化才全量读一次并回填边缘缓存。后台写入同时清除边缘缓存。
- 前端另存 localStorage 快照，打开先渲染、后台校验版本，有新版才替换。

额度账：D1 免费档每天 500 万行读。28 条记录即使完全不缓存、每天 1 万次刷新也只读 28 万行（约 6%）；加缓存后，日常 D1 读基本只剩边缘回填与后台操作，可忽略。ICS 订阅源同理缓存。
