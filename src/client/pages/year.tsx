import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import {
  occurrenceInMonth,
  weekdayLabel,
  type CalendarType,
  type PersonView
} from "../lib/model.js";
import { matchesPersonQuery } from "../lib/model.js";
import { useSite } from "../lib/store.js";
import { CountUp, useReveal } from "../lib/motion.js";
import { PersonList } from "../components/person.js";
import { EmptyState, ErrorState, LoadingState, Segmented } from "../components/ui.js";

type TypeFilter = "all" | CalendarType;
type ViewMode = "chapters" | "calendar";

const MONTH_NAMES = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function CalendarView({ people }: { people: PersonView[] }) {
  const { today } = useSite();
  const [cursor, setCursor] = useState({ year: today.year, month: today.month });
  const [direction, setDirection] = useState(0);
  const [expandedDay, setExpandedDay] = useState<number | null>(null);
  const byDay = useMemo(() => {
    const map = new Map<number, PersonView[]>();
    for (const person of people) {
      const date = occurrenceInMonth(person, cursor.year, cursor.month);
      if (date) map.set(date.day, [...(map.get(date.day) ?? []), person]);
    }
    return map;
  }, [people, cursor]);
  const daysInMonth = new Date(cursor.year, cursor.month, 0).getDate();
  const firstWeekday = (new Date(cursor.year, cursor.month - 1, 1).getDay() + 6) % 7;
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1)
  ];
  const move = (delta: number) => {
    setDirection(delta);
    setExpandedDay(null);
    setCursor(({ year, month }) => {
      const next = new Date(year, month - 1 + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() + 1 };
    });
  };
  return (
    <div className="calendar">
      <div className="calendar-head">
        <button type="button" className="icon-btn" onClick={() => move(-1)} aria-label="上个月">
          <ChevronLeft size={18} />
        </button>
        <h3>
          <span
            key={`${cursor.year}-${cursor.month}`}
            className={`month-roll${direction > 0 ? " roll-next" : direction < 0 ? " roll-prev" : ""}`}
          >
            {cursor.year}年{cursor.month}月
          </span>
        </h3>
        <div className="calendar-head-actions">
          {(cursor.year !== today.year || cursor.month !== today.month) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setDirection(0); setExpandedDay(null); setCursor({ year: today.year, month: today.month }); }}>
              回到本月
            </button>
          )}
          <button type="button" className="icon-btn" onClick={() => move(1)} aria-label="下个月">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div
        key={`${cursor.year}-${cursor.month}`}
        className={`calendar-grid${direction > 0 ? " slide-next" : direction < 0 ? " slide-prev" : ""}`}
        aria-label={`${cursor.year}年${cursor.month}月生日日历`}
      >
        {WEEKDAYS.map((day) => <span key={day} className="calendar-weekday">周{day}</span>)}
        {cells.map((day, index) => {
          // Wave order across the grid: delay grows with row + column,
          // so the month ripples in from the corner you travelled from.
          const wave = Math.floor((index + 7) / 7) + ((index + 7) % 7);
          if (day === null)
            return (
              <span
                key={`blank-${index}`}
                className="calendar-cell is-blank"
                style={{ "--wave": wave } as React.CSSProperties}
              />
            );
          const dayPeople = byDay.get(day) ?? [];
          const isToday = cursor.year === today.year && cursor.month === today.month && day === today.day;
          const expanded = expandedDay === day;
          const popIndex = [...byDay.keys()].sort((a, b) => a - b).indexOf(day);
          return (
            <div key={day} className={`calendar-cell${isToday ? " is-today" : ""}${dayPeople.length ? " has-birthday" : ""}${expanded ? " is-expanded" : ""}`}
              style={{ "--i": Math.min(Math.max(popIndex, 0), 12), "--wave": wave } as React.CSSProperties}
              aria-label={`${cursor.month}月${day}日${dayPeople.length ? `，${dayPeople.map((p) => p.name).join("、")}生日` : ""}`}>
              <span className="calendar-day">{day}</span>
              <span className="calendar-names">
                {dayPeople.map((person, nameIndex) => (
                  <span
                    key={person.id}
                    className="calendar-name"
                    style={{ "--i": nameIndex } as React.CSSProperties}
                    aria-hidden={!expanded && nameIndex >= 2 ? true : undefined}
                  >
                    {person.name}
                  </span>
                ))}
              </span>
              {dayPeople.length > 2 && (
                <button type="button" className="calendar-more" aria-expanded={expanded}
                  aria-label={`${cursor.month}月${day}日${expanded ? "收起" : `展开全部 ${dayPeople.length} 位`}`}
                  onClick={() => setExpandedDay(expanded ? null : day)}>
                  {expanded ? "收起" : `+${dayPeople.length - 2} 位`}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="calendar-foot">
        {cursor.month}月共 {[...byDay.values()].reduce((sum, list) => sum + list.length, 0)} 位生日
        {cursor.year === today.year && cursor.month === today.month ? ` · 今天${weekdayLabel(today)}` : ""}
      </p>
    </div>
  );
}

function MonthSection({
  month,
  list,
  isCurrent
}: {
  month: number;
  list: PersonView[];
  isCurrent: boolean;
}) {
  const revealRef = useReveal<HTMLElement>();
  return (
    <section
      ref={revealRef}
      id={`month-${month}`}
      className="month-section"
      aria-labelledby={`month-${month}-title`}
    >
      <div className="month-section-head">
        <h2 id={`month-${month}-title`}>
          <span className="chapter-no">第{["一","二","三","四","五","六","七","八","九","十","十一","十二"][month - 1]}章</span>
          {MONTH_NAMES[month - 1]}
          {isCurrent && <span className="current-tag">本月</span>}
        </h2>
        <span>{list.length > 0 ? `${list.length} 位生日` : ""}</span>
      </div>
      {list.length > 0 ? <PersonList people={list} /> : <p className="month-empty-line">这个月没有生日。</p>}
    </section>
  );
}

/** 年册 — the whole year as one almanac: twelve chapters, or a calendar. */
export function YearPage() {
  const { status, error, people, today, reload } = useSite();
  const location = useLocation();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [group, setGroup] = useState("");
  const [view, setView] = useState<ViewMode>("chapters");

  const groups = useMemo(
    () => [...new Set(people.map((p) => p.group).filter((g): g is string => Boolean(g)))].sort((a, b) => a.localeCompare(b, "zh-CN")),
    [people]
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((person) => {
      if (type !== "all" && person.calendarType !== type) return false;
      if (group && person.group !== group) return false;
      return matchesPersonQuery(person, q);
    });
  }, [people, query, type, group]);

  // Chapters start at the current month: the almanac opens on what's next.
  const order = Array.from({ length: 12 }, (_, i) => ((today.month - 1 + i) % 12) + 1);
  const byMonth = useMemo(() => {
    const map = new Map<number, PersonView[]>();
    for (const person of filtered) {
      if (!person.next) continue;
      const month = person.next.date.month;
      map.set(month, [...(map.get(month) ?? []), person]);
    }
    for (const list of map.values())
      list.sort((a, b) => a.next!.daysUntil - b.next!.daysUntil || a.name.localeCompare(b.name, "zh-CN"));
    return map;
  }, [filtered]);

  useEffect(() => {
    if (status !== "ready" || !location.hash) return;
    document.querySelector(location.hash)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start"
    });
  }, [status, location.hash]);

  const wasLoading = useRef(status === "loading");
  if (status === "loading") return <LoadingState />;
  if (status === "error") return <ErrorState message={error ?? "加载失败"} onRetry={reload} />;
  const hasFilter = Boolean(query || type !== "all" || group);

  return (
    <div className={`page-stack${wasLoading.current ? " content-crossfade" : ""}`}>
      <header className="page-head">
        <h1>年册</h1>
        <p className="page-lede"><CountUp value={people.length} delayMs={150} /> 位星星，从本月这一章翻起。</p>
      </header>

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索姓名、日期、分组或标签" aria-label="搜索生日" />
        </label>
        <div className="filter-row">
          <Segmented label="历法筛选" value={type} onChange={setType} options={[
            { value: "all", label: "全部" }, { value: "gregorian", label: "公历" }, { value: "lunar", label: "农历" }
          ]} />
          {groups.length > 0 && (
            <select className="select" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="按分组筛选">
              <option value="">所有分组</option>
              {groups.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          )}
          <Segmented label="视图切换" value={view} onChange={setView} options={[
            { value: "chapters", label: "章节" }, { value: "calendar", label: "日历" }
          ]} />
        </div>
      </div>

      {hasFilter && (
        <p className="filter-summary" aria-live="polite">
          找到 <CountUp value={filtered.length} durationMs={450} /> 位
          <button type="button" className="text-link" onClick={() => { setQuery(""); setType("all"); setGroup(""); }}>
            清除筛选
          </button>
        </p>
      )}

      {filtered.length === 0 ? (
        <EmptyState title={people.length === 0 ? "星星墙还空着" : "没有符合条件的生日"}
          hint={people.length === 0 ? "管理员添加后，年册会热闹起来。" : "换个关键词或放宽筛选试试。"} />
      ) : view === "calendar" ? (
        <div key="calendar" className="view-swap">
          <CalendarView people={filtered} />
        </div>
      ) : (
        <div key="chapters" className="view-swap chapters">
          <nav className="month-nav" aria-label="月份快速导航">
            {order.map((month) => {
              const count = byMonth.get(month)?.length ?? 0;
              if (hasFilter && count === 0) return null;
              return (
                <a key={month} href={`#month-${month}`}
                  className={`${month === today.month ? "is-current" : ""}${count === 0 ? " is-empty" : ""}`}
                  onClick={(e) => {
                    e.preventDefault();
                    history.replaceState(null, "", `#month-${month}`);
                    document.querySelector(`#month-${month}`)?.scrollIntoView({
                      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
                      block: "start"
                    });
                  }}>
                  {month}月{count > 0 && <em>{count}</em>}
                </a>
              );
            })}
          </nav>
          {order.map((month) => {
            const list = byMonth.get(month) ?? [];
            if (hasFilter && list.length === 0) return null;
            return (
              <MonthSection
                key={month}
                month={month}
                list={list}
                isCurrent={month === today.month}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
