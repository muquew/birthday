import type { AuditIssue, Person } from "../shared/model.js";
import { personIdentity } from "./store.js";

/** Data-quality checks over all records (hidden included). Each issue
 * groups the affected people's names; empty checks are omitted.
 * Severity contract: bad/warn need a human decision; info is a normal
 * situation worth knowing (same-day birthdays, hidden records) and
 * must not block the "数据很干净" clean state in the UI. Optional-by-
 * design fields (group) are never audited. */
export function buildAudit(people: Person[]): AuditIssue[] {
  const issues: (AuditIssue | undefined)[] = [
    ...grouped(
      people,
      "exactDuplicate",
      "bad",
      "同名同日期重复",
      "这些记录姓名和生日完全一致，建议确认是否为重复录入。",
      personIdentity
    ),
    ...grouped(
      people,
      "sameName",
      "warn",
      "同名记录",
      "同名可以保留，但建议用分组、标签或备注区分。",
      (p) => p.name.trim().replace(/\s+/g, "").toLowerCase()
    ),
    ...grouped(
      people,
      "sameDate",
      "info",
      "同生日多人",
      "多人同一天生日是正常情况，发布前可顺手确认名单。",
      (p) => [p.calendarType, p.isLeapMonth ? "leap" : "normal", p.month, p.day].join("|")
    ),
    listed(
      "leapMonth",
      "warn",
      "农历闰月记录",
      "闰月规则需要符合本人习惯，建议上线前复核。",
      people.filter((p) => p.calendarType === "lunar" && p.isLeapMonth)
    ),
    listed(
      "gregorianLeapDay",
      "info",
      "公历 2 月 29 日",
      "非闰年按 2 月 28 日展示，确认符合本人习惯。",
      people.filter((p) => p.calendarType === "gregorian" && p.month === 2 && p.day === 29)
    ),
    listed(
      "displayAgeMissingYear",
      "bad",
      "展示年龄但缺少年份",
      "开启展示年龄时需要填写年份，否则公开页无法计算年龄。",
      people.filter((p) => p.displayAge && !p.year)
    ),
    listed(
      "longName",
      "warn",
      "姓名较长",
      "较长姓名可能影响手机端排版，建议确认显示效果。",
      people.filter((p) => p.name.length > 16)
    ),
    listed(
      "manyTags",
      "info",
      "标签较多",
      "标签太多会降低后台维护效率，建议保留最有用的几个。",
      people.filter((p) => p.tags.length > 5)
    ),
    listed(
      "longNote",
      "info",
      "备注较长",
      "备注只在后台使用，过长时建议拆成更短的维护信息。",
      people.filter((p) => (p.note?.length ?? 0) > 120)
    ),
    listed(
      "hidden",
      "info",
      "隐藏记录",
      "隐藏记录不会出现在公开页面，发布前可确认是否符合预期。",
      people.filter((p) => !p.visible)
    )
  ];
  return issues.filter((issue): issue is AuditIssue => Boolean(issue));
}

function grouped(
  people: Person[],
  kind: string,
  severity: AuditIssue["severity"],
  title: string,
  detail: string,
  keyFor: (p: Person) => string
): AuditIssue[] {
  const groups = new Map<string, Person[]>();
  for (const person of people) {
    const key = keyFor(person);
    groups.set(key, [...(groups.get(key) ?? []), person]);
  }
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({
      kind,
      severity,
      title,
      detail,
      names: group.map((p) => p.name)
    }));
}

function listed(
  kind: string,
  severity: AuditIssue["severity"],
  title: string,
  detail: string,
  people: Person[]
): AuditIssue | undefined {
  if (people.length === 0) return undefined;
  return { kind, severity, title, detail, names: people.map((p) => p.name) };
}
