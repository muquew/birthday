import { describe, expect, it } from "vitest";
import { buildIcs } from "./ics.js";
const rec = (o: object) => ({ id: "a", name: "小星", calendarType: "gregorian", month: 12, day: 12, isLeapMonth: false, displayAge: false, tags: [], visible: true, createdAt: "", updatedAt: "", ...o }) as never;
describe("ics", () => {
  it("emits 3 concrete events with alarm, skips hidden", () => {
    const ics = buildIcs([rec({}), rec({ id: "b", name: "隐藏", visible: false })], { year: 2026, month: 12, day: 12 }, "星星生日墙");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261212");
    expect(ics).not.toContain("隐藏");
  });
});
