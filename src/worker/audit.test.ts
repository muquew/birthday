import { describe, expect, it } from "vitest";
import { buildAudit } from "./audit.js";
import type { Person } from "../shared/model.js";

const person = (over: Partial<Person>): Person =>
  ({
    id: Math.random().toString(36),
    name: "星星",
    calendarType: "gregorian",
    month: 12,
    day: 18,
    isLeapMonth: false,
    displayAge: false,
    tags: [],
    visible: true,
    createdAt: "",
    updatedAt: "",
    ...over
  }) as Person;

describe("audit clean state", () => {
  it("normal records produce no issues at all (ungrouped is not an issue)", () => {
    expect(buildAudit([person({ name: "小鱼" }), person({ name: "立知", month: 1, day: 2 })])).toEqual([]);
  });

  it("same-day and hidden records are info only, never blocking clean", () => {
    const issues = buildAudit([
      person({ name: "小鱼" }),
      person({ name: "田也" }),
      person({ name: "隐藏星", month: 3, day: 3, visible: false })
    ]);
    expect(issues.map((i) => i.kind).sort()).toEqual(["hidden", "sameDate"]);
    expect(issues.every((i) => i.severity === "info")).toBe(true);
  });

  it("actionable problems stay bad/warn", () => {
    const issues = buildAudit([
      person({ name: "重名", displayAge: true }),
      person({ name: "重名", month: 5, day: 5 })
    ]);
    expect(issues.some((i) => i.severity === "bad")).toBe(true);
    expect(issues.some((i) => i.kind === "sameName" && i.severity === "warn")).toBe(true);
  });
});
