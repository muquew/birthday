import { Cake, EyeOff, MoonStar, Sun } from "lucide-react";
import { countdownText, formatShort, type PersonView } from "../lib/model.js";

/** Deterministic soft hue per name, so each person keeps their colour. */
function hueOf(name: string): number {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) % 360;
  return hash;
}

export function Avatar({ person, size = "md" }: { person: PersonView; size?: "sm" | "md" | "lg" }) {
  const initial = [...person.name][0] ?? "星";
  return (
    <span
      className={`avatar avatar-${size}`}
      style={{ "--avatar-hue": hueOf(person.name) } as React.CSSProperties}
      aria-hidden
    >
      {initial}
    </span>
  );
}

export function CalendarBadge({ person }: { person: PersonView }) {
  const lunar = person.calendarType === "lunar";
  return (
    <span className={`cal-badge${lunar ? " is-lunar" : ""}`}>
      {lunar ? <MoonStar size={12} /> : <Sun size={12} />}
      {lunar ? "农历" : "公历"}
    </span>
  );
}

export function PersonRow({ person, showHidden = false }: { person: PersonView; showHidden?: boolean }) {
  const next = person.next;
  const isToday = next?.daysUntil === 0;
  return (
    <li className={`person-row${isToday ? " is-today" : ""}`}>
      <span className="person-day" aria-hidden>{next ? next.date.day : "—"}<small>日</small></span>
      <Avatar person={person} />
      <div className="person-main">
        <p className="person-name">
          {person.name}
          {person.age !== undefined && <span className="person-age">{person.age} 岁</span>}
          {showHidden && !person.visible && (
            <span className="hidden-tag">
              <EyeOff size={12} /> 已隐藏
            </span>
          )}
        </p>
        <p className="person-meta">
          <CalendarBadge person={person} />
          <span>{person.originalText}</span>
          {person.group && <span className="person-group">{person.group}</span>}
          {person.tags.map((tag) => (
            <span key={tag} className="person-tag">
              {tag}
            </span>
          ))}
        </p>
        {next?.note && <p className="person-note">{next.note}</p>}
      </div>
      <div className="person-when">
        {next ? (
          <>
            <span className={`countdown${isToday ? " is-today" : next.daysUntil <= 7 ? " is-soon" : ""}`}>
              {isToday && <Cake size={13} />}
              {countdownText(next.daysUntil)}
            </span>
            <span className="person-date">
              {next.date.year !== new Date().getFullYear() ? `${next.date.year}年` : ""}
              {formatShort(next.date)}
            </span>
          </>
        ) : (
          <span className="person-date">暂无日期</span>
        )}
      </div>
    </li>
  );
}

export function PersonList({ people, showHidden }: { people: PersonView[]; showHidden?: boolean }) {
  return (
    <ul className="person-list">
      {people.map((person) => (
        <PersonRow key={person.id || person.name} person={person} showHidden={showHidden} />
      ))}
    </ul>
  );
}
