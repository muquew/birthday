CREATE TABLE IF NOT EXISTS birthday_people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  calendar_type TEXT NOT NULL CHECK (calendar_type IN ('gregorian', 'lunar')),
  year INTEGER,
  month INTEGER NOT NULL,
  day INTEGER NOT NULL,
  is_leap_month INTEGER NOT NULL DEFAULT 0,
  leap_month_policy TEXT,
  display_age INTEGER NOT NULL DEFAULT 0,
  person_group TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  note TEXT,
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_birthday_visible ON birthday_people (visible);
CREATE INDEX IF NOT EXISTS idx_birthday_calendar ON birthday_people (calendar_type);
CREATE INDEX IF NOT EXISTS idx_birthday_month_day ON birthday_people (month, day);
CREATE INDEX IF NOT EXISTS idx_birthday_updated_at ON birthday_people (updated_at);

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_operation_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  entity_name TEXT,
  actor_id TEXT,
  actor_name TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_operation_logs_created_at
  ON admin_operation_logs (created_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at INTEGER NOT NULL
);
