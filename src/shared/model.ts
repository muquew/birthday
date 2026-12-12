// Shared contract between the public/admin frontend and the Worker.
// The site lives under /xingxing so sibling sites can share the hostname.

export const BASE_PATH = "/xingxing";
export const API_BASE = `${BASE_PATH}/api`;

export type CalendarType = "gregorian" | "lunar";

/**
 * What to do in years that have no matching leap month:
 * - onlyLeapMonth: celebrate only in years with that leap month (long gaps)
 * - normalMonthIfNoLeap: fall back to the normal month of the same number
 */
export type LeapMonthPolicy = "onlyLeapMonth" | "normalMonthIfNoLeap";

export type Person = {
  id: string;
  name: string;
  calendarType: CalendarType;
  /** Birth year in the person's own calendar; absent when unknown/private. */
  year?: number;
  month: number;
  day: number;
  isLeapMonth: boolean;
  leapMonthPolicy?: LeapMonthPolicy;
  /** When true (and year is set) the public page may show the age. */
  displayAge: boolean;
  group?: string;
  tags: string[];
  /** Admin-only maintenance note; never sent to the public snapshot. */
  note?: string;
  visible: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
};

/** Write payload for create/update/import. Defaults: isLeapMonth=false,
 * displayAge=false, visible=true, tags=[]. */
export type PersonInput = {
  name: string;
  calendarType: CalendarType;
  year?: number;
  month: number;
  day: number;
  isLeapMonth?: boolean;
  leapMonthPolicy?: LeapMonthPolicy;
  displayAge?: boolean;
  group?: string;
  tags?: string[];
  note?: string;
  visible?: boolean;
};

/** Person as exposed publicly: no note/visibility/audit fields, and the
 * birth year is present only when displayAge is on. */
export type PublicPerson = Omit<
  Person,
  "visible" | "createdAt" | "updatedAt" | "updatedBy" | "note"
>;

export type Settings = {
  siteName: string;
  correctionContact: string;
  defaultUpcomingDays: number;
  /** Templates may use {names}, {subject} and {count} placeholders. */
  greetingTemplates: string[];
};

/** Public snapshot. `version` is the data_version the ETag "v{version}"
 * is derived from; it bumps on every admin write. */
export type Snapshot = {
  version: number;
  settings: Settings;
  people: PublicPerson[];
};

export type OpLog = {
  id: string;
  action: string;
  entityName?: string;
  actorName?: string;
  detail?: string;
  createdAt: string;
};

export type AdminState = {
  version: number;
  people: Person[];
  settings: Settings;
  logs: OpLog[];
};

/**
 * Import dry-run / result preview. Counts partition the rows:
 * valid (importable) + invalid (validation errors) + duplicates = rows.
 * A duplicate row has ok=false and duplicate=true; it is skipped when
 * skipDuplicates is set, otherwise the import is rejected with 409.
 */
export type ImportPreview = {
  rows: {
    /** CSV: spreadsheet row number (header is row 1). JSON: 1-based index. */
    row: number;
    ok: boolean;
    error?: string;
    duplicate?: boolean;
    input?: PersonInput;
  }[];
  valid: number;
  invalid: number;
  duplicates: number;
};

export type AuditIssue = {
  kind: string;
  severity: "bad" | "warn" | "info";
  title: string;
  detail: string;
  names: string[];
};
