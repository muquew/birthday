import { test, expect, type Page } from "@playwright/test";

// The app computes "today" in Asia/Shanghai (todayLocal default), so the
// seed must too — using the runner's local date breaks CI (UTC) for the
// hours when Shanghai is already on the next day.
const shanghaiToday = (() => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { month: get("month"), day: get("day") };
})();

const PEOPLE = [
  { name: "今日星", calendarType: "gregorian", month: shanghaiToday.month, day: shanghaiToday.day, displayAge: false, group: "朋友", tags: ["摄影"], visible: true },
  { name: "农历星", calendarType: "lunar", month: 8, day: 15, displayAge: false, group: "家人", tags: [], visible: true },
  { name: "隐藏星", calendarType: "gregorian", month: 1, day: 1, displayAge: false, tags: [], visible: false }
];

async function login(page: Page) {
  await page.goto("/xingxing/admin/login");
  await page.getByLabel("管理密码").fill("e2e-pass");
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.getByRole("heading", { name: "工作台" })).toBeVisible();
}

test.beforeAll(async ({ request }) => {
  const res = await request.post("/xingxing/api/auth/login", { data: { username: "admin", password: "e2e-pass" } });
  expect(res.ok()).toBeTruthy();
  for (const p of PEOPLE) await request.post("/xingxing/api/admin/people", { data: p });
});

test("audit: wrong password, then all admin tabs render", async ({ page }) => {
  await page.goto("/xingxing/admin/login");
  await page.getByLabel("管理密码").fill("wrong");
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await login(page);
  for (const [label, heading] of [["导入导出", "导入导出"], ["数据检查", "数据检查"], ["操作记录", "操作记录"], ["站点设置", "站点设置"], ["工作台", "工作台"]] as const) {
    await page.getByRole("link", { name: label }).click();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expect(page.locator("main")).not.toBeEmpty();
  }
});

test("audit: settings save takes effect on home immediately", async ({ page }) => {
  await login(page);
  await page.getByRole("link", { name: "站点设置" }).click();
  await expect(page.getByLabel("站点名")).toHaveValue("星星生日墙");
  await page.getByLabel("站点名").fill("巡检星墙");
  await page.getByLabel(/祝福模板/).fill("巡检祝福送给{names}，第{count}位，{subject}好。\n第二句给{names}。");
  await page.getByLabel(/接下来/).fill("7");
  await page.getByLabel(/纠错说明/).fill("");
  await page.getByRole("button", { name: /保存设置/ }).click();
  await expect(page.getByText("设置已保存")).toBeVisible();
  // reload settings page: persisted?
  await page.reload();
  await expect(page.getByLabel("站点名")).toHaveValue("巡检星墙");
  await expect(page.getByLabel(/祝福模板/)).toHaveValue(/巡检祝福/);
  // home reflects immediately (no 5-min stale snapshot)
  await page.goto("/xingxing/");
  await expect(page.getByText("巡检星墙").first()).toBeVisible();
  await expect(page.getByText(/巡检祝福送给今日星/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "接下来 7 天" })).toBeVisible();
  await expect(page.getByText("日期不对？")).toHaveCount(0);
  // restore
  await page.goto("/xingxing/admin/settings");
  await page.getByLabel("站点名").fill("星星生日墙");
  await page.getByLabel(/接下来/).fill("30");
  await page.getByLabel(/纠错说明/).fill("如发现姓名、日期或农历规则有误，请联系管理员修正。");
  await page.getByRole("button", { name: /保存设置/ }).click();
  await expect(page.getByText("设置已保存")).toBeVisible();
});

test("audit: greeting copy + shuffle", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/xingxing/");
  const before = await page.locator(".greeting-text").textContent();
  await page.getByRole("button", { name: /换一句/ }).click();
  const after = await page.locator(".greeting-text").textContent();
  expect(after).not.toBe(before);
  await page.getByRole("button", { name: /复制祝福/ }).click();
  await expect(page.getByText("祝福已复制")).toBeVisible();
});

test("audit: import preview/append, export downloads, audit, logs", async ({ page }, info) => {
  const importName = `导入星${info.project.name}`;
  await login(page);
  await page.getByRole("link", { name: "导入导出" }).click();
  const dl = page.waitForEvent("download");
  await page.getByRole("link", { name: /导出 JSON/ }).click();
  expect((await dl).suggestedFilename()).toContain("json");
  const dl2 = page.waitForEvent("download");
  await page.getByRole("link", { name: /导出 CSV/ }).click();
  expect((await dl2).suggestedFilename()).toContain("csv");
  await page.getByLabel(/JSON 内容/).fill(JSON.stringify([{ name: importName, calendarType: "gregorian", month: 3, day: 3 }, { name: "坏行", calendarType: "gregorian", month: 13, day: 40 }]));
  await page.getByRole("button", { name: "预览导入" }).click();
  await expect(page.getByRole("button", { name: /先修正 1 条有误记录/ })).toBeVisible();
  await page.getByLabel(/JSON 内容/).fill(JSON.stringify([{ name: importName, calendarType: "gregorian", month: 3, day: 3 }]));
  await page.getByRole("button", { name: "预览导入" }).click();
  await page.getByRole("button", { name: /确认导入/ }).click();
  await expect(page.getByText(/导入完成/)).toBeVisible();
  await page.getByRole("link", { name: "工作台" }).click();
  await expect(page.getByText(importName, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "数据检查" }).click();
  await expect(page.locator("main")).toContainText(/数据很干净|需处理|请留意|提示/);
  await page.getByRole("link", { name: "操作记录" }).click();
  await expect(page.locator(".log-row").first()).toBeVisible();
});

test("audit: batch ops + filters + search", async ({ page }) => {
  await login(page);
  await page.getByLabel("搜索记录").fill("农历");
  await expect(page.getByText("农历星", { exact: true })).toBeVisible();
  await expect(page.getByText("今日星", { exact: true })).toHaveCount(0);
  await page.getByLabel("搜索记录").fill("");
  await page.getByRole("button", { name: "隐藏", exact: true }).click();
  await expect(page.getByLabel("选择 隐藏星")).toBeVisible();
  await page.getByRole("button", { name: "全部", exact: true }).click();
  await page.getByLabel("选择 隐藏星").check();
  await page.locator(".batch-bar").getByRole("button", { name: "公开", exact: true }).click();
  await expect(page.getByText(/已公开/)).toBeVisible();
  // Restore shared seed state for the smoke suite.
  await page.getByLabel("选择 隐藏星").check();
  await page.locator(".batch-bar").getByRole("button", { name: "隐藏", exact: true }).click();
  await expect(page.getByText('已隐藏', { exact: true })).toBeVisible();
});

test("audit: year calendar nav + month jump + subscribe copy", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/xingxing/year");
  await page.getByRole("button", { name: "日历", exact: true }).click();
  const head = await page.locator(".calendar-head h3").textContent();
  await page.getByRole("button", { name: "下个月" }).click();
  expect(await page.locator(".calendar-head h3").textContent()).not.toBe(head);
  await page.getByRole("button", { name: "回到本月" }).click();
  await expect(page.locator(".calendar-head h3")).toHaveText(head!);
  await page.getByRole("button", { name: "章节", exact: true }).click();
  await page.goto("/xingxing/");
  await page.getByRole("button", { name: /复制链接/ }).click();
  await expect(page.getByText("订阅链接已复制")).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain("/public/calendar.ics");
});

test("audit: stale chunk / render crash must not blank", async ({ page }) => {
  // Simulate deleted lazy chunk after deploy: admin chunk request 404s as HTML
  await page.route("**/assets/admin-*.js", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><html></html>" }));
  await page.goto("/xingxing/admin/login");
  await page.waitForTimeout(1500);
  const text = await page.locator("body").innerText();
  expect(text.trim().length).toBeGreaterThan(10);
});

test("audit: session expiry mid-admin goes to login, not blank", async ({ page, context }) => {
  await login(page);
  await context.clearCookies();
  await page.getByRole("link", { name: "站点设置" }).click();
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { name: "管理员登录" })).toBeVisible();
});

test("audit: logout then admin redirects to login", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: /退出登录/ }).click();
  await page.goto("/xingxing/admin");
  await expect(page.getByRole("heading", { name: "管理员登录" })).toBeVisible();
});

test("audit: 404 page + unknown admin path", async ({ page }) => {
  await page.goto("/xingxing/nope");
  await expect(page.getByText("这颗星不在图上")).toBeVisible();
  await login(page);
  await page.goto("/xingxing/admin/nope");
  await expect(page.getByRole("heading", { name: "工作台" })).toBeVisible();
});

test("audit: missing asset 404s as file, settings preview, day clamp", async ({ page, request }) => {
  const missing = await request.get("/xingxing/assets/admin-deadbeef.js");
  expect(missing.status()).toBe(404);
  expect(missing.headers()["content-type"] ?? "").not.toContain("text/html");
  await login(page);
  await page.getByRole("link", { name: "站点设置" }).click();
  await expect(page.getByText(/预览：/)).toBeVisible();
  await expect(page.getByText(/当前 \d+ \/ 30 条/)).toBeVisible();
  await page.getByRole("link", { name: "工作台" }).click();
  await page.getByRole("button", { name: "新增生日" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("姓名").fill("钳制星");
  await dialog.locator("select").nth(0).selectOption("1");
  await dialog.locator("select").nth(1).selectOption("31");
  await dialog.locator("select").nth(0).selectOption("2");
  await expect(dialog.locator("select").nth(1)).toHaveValue("29");
  await expect(dialog.getByText(/下次生日/)).toHaveCount(1);
});
