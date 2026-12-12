// README screenshots, regenerated from the current UI (never hand-edited).
// Boots a throwaway local Worker + D1, seeds fictional people, captures
// hero/year (星海 + 北斗夜) and mobile at the sizes README expects.
// Run: npm run build && node scripts/generate-screenshots.mjs
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const PORT = 8791;
const BASE = `http://127.0.0.1:${PORT}`;
const STATE = "/tmp/xingxing-shots-state";
fs.rmSync(STATE, { recursive: true, force: true });

const server = spawn(
  "npx",
  ["wrangler", "dev", "--port", String(PORT), "--local", "--persist-to", STATE,
   "--var", "ADMIN_PASSWORD:shots-pass", "--var", "SESSION_SECRET:shots-secret"],
  { stdio: "ignore" }
);

async function waitReady() {
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(`${BASE}/xingxing/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("worker did not start");
}

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return { month: d.getMonth() + 1, day: d.getDate() };
};
const PEOPLE = [
  { name: "林小满", calendarType: "gregorian", ...day(0), group: "朋友", tags: ["摄影"] },
  { name: "沈星河", calendarType: "gregorian", ...day(3), group: "朋友", tags: [] },
  { name: "顾清晏", calendarType: "lunar", month: 11, day: 8, group: "家人", tags: [] },
  { name: "陆则明", calendarType: "gregorian", ...day(12), group: "朋友", tags: ["音乐"] },
  { name: "苏晚晴", calendarType: "lunar", month: 12, day: 2, group: "家人", tags: [] },
  { name: "程望舒", calendarType: "gregorian", month: 2, day: 14, group: "朋友", tags: [] },
  { name: "江停云", calendarType: "gregorian", month: 5, day: 20, group: "朋友", tags: [] },
  { name: "白露生", calendarType: "lunar", month: 8, day: 15, group: "家人", tags: [] },
  { name: "温叙白", calendarType: "gregorian", month: 9, day: 9, group: "朋友", tags: [] }
].map((p) => ({ displayAge: false, visible: true, ...p }));

async function seed() {
  const login = await fetch(`${BASE}/xingxing/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "shots-pass" })
  });
  if (!login.ok) throw new Error(`login ${login.status}`);
  const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
  for (const person of PEOPLE) {
    const r = await fetch(`${BASE}/xingxing/api/admin/people`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(person)
    });
    if (![201, 409].includes(r.status)) throw new Error(`seed ${person.name} ${r.status}`);
  }
}

async function shot(browser, { theme, path, file, viewport }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await ctx.addInitScript((t) => localStorage.setItem("xingxing.theme.v7", t), theme);
  const page = await ctx.newPage();
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const png = await page.screenshot();
  await sharp(png).webp({ quality: 82 }).toFile(file);
  console.log("wrote", file);
  await ctx.close();
}

try {
  execSync("npm run build", { stdio: "inherit" });
  await waitReady();
  await seed();
  const browser = await chromium.launch();
  const desktop = { width: 1440, height: 900 };
  await shot(browser, { theme: "clear", path: "/xingxing/", file: "docs/assets/hero-star-sea.webp", viewport: desktop });
  await shot(browser, { theme: "night", path: "/xingxing/", file: "docs/assets/hero-night.webp", viewport: desktop });
  await shot(browser, { theme: "clear", path: "/xingxing/year", file: "docs/assets/year-star-sea.webp", viewport: desktop });
  await shot(browser, { theme: "night", path: "/xingxing/year", file: "docs/assets/year-night.webp", viewport: desktop });
  await shot(browser, { theme: "clear", path: "/xingxing/", file: "docs/assets/mobile.webp", viewport: { width: 390, height: 844 } });
  await browser.close();
} finally {
  server.kill("SIGTERM");
}
