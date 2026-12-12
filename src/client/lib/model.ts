import type {
  AdminState,
  AuditIssue,
  ImportPreview,
  OpLog,
  Person,
  PersonInput,
  PublicPerson,
  Settings,
  Snapshot
} from "../../shared/model.js";
import {
  ageAt,
  lunarLabel,
  nextOccurrence,
  originalLabel,
  sortByNext,
  todayLocal,
  weekdayLabel,
  type LocalDate
} from "../../shared/calendar.js";
const DEFAULT_SETTINGS = {
  siteName: "星星生日墙",
  correctionContact: "如发现姓名、日期或农历规则有误，请联系管理员修正。",
  defaultUpcomingDays: 30,
  greetingTemplates: [] as string[]
};

export type { AdminState, AuditIssue, ImportPreview, LocalDate, OpLog, Person, PersonInput, PublicPerson, Settings, Snapshot };

/* ------------------------------------------------------------------ */
/* Local view shapes. The shared contract types are normalised once,  */
/* here, so pages work with one stable shape regardless of aliases.   */
/* ------------------------------------------------------------------ */

export type CalendarType = "gregorian" | "lunar";
export type LeapMonthPolicy = "onlyLeapMonth" | "normalMonthIfNoLeap";

export interface PersonView {
  id: string;
  name: string;
  calendarType: CalendarType;
  year?: number;
  month: number;
  day: number;
  isLeapMonth: boolean;
  leapMonthPolicy?: LeapMonthPolicy;
  displayAge: boolean;
  group?: string;
  tags: string[];
  note?: string;
  visible: boolean;
  createdAt?: string;
  updatedAt?: string;
  /** Next occurrence on/after today, computed locally. */
  next?: { date: LocalDate; daysUntil: number; sourceYear: number; note?: string };
  age?: number;
  originalText: string;
}

export interface SiteSettings {
  siteName: string;
  correctionContact: string;
  upcomingDays: number;
  greetingTemplates: string[];
}

export interface LogView {
  id: string;
  action: string;
  entityName?: string;
  detail?: string;
  actor?: string;
  createdAt: string;
}

export interface AuditIssueView {
  id: string;
  kind: string;
  severity: "bad" | "warn" | "info";
  title: string;
  description: string;
  people: PersonView[];
}

export interface ImportRowView {
  rowNumber: number;
  name: string;
  summary: string;
  errors: string[];
  duplicate: boolean;
  skipped: boolean;
}

export interface ImportPreviewView {
  validCount: number;
  invalidCount: number;
  importableCount: number;
  skippedCount: number;
  duplicateCount: number;
  rows: ImportRowView[];
  importedCount?: number;
}

type Raw = Record<string, unknown>;
const raw = (value: unknown): Raw =>
  value && typeof value === "object" ? (value as Raw) : {};
const str = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;
const num = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

export function normalizeSettings(input: unknown): SiteSettings {
  const s = raw(input ?? DEFAULT_SETTINGS);
  const d = raw(DEFAULT_SETTINGS);
  const templates =
    (Array.isArray(s.birthdayGreetingTemplates) && s.birthdayGreetingTemplates) ||
    (Array.isArray(s.greetingTemplates) && s.greetingTemplates) ||
    (Array.isArray(d.birthdayGreetingTemplates) && d.birthdayGreetingTemplates) ||
    (Array.isArray(d.greetingTemplates) && d.greetingTemplates) ||
    [];
  return {
    siteName: str(s.siteName) ?? str(d.siteName) ?? "星星生日墙",
    // Empty string is a deliberate "hide the correction panel".
    correctionContact:
      typeof s.correctionContact === "string"
        ? s.correctionContact
        : (str(d.correctionContact) ?? ""),
    upcomingDays:
      num(s.defaultUpcomingDays) ?? num(s.upcomingDays) ?? num(d.defaultUpcomingDays) ?? num(d.upcomingDays) ?? 30,
    greetingTemplates: templates.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
  };
}

export function settingsToInput(settings: SiteSettings): Settings {
  return {
    siteName: settings.siteName,
    correctionContact: settings.correctionContact,
    defaultUpcomingDays: settings.upcomingDays,
    greetingTemplates: settings.greetingTemplates
  } as unknown as Settings;
}

function normalizePerson(input: unknown): Omit<PersonView, "next" | "age" | "originalText"> {
  const p = raw(input);
  const type = str(p.calendarType) ?? str(p.type) ?? "gregorian";
  return {
    id: str(p.id) ?? "",
    name: str(p.name) ?? "未命名",
    calendarType: type === "lunar" ? "lunar" : "gregorian",
    year: num(p.year) ?? undefined,
    month: num(p.month) ?? 1,
    day: num(p.day) ?? 1,
    isLeapMonth: Boolean(p.isLeapMonth ?? p.leapMonth ?? false),
    leapMonthPolicy:
      p.leapMonthPolicy === "onlyLeapMonth" || p.leapMonthPolicy === "normalMonthIfNoLeap"
        ? p.leapMonthPolicy
        : undefined,
    displayAge: Boolean(p.displayAge ?? p.showAge ?? false),
    group: str(p.group),
    tags: Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === "string") : [],
    note: str(p.note),
    visible: p.visible !== undefined ? Boolean(p.visible) : p.hidden !== undefined ? !p.hidden : true,
    createdAt: str(p.createdAt),
    updatedAt: str(p.updatedAt)
  };
}

export function diffDays(from: LocalDate, to: LocalDate): number {
  const a = Date.UTC(from.year, from.month - 1, from.day);
  const b = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((b - a) / 86400000);
}

function occurrenceOf(person: Raw, from: LocalDate): PersonView["next"] {
  try {
    const result: unknown = (nextOccurrence as (...args: unknown[]) => unknown)(person, from);
    if (!result) return undefined;
    const r = raw(result);
    const dateRaw = raw(r.date ?? result);
    const date: LocalDate = {
      year: num(dateRaw.year) ?? from.year,
      month: num(dateRaw.month) ?? 1,
      day: num(dateRaw.day) ?? 1
    };
    return {
      date,
      daysUntil: num(r.daysUntil) ?? diffDays(from, date),
      sourceYear: num(r.sourceYear) ?? date.year,
      note: str(r.note) ?? str(r.observed)
    };
  } catch {
    return undefined;
  }
}

function ageOf(person: Raw, base: PersonView, today: LocalDate): number | undefined {
  if (!base.displayAge || !base.year || !base.next) return undefined;
  try {
    const fn = ageAt as (...args: unknown[]) => unknown;
    for (const args of [[person, base.next], [person, base.next.date], [person, today], [person]]) {
      const value = fn(...args);
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
    }
  } catch {
    /* fall through to local computation */
  }
  return Math.max(0, base.next.sourceYear - base.year);
}

/** Enrich a raw person (public or admin) with locally computed occurrence. */
export function toPersonView(input: unknown, today: LocalDate = todayLocal()): PersonView {
  const base = normalizePerson(input);
  const personRaw = raw(input);
  let originalText: string;
  try {
    originalText = String((originalLabel as (...args: unknown[]) => unknown)(input) ?? "");
  } catch {
    originalText = "";
  }
  originalText = originalText.replace(/^(公历|农历)\s*/, "");
  if (!originalText) {
    originalText = `${base.year ? `${base.year}年` : ""}${base.month}月${base.day}日`;
  }
  const view: PersonView = { ...base, originalText, next: occurrenceOf(personRaw, today) };
  view.age = ageOf(personRaw, view, today);
  return view;
}

export function toPersonViews(list: unknown, today: LocalDate = todayLocal()): PersonView[] {
  if (!Array.isArray(list)) return [];
  let ordered: unknown[] = list;
  try {
    const sorted: unknown = (sortByNext as (...args: unknown[]) => unknown)(list, today);
    if (Array.isArray(sorted) && sorted.length === list.length) ordered = sorted;
  } catch {
    /* local sort below */
  }
  return ordered
    .map((item) => toPersonView(raw(item).person ?? item, today))
    .sort(
      (a, b) =>
        (a.next?.daysUntil ?? Number.MAX_SAFE_INTEGER) - (b.next?.daysUntil ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name, "zh-CN")
    );
}

/** Occurrence of a person inside a specific calendar month, if any. */
export function occurrenceInMonth(person: PersonView, year: number, month: number): LocalDate | undefined {
  const next = occurrenceOf(person as unknown as Raw, { year, month, day: 1 });
  return next && next.date.year === year && next.date.month === month ? next.date : undefined;
}

export function normalizeLog(input: unknown): LogView {
  const l = raw(input);
  return {
    id: str(l.id) ?? Math.random().toString(36).slice(2),
    action: str(l.action) ?? "操作",
    entityName: str(l.entityName) ?? str(l.name),
    detail: str(l.detail) ?? str(l.description),
    actor: str(l.actorName) ?? str(l.actor) ?? str(l.actorId),
    createdAt: str(l.createdAt) ?? ""
  };
}

export function normalizeAuditIssue(input: unknown, today: LocalDate): AuditIssueView {
  const i = raw(input);
  const peopleRaw = (Array.isArray(i.people) && i.people) || (Array.isArray(i.birthdays) && i.birthdays) || [];
  const names = Array.isArray(i.names) ? i.names.filter((n): n is string => typeof n === "string") : [];
  const severity = i.severity === "bad" || i.severity === "warn" ? i.severity : "info";
  return {
    id: str(i.id) ?? str(i.kind) ?? Math.random().toString(36).slice(2),
    kind: str(i.kind) ?? "",
    severity,
    title: str(i.title) ?? "数据提示",
    description: str(i.description) ?? str(i.detail) ?? "",
    people: peopleRaw.length
      ? peopleRaw.map((p) => toPersonView(p, today))
      : names.map((name) => ({ ...toPersonView({ name }, today), originalText: "" }))
  };
}

export function normalizeImportPreview(input: unknown): ImportPreviewView {
  const root = raw(input);
  const preview = raw(root.preview ?? root);
  const rowsRaw = Array.isArray(preview.rows) ? preview.rows : [];
  const rows: ImportRowView[] = rowsRaw.map((rowInput, index) => {
    const row = raw(rowInput);
    const data = raw(row.input ?? row.person ?? row.data ?? row);
    const errors = typeof row.error === "string" && row.error ? [row.error] : Array.isArray(row.errors)
      ? row.errors.map((e) => (typeof e === "string" ? e : str(raw(e).message) ?? "格式有误"))
      : [];
    const type = str(data.calendarType) ?? str(data.type);
    const summary = [
      type === "lunar" ? "农历" : type ? "公历" : "",
      data.year ? `${data.year}年` : "",
      data.month && data.day ? `${data.month}月${data.day}日` : "",
      str(data.group) ?? ""
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      rowNumber: num(row.rowNumber) ?? num(row.row) ?? index + 1,
      name: str(data.name) ?? "—",
      summary,
      errors,
      duplicate: Boolean(row.duplicateCandidate ?? row.duplicateInImportRow ?? row.duplicate),
      skipped: Boolean(row.skipped) || Boolean(row.duplicate)
    };
  });
  const imported =
    num(root.imported) ?? num(root.importedCount) ??
    num(root.createdCount) ??
    (Array.isArray(root.created) ? root.created.length : undefined) ??
    (Array.isArray(root.imported) ? root.imported.length : undefined);
  return {
    validCount: num(preview.valid) ?? num(preview.validCount) ?? rows.filter((r) => r.errors.length === 0).length,
    invalidCount: num(preview.invalid) ?? num(preview.invalidCount) ?? rows.filter((r) => r.errors.length > 0).length,
    importableCount: num(preview.valid) ?? num(preview.importableCount) ?? rows.filter((r) => r.errors.length === 0 && !r.skipped).length,
    skippedCount: num(preview.duplicates) ?? num(preview.skippedCount) ?? rows.filter((r) => r.skipped).length,
    duplicateCount:
      num(preview.duplicates) ??
      ((num(preview.duplicateExistingCount) ?? 0) + (num(preview.duplicateInImportCount) ?? 0) ||
        rows.filter((r) => r.duplicate).length),
    rows,
    importedCount: imported
  };
}

export { lunarLabel, todayLocal, weekdayLabel };

export function formatSolar(date: LocalDate): string {
  return `${date.year}年${date.month}月${date.day}日`;
}

export function formatShort(date: LocalDate): string {
  return `${date.month}月${date.day}日`;
}

export function countdownText(daysUntil: number): string {
  if (daysUntil <= 0) return "今天";
  if (daysUntil === 1) return "明天";
  if (daysUntil === 2) return "后天";
  if (daysUntil > 365) return `约 ${Math.round(daysUntil / 365.25)} 年后`;
  return `${daysUntil} 天后`;
}

/** Fill a greeting template for today's people. */
export function renderGreeting(template: string, names: string[]): string {
  const joined = names.join("、");
  const subject = names.length > 1 ? "你们" : "你";
  return template
    .replaceAll("{names}", joined)
    .replaceAll("{name}", joined)
    .replaceAll("{subject}", subject)
    .replaceAll("{count}", String(names.length));
}

export const FALLBACK_GREETINGS = [
  "祝 {names} 生日快乐！愿新的一岁眼里有光、心里有路，平安喜乐。",
  "今天把最亮的一颗星留给 {names}。生日快乐，愿{subject}所行皆顺，所遇皆暖。",
  "{names}，生日快乐！愿这一岁有热爱撑腰，有朋友同行。"
];

/** Searchable text for a person: name/group/tags plus every way a
 * visitor might type the date — 12月18日, 12-18, 12/18, 冬月初六,
 * the next occurrence's Gregorian + lunar labels, countdown words. */
export function personSearchText(person: PersonView): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const parts = [
    person.name,
    person.group ?? "",
    ...person.tags,
    person.note ?? "",
    person.calendarType === "lunar" ? "农历" : "公历",
    person.originalText,
    `${person.month}月${person.day}日`,
    `${person.month}-${person.day}`,
    `${pad(person.month)}-${pad(person.day)}`,
    `${person.month}/${person.day}`,
    person.year ? `${person.year}年${person.month}月${person.day}日` : "",
    person.isLeapMonth ? "闰月" : ""
  ];
  if (person.next) {
    const { date, daysUntil } = person.next;
    parts.push(
      formatSolar(date),
      formatShort(date),
      `${date.month}-${date.day}`,
      `${pad(date.month)}-${pad(date.day)}`,
      lunarLabel(date).replace(/^农历\s*/, ""),
      weekdayLabel(date),
      countdownText(daysUntil),
      daysUntil === 0 ? "今日生日 今天" : ""
    );
  }
  return parts.filter(Boolean).join(" ").toLowerCase();
}

/** Query match tolerant of separators: "12-18", "12/18" and "12月18日"
 * all find the same person; whitespace splits into AND terms. */
export function matchesPersonQuery(person: PersonView, query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = personSearchText(person);
  const compact = haystack.replace(/[\s\-/年月日]/g, "");
  return terms.every((term) => {
    // "1月" must not substring-match "12月": month terms compare exactly
    // against the birthday month or the next occurrence month.
    const monthTerm = /^(\d{1,2})月(?:(\d{1,2})日?)?$/.exec(term);
    if (monthTerm) {
      const month = Number(monthTerm[1]);
      const day = monthTerm[2] ? Number(monthTerm[2]) : undefined;
      const hit = (m: number, d: number) => m === month && (day === undefined || d === day);
      return hit(person.month, person.day) || (person.next ? hit(person.next.date.month, person.next.date.day) : false);
    }
    return haystack.includes(term) || compact.includes(term.replace(/[\s\-/年月日]/g, ""));
  });
}
