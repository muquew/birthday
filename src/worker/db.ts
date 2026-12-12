import { hashPassword } from "./auth.js";
import type { Env } from "./env.js";

// Keep in sync with migrations/0001_init.sql. The Worker also runs this
// idempotently on cold start so a fresh D1 database works before the first
// explicit `wrangler d1 migrations apply`. Existing tables/data (the live
// birthday_people records included) are never altered or reseeded.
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

// One init promise per database binding (per isolate in production; keyed
// by binding so tests with fresh in-memory databases each initialise).
const readyByDb = new WeakMap<object, Promise<void>>();

export function ensureReady(env: Env): Promise<void> {
  let ready = readyByDb.get(env.DB);
  if (!ready) {
    ready = init(env).catch((error) => {
      readyByDb.delete(env.DB);
      throw error;
    });
    readyByDb.set(env.DB, ready);
  }
  return ready;
}

async function init(env: Env): Promise<void> {
  const db = env.DB;
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  await seedAdmin(env);
  // data_version drives the public snapshot/ICS ETag ("v{n}") and is bumped
  // on every admin write. Seed it once; never reset an existing value.
  await db
    .prepare(
      "INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES ('data_version', '1', ?)"
    )
    .bind(new Date().toISOString())
    .run();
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
