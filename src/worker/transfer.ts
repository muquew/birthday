import type { ImportPreview, Person } from "../shared/model.js";
import { personInputSchema, type PersonInputParsed } from "../shared/validate.js";
import { parseCsv } from "./csv.js";
import { listPeople, personIdentity } from "./store.js";

export const CSV_HEADERS = [
  "name", "calendarType", "year", "month", "day", "isLeapMonth",
  "leapMonthPolicy", "displayAge", "group", "tags", "note", "visible"
];

export function personToCsvRow(p: Person): Record<string, unknown> {
  return {
    name: p.name,
    calendarType: p.calendarType,
    year: p.year ?? "",
    month: p.month,
    day: p.day,
    isLeapMonth: p.isLeapMonth,
    leapMonthPolicy: p.leapMonthPolicy ?? "",
    displayAge: p.displayAge,
    group: p.group ?? "",
    tags: p.tags.join("|"),
    note: p.note ?? "",
    visible: p.visible
  };
}

type Seed = { row: number; raw: Record<string, unknown>; errors: string[] };

/**
 * Parse + validate an import payload and classify every row as valid,
 * invalid, or duplicate (against existing records in append mode, and
 * against earlier rows in the same file in both modes).
 * Returns the preview plus the importable inputs (valid rows only).
 */
export async function previewImport(
  db: D1Database,
  options: { format: "csv" | "json"; content: string; mode: "append" | "replace" }
): Promise<{ preview: ImportPreview; inputs: PersonInputParsed[] }> {
  const seeds = options.format === "csv" ? csvSeeds(options.content) : jsonSeeds(options.content);
  if (typeof seeds === "string") {
    return { preview: failedPreview(seeds), inputs: [] };
  }

  const existing =
    options.mode === "append"
      ? new Set((await listPeople(db)).map(personIdentity))
      : new Set<string>();
  const seenInFile = new Set<string>();

  const rows: ImportPreview["rows"] = [];
  const inputs: PersonInputParsed[] = [];
  for (const seed of seeds) {
    const parsed = personInputSchema.safeParse(seed.raw);
    const errors = [
      ...seed.errors,
      ...(parsed.success
        ? []
        : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`))
    ];
    if (!parsed.success || errors.length > 0) {
      rows.push({ row: seed.row, ok: false, error: errors.join("；") });
      continue;
    }
    const identity = personIdentity(parsed.data);
    if (existing.has(identity) || seenInFile.has(identity)) {
      rows.push({ row: seed.row, ok: false, duplicate: true, input: parsed.data });
      continue;
    }
    seenInFile.add(identity);
    rows.push({ row: seed.row, ok: true, input: parsed.data });
    inputs.push(parsed.data);
  }

  return {
    preview: {
      rows,
      valid: rows.filter((r) => r.ok).length,
      invalid: rows.filter((r) => !r.ok && !r.duplicate).length,
      duplicates: rows.filter((r) => r.duplicate).length
    },
    inputs
  };
}

function failedPreview(message: string): ImportPreview {
  return {
    rows: [{ row: 1, ok: false, error: message }],
    valid: 0,
    invalid: 1,
    duplicates: 0
  };
}

function csvSeeds(content: string): Seed[] | string {
  if (!content.trim()) return "CSV 内容为空";
  let records: Record<string, string>[];
  try {
    records = parseCsv(content);
  } catch {
    return "CSV 解析失败，请检查表头、逗号和引号是否完整";
  }
  if (records.length === 0) return "CSV 没有可导入的记录";
  return records.map((record, index) => {
    const errors: string[] = [];
    const raw = normalize({
      ...record,
      year: record.year ? Number(record.year) : undefined,
      isLeapMonth: csvBoolean(record.isLeapMonth, "isLeapMonth", false, errors),
      displayAge: csvBoolean(record.displayAge, "displayAge", false, errors),
      visible: csvBoolean(record.visible, "visible", true, errors),
      leapMonthPolicy: record.leapMonthPolicy || undefined,
      tags: record.tags
        ? record.tags.split(/[;|]/).map((t) => t.trim()).filter(Boolean)
        : []
    });
    return { row: index + 2, raw, errors }; // header is spreadsheet row 1
  });
}

function jsonSeeds(content: string): Seed[] | string {
  if (!content.trim()) return "JSON 内容为空";
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return "JSON 解析失败，请检查格式是否完整";
  }
  const source = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object"
      ? ((parsed as { people?: unknown }).people ??
        (parsed as { birthdays?: unknown }).birthdays)
      : undefined;
  if (!Array.isArray(source)) return "JSON 需要是数组，或包含 people 数组";
  if (source.length === 0) return "JSON 没有可导入的记录";
  return source.map((row, index) => ({
    row: index + 1,
    raw:
      row && typeof row === "object"
        ? normalize({ ...(row as Record<string, unknown>) })
        : {},
    errors: []
  }));
}

/** Tolerate friendly/legacy spellings in hand-made files: 公历/农历 labels,
 * "1月28日" / "闰6月1日" birthday text, string numbers and booleans,
 * tags as a "|"-joined string. Canonical export output passes through. */
function normalize(raw: Record<string, unknown>): Record<string, unknown> {
  const birthday = parseBirthdayText(raw.birthday ?? raw.date);
  return {
    ...raw,
    calendarType: normalizeCalendarType(raw.calendarType ?? raw.type) ?? raw.calendarType,
    month: numberField(raw.month) ?? birthday?.month ?? raw.month,
    day: numberField(raw.day) ?? birthday?.day ?? raw.day,
    year: numberField(raw.year) ?? (raw.year === "" || raw.year === null ? undefined : raw.year),
    leapMonthPolicy: raw.leapMonthPolicy === "" || raw.leapMonthPolicy === null ? undefined : raw.leapMonthPolicy,
    isLeapMonth: booleanField(raw.isLeapMonth) || Boolean(birthday?.isLeapMonth),
    displayAge: booleanField(raw.displayAge),
    visible: raw.visible === undefined ? true : booleanField(raw.visible, true),
    tags:
      typeof raw.tags === "string"
        ? raw.tags.split(/[;|]/).map((t) => t.trim()).filter(Boolean)
        : raw.tags
  };
}

function normalizeCalendarType(value: unknown): string | undefined {
  const text = String(value ?? "").trim().toLowerCase();
  if (["gregorian", "solar", "公历", "阳历", "新历", "新曆"].includes(text)) return "gregorian";
  if (["lunar", "农历", "農曆", "阴历", "陰曆"].includes(text)) return "lunar";
  return undefined;
}

function parseBirthdayText(
  value: unknown
): { month: number; day: number; isLeapMonth: boolean } | undefined {
  const match = String(value ?? "")
    .trim()
    .match(/^(闰)?\s*(\d{1,2})\s*(?:月|[/-])\s*(\d{1,2})\s*(?:日|号)?$/);
  return match
    ? { month: Number(match[2]), day: Number(match[3]), isLeapMonth: Boolean(match[1]) }
    : undefined;
}

function numberField(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function booleanField(value: unknown, defaultValue = false): boolean {
  if (typeof value === "boolean") return value;
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return defaultValue;
  return ["1", "true", "yes", "y", "是", "显示", "公开"].includes(text);
}

function csvBoolean(
  value: string | undefined,
  field: string,
  defaultValue: boolean,
  errors: string[]
): boolean {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return defaultValue;
  if (["1", "true", "yes", "y", "是", "显示", "公开"].includes(text)) return true;
  if (["0", "false", "no", "n", "否", "隐藏", "不公开"].includes(text)) return false;
  errors.push(`${field}: 布尔值只能填写 true/false、yes/no、是/否、显示/隐藏、公开/不公开 或 1/0`);
  return defaultValue;
}
