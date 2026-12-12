import type {
  LeapMonthPolicy,
  OpLog,
  Person,
  PublicPerson,
  Settings
} from "../shared/model.js";
import { DEFAULT_SETTINGS, type BatchInput, type PersonInputParsed } from "../shared/validate.js";
import type { AdminUser } from "./env.js";

// --- data_version: the public-cache epoch ---------------------------------
// Stored in site_settings, seeded to 1 by ensureReady, bumped on EVERY
// admin write. Public snapshot/ICS ETags are "v{version}".

export async function getDataVersion(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT value FROM site_settings WHERE key = 'data_version'")
    .first<{ value: string }>();
  const version = Number(row?.value);
  return Number.isInteger(version) && version >= 1 ? version : 1;
}

export async function bumpDataVersion(db: D1Database): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ('data_version', '2', ?)
       ON CONFLICT(key) DO UPDATE SET
         value = CAST(site_settings.value AS INTEGER) + 1,
         updated_at = excluded.updated_at
       RETURNING value`
    )
    .bind(new Date().toISOString())
    .first<{ value: string }>();
  return Number(row?.value ?? 2);
}

// --- people ----------------------------------------------------------------

type PersonRow = {
  id: string;
  name: string;
  calendar_type: "gregorian" | "lunar";
  year: number | null;
  month: number;
  day: number;
  is_leap_month: 0 | 1;
  leap_month_policy: LeapMonthPolicy | null;
  display_age: 0 | 1;
  person_group: string | null;
  tags_json: string;
  note: string | null;
  visible: 0 | 1;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

export class DuplicatePersonError extends Error {
  constructor(
    public duplicate: Person,
    message = "已存在同名同日期生日记录"
  ) {
    super(message);
    this.name = "DuplicatePersonError";
  }
}

/** Identity for duplicate detection: same name (whitespace-insensitive)
 * on the same calendar date. Year/group/tags do not distinguish here;
 * they are what allowDuplicate requires as distinguishing info. */
export function personIdentity(p: {
  name: string;
  calendarType: string;
  month: number;
  day: number;
  isLeapMonth?: boolean;
}): string {
  return [
    p.name.trim().replace(/\s+/g, "").toLowerCase(),
    p.calendarType,
    p.isLeapMonth ? "leap" : "normal",
    p.month,
    p.day
  ].join("|");
}

export async function listPeople(
  db: D1Database,
  options: { visibleOnly?: boolean } = {}
): Promise<Person[]> {
  const sql = options.visibleOnly
    ? "SELECT * FROM birthday_people WHERE visible = 1 ORDER BY name COLLATE NOCASE"
    : "SELECT * FROM birthday_people ORDER BY name COLLATE NOCASE";
  const { results } = await db.prepare(sql).all<PersonRow>();
  return results.map(rowToPerson);
}

export async function getPerson(db: D1Database, id: string): Promise<Person | undefined> {
  const row = await db
    .prepare("SELECT * FROM birthday_people WHERE id = ?")
    .bind(id)
    .first<PersonRow>();
  return row ? rowToPerson(row) : undefined;
}

export async function createPerson(
  db: D1Database,
  input: PersonInputParsed,
  actor: AdminUser,
  options: { allowDuplicate?: boolean } = {}
): Promise<Person> {
  await assertNotDuplicate(db, input, options);
  const id = crypto.randomUUID();
  await insertStatement(db, input, actor.username, id).run();
  const person = (await getPerson(db, id))!;
  await recordLog(db, {
    action: "create_person",
    entityType: "person",
    entityId: person.id,
    entityName: person.name,
    actor
  });
  return person;
}

export async function updatePerson(
  db: D1Database,
  id: string,
  input: PersonInputParsed,
  actor: AdminUser,
  options: { allowDuplicate?: boolean } = {}
): Promise<Person | undefined> {
  const existing = await getPerson(db, id);
  if (!existing) return undefined;
  // Only a changed identity can create a new duplication; editing other
  // fields of a person who already has a distinguished duplicate is fine.
  if (personIdentity(input) !== personIdentity(existing)) {
    await assertNotDuplicate(db, input, options, id);
  }
  await db
    .prepare(
      `UPDATE birthday_people SET
        name = ?, calendar_type = ?, year = ?, month = ?, day = ?,
        is_leap_month = ?, leap_month_policy = ?, display_age = ?,
        person_group = ?, tags_json = ?, note = ?, visible = ?,
        updated_at = ?, updated_by = ?
       WHERE id = ?`
    )
    .bind(
      input.name,
      input.calendarType,
      input.year ?? null,
      input.month,
      input.day,
      input.isLeapMonth ? 1 : 0,
      input.isLeapMonth ? (input.leapMonthPolicy ?? null) : null,
      input.displayAge ? 1 : 0,
      input.group ?? null,
      JSON.stringify(input.tags),
      input.note ?? null,
      input.visible ? 1 : 0,
      new Date().toISOString(),
      actor.username,
      id
    )
    .run();
  const person = await getPerson(db, id);
  if (person) {
    await recordLog(db, {
      action: "update_person",
      entityType: "person",
      entityId: person.id,
      entityName: person.name,
      actor,
      detail: existing.name !== person.name ? `原名：${existing.name}` : undefined
    });
  }
  return person;
}

export async function deletePerson(
  db: D1Database,
  id: string,
  actor: AdminUser
): Promise<boolean> {
  const existing = await getPerson(db, id);
  if (!existing) return false;
  const result = await db.prepare("DELETE FROM birthday_people WHERE id = ?").bind(id).run();
  if (result.meta.changes > 0) {
    await recordLog(db, {
      action: "delete_person",
      entityType: "person",
      entityId: existing.id,
      entityName: existing.name,
      actor
    });
  }
  return result.meta.changes > 0;
}

/** Applies a batch action; returns the people actually changed (deleted
 * people for action=delete). No-op rows are not counted or logged. */
export async function batchPeople(
  db: D1Database,
  input: BatchInput,
  actor: AdminUser
): Promise<Person[]> {
  const targets = await peopleByIds(db, input.ids);
  const now = new Date().toISOString();
  const update = (sql: string, values: (p: Person) => unknown[] | null) =>
    targets
      .filter((p) => values(p) !== null)
      .map((p) => ({ person: p, statement: db.prepare(sql).bind(...(values(p) as unknown[]), p.id) }));

  let changed: Person[] = [];
  let statements: D1PreparedStatement[] = [];

  switch (input.action) {
    case "delete":
      changed = targets;
      statements = targets.map((p) =>
        db.prepare("DELETE FROM birthday_people WHERE id = ?").bind(p.id)
      );
      break;
    case "show":
    case "hide": {
      const visible = input.action === "show";
      const rows = update(
        "UPDATE birthday_people SET visible = ?, updated_at = ?, updated_by = ? WHERE id = ?",
        (p) => (p.visible === visible ? null : [visible ? 1 : 0, now, actor.username])
      );
      changed = rows.map((r) => r.person);
      statements = rows.map((r) => r.statement);
      break;
    }
    case "setGroup":
    case "clearGroup": {
      const group = input.action === "setGroup" ? input.group : undefined;
      const rows = update(
        "UPDATE birthday_people SET person_group = ?, updated_at = ?, updated_by = ? WHERE id = ?",
        (p) => (p.group === group ? null : [group ?? null, now, actor.username])
      );
      changed = rows.map((r) => r.person);
      statements = rows.map((r) => r.statement);
      break;
    }
    case "addTags":
    case "removeTags":
    case "clearTags": {
      const nextTags = (p: Person) =>
        input.action === "clearTags"
          ? []
          : input.action === "addTags"
            ? [...new Set([...p.tags, ...input.tags])]
            : p.tags.filter((tag) => !input.tags.includes(tag));
      const rows = update(
        "UPDATE birthday_people SET tags_json = ?, updated_at = ?, updated_by = ? WHERE id = ?",
        (p) => {
          const next = nextTags(p);
          return sameArray(p.tags, next) ? null : [JSON.stringify(next), now, actor.username];
        }
      );
      changed = rows.map((r) => r.person);
      statements = rows.map((r) => r.statement);
      break;
    }
  }

  if (statements.length > 0) await db.batch(statements);
  if (changed.length > 0) {
    await recordLog(db, {
      action: `batch_${input.action}`,
      entityType: "person_batch",
      actor,
      detail: `${changed.length} 人：${changed.slice(0, 8).map((p) => p.name).join("、")}${changed.length > 8 ? " 等" : ""}`
    });
  }
  if (input.action === "delete") return changed;
  const refreshed: Person[] = [];
  for (const p of changed) {
    const next = await getPerson(db, p.id);
    if (next) refreshed.push(next);
  }
  return refreshed;
}

/** Bulk insert for import. Caller has already validated + deduped. */
export async function insertPeople(
  db: D1Database,
  inputs: PersonInputParsed[],
  actor: AdminUser,
  options: { replaceAll?: boolean } = {}
): Promise<number> {
  const statements = inputs.map((input) => insertStatement(db, input, actor.username));
  if (options.replaceAll) {
    await db.batch([db.prepare("DELETE FROM birthday_people"), ...statements]);
  } else if (statements.length > 0) {
    await db.batch(statements);
  }
  return inputs.length;
}

async function assertNotDuplicate(
  db: D1Database,
  input: PersonInputParsed,
  options: { allowDuplicate?: boolean },
  ignoreId?: string
): Promise<void> {
  const identity = personIdentity(input);
  const duplicate = (await listPeople(db)).find(
    (p) => p.id !== ignoreId && personIdentity(p) === identity
  );
  if (!duplicate) return;
  if (!options.allowDuplicate) throw new DuplicatePersonError(duplicate);
  const distinguished = Boolean(
    input.group?.trim() || input.note?.trim() || input.tags.some((tag) => tag.trim())
  );
  if (!distinguished) {
    throw new DuplicatePersonError(
      duplicate,
      "同名同日期记录需要填写分组、标签或备注后才能保留"
    );
  }
}

async function peopleByIds(db: D1Database, ids: string[]): Promise<Person[]> {
  const out: Person[] = [];
  for (const id of [...new Set(ids)]) {
    const person = await getPerson(db, id);
    if (person) out.push(person);
  }
  return out;
}

function insertStatement(
  db: D1Database,
  input: PersonInputParsed,
  updatedBy: string,
  id = crypto.randomUUID()
): D1PreparedStatement {
  const now = new Date().toISOString();
  return db
    .prepare(
      `INSERT INTO birthday_people (
        id, name, calendar_type, year, month, day, is_leap_month,
        leap_month_policy, display_age, person_group, tags_json, note,
        visible, created_at, updated_at, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      input.name,
      input.calendarType,
      input.year ?? null,
      input.month,
      input.day,
      input.isLeapMonth ? 1 : 0,
      input.isLeapMonth ? (input.leapMonthPolicy ?? null) : null,
      input.displayAge ? 1 : 0,
      input.group ?? null,
      JSON.stringify(input.tags),
      input.note ?? null,
      input.visible ? 1 : 0,
      now,
      now,
      updatedBy
    );
}

function rowToPerson(row: PersonRow): Person {
  return {
    id: row.id,
    name: row.name,
    calendarType: row.calendar_type,
    year: row.year ?? undefined,
    month: row.month,
    day: row.day,
    isLeapMonth: row.is_leap_month === 1,
    leapMonthPolicy: row.leap_month_policy ?? undefined,
    displayAge: row.display_age === 1,
    group: row.person_group ?? undefined,
    tags: parseTags(row.tags_json),
    note: row.note ?? undefined,
    visible: row.visible === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by ?? undefined
  };
}

function parseTags(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

const sameArray = (a: string[], b: string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** Strip admin-only fields; birth year only when age display is on. */
export function toPublicPerson(person: Person): PublicPerson {
  const { visible: _v, createdAt: _c, updatedAt: _u, updatedBy: _b, note: _n, year, ...rest } =
    person;
  return person.displayAge && year ? { ...rest, year } : rest;
}

// --- settings ---------------------------------------------------------------
// Stored as individual site_settings keys. v5 stored templates under
// "birthdayGreetingTemplates"; read it as a fallback and delete it on the
// next settings write so live custom templates survive the rename.

const LEGACY_TEMPLATES_KEY = "birthdayGreetingTemplates";

export async function getSettings(db: D1Database): Promise<Settings> {
  const { results } = await db
    .prepare("SELECT key, value FROM site_settings")
    .all<{ key: string; value: string }>();
  const values = new Map(results.map((row) => [row.key, row.value]));

  const siteName = values.get("siteName")?.trim();
  const days = Number(values.get("defaultUpcomingDays"));
  return {
    siteName: siteName ? siteName.slice(0, 40) : DEFAULT_SETTINGS.siteName,
    correctionContact:
      values.get("correctionContact")?.slice(0, 160) ?? DEFAULT_SETTINGS.correctionContact,
    defaultUpcomingDays:
      Number.isInteger(days) && days >= 1 && days <= 366
        ? days
        : DEFAULT_SETTINGS.defaultUpcomingDays,
    greetingTemplates: parseTemplates(
      values.get("greetingTemplates") ?? values.get(LEGACY_TEMPLATES_KEY)
    )
  };
}

function parseTemplates(value: string | undefined): string[] {
  if (!value) return [...DEFAULT_SETTINGS.greetingTemplates];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      const templates = parsed
        .map((t) => String(t).trim())
        .filter(Boolean)
        .map((t) => t.slice(0, 180))
        .slice(0, 30);
      if (templates.length > 0) return templates;
    }
  } catch {
    // fall through to defaults
  }
  return [...DEFAULT_SETTINGS.greetingTemplates];
}

export async function updateSettings(db: D1Database, settings: Settings): Promise<Settings> {
  const now = new Date().toISOString();
  const upsert = (key: string, value: string) =>
    db
      .prepare(
        `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(key, value, now);
  await db.batch([
    upsert("siteName", settings.siteName),
    upsert("correctionContact", settings.correctionContact),
    upsert("defaultUpcomingDays", String(settings.defaultUpcomingDays)),
    upsert("greetingTemplates", JSON.stringify(settings.greetingTemplates)),
    db.prepare("DELETE FROM site_settings WHERE key = ?").bind(LEGACY_TEMPLATES_KEY)
  ]);
  return settings;
}

// --- operation logs ----------------------------------------------------------

export async function recordLog(
  db: D1Database,
  input: {
    action: string;
    entityType: string;
    entityId?: string;
    entityName?: string;
    actor?: AdminUser;
    detail?: string;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO admin_operation_logs (
        id, action, entity_type, entity_id, entity_name,
        actor_id, actor_name, detail, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      crypto.randomUUID(),
      input.action,
      input.entityType,
      input.entityId ?? null,
      input.entityName ?? null,
      input.actor?.id ?? null,
      input.actor?.username ?? null,
      input.detail ?? null,
      new Date().toISOString() // millisecond precision
    )
    .run();
}

export async function listLogs(db: D1Database, limit = 80): Promise<OpLog[]> {
  const safeLimit = Math.min(200, Math.max(1, Math.trunc(limit) || 80));
  const { results } = await db
    .prepare(
      "SELECT * FROM admin_operation_logs ORDER BY created_at DESC, rowid DESC LIMIT ?"
    )
    .bind(safeLimit)
    .all<{
      id: string;
      action: string;
      entity_name: string | null;
      actor_name: string | null;
      detail: string | null;
      created_at: string;
    }>();
  return results.map((row) => ({
    id: row.id,
    action: row.action,
    entityName: row.entity_name ?? undefined,
    actorName: row.actor_name ?? undefined,
    detail: row.detail ?? undefined,
    createdAt: row.created_at
  }));
}
