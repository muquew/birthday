import { describe, expect, it } from "vitest";
import type { Person } from "../shared/model.js";
import { buildIcs } from "./ics.js";

const person = (overrides: Partial<Person>): Person => ({
  id: "a",
  name: "小星",
  calendarType: "gregorian",
  month: 12,
  day: 12,
  isLeapMonth: false,
  displayAge: false,
  tags: [],
  visible: true,
  createdAt: "",
  updatedAt: "",
  ...overrides
});

describe("buildIcs", () => {
  it("emits 3 concrete all-day events with a day-before 9:00 alarm, skips hidden", () => {
    const ics = buildIcs(
      [person({}), person({ id: "b", name: "隐藏", visible: false })],
      { year: 2026, month: 12, day: 12 },
      "星星生日墙"
    );
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261212");
    expect(ics).toContain("DTEND;VALUE=DATE:20261213");
    expect(ics).toContain("TRIGGER:-PT15H"); // previous day 09:00
    expect(ics).toContain("X-WR-CALNAME:星星生日墙");
    expect(ics).not.toContain("隐藏");
    expect(ics.endsWith("\r\n")).toBe(true);
  });

  it("spans the long gap for onlyLeapMonth birthdays", () => {
    const ics = buildIcs(
      [
        person({
          calendarType: "lunar",
          month: 6,
          day: 1,
          isLeapMonth: true,
          leapMonthPolicy: "onlyLeapMonth"
        })
      ],
      { year: 2026, month: 1, day: 1 },
      "星星生日墙"
    );
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain("DTSTART;VALUE=DATE:20360723"); // next 闰六月初一
  });

  it("escapes text and folds lines to at most 75 octets", () => {
    const longName = "一个名字特别特别长的朋友,带;符号".repeat(4);
    const ics = buildIcs(
      [person({ name: longName })],
      { year: 2026, month: 1, day: 1 },
      "星星生日墙"
    );
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(ics.replace(/\r\n /g, "")).toContain("\\,带\\;符号");
  });

  it("includes age only when displayAge is on", () => {
    const today = { year: 2026, month: 1, day: 1 };
    const shown = buildIcs(
      [person({ year: 1990, displayAge: true })],
      today,
      "星星生日墙"
    );
    expect(shown).toContain("今年 36 岁");
    const hidden = buildIcs(
      [person({ year: 1990, displayAge: false })],
      today,
      "星星生日墙"
    );
    expect(hidden).not.toContain("1990");
    expect(hidden).not.toContain("岁");
  });
});
