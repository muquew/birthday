import { Lunar, LunarMonth, LunarYear } from "lunar-javascript";
import type { CalendarType, LeapMonthPolicy } from "./model.js";

export type LocalDate = { year: number; month: number; day: number };

export type OccurrenceInput = {
  calendarType: CalendarType;
  month: number;
  day: number;
  isLeapMonth?: boolean;
  leapMonthPolicy?: LeapMonthPolicy;
};

export type Occurrence = {
  date: LocalDate;
  daysUntil: number;
  /** Year in the person's own calendar this occurrence belongs to. For a
   * lunar 腊月 birthday the Gregorian date may fall in sourceYear + 1. */
  sourceYear: number;
  /** Set when the date is observed on a substitute day, e.g. Feb 29 on
   * Feb 28, a leap-month birthday in the normal month, or lunar day 30
   * clamped to 廿九 in a 29-day month. Human-readable explanation. */
  observed?: string;
};

const LUNAR_MONTHS = [
  "正月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "冬月", "腊月"
];
const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

/** How far ahead to search. A specific leap month can gap ~19 years
 * (闰六月: 2025 -> 2036 is 11; worst cases approach two decades), so
 * search generously; each step is a cheap table lookup. */
const SEARCH_YEARS = 45;

export function todayLocal(tz = "Asia/Shanghai", now = new Date()): LocalDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

export function nextOccurrence(
  p: OccurrenceInput,
  today: LocalDate
): Occurrence | undefined {
  // Start one source year back: a lunar 腊月 date of last lunar year can
  // still be upcoming this Gregorian January/February.
  for (let offset = -1; offset <= SEARCH_YEARS; offset++) {
    const sourceYear = today.year + offset;
    const found = occurrenceInYear(p, sourceYear);
    if (!found) continue;
    const daysUntil = diffDays(today, found.date);
    if (daysUntil >= 0) return { ...found, daysUntil, sourceYear };
  }
  return undefined;
}

/** The occurrence belonging to one source year, if it exists that year
 * (onlyLeapMonth birthdays have none in years without that leap month). */
export function occurrenceInYear(
  p: OccurrenceInput,
  sourceYear: number
): { date: LocalDate; observed?: string } | undefined {
  return p.calendarType === "gregorian"
    ? gregorianInYear(p, sourceYear)
    : lunarInYear(p, sourceYear);
}

function gregorianInYear(p: OccurrenceInput, year: number) {
  if (p.month === 2 && p.day === 29 && !isLeapYear(year)) {
    return {
      date: { year, month: 2, day: 28 },
      observed: "非闰年按 2 月 28 日展示"
    };
  }
  if (p.day < 1 || p.day > daysInGregorianMonth(year, p.month)) return undefined;
  return { date: { year, month: p.month, day: p.day } };
}

function lunarInYear(p: OccurrenceInput, year: number) {
  const hasLeap = p.isLeapMonth && lunarLeapMonth(year) === p.month;
  if (p.isLeapMonth && !hasLeap && p.leapMonthPolicy === "onlyLeapMonth") {
    return undefined;
  }
  const signedMonth = hasLeap ? -p.month : p.month;
  let observed =
    p.isLeapMonth && !hasLeap ? "该年无对应闰月，按普通农历月展示" : undefined;

  // A lunar month has 29 or 30 days; a 三十 birthday in a 29-day month is
  // observed on 廿九 (the month's last day) instead of vanishing that year.
  let day = p.day;
  const dayCount = lunarMonthDayCount(year, signedMonth);
  if (dayCount > 0 && day > dayCount) {
    day = dayCount;
    observed = `该农历月只有${lunarDayName(dayCount)}，按${lunarDayName(dayCount)}展示`;
  }

  try {
    const solar = Lunar.fromYmd(year, signedMonth, day).getSolar();
    return {
      date: { year: solar.getYear(), month: solar.getMonth(), day: solar.getDay() },
      observed
    };
  } catch {
    return undefined;
  }
}

/** e.g. 农历 冬月初四 / 农历 闰六月初一 / 公历 12月18日.
 * The year is included only when p.year is set: 公历 1990年12月18日. */
export function originalLabel(p: {
  calendarType: CalendarType;
  year?: number;
  month: number;
  day: number;
  isLeapMonth?: boolean;
}): string {
  const year = p.year ? `${p.year}年` : "";
  if (p.calendarType === "gregorian") {
    return `公历 ${year}${p.month}月${p.day}日`;
  }
  const leap = p.isLeapMonth ? "闰" : "";
  const month = LUNAR_MONTHS[p.month - 1] ?? `${p.month}月`;
  return `农历 ${year}${leap}${month}${lunarDayName(p.day)}`;
}

/** Lunar label for a Gregorian date, e.g. 农历 冬月初十 / 农历 闰六月初一. */
export function lunarLabel(date: LocalDate): string {
  const lunar = Lunar.fromDate(new Date(date.year, date.month - 1, date.day));
  return `农历 ${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
}

export function weekdayLabel(date: LocalDate): string {
  const day = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
  return WEEKDAYS[day];
}

/** Age turned at this occurrence; undefined unless a birth year is known
 * and age display is on. */
export function ageAt(
  p: { year?: number; displayAge?: boolean },
  occ: { sourceYear: number } | undefined
): number | undefined {
  if (!p.year || p.displayAge === false || !occ) return undefined;
  return Math.max(0, occ.sourceYear - p.year);
}

/** Soonest birthday first; people with no occurrence in range go last.
 * Ties break by name (zh-CN). Returns a new array. */
export function sortByNext<T extends OccurrenceInput & { name: string }>(
  people: T[],
  today: LocalDate
): T[] {
  return people
    .map((person) => ({ person, days: nextOccurrence(person, today)?.daysUntil }))
    .sort((a, b) => {
      const da = a.days ?? Number.MAX_SAFE_INTEGER;
      const db = b.days ?? Number.MAX_SAFE_INTEGER;
      return da !== db ? da - db : a.person.name.localeCompare(b.person.name, "zh-CN");
    })
    .map(({ person }) => person);
}

export function lunarDayName(day: number): string {
  const digits = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  if (day >= 1 && day <= 10) return `初${day === 10 ? "十" : digits[day]}`;
  if (day >= 11 && day <= 19) return `十${digits[day - 10]}`;
  if (day === 20) return "二十";
  if (day >= 21 && day <= 29) return `廿${digits[day - 20]}`;
  if (day === 30) return "三十";
  return `${day}日`;
}

export function isLeapYear(year: number): boolean {
  return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
}

export function daysInGregorianMonth(year: number, month: number): number {
  if (month < 1 || month > 12) return 0;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function diffDays(from: LocalDate, to: LocalDate): number {
  const utcDay = (d: LocalDate) =>
    Math.floor(Date.UTC(d.year, d.month - 1, d.day) / 86_400_000);
  return utcDay(to) - utcDay(from);
}

/** Leap month number of a lunar year, or 0 when it has none. */
export function lunarLeapMonth(year: number): number {
  try {
    return LunarYear.fromYear(year).getLeapMonth();
  } catch {
    return 0;
  }
}

function lunarMonthDayCount(year: number, signedMonth: number): number {
  try {
    return LunarMonth.fromYm(year, signedMonth)?.getDayCount() ?? 0;
  } catch {
    return 0;
  }
}
