import { addDays, todayInTimeZone } from "../shared/date.js";
import { hashPassword } from "./auth.js";
import type { Env } from "./env.js";

// Keep in sync with migrations/0001_init.sql. The Worker also runs this
// idempotently on cold start so a fresh D1 database works before the first
// explicit `wrangler d1 migrations apply`.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS birthday_people (
    id TEXT PRIMARY KEY, name TEXT NOT NULL,
    calendar_type TEXT NOT NULL CHECK (calendar_type IN ('gregorian', 'lunar')),
    year INTEGER, month INTEGER NOT NULL, day INTEGER NOT NULL,
    is_leap_month INTEGER NOT NULL DEFAULT 0, leap_month_policy TEXT,
    display_age INTEGER NOT NULL DEFAULT 0, person_group TEXT,
    tags_json TEXT NOT NULL DEFAULT '[]', note TEXT,
    visible INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT)`,
  "CREATE INDEX IF NOT EXISTS idx_birthday_visible ON birthday_people (visible)",
  "CREATE INDEX IF NOT EXISTS idx_birthday_calendar ON birthday_people (calendar_type)",
  "CREATE INDEX IF NOT EXISTS idx_birthday_month_day ON birthday_people (month, day)",
  "CREATE INDEX IF NOT EXISTS idx_birthday_updated_at ON birthday_people (updated_at)",
  `CREATE TABLE IF NOT EXISTS admin_users (
    id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS admin_operation_logs (
    id TEXT PRIMARY KEY, action TEXT NOT NULL, entity_type TEXT NOT NULL,
    entity_id TEXT, entity_name TEXT, actor_id TEXT, actor_name TEXT,
    detail TEXT, created_at TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS idx_operation_logs_created_at ON admin_operation_logs (created_at)",
  `CREATE TABLE IF NOT EXISTS login_attempts (
    ip TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0, reset_at INTEGER NOT NULL)`
];

let ready: Promise<void> | undefined;

export function ensureReady(env: Env): Promise<void> {
  if (!ready) {
    ready = init(env).catch((error) => {
      ready = undefined;
      throw error;
    });
  }
  return ready;
}

async function init(env: Env): Promise<void> {
  const db = env.DB;
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  await seedAdmin(env);
  await removeLegacyThemeAnchor(db);
  if (env.SEED_SAMPLE_DATA === "true") {
    await seedSamples(db);
  }
}

async function seedAdmin(env: Env): Promise<void> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS count FROM admin_users").first<{
    count: number;
  }>();
  if ((row?.count ?? 0) > 0) return;
  if (!env.ADMIN_PASSWORD) {
    throw new Error("ADMIN_PASSWORD secret is required to create the first admin");
  }
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO admin_users (id, username, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
  )
    .bind(
      crypto.randomUUID(),
      env.ADMIN_USERNAME || "admin",
      await hashPassword(env.ADMIN_PASSWORD),
      now,
      now
    )
    .run();
}

async function removeLegacyThemeAnchor(db: D1Database): Promise<void> {
  await db
    .prepare(
      `DELETE FROM birthday_people
       WHERE name = ? AND calendar_type = 'gregorian' AND year = 1982
         AND month = 12 AND day = 20 AND person_group = ? AND note = ?`
    )
    .bind("张杰", "星星", "星星生日墙主题锚点，可按实际公开策略编辑")
    .run();
}

async function seedSamples(db: D1Database): Promise<void> {
  const row = await db.prepare("SELECT COUNT(*) AS count FROM birthday_people").first<{
    count: number;
  }>();
  if ((row?.count ?? 0) > 0) return;
  const now = new Date().toISOString();
  const today = todayInTimeZone();
  const soon = addDays(today, 12);
  const insert = db.prepare(
    `INSERT INTO birthday_people (
      id, name, calendar_type, year, month, day, is_leap_month,
      leap_month_policy, display_age, person_group, tags_json, note,
      visible, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  await db.batch([
    insert.bind(crypto.randomUUID(), "小星", "gregorian", null, today.month, today.day, 0, null, 0, "朋友", JSON.stringify(["示例"]), "今天生日示例，可在后台修改或删除", 1, now, now),
    insert.bind(crypto.randomUUID(), "小满", "gregorian", null, soon.month, soon.day, 0, null, 0, "朋友", JSON.stringify(["近期"]), "近期生日示例", 1, now, now),
    insert.bind(crypto.randomUUID(), "阿月", "lunar", null, 4, 8, 0, null, 0, "家人", JSON.stringify(["农历"]), "农历生日示例", 1, now, now),
    insert.bind(crypto.randomUUID(), "闰月示例", "lunar", null, 6, 1, 1, "normalMonthIfNoLeap", 0, "示例", JSON.stringify(["闰月"]), "没有对应闰六月时按普通六月展示", 1, now, now)
  ]);
}
