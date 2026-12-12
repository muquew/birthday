import { describe, expect, it } from "vitest";
import {
  ageAt,
  lunarLabel,
  nextOccurrence,
  occurrenceInYear,
  originalLabel,
  sortByNext,
  todayLocal,
  weekdayLabel,
  type LocalDate
} from "./calendar.js";

const d = (year: number, month: number, day: number): LocalDate => ({ year, month, day });
const greg = (month: number, day: number) => ({
  calendarType: "gregorian" as const,
  month,
  day,
  isLeapMonth: false
});
const lunar = (month: number, day: number, extra: object = {}) => ({
  calendarType: "lunar" as const,
  month,
  day,
  isLeapMonth: false,
  ...extra
});

describe("nextOccurrence: gregorian", () => {
  it("finds this year's date and counts days", () => {
    const occ = nextOccurrence(greg(8, 12), d(2026, 5, 24));
    expect(occ?.date).toEqual(d(2026, 8, 12));
    expect(occ?.daysUntil).toBe(80);
    expect(occ?.sourceYear).toBe(2026);
    expect(occ?.observed).toBeUndefined();
  });

  it("rolls to next year once the date has passed; today counts as 0", () => {
    expect(nextOccurrence(greg(1, 2), d(2026, 5, 24))?.date).toEqual(d(2027, 1, 2));
    expect(nextOccurrence(greg(5, 24), d(2026, 5, 24))?.daysUntil).toBe(0);
  });

  it("observes Feb 29 on Feb 28 in non-leap years, with a note", () => {
    const occ = nextOccurrence(greg(2, 29), d(2026, 1, 1));
    expect(occ?.date).toEqual(d(2026, 2, 28));
    expect(occ?.observed).toContain("2 月 28 日");
    const leap = nextOccurrence(greg(2, 29), d(2028, 1, 1));
    expect(leap?.date).toEqual(d(2028, 2, 29));
    expect(leap?.observed).toBeUndefined();
  });
});

describe("nextOccurrence: lunar", () => {
  it("converts a normal lunar date", () => {
    expect(occurrenceInYear(lunar(4, 8), 2026)?.date).toEqual(d(2026, 5, 24));
  });

  it("finds a 腊月 birthday whose Gregorian date is early next year", () => {
    const occ = nextOccurrence(lunar(12, 1), d(2026, 1, 1));
    expect(occ?.sourceYear).toBe(2025);
    expect(occ?.date).toEqual(d(2026, 1, 19));
    expect(occ?.daysUntil).toBe(18);
  });

  it("onlyLeapMonth skips years without that leap month (long gap)", () => {
    const person = lunar(6, 1, { isLeapMonth: true, leapMonthPolicy: "onlyLeapMonth" });
    expect(occurrenceInYear(person, 2026)).toBeUndefined();
    const occ = nextOccurrence(person, d(2026, 1, 1));
    expect(occ?.sourceYear).toBe(2036);
    expect(occ?.date).toEqual(d(2036, 7, 23));
  });

  it("normalMonthIfNoLeap falls back to the normal month, with a note", () => {
    const person = lunar(6, 1, {
      isLeapMonth: true,
      leapMonthPolicy: "normalMonthIfNoLeap"
    });
    const occ = occurrenceInYear(person, 2026);
    expect(occ?.date).toEqual(d(2026, 7, 14));
    expect(occ?.observed).toContain("普通农历月");
    // In a year that does have 闰六月 it uses the leap month itself.
    const leapYear = occurrenceInYear(person, 2025);
    expect(leapYear?.date).toEqual(d(2025, 7, 25));
    expect(leapYear?.observed).toBeUndefined();
  });

  it("clamps lunar 三十 to 廿九 in a 29-day month instead of skipping", () => {
    // 2026 腊月 has 29 days.
    const occ = occurrenceInYear(lunar(12, 30), 2026);
    expect(occ?.date).toEqual(d(2027, 2, 5)); // 腊月廿九
    expect(occ?.observed).toContain("廿九");
  });
});

describe("labels", () => {
  it("originalLabel formats both calendars, year only when present", () => {
    expect(originalLabel({ calendarType: "lunar", month: 11, day: 4 })).toBe("农历 冬月初四");
    expect(originalLabel({ calendarType: "gregorian", month: 12, day: 18 })).toBe(
      "公历 12月18日"
    );
    expect(
      originalLabel({ calendarType: "gregorian", year: 1990, month: 12, day: 18 })
    ).toBe("公历 1990年12月18日");
    expect(
      originalLabel({ calendarType: "lunar", month: 6, day: 1, isLeapMonth: true })
    ).toBe("农历 闰六月初一");
    expect(originalLabel({ calendarType: "lunar", month: 12, day: 30 })).toBe(
      "农历 腊月三十"
    );
    expect(originalLabel({ calendarType: "lunar", month: 1, day: 21 })).toBe(
      "农历 正月廿一"
    );
  });

  it("lunarLabel and weekdayLabel describe a Gregorian date", () => {
    expect(lunarLabel(d(2026, 12, 18))).toBe("农历 冬月初十");
    expect(lunarLabel(d(2025, 7, 25))).toBe("农历 闰六月初一");
    expect(weekdayLabel(d(2026, 12, 12))).toBe("星期六");
  });

  it("todayLocal resolves the date in the given timezone", () => {
    const instant = new Date("2026-12-12T16:30:00Z"); // 2026-12-13 00:30 in Shanghai
    expect(todayLocal("Asia/Shanghai", instant)).toEqual(d(2026, 12, 13));
    expect(todayLocal("UTC", instant)).toEqual(d(2026, 12, 12));
  });
});

describe("ageAt and sortByNext", () => {
  it("ageAt needs a year and displayAge", () => {
    expect(ageAt({ year: 1990, displayAge: true }, { sourceYear: 2026 })).toBe(36);
    expect(ageAt({ year: 1990, displayAge: false }, { sourceYear: 2026 })).toBeUndefined();
    expect(ageAt({ displayAge: true }, { sourceYear: 2026 })).toBeUndefined();
    expect(ageAt({ year: 1990, displayAge: true }, undefined)).toBeUndefined();
  });

  it("sortByNext orders soonest first, ties by name, without mutating", () => {
    const people = [
      { name: "丙", ...greg(12, 25) },
      { name: "甲", ...greg(12, 13) },
      { name: "乙", ...greg(12, 13) },
      { name: "丁", ...lunar(6, 1, { isLeapMonth: true, leapMonthPolicy: "onlyLeapMonth" }) }
    ];
    const sorted = sortByNext(people, d(2026, 12, 12));
    expect(sorted.map((p) => p.name)).toEqual(["甲", "乙", "丙", "丁"]);
    expect(people[0].name).toBe("丙");
  });
});
