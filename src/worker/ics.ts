import {
  ageAt,
  occurrenceInYear,
  originalLabel,
  type LocalDate
} from "../shared/calendar.js";
import type { Person } from "../shared/model.js";

const esc = (s: string) =>
  s
    .replace(/\r/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");

const stamp = (d: LocalDate) =>
  `${d.year}${String(d.month).padStart(2, "0")}${String(d.day).padStart(2, "0")}`;

/**
 * Public calendar feed (webcal-friendly): the next 3 concrete occurrences
 * per visible person. Lunar dates shift every year and leap-month-only
 * birthdays can gap a decade+, so events are concrete all-day dates, not
 * an RRULE. The alarm fires at 09:00 the day before (all-day events start
 * at midnight, hence TRIGGER:-PT15H).
 */
export function buildIcs(people: Person[], today: LocalDate, siteName: string): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//xingxing-birthday//CN",
    `X-WR-CALNAME:${esc(siteName)}`,
    "X-WR-TIMEZONE:Asia/Shanghai",
    "METHOD:PUBLISH",
    "REFRESH-INTERVAL;VALUE=DURATION:P1D",
    "X-PUBLISHED-TTL:P1D"
  ];
  const dtstamp = `${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z`;

  for (const person of people.filter((p) => p.visible)) {
    let emitted = 0;
    // Search far enough that onlyLeapMonth birthdays still yield 3 events.
    for (let year = today.year - 1; emitted < 3 && year <= today.year + 80; year++) {
      const found = occurrenceInYear(person, year);
      if (!found || stamp(found.date) < stamp(today)) continue;
      const { date } = found;
      const end = new Date(Date.UTC(date.year, date.month - 1, date.day + 1));
      const age = ageAt(person, { sourceYear: year });
      const description = [
        originalLabel({ ...person, year: age === undefined ? undefined : person.year }),
        found.observed,
        age === undefined ? undefined : `今年 ${age} 岁`
      ]
        .filter(Boolean)
        .join("；");
      lines.push(
        "BEGIN:VEVENT",
        `UID:${person.id}-${stamp(date)}@birthday.muquew.com`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${stamp(date)}`,
        `DTEND;VALUE=DATE:${end.getUTCFullYear()}${String(end.getUTCMonth() + 1).padStart(2, "0")}${String(end.getUTCDate()).padStart(2, "0")}`,
        `SUMMARY:${esc(person.name)}生日`,
        `DESCRIPTION:${esc(description)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT15H",
        "ACTION:DISPLAY",
        `DESCRIPTION:明天是${esc(person.name)}的生日`,
        "END:VALARM",
        "END:VEVENT"
      );
      emitted++;
    }
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** RFC 5545 folding: physical lines at most 75 octets, continuation lines
 * start with a single space (counted in the 75). Never splits a character. */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let rest = line;
  while (rest.length > 0) {
    const budget = out.length === 0 ? 75 : 74; // +1 for the leading space
    let cut = 0;
    let bytes = 0;
    for (const char of rest) {
      const size = encoder.encode(char).length;
      if (bytes + size > budget) break;
      bytes += size;
      cut += char.length;
    }
    out.push((out.length ? " " : "") + rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return out.join("\r\n");
}
