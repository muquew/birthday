import { useId, useState } from "react";
import { Cake, ChevronDown, EyeOff, MoonStar, Sun } from "lucide-react";
import {
  countdownText,
  formatShort,
  formatSolar,
  lunarLabel,
  weekdayLabel,
  type PersonView
} from "../lib/model.js";
import { CountUp, useReveal } from "../lib/motion.js";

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

export function PersonRow({
  person,
  showHidden = false,
  index = 0
}: {
  person: PersonView;
  showHidden?: boolean;
  /** Position in its list; drives the capped entrance stagger. */
  index?: number;
}) {
  const next = person.next;
  const isToday = next?.daysUntil === 0;
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const stagger = Math.min(index, 12);
  const revealRef = useReveal<HTMLLIElement>();
  // Countdown proximity on a log scale: the bar fills as the day
  // approaches (3d ≈ 78%, 30d ≈ 43%, a year out ≈ a sliver).
  const proximity = next
    ? next.daysUntil <= 0
      ? 1
      : Math.max(0.06, 1 - Math.log1p(next.daysUntil) / Math.log1p(365))
    : 0;
  return (
    <li
      ref={revealRef}
      className={`person-row${isToday ? " is-today" : ""}${expanded ? " is-expanded" : ""}`}
      style={{ "--i": stagger } as React.CSSProperties}
    >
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
              {next.daysUntil >= 3 && next.daysUntil <= 365 && index < 12 ? (
                <>
                  <CountUp value={next.daysUntil} delayMs={120 + stagger * 45} durationMs={650} /> 天后
                </>
              ) : (
                countdownText(next.daysUntil)
              )}
            </span>
            <span
              className={`countdown-progress${isToday ? " is-today" : next.daysUntil <= 7 ? " is-soon" : ""}`}
              aria-hidden
            >
              <i style={{ "--p": proximity, "--i": stagger } as React.CSSProperties} />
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
      <button
        type="button"
        className="person-expand"
        aria-expanded={expanded}
        aria-controls={detailId}
        aria-label={`${expanded ? "收起" : "展开"} ${person.name} 的生日详情`}
        onClick={() => setExpanded((v) => !v)}
      >
        <ChevronDown size={17} aria-hidden />
      </button>
      <div className="person-detail" id={detailId} aria-hidden={!expanded}>
        <div className="person-detail-inner">
          <dl className="person-detail-grid">
            <div>
              <dt>{person.calendarType === "lunar" ? "农历生日" : "公历生日"}</dt>
              <dd>
                {person.originalText}
                {person.isLeapMonth ? "（闰月）" : ""}
              </dd>
            </div>
            {next && (
              <>
                <div>
                  <dt>下一次</dt>
                  <dd>
                    {formatSolar(next.date)} · {weekdayLabel(next.date)}
                  </dd>
                </div>
                <div>
                  <dt>对应农历</dt>
                  <dd>{lunarLabel(next.date)}</dd>
                </div>
                <div>
                  <dt>倒计时</dt>
                  <dd>{isToday ? "就是今天" : `还有 ${next.daysUntil} 天`}</dd>
                </div>
              </>
            )}
            {person.age !== undefined && (
              <div>
                <dt>届时年龄</dt>
                <dd>{person.age} 岁</dd>
              </div>
            )}
            {person.group && (
              <div>
                <dt>分组</dt>
                <dd>{person.group}</dd>
              </div>
            )}
            {/* person.note is admin-only and never in the public
                snapshot; never render it in public components. */}
          </dl>
        </div>
      </div>
    </li>
  );
}

export function PersonList({ people, showHidden }: { people: PersonView[]; showHidden?: boolean }) {
  return (
    <ul className="person-list">
      {people.map((person, index) => (
        <PersonRow key={person.id || person.name} person={person} showHidden={showHidden} index={index} />
      ))}
    </ul>
  );
}
