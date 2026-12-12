import { occurrenceForYear } from "../shared/birthday.js";
import type { BirthdayRecord, LocalDate } from "../shared/types.js";

const esc = (s: string) => s.replace(/\r/g, "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const stamp = (d: LocalDate) => `${d.year}${String(d.month).padStart(2, "0")}${String(d.day).padStart(2, "0")}`;

/** Public calendar feed: next 3 occurrences per visible birthday.
 * Lunar dates shift every year, so events are concrete dates, not RRULE. */
export function buildIcs(records: BirthdayRecord[], today: LocalDate, siteName: string): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//xingxing-birthday//CN",
    `X-WR-CALNAME:${esc(siteName)}`, "X-WR-TIMEZONE:Asia/Shanghai", "METHOD:PUBLISH", "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D"
  ];
  for (const r of records.filter((x) => x.visible)) {
    let emitted = 0;
    for (let y = today.year - 1; emitted < 3 && y <= today.year + 25; y++) {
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
        "BEGIN:VALARM", "TRIGGER:-PT15H", "ACTION:DISPLAY",
        `DESCRIPTION:明天是${esc(r.name)}的生日`, "END:VALARM",
        "END:VEVENT"
      );
      emitted++;
    }
  }
  lines.push("END:VCALENDAR");
  const folded = lines.flatMap((line) => {
    const out: string[] = [];
    let rest = line;
    while (new TextEncoder().encode(rest).length > 73) {
      let cut = rest.length;
      while (new TextEncoder().encode(rest.slice(0, cut)).length > 73) cut--;
      out.push((out.length ? " " : "") + rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    out.push((out.length ? " " : "") + rest);
    return out;
  });
  return folded.join("\r\n") + "\r\n";
}
