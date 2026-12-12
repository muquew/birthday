import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("home loads with today and upcoming", async ({ page }) => {
  await page.goto("/xingxing/");
  await expect(page.getByText("星星生日墙").first()).toBeVisible();
  await expect(page.getByText(/今日星历/)).toBeVisible();
  await expect(page.getByText(/接下来/).first()).toBeVisible();
  const snap = await page.request.get("/xingxing/api/public/snapshot");
  expect(snap.headers()["etag"]).toMatch(/"v\d+"/);
  expect(snap.headers()["cache-control"]).toContain("s-maxage");
  const reval = await page.request.get("/xingxing/api/public/snapshot", { headers: { "If-None-Match": snap.headers()["etag"] } });
  expect(reval.status()).toBe(304);
});

test("calendar feed is valid ics", async ({ request }) => {
  const res = await request.get("/xingxing/api/public/calendar.ics");
  expect(res.ok()).toBeTruthy();
  expect(await res.text()).toContain("BEGIN:VCALENDAR");
});

test("admin login page and a11y", async ({ page }) => {
  await page.goto("/xingxing/admin/login");
  await expect(page.getByRole("button", { name: /登录/ })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
});

test("home a11y", async ({ page }) => {
  await page.goto("/xingxing/");
  await page.waitForLoadState("networkidle");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
});
