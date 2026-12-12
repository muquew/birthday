import { describe, expect, it } from "vitest";
import { matchesPersonQuery, toPersonView } from "./model.js";

const today = { year: 2026, month: 12, day: 12 };
const solar = toPersonView(
  { id: "1", name: "小鱼", calendarType: "gregorian", month: 12, day: 18, group: "朋友", tags: ["摄影"] },
  today
);
const lunar = toPersonView(
  { id: "2", name: "立知", calendarType: "lunar", month: 11, day: 6 },
  today
);

describe("date text search", () => {
  it("finds by Chinese date text and separator variants", () => {
    for (const q of ["12月18日", "12-18", "12/18", "1218", "12月", "摄影", "朋友"]) {
      expect(matchesPersonQuery(solar, q), q).toBe(true);
    }
    expect(matchesPersonQuery(solar, "12月19日")).toBe(false);
  });

  it("finds lunar birthdays by lunar label and next Gregorian date", () => {
    expect(lunar.next?.date).toEqual({ year: 2026, month: 12, day: 14 });
    for (const q of ["冬月初六", "农历", "12月14日", "12-14", "后天"]) {
      expect(matchesPersonQuery(lunar, q), q).toBe(true);
    }
  });

  it("ANDs whitespace terms and treats empty query as match", () => {
    expect(matchesPersonQuery(solar, "小鱼 12月")).toBe(true);
    expect(matchesPersonQuery(solar, "小鱼 1月")).toBe(false);
    expect(matchesPersonQuery(solar, "  ")).toBe(true);
  });
});
