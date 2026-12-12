import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  // One shared local D1: run serially so mutations cannot race assertions.
  workers: 1,
  use: { baseURL: "http://127.0.0.1:8787" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }
  ],
  webServer: {
    // Fresh local D1 every run: tests seed their own data and must not
    // depend on (or pollute) a developer's dev server.
    command:
      "rm -rf /tmp/xingxing-e2e-state && npm run build && npx wrangler dev --port 8787 --local --persist-to /tmp/xingxing-e2e-state --var ADMIN_PASSWORD:e2e-pass --var SESSION_SECRET:e2e-secret-e2e-secret",
    url: "http://127.0.0.1:8787/xingxing/",
    reuseExistingServer: false,
    timeout: 180000
  }
});
