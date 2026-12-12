import type {
  AdminOperationLog,
  BirthdayInput,
  BirthdayRecord
} from "../shared/types.js";
import { birthdayIdentity } from "../shared/birthday.js";
import { birthdayInputSchema, birthdayUpdateSchema } from "../shared/validation.js";
import type { AdminUser } from "./auth.js";

type BirthdayRow = {
  id: string;
  name: string;
  calendar_type: "gregorian" | "lunar";
  year: number | null;
  month: number;
  day: number;
  is_leap_month: 0 | 1;
  leap_month_policy: "onlyLeapMonth" | "normalMonthIfNoLeap" | null;
  display_age: 0 | 1;
  person_group: string | null;
  tags_json: string;
  note: string | null;
  visible: 0 | 1;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

type OperationLogRow = {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_name: string | null;
  actor_id: string | null;
  actor_name: string | null;
  detail: string | null;
  created_at: string;
};

type OperationLogInput = {
  action: string;
  entityType: string;
  entityId?: string;
  entityName?: string;
  actor?: AdminUser;
  detail?: unknown;
};

type WriteOptions = {
  log?: boolean;
  allowDuplicate?: boolean;
  skipDuplicates?: boolean;
};

export class DuplicateBirthdayError extends Error {
  duplicate: BirthdayRecord;
  constructor(duplicate: BirthdayRecord, message = "已存在同名同日期生日记录") {
    super(message);
    this.name = "DuplicateBirthdayError";
    this.duplicate = duplicate;
  }
}

export async function listBirthdays(
  db: D1Database,
  includeHidden = true
): Promise<BirthdayRecord[]> {
  const sql = includeHidden
    ? "SELECT * FROM birthday_people ORDER BY name COLLATE NOCASE"
    : "SELECT * FROM birthday_people WHERE visible = 1 ORDER BY name COLLATE NOCASE";
  const { results } = await db.prepare(sql).all<BirthdayRow>();
  return results.map(rowToRecord);
}

export async function getBirthday(
  db: D1Database,
  id: string
): Promise<BirthdayRecord | undefined> {
  const row = await db
    .prepare("SELECT * FROM birthday_people WHERE id = ?")
    .bind(id)
    .first<BirthdayRow>();
  return row ? rowToRecord(row) : undefined;
}

export async function createBirthday(
  db: D1Database,
  input: BirthdayInput,
  actor?: AdminUser,
  options: WriteOptions = {}
): Promise<BirthdayRecord> {
  const parsed = birthdayInputSchema.parse(input);
  await assertDuplicatePolicy(db, parsed, options);
  const id = crypto.randomUUID();
  await insertStatement(db, parsed, actor?.username, id).run();
  const record = (await getBirthday(db, id))!;
  if (options.log !== false) {
    await recordOperationLog(db, {
      action: "create_birthday",
      entityType: "birthday",
      entityId: record.id,
      entityName: record.name,
      actor,
      detail: { calendarType: record.calendarType, month: record.month, day: record.day }
    });
  }
  return record;
}

export async function updateBirthday(
  db: D1Database,
  id: string,
  input: Partial<BirthdayInput>,
  actor?: AdminUser,
  options: WriteOptions = {}
): Promise<BirthdayRecord | undefined> {
  const existing = await getBirthday(db, id);
  if (!existing) return undefined;
  const merged = birthdayUpdateSchema.parse({ ...existing, ...input });
  await assertDuplicatePolicy(db, merged, options, id);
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
      merged.name ?? existing.name,
      merged.calendarType ?? existing.calendarType,
      merged.year ?? null,
      merged.month ?? existing.month,
      merged.day ?? existing.day,
      merged.isLeapMonth ? 1 : 0,
      merged.isLeapMonth ? merged.leapMonthPolicy ?? null : null,
      merged.displayAge ? 1 : 0,
      merged.group ?? null,
      JSON.stringify(merged.tags ?? []),
      merged.note ?? null,
      merged.visible ? 1 : 0,
      new Date().toISOString(),
      actor?.username ?? null,
      id
    )
    .run();
  const record = await getBirthday(db, id);
  if (record) {
    await recordOperationLog(db, {
      action: "update_birthday",
      entityType: "birthday",
      entityId: record.id,
      entityName: record.name,
      actor,
      detail: { previousName: existing.name }
    });
  }
  return record;
}

export async function deleteBirthday(
  db: D1Database,
  id: string,
  actor?: AdminUser
): Promise<boolean> {
  const existing = await getBirthday(db, id);
  if (!existing) return false;
  const result = await db.prepare("DELETE FROM birthday_people WHERE id = ?").bind(id).run();
  if (result.meta.changes > 0) {
    await recordOperationLog(db, {
      action: "delete_birthday",
      entityType: "birthday",
      entityId: existing.id,
      entityName: existing.name,
      actor,
      detail: { calendarType: existing.calendarType, month: existing.month, day: existing.day }
    });
  }
  return result.meta.changes > 0;
}

export async function setBirthdayVisibility(
  db: D1Database,
  id: string,
  visible: boolean,
  actor?: AdminUser
): Promise<BirthdayRecord | undefined> {
  const result = await db
    .prepare("UPDATE birthday_people SET visible = ?, updated_at = ?, updated_by = ? WHERE id = ?")
    .bind(visible ? 1 : 0, new Date().toISOString(), actor?.username ?? null, id)
    .run();
  if (result.meta.changes === 0) return undefined;
  const record = await getBirthday(db, id);
  if (record) {
    await recordOperationLog(db, {
      action: visible ? "show_birthday" : "hide_birthday",
      entityType: "birthday",
      entityId: record.id,
      entityName: record.name,
      actor
    });
  }
  return record;
}

async function batchUpdate(
  db: D1Database,
  ids: string[],
  sql: string,
  values: (record: BirthdayRecord) => unknown[],
  filter?: (record: BirthdayRecord) => boolean
): Promise<BirthdayRecord[]> {
  const records = (await existingBirthdaysForIds(db, ids)).filter(
    (record) => !filter || filter(record)
  );
  if (records.length === 0) return [];
  await db.batch(records.map((record) => db.prepare(sql).bind(...values(record), record.id)));
  return records;
}

async function refreshed(db: D1Database, records: BirthdayRecord[]): Promise<BirthdayRecord[]> {
  const out: BirthdayRecord[] = [];
  for (const record of records) {
    const next = await getBirthday(db, record.id);
    if (next) out.push(next);
  }
  return out;
}

export async function batchSetBirthdayVisibility(
  db: D1Database,
  ids: string[],
  visible: boolean,
  actor?: AdminUser
): Promise<BirthdayRecord[]> {
  const now = new Date().toISOString();
  const records = await batchUpdate(
    db,
    ids,
    "UPDATE birthday_people SET visible = ?, updated_at = ?, updated_by = ? WHERE id = ?",
    () => [visible ? 1 : 0, now, actor?.username ?? null]
  );
  if (records.length === 0) return [];
  await recordOperationLog(db, {
    action: visible ? "batch_show_birthday" : "batch_hide_birthday",
    entityType: "birthday_batch",
    actor,
    detail: { count: records.length, names: records.slice(0, 8).map((r) => r.name) }
  });
  return refreshed(db, records);
}

export async function batchDeleteBirthdays(
  db: D1Database,
  ids: string[],
  actor?: AdminUser
): Promise<BirthdayRecord[]> {
  const records = await existingBirthdaysForIds(db, ids);
  if (records.length === 0) return [];
  await db.batch(
    records.map((record) => db.prepare("DELETE FROM birthday_people WHERE id = ?").bind(record.id))
  );
  await recordOperationLog(db, {
    action: "batch_delete_birthday",
    entityType: "birthday_batch",
    actor,
    detail: { count: records.length, names: records.slice(0, 8).map((r) => r.name) }
  });
  return records;
}

export async function batchSetBirthdayGroup(
  db: D1Database,
  ids: string[],
  group: string | undefined,
  actor?: AdminUser
): Promise<BirthdayRecord[]> {
  const nextGroup = group?.trim() || undefined;
  const now = new Date().toISOString();
  const records = await batchUpdate(
    db,
    ids,
    "UPDATE birthday_people SET person_group = ?, updated_at = ?, updated_by = ? WHERE id = ?",
    () => [nextGroup ?? null, now, actor?.username ?? null],
    (record) => record.group !== nextGroup
  );
  if (records.length === 0) return [];
  await recordOperationLog(db, {
    action: nextGroup ? "batch_set_group" : "batch_clear_group",
    entityType: "birthday_batch",
    actor,
    detail: {
      count: records.length,
      names: records.slice(0, 8).map((r) => r.name),
      group: nextGroup
    }
  });
  return refreshed(db, records);
}

export async function batchUpdateBirthdayTags(
  db: D1Database,
  ids: string[],
  tags: string[],
  mode: "add" | "remove" | "clear",
  actor?: AdminUser
): Promise<BirthdayRecord[]> {
  const targetTags = normalizeTags(tags);
  const removeTags = new Set(targetTags);
  const nextTagsFor = (record: BirthdayRecord) =>
    mode === "clear"
      ? []
      : mode === "add"
        ? normalizeTags([...record.tags, ...targetTags])
        : record.tags.filter((tag) => !removeTags.has(tag));
  const now = new Date().toISOString();
  const records = await batchUpdate(
    db,
    ids,
    "UPDATE birthday_people SET tags_json = ?, updated_at = ?, updated_by = ? WHERE id = ?",
    (record) => [JSON.stringify(nextTagsFor(record)), now, actor?.username ?? null],
    (record) => !sameStringArray(record.tags, nextTagsFor(record))
  );
  if (records.length === 0) return [];
  await recordOperationLog(db, {
    action: mode === "clear" ? "batch_clear_tags" : mode === "add" ? "batch_add_tags" : "batch_remove_tags",
    entityType: "birthday_batch",
    actor,
    detail: {
      count: records.length,
      names: records.slice(0, 8).map((r) => r.name),
      tags: mode === "clear" ? undefined : targetTags
    }
  });
  return refreshed(db, records);
}

export async function appendBirthdays(
  db: D1Database,
  inputs: BirthdayInput[],
  actor?: AdminUser,
  options: WriteOptions = {}
): Promise<BirthdayRecord[]> {
  const parsed = inputs.map((input) => birthdayInputSchema.parse(input));
  const importable = await filterImportableBirthdays(db, parsed, options);
  const ids = importable.map(() => crypto.randomUUID());
  if (importable.length > 0) {
    await db.batch(
      importable.map((input, index) => insertStatement(db, input, actor?.username, ids[index]))
    );
  }
  return refreshed(db, ids.map((id) => ({ id }) as BirthdayRecord));
}

export async function replaceAllBirthdays(
  db: D1Database,
  inputs: BirthdayInput[],
  actor?: AdminUser,
  options: WriteOptions = {}
): Promise<BirthdayRecord[]> {
  const parsed = inputs.map((input) => birthdayInputSchema.parse(input));
  const importable = await filterImportableBirthdays(db, parsed, { ...options, replaceAll: true });
  await db.batch([
    db.prepare("DELETE FROM birthday_people"),
    ...importable.map((input) => insertStatement(db, input, actor?.username))
  ]);
  if (options.log !== false) {
    await recordOperationLog(db, {
      action: "replace_birthdays",
      entityType: "birthday_batch",
      actor,
      detail: { count: importable.length }
    });
  }
  return listBirthdays(db, true);
}

export async function listOperationLogs(
  db: D1Database,
  limit = 80
): Promise<AdminOperationLog[]> {
  const safeLimit = Number.isFinite(limit) ? Math.min(200, Math.max(1, Math.trunc(limit))) : 80;
  const { results } = await db
    .prepare("SELECT * FROM admin_operation_logs ORDER BY created_at DESC LIMIT ?")
    .bind(safeLimit)
    .all<OperationLogRow>();
  return results.map(rowToOperationLog);
}

export async function recordOperationLog(
  db: D1Database,
  input: OperationLogInput
): Promise<AdminOperationLog> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const detail = serializeLogDetail(input.detail);
  await db
    .prepare(
      `INSERT INTO admin_operation_logs (
        id, action, entity_type, entity_id, entity_name,
        actor_id, actor_name, detail, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      input.action,
      input.entityType,
      input.entityId ?? null,
      input.entityName ?? null,
      input.actor?.id ?? null,
      input.actor?.username ?? null,
      detail ?? null,
      now
    )
    .run();
  return {
    id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    entityName: input.entityName,
    actorId: input.actor?.id,
    actorName: input.actor?.username,
    detail,
    createdAt: now
  };
}

function insertStatement(
  db: D1Database,
  parsed: BirthdayInput,
  updatedBy?: string,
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
      parsed.name,
      parsed.calendarType,
      parsed.year ?? null,
      parsed.month,
      parsed.day,
      parsed.isLeapMonth ? 1 : 0,
      parsed.isLeapMonth ? parsed.leapMonthPolicy ?? null : null,
      parsed.displayAge ? 1 : 0,
      parsed.group ?? null,
      JSON.stringify(parsed.tags ?? []),
      parsed.note ?? null,
      parsed.visible === false ? 0 : 1,
      now,
      now,
      updatedBy ?? null
    );
}

async function assertDuplicatePolicy(
  db: D1Database,
  parsed: BirthdayInput,
  options: WriteOptions,
  ignoreId?: string
): Promise<void> {
  const duplicate = await findDuplicateBirthday(db, parsed, ignoreId);
  if (!duplicate) return;
  if (options.allowDuplicate && hasDistinguishingInfo(parsed)) return;
  if (options.allowDuplicate) {
    throw new DuplicateBirthdayError(
      duplicate,
      "同名同日期记录需要填写分组、标签或备注后才能保留"
    );
  }
  throw new DuplicateBirthdayError(duplicate);
}

async function filterImportableBirthdays(
  db: D1Database,
  parsed: BirthdayInput[],
  options: WriteOptions & { replaceAll?: boolean }
): Promise<BirthdayInput[]> {
  const existing = options.replaceAll ? [] : await listBirthdays(db, true);
  const seen = new Map<string, BirthdayRecord | true>();
  for (const record of existing) seen.set(birthdayIdentity(record), record);
  const importable: BirthdayInput[] = [];
  for (const input of parsed) {
    const identity = birthdayIdentityForInput(input);
    const duplicate = seen.get(identity);
    if (duplicate) {
      if (options.skipDuplicates) continue;
      throw new DuplicateBirthdayError(
        duplicate === true ? materializeInputDuplicate(input) : duplicate
      );
    }
    seen.set(identity, true);
    importable.push(input);
  }
  return importable;
}

async function findDuplicateBirthday(
  db: D1Database,
  input: BirthdayInput,
  ignoreId?: string
): Promise<BirthdayRecord | undefined> {
  const identity = birthdayIdentityForInput(input);
  return (await listBirthdays(db, true)).find(
    (record) => record.id !== ignoreId && birthdayIdentity(record) === identity
  );
}

function birthdayIdentityForInput(input: BirthdayInput): string {
  return birthdayIdentity({ ...input, isLeapMonth: input.isLeapMonth ?? false });
}

function hasDistinguishingInfo(input: BirthdayInput): boolean {
  return Boolean(
    input.group?.trim() || input.note?.trim() || (input.tags ?? []).some((tag) => tag.trim())
  );
}

function materializeInputDuplicate(input: BirthdayInput): BirthdayRecord {
  const now = new Date().toISOString();
  return {
    id: "import-duplicate",
    name: input.name,
    calendarType: input.calendarType,
    year: input.year,
    month: input.month,
    day: input.day,
    isLeapMonth: input.isLeapMonth ?? false,
    leapMonthPolicy: input.leapMonthPolicy,
    displayAge: input.displayAge ?? false,
    group: input.group,
    tags: input.tags ?? [],
    note: input.note,
    visible: input.visible ?? true,
    createdAt: now,
    updatedAt: now
  };
}

async function existingBirthdaysForIds(
  db: D1Database,
  ids: string[]
): Promise<BirthdayRecord[]> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  const out: BirthdayRecord[] = [];
  for (const id of uniqueIds) {
    const record = await getBirthday(db, id);
    if (record) out.push(record);
  }
  return out;
}

function rowToRecord(row: BirthdayRow): BirthdayRecord {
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

function rowToOperationLog(row: OperationLogRow): AdminOperationLog {
  return {
    id: row.id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id ?? undefined,
    entityName: row.entity_name ?? undefined,
    actorId: row.actor_id ?? undefined,
    actorName: row.actor_name ?? undefined,
    detail: row.detail ?? undefined,
    createdAt: row.created_at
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

function normalizeTags(tags: string[]): string[] {
  return Array.from(new Set(tags.map((tag) => tag.trim()).filter(Boolean)));
}

function sameStringArray(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function serializeLogDetail(detail: unknown): string | undefined {
  if (detail === undefined) return undefined;
  if (typeof detail === "string") return detail;
  return JSON.stringify(detail);
}
