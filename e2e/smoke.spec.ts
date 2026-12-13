import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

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
  { name: "闰月星", calendarType: "lunar", month: 5, day: 5, isLeapMonth: true, leapMonthPolicy: "normalMonthIfNoLeap", displayAge: false, tags: [], visible: true },
  { name: "隐藏星", calendarType: "gregorian", month: 1, day: 1, displayAge: false, tags: [], visible: false }
];

async function seed(request: APIRequestContext) {
  const login = await request.post("/xingxing/api/auth/login", {
    data: { username: "admin", password: "e2e-pass" }
  });
  expect(login.ok()).toBeTruthy();
  for (const person of PEOPLE) {
    const res = await request.post("/xingxing/api/admin/people", { data: person });
    expect([201, 409]).toContain(res.status());
  }
}

test.beforeAll(async ({ request }) => {
  await seed(request);
});

test("home shows seeded today birthday and cache headers", async ({ page }) => {
  await page.goto("/xingxing/");
  await expect(page.getByText("星星生日墙").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "今日生日" })).toBeVisible();
  await expect(page.getByText("今日星").first()).toBeVisible();
  await expect(page.getByText("隐藏星")).toHaveCount(0);
  const snap = await page.request.get("/xingxing/api/public/snapshot");
  expect(snap.headers()["etag"]).toMatch(/"v\d+"/);
  expect(snap.headers()["cache-control"]).toContain("s-maxage");
  const reval = await page.request.get("/xingxing/api/public/snapshot", {
    headers: { "If-None-Match": snap.headers()["etag"] }
  });
  expect(reval.status()).toBe(304);
});

test("calendar feed is valid ics and hides hidden people", async ({ request }) => {
  const res = await request.get("/xingxing/api/public/calendar.ics");
  expect(res.ok()).toBeTruthy();
  const body = await res.text();
  expect(body).toContain("BEGIN:VCALENDAR");
  expect(body).not.toContain("隐藏星");
});

test("year almanac search, filter and calendar view", async ({ page }) => {
  await page.goto("/xingxing/year");
  await expect(page.getByText("今日星").first()).toBeVisible();
  await page.getByLabel("搜索生日").fill("农历");
  await expect(page.getByText("农历星")).toBeVisible();
  await expect(page.getByText("今日星")).toHaveCount(0);
  await page.getByLabel("搜索生日").fill("八月十五");
  await expect(page.getByText("农历星")).toBeVisible();
  await page.getByLabel("搜索生日").fill("1月1日");
  await expect(page.getByText("今日星")).toHaveCount(0);
  await expect(page.getByText("农历星")).toHaveCount(0);
  await page.getByRole("button", { name: "清除筛选" }).click();
  await page.getByRole("button", { name: "日历", exact: true }).click();
  await expect(page.getByRole("heading", { name: /年\d+月/ })).toBeVisible();
});

test("theme switch persists and follow-system entry tracks the OS", async ({ page }) => {
  await page.goto("/xingxing/");
  await page.getByRole("button", { name: "北斗夜主题" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("button", { name: "跟随系统主题" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "clear");
  await expect(page.getByRole("button", { name: "跟随系统主题" })).toHaveAttribute("aria-pressed", "true");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
});

async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
  ).toEqual([]);
}

for (const theme of ["warm", "clear", "night"]) {
  test(`a11y ${theme}: home/year/login`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("xingxing.theme.v7", t), theme);
    for (const path of ["/xingxing/", "/xingxing/year", "/xingxing/admin/login"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await axeClean(page);
    }
  });
}

test("admin login, create, edit, delete with modal keyboard", async ({ page }, info) => {
  const tempName = `临时星${info.project.name}`;
  await page.goto("/xingxing/admin/login");
  await expect(page.getByLabel("用户名")).toHaveValue("admin");
  await page.getByLabel("管理密码").fill("e2e-pass");
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.getByRole("heading", { name: "工作台" })).toBeVisible();

  await page.getByRole("button", { name: "新增生日" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  // Initial focus lands on the name field, not the close button.
  await expect(dialog.getByLabel("姓名")).toBeFocused();
  await dialog.getByLabel("姓名").fill(tempName);
  await dialog.getByRole("button", { name: "添加生日" }).click();
  await expect(page.getByText(tempName, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: `编辑 ${tempName}` }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByLabel(/备注/).fill("e2e备注");
  await page.getByRole("dialog").getByRole("button", { name: "保存修改" }).click();
  await expect(page.getByText("e2e备注")).toBeVisible();

  await page.getByRole("button", { name: `删除 ${tempName}` }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: `删除 ${tempName}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "删除", exact: true }).click();
  await expect(page.getByText(tempName, { exact: true })).toHaveCount(0);
});

test("old /all and /months redirect to year almanac", async ({ page }) => {
  await page.goto("/xingxing/all");
  await expect(page.getByRole("heading", { name: "年册" })).toBeVisible();
  await page.goto("/xingxing/months");
  await expect(page.getByRole("heading", { name: "年册" })).toBeVisible();
});

test("service worker serves the shell offline", async ({ page, context }) => {
  await page.goto("/xingxing/");
  await expect(page.getByText("今日星").first()).toBeVisible();
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) throw new Error("service worker not active");
  });
  await page.reload();
  await expect(page.getByText("今日星").first()).toBeVisible();
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole("heading", { name: "今日生日" })).toBeVisible();
    await expect(page.getByText("今日星").first()).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
