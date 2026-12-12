# 贡献与维护

星星生日墙 5.0.0：React 19 + Hono Worker + D1，挂在 `birthday.muquew.com/xingxing`。

## 快速开始

```bash
npm ci
cp .dev.vars.example .dev.vars
npm run build && npm run dev:worker   # http://127.0.0.1:8787/xingxing/
npm run check                         # typecheck + lint + 单元测试 + 构建
npm run test:e2e                      # Playwright 桌面/移动 + axe
```

## 架构与红线

- `src/shared/` 前后端共享：生日计算、校验、类型。农历逻辑只在这里。
- `src/worker/` Hono API、D1 repository、鉴权（PBKDF2 + HMAC 会话）、ICS 订阅源。
- `src/client/` React 前端；样式在 `styles/`，`06-polish.css` 是最后一层细节打磨。
- 数据只进 D1；schema 变更走 `migrations/` 新文件，不改旧迁移。
- 公开端只展示 `visible` 记录；后台操作写操作日志。

## 发版

推 `main` 自动部署（GitHub Actions，secrets：CF token/account、ADMIN_PASSWORD、SESSION_SECRET）。
打标签 `vX.Y.Z` 前更新 `package.json` 版本与 `CHANGELOG.md`。

## 文案与设计

中文单语（受众是中文社群，农历为核心）；页面文字只帮使用当前界面，说明收进文档。
公开端温暖、后台端冷静；细节改动截图对比桌面+移动。
