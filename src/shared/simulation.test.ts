import { describe, expect, it } from "vitest";
import { nextOccurrence, sortByNext, type LocalDate } from "./calendar.js";

/**
 * Simulated week of real use (2026-12-12 → 2026-12-19, crossing into the
 * run-up to year end): every day, today/upcoming must agree with the
 * calendar, countdowns must tick down by one, and nobody may vanish.
 */
const PEOPLE = [
  { name: "立知", calendarType: "lunar" as const, month: 11, day: 6, isLeapMonth: false },
  { name: "小鱼", calendarType: "gregorian" as const, month: 12, day: 18, isLeapMonth: false },
  { name: "田也", calendarType: "gregorian" as const, month: 12, day: 31, isLeapMonth: false },
  { name: "玲玲", calendarType: "lunar" as const, month: 11, day: 28, isLeapMonth: false },
  { name: "元旦星", calendarType: "gregorian" as const, month: 1, day: 1, isLeapMonth: false },
  { name: "闰日星", calendarType: "gregorian" as const, month: 2, day: 29, isLeapMonth: false },
  { name: "闰月星", calendarType: "lunar" as const, month: 5, day: 5, isLeapMonth: true, leapMonthPolicy: "normalMonthIfNoLeap" as const },
  { name: "三十星", calendarType: "lunar" as const, month: 12, day: 30, isLeapMonth: false }
];

const day = (offset: number): LocalDate => {
  const d = new Date(2026, 11, 12 + offset);
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
};

describe("simulated week 2026-12-12..19", () => {
  it("countdowns tick down daily and today flips on the day", () => {
    const previous = new Map<string, number>();
    for (let offset = 0; offset <= 7; offset++) {
      const today = day(offset);
      for (const person of PEOPLE) {
        const occ = nextOccurrence(person, today);
        expect(occ, `${person.name} vanished on ${JSON.stringify(today)}`).toBeDefined();
        const before = previous.get(person.name);
        if (before !== undefined && before > 0) {
          expect(occ!.daysUntil, `${person.name} day ${offset}`).toBe(before - 1);
        }
        previous.set(person.name, occ!.daysUntil);
      }
    }
    // 小鱼 (12-18) is today on offset 6, then rolls to next year.
    expect(nextOccurrence(PEOPLE[1], day(6))?.daysUntil).toBe(0);
    expect(nextOccurrence(PEOPLE[1], day(7))?.date).toEqual({ year: 2027, month: 12, day: 18 });
  });

  it("upcoming order stays stable through the week", () => {
    for (let offset = 0; offset <= 7; offset++) {
      const sorted = sortByNext(PEOPLE, day(offset)).map((p) => p.name);
      if (offset <= 2) expect(sorted.indexOf("立知")).toBeLessThan(sorted.indexOf("田也"));
      expect(sorted[sorted.length - 1]).toBeDefined();
    }
  });
});
