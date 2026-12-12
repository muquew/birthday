import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://127.0.0.1:8787" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } }
  ],
  webServer: {
    command: "npm run build && npx wrangler dev --port 8787 --local --var ADMIN_PASSWORD:e2e-pass --var SESSION_SECRET:e2e-secret-e2e-secret",
    url: "http://127.0.0.1:8787/xingxing/",
    reuseExistingServer: !process.env.CI,
    timeout: 120000
  }
});
