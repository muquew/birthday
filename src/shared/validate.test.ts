import { describe, expect, it } from "vitest";
import {
  batchSchema,
  DEFAULT_GREETINGS,
  DEFAULT_SETTINGS,
  loginSchema,
  personInputSchema,
  settingsSchema
} from "./validate.js";

const greg = { name: "小星", calendarType: "gregorian", month: 12, day: 18 };

describe("personInputSchema", () => {
  it("applies defaults and trims/dedupes", () => {
    const parsed = personInputSchema.parse({
      ...greg,
      name: " 小星 ",
      group: "  ",
      tags: ["朋友", "朋友", " 星星 "]
    });
    expect(parsed).toMatchObject({
      name: "小星",
      isLeapMonth: false,
      displayAge: false,
      visible: true,
      tags: ["朋友", "星星"]
    });
    expect(parsed.group).toBeUndefined();
  });

  it("accepts Feb 29 without a year, rejects impossible Gregorian dates", () => {
    expect(personInputSchema.safeParse({ ...greg, month: 2, day: 29 }).success).toBe(true);
    expect(
      personInputSchema.safeParse({ ...greg, year: 2026, month: 2, day: 29 }).success
    ).toBe(false);
    expect(personInputSchema.safeParse({ ...greg, month: 4, day: 31 }).success).toBe(false);
  });

  it("rejects leap-month flags on Gregorian birthdays", () => {
    expect(personInputSchema.safeParse({ ...greg, isLeapMonth: true }).success).toBe(false);
  });

  it("enforces lunar rules: day <= 30 and leap policy pairing", () => {
    const lunar = { name: "阿月", calendarType: "lunar", month: 4, day: 8 };
    expect(personInputSchema.safeParse(lunar).success).toBe(true);
    expect(personInputSchema.safeParse({ ...lunar, day: 31 }).success).toBe(false);
    expect(
      personInputSchema.safeParse({ ...lunar, isLeapMonth: true }).success
    ).toBe(false); // policy required
    expect(
      personInputSchema.safeParse({ ...lunar, leapMonthPolicy: "onlyLeapMonth" }).success
    ).toBe(false); // policy without leap month
    expect(
      personInputSchema.safeParse({
        ...lunar,
        month: 6,
        day: 1,
        isLeapMonth: true,
        leapMonthPolicy: "normalMonthIfNoLeap"
      }).success
    ).toBe(true);
  });

  it("validates the birth year against the real lunar calendar", () => {
    const leap2025 = {
      name: "闰月",
      calendarType: "lunar",
      year: 2025, // has 闰六月
      month: 6,
      day: 1,
      isLeapMonth: true,
      leapMonthPolicy: "onlyLeapMonth"
    };
    expect(personInputSchema.safeParse(leap2025).success).toBe(true);
    expect(
      personInputSchema.safeParse({ ...leap2025, year: 2026 }).success
    ).toBe(false); // 2026 has no leap month
    expect(
      personInputSchema.safeParse({
        name: "腊月",
        calendarType: "lunar",
        year: 2026, // 腊月 has 29 days in 2026
        month: 12,
        day: 30
      }).success
    ).toBe(false);
  });

  it("clears optional fields with null/empty (partial update + import)", () => {
    const parsed = personInputSchema.parse({
      ...greg,
      year: null,
      group: "",
      note: null,
      leapMonthPolicy: null
    });
    expect(parsed.year).toBeUndefined();
    expect(parsed.group).toBeUndefined();
    expect(parsed.note).toBeUndefined();
  });
});

describe("settingsSchema and defaults", () => {
  it("ships 20 greeting templates using the documented placeholders", () => {
    expect(DEFAULT_GREETINGS).toHaveLength(20);
    for (const template of DEFAULT_GREETINGS) {
      expect(template).toContain("{names}");
    }
    expect(DEFAULT_GREETINGS.some((t) => t.includes("{subject}"))).toBe(true);
    expect(DEFAULT_GREETINGS.some((t) => t.includes("{count}"))).toBe(true);
    expect(DEFAULT_SETTINGS.greetingTemplates).toEqual(DEFAULT_GREETINGS);
  });

  it("fills defaults for omitted settings fields", () => {
    const parsed = settingsSchema.parse({ siteName: "星星生日墙" });
    expect(parsed.defaultUpcomingDays).toBe(30);
    expect(parsed.greetingTemplates).toHaveLength(20);
    expect(settingsSchema.safeParse({ siteName: "" }).success).toBe(false);
    expect(
      settingsSchema.safeParse({ siteName: "x", greetingTemplates: [] }).success
    ).toBe(false);
  });
});

describe("batchSchema and loginSchema", () => {
  it("discriminates batch actions and their payloads", () => {
    expect(batchSchema.safeParse({ ids: ["a"], action: "hide" }).success).toBe(true);
    expect(batchSchema.safeParse({ ids: ["a"], action: "setGroup" }).success).toBe(false);
    expect(
      batchSchema.safeParse({ ids: ["a"], action: "setGroup", group: "星星组" }).success
    ).toBe(true);
    expect(
      batchSchema.safeParse({ ids: ["a"], action: "addTags", tags: ["x", "x"] }).success
    ).toBe(true);
    expect(batchSchema.safeParse({ ids: [], action: "delete" }).success).toBe(false);
    expect(batchSchema.safeParse({ ids: ["a"], action: "explode" }).success).toBe(false);
  });

  it("requires username and password", () => {
    expect(loginSchema.safeParse({ username: "admin", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ username: "admin" }).success).toBe(false);
  });
});
