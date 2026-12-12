import { occurrenceForYear } from "../shared/birthday.js";
import type { BirthdayRecord, LocalDate } from "../shared/types.js";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const stamp = (d: LocalDate) => `${d.year}${String(d.month).padStart(2, "0")}${String(d.day).padStart(2, "0")}`;

/** Public calendar feed: next 3 occurrences per visible birthday.
 * Lunar dates shift every year, so events are concrete dates, not RRULE. */
export function buildIcs(records: BirthdayRecord[], today: LocalDate, siteName: string): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//xingxing-birthday//CN",
    `X-WR-CALNAME:${esc(siteName)}`, "X-WR-TIMEZONE:Asia/Shanghai"
  ];
  for (const r of records.filter((x) => x.visible)) {
    let emitted = 0;
    for (let y = today.year - 1; emitted < 3 && y <= today.year + 6; y++) {
      const date = occurrenceForYear(r, y);
      if (!date) continue;
      const key = stamp(date);
      if (key < stamp(today)) continue;
      const end = new Date(Date.UTC(date.year, date.month - 1, date.day + 1));
      lines.push(
        "BEGIN:VEVENT",
        `UID:${r.id}-${date.year}@birthday.muquew.com`,
        `DTSTAMP:${stamp(today)}T000000Z`,
        `DTSTART;VALUE=DATE:${key}`,
        `DTEND;VALUE=DATE:${end.getUTCFullYear()}${String(end.getUTCMonth() + 1).padStart(2, "0")}${String(end.getUTCDate()).padStart(2, "0")}`,
        `SUMMARY:${esc(r.name)}生日`,
        "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY",
        `DESCRIPTION:明天是${esc(r.name)}的生日`, "END:VALARM",
        "END:VEVENT"
      );
      emitted++;
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
