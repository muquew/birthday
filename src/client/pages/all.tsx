import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import {
  occurrenceInMonth,
  weekdayLabel,
  type CalendarType,
  type PersonView
} from "../lib/model.js";
import { useSite } from "../lib/store.js";
import { PersonList } from "../components/person.js";
import { EmptyState, ErrorState, LoadingState, Segmented } from "../components/ui.js";

type TypeFilter = "all" | CalendarType;
type ViewMode = "list" | "calendar";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function CalendarView({ people }: { people: PersonView[] }) {
  const { today } = useSite();
  const [cursor, setCursor] = useState({ year: today.year, month: today.month });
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
  const firstWeekday = (new Date(cursor.year, cursor.month - 1, 1).getDay() + 6) % 7; // Monday = 0
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1)
  ];

  const move = (delta: number) => { setExpandedDay(null);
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
          {cursor.year}年{cursor.month}月
        </h3>
        <div className="calendar-head-actions">
          {(cursor.year !== today.year || cursor.month !== today.month) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setExpandedDay(null); setCursor({ year: today.year, month: today.month }); }}>
              回到本月
            </button>
          )}
          <button type="button" className="icon-btn" onClick={() => move(1)} aria-label="下个月">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="calendar-grid" aria-label={`${cursor.year}年${cursor.month}月生日日历`}>
        {WEEKDAYS.map((day) => (
          <span key={day} className="calendar-weekday">
            周{day}
          </span>
        ))}
        {cells.map((day, index) => {
          if (day === null) return <span key={`blank-${index}`} className="calendar-cell is-blank" />;
          const dayPeople = byDay.get(day) ?? [];
          const isToday = cursor.year === today.year && cursor.month === today.month && day === today.day;
          const expanded = expandedDay === day;
          return (
            <div
              key={day}
              className={`calendar-cell${isToday ? " is-today" : ""}${dayPeople.length ? " has-birthday" : ""}`}
              aria-label={`${cursor.month}月${day}日${dayPeople.length ? `，${dayPeople.map((p) => p.name).join("、")}生日` : ""}`}
            >
              <span className="calendar-day">{day}</span>
              {(expanded ? dayPeople : dayPeople.slice(0, 2)).map((person) => (
                <span key={person.id} className="calendar-name">
                  {person.name}
                </span>
              ))}
              {dayPeople.length > 2 && (
                <button
                  type="button"
                  className="calendar-more"
                  aria-expanded={expanded}
                  aria-label={`${cursor.month}月${day}日${expanded ? "收起" : `展开全部 ${dayPeople.length} 位`}`}
                  onClick={() => setExpandedDay(expanded ? null : day)}
                >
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

export function AllPage() {
  const { status, error, people, reload } = useSite();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [month, setMonth] = useState(0);
  const [group, setGroup] = useState("");
  const [view, setView] = useState<ViewMode>("list");

  const groups = useMemo(
    () => [...new Set(people.map((p) => p.group).filter((g): g is string => Boolean(g)))].sort((a, b) => a.localeCompare(b, "zh-CN")),
    [people]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((person) => {
      if (type !== "all" && person.calendarType !== type) return false;
      if (month !== 0 && person.next?.date.month !== month) return false;
      if (group && person.group !== group) return false;
      if (!q) return true;
      return [person.name, person.group ?? "", ...person.tags].some((field) => field.toLowerCase().includes(q));
    });
  }, [people, query, type, month, group]);

  if (status === "loading") return <LoadingState />;
  if (status === "error") return <ErrorState message={error ?? "加载失败"} onRetry={reload} />;

  const hasFilter = query || type !== "all" || month !== 0 || group;

  return (
    <div className="page-stack">
      <header className="page-head">
        <h1>全部生日</h1>
        <p className="page-lede">共 {people.length} 位，由近到远。</p>
      </header>

      <div className="filter-bar">
        <label className="search-field">
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索姓名、分组或标签"
            aria-label="搜索生日"
          />
        </label>
        <div className="filter-row">
          <Segmented
            label="历法筛选"
            value={type}
            onChange={setType}
            options={[
              { value: "all", label: "全部" },
              { value: "gregorian", label: "公历" },
              { value: "lunar", label: "农历" }
            ]}
          />
          <select className="select" value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="按下一次生日所在月份筛选">
            <option value={0}>下次生日月份</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1} 月
              </option>
            ))}
          </select>
          {groups.length > 0 && (
            <select className="select" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="按分组筛选">
              <option value="">所有分组</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
          <Segmented
            label="视图切换"
            value={view}
            onChange={setView}
            options={[
              { value: "list", label: "列表" },
              { value: "calendar", label: "日历" }
            ]}
          />
        </div>
      </div>

      {hasFilter && (
        <p className="filter-summary" aria-live="polite">
          找到 {filtered.length} 位
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setQuery("");
              setType("all");
              setMonth(0);
              setGroup("");
            }}
          >
            清除筛选
          </button>
        </p>
      )}

      {filtered.length === 0 ? (
        <EmptyState title={people.length === 0 ? "星星墙还空着" : "没有符合条件的生日"} hint={people.length === 0 ? "管理员添加后，这里会热闹起来。" : "换个关键词或放宽筛选试试。"} />
      ) : view === "list" ? (
        <PersonList people={filtered} />
      ) : (
        <CalendarView people={filtered} />
      )}
    </div>
  );
}
