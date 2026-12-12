import { CalendarDays, ChevronRight, Copy, ListFilter, Moon, RotateCcw, Search, Sparkles } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BirthdayView, CalendarType } from "../../shared/types.js";
import { DEFAULT_SITE_SETTINGS } from "../../shared/settings.js";
import { type PublicBirthday, type TodayDateInfo } from "../api.js";
import { CustomSelect, PublicViewSwitch, RangeTabs } from "../components/controls.js";
import { usePublicBirthdays, usePublicSettings, useTodayInfo } from "../data-hooks.js";
import { DIPPER_LINES, DIPPER_POINTS, type BirthdayCalendarCell, type BirthdayCalendarMonth, type PublicBirthdayViewMode, type RangeFilter } from "../model.js";
import { PageTitle, SectionTitle, EmptyState, InlineLoading, Notice } from "./ui.js";

export function HomePage() {
  const birthdays = usePublicBirthdays();
  const todayInfo = useTodayInfo();
  const settings = usePublicSettings();
  const [copyMessage, setCopyMessage] = useState("");
  const [greetingIndex, setGreetingIndex] = useState(0);
  const siteName = settings.data?.siteName ?? "星星生日墙";
  const upcomingDays = settings.data?.defaultUpcomingDays ?? 30;
  const today = birthdays.data?.filter((item) => item.occurrence?.daysUntil === 0) ?? [];
  const starBirthdays = birthdays.data?.slice(0, 7) ?? [];
  const greetingTemplates =
    settings.data?.birthdayGreetingTemplates ?? DEFAULT_SITE_SETTINGS.birthdayGreetingTemplates;
  const greetingOptions = useMemo(
    () => birthdayGreetingOptions(today, greetingTemplates),
    [greetingTemplates, today]
  );
  const greeting = greetingOptions[greetingIndex % Math.max(greetingOptions.length, 1)] ?? "";
  const upcoming =
    birthdays.data
      ?.filter((item) => {
        const days = item.occurrence?.daysUntil ?? 9999;
        return days > 0 && days <= upcomingDays;
      })
      .slice(0, 8) ?? [];

  useEffect(() => {
    setGreetingIndex(0);
    setCopyMessage("");
  }, [today.map((item) => item.id).join("|")]);

  const handleCopyToday = async () => {
    if (!greeting) {
      return;
    }
    try {
      if (!navigator.clipboard?.writeText) {
        setCopyMessage("无法复制");
        return;
      }
      await navigator.clipboard.writeText(greeting);
      setCopyMessage("已复制");
    } catch {
      setCopyMessage("无法复制");
    }
    window.setTimeout(() => setCopyMessage(""), 1800);
  };

  return (
    <div className="page-flow home-page-flow">
      <section className="home-hero">
        <div className="hero-theatre" aria-hidden="true">
          <span className="theatre-orbit orbit-one" />
          <span className="theatre-orbit orbit-two" />
          <span className="theatre-orbit orbit-three" />
          <span className="theatre-star star-one" />
          <span className="theatre-star star-two" />
          <span className="theatre-star star-three" />
        </div>
        <div className="home-left-column">
          <div className="hero-copy star-hero-copy">
            <div className="hero-kicker">
              <span>星星生日日历</span>
              <small>{todayInfo.data?.weekday ?? "Today"}</small>
            </div>
            <h1>{today.length > 0 ? `今天，${today.map((t) => t.name).join("、")}过生日` : "把生日认真放好"}</h1>
            <p className="hero-subtitle">
              今日、近期、全部——公历农历都在这里。
            </p>
          </div>
          <div className="today-panel">
            <TodaySummary dateInfo={todayInfo.data} dateLoading={todayInfo.loading} />
            <section className="today-birthday-panel" aria-label="今日生日">
              <span className="today-light-orbit" aria-hidden="true" />
              <div className="panel-heading">
                <span>今日生日</span>
                {today.length > 0 ? (
                  <button className="icon-text-button" type="button" onClick={handleCopyToday}>
                    <Copy size={16} aria-hidden />
                    {copyMessage || "复制祝福"}
                  </button>
                ) : (
                  <Sparkles size={18} aria-hidden />
                )}
              </div>
              {birthdays.loading ? (
                <InlineLoading />
              ) : today.length > 0 ? (
                <div className="today-list">
                  {today.map((item) => (
                    <BirthdaySpotlight key={item.id} birthday={item} />
                  ))}
                </div>
              ) : (
                <EmptyState title="今天暂时没有记录" />
              )}
              {today.length > 0 ? (
                <BirthdayGreetingBox
                  greeting={greeting}
                  onShuffle={() => setGreetingIndex((current) => current + 1)}
                />
              ) : null}
            </section>
          </div>
        </div>
        <div className="home-right-column">
          <StarStageCard
            loading={birthdays.loading}
            birthdays={starBirthdays}
            activeWindowDays={upcomingDays}
          />
        </div>
      </section>

      {birthdays.error ? <Notice tone="danger">{birthdays.error}</Notice> : null}

      <section className="section-block upcoming-section star-trail-section">
        <SectionTitle
          title={`接下来 ${upcomingDays} 天`}
          action={
            <Link className="text-link" to="/birthdays">
              查看全部 <ChevronRight size={16} aria-hidden />
            </Link>
          }
        />
        <BirthdayGrid birthdays={upcoming} fillRowColumns={3} loading={birthdays.loading} />
      </section>

      <section className="quick-months" aria-label="月份快速入口">
        {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
          <Link key={month} to={`/months?month=${month}`}>
            <span>{month}</span>
            <small>月</small>
          </Link>
        ))}
      </section>
    </div>
  );
}

export function TodaySummary({
  dateInfo,
  dateLoading
}: {
  dateInfo?: TodayDateInfo;
  dateLoading: boolean;
}) {
  return (
    <section className="today-summary" aria-label="今日日期">
      <div className="today-date-head">
        <span className="date-chip">
          <CalendarDays size={16} aria-hidden />
          今日星历
        </span>
        <small>{dateInfo?.weekday ?? " "}</small>
      </div>
      <div className="today-date-main">
        <strong>{dateInfo?.solarText ?? "读取日期中"}</strong>
        <span>
          <Moon size={16} aria-hidden />
          {dateLoading ? "农历读取中" : dateInfo?.lunarText ?? "农历暂不可用"}
        </span>
      </div>
    </section>
  );
}

export function StarStageCard({
  activeWindowDays,
  loading,
  birthdays
}: {
  activeWindowDays: number;
  loading: boolean;
  birthdays: PublicBirthday[];
}) {
  const isLit = (birthday?: PublicBirthday) => {
    const daysUntil = birthday?.occurrence?.daysUntil;
    return typeof daysUntil === "number" && daysUntil >= 0 && daysUntil <= activeWindowDays;
  };

  return (
    <article className="star-stage-card">
      <div className="stage-sky">
        <span className="stage-rings" aria-hidden="true" />
        <span className="stage-depth-dust" aria-hidden="true" />
        <span className="stage-comet" aria-hidden="true" />
        <span className="stage-horizon" aria-hidden="true" />
        <svg className="dipper-map" viewBox="0 0 150 94" role="img" aria-label="北斗七星生日图">
          {DIPPER_LINES.map(([from, to]) => (
            <line
              className={`dipper-line ${isLit(birthdays[from]) && isLit(birthdays[to]) ? "active" : ""}`}
              key={`${from}-${to}`}
              x1={DIPPER_POINTS[from].x}
              y1={DIPPER_POINTS[from].y}
              x2={DIPPER_POINTS[to].x}
              y2={DIPPER_POINTS[to].y}
            />
          ))}
          {DIPPER_POINTS.map((point, index) => {
            const birthday = birthdays[index];
            const lit = isLit(birthday);
            return (
              <g key={`${point.x}-${point.y}`}>
                <circle
                  className={`dipper-star ${lit ? "active" : birthday ? "preview" : "empty"} ${
                    birthday?.occurrence?.daysUntil === 0 ? "today" : ""
                  }`}
                  cx={point.x}
                  cy={point.y}
                  r={index === 3 ? 2.4 : 2}
                />
                <title>
                  {birthday ? "已点亮的生日星位" : "等待生日记录"}
                </title>
              </g>
            );
          })}
        </svg>
        <span className="stage-glow" />
      </div>
      <div className="stage-copy">
        <strong>{loading ? "读取星图" : "北斗七星"}</strong>
      </div>
    </article>
  );
}

export function BirthdaysPage() {
  const birthdays = usePublicBirthdays();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState("all");
  const [calendarType, setCalendarType] = useState<"all" | CalendarType>("all");
  const [range, setRange] = useState<RangeFilter>("all");
  const [viewMode, setViewMode] = useState<PublicBirthdayViewMode>(() =>
    publicViewModeFromParam(searchParams.get("view"))
  );
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const nextViewMode = publicViewModeFromParam(searchParams.get("view"));
    setViewMode((current) => (current === nextViewMode ? current : nextViewMode));
  }, [searchParams]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return (birthdays.data ?? []).filter((item) => {
      const matchesQuery = matchBirthdayQuery(item, normalized);
      const matchesMonth =
        month === "all" || String(item.occurrence?.date.month) === month;
      const matchesType = calendarType === "all" || item.calendarType === calendarType;
      const matchesRange = matchRange(item, range);
      return matchesQuery && matchesMonth && matchesType && matchesRange;
    });
  }, [birthdays.data, calendarType, month, query, range]);

  const hasActiveFilters =
    query.trim() !== "" || month !== "all" || calendarType !== "all" || range !== "all";
  const totalCount = birthdays.data?.length ?? 0;
  const resetPublicFilters = () => {
    setQuery("");
    setMonth("all");
    setCalendarType("all");
    setRange("all");
  };
  const handleViewModeChange = (nextViewMode: PublicBirthdayViewMode) => {
    setViewMode(nextViewMode);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (nextViewMode === "calendar") {
          next.set("view", "calendar");
        } else {
          next.delete("view");
        }
        return next;
      },
      { replace: true }
    );
  };

  return (
    <div className="page-flow directory-page-flow">
      <PageTitle title="全部生日" meta={birthdays.loading ? "读取中" : `共 ${totalCount} 人`} />
      <section className="directory-controls" aria-label="生日筛选和视图">
        <div className="public-filter-head">
          <label className="search-field">
            <Search size={18} aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索姓名、分组、标签"
            />
          </label>
          <button
            className="secondary-button filter-toggle"
            type="button"
            onClick={() => setFiltersOpen((current) => !current)}
          >
            <ListFilter size={17} aria-hidden />
            筛选
          </button>
        </div>
        <div className={`filter-drawer ${filtersOpen ? "open" : ""}`}>
          <RangeTabs value={range} onChange={setRange} />
          <div className="filter-bar">
            <CustomSelect
              ariaLabel="生日月份"
              value={month}
              onChange={setMonth}
              options={[
                { value: "all", label: "全部月份" },
                ...Array.from({ length: 12 }, (_, index) => {
                  const value = String(index + 1);
                  return { value, label: `${value} 月` };
                })
              ]}
            />
            <CustomSelect
              ariaLabel="生日类型"
              value={calendarType}
              onChange={setCalendarType}
              options={[
                { value: "all", label: "全部类型" },
                { value: "gregorian", label: "公历" },
                { value: "lunar", label: "农历" }
              ]}
            />
            {hasActiveFilters ? (
              <button className="secondary-button filter-reset-button" type="button" onClick={resetPublicFilters}>
                <RotateCcw size={16} aria-hidden />
                清除筛选
              </button>
            ) : null}
          </div>
        </div>
        <PublicViewSwitch value={viewMode} onChange={handleViewModeChange} />
      </section>
      {birthdays.error ? <Notice tone="danger">{birthdays.error}</Notice> : null}
      {viewMode === "calendar" ? (
        <BirthdayCalendarView birthdays={filtered} loading={birthdays.loading} />
      ) : (
        <BirthdayGrid birthdays={filtered} loading={birthdays.loading} />
      )}
    </div>
  );
}

export function publicViewModeFromParam(value: string | null): PublicBirthdayViewMode {
  return value === "calendar" ? "calendar" : "list";
}

export function MonthsPage() {
  const birthdays = usePublicBirthdays();
  const [activeMonth, setActiveMonth] = useState(() => new Date().getMonth() + 1);
  const monthSelectionGuardUntil = useRef(0);

  const scrollToMonth = (month: number) => {
    const element = document.getElementById(`month-${month}`);
    if (!element) {
      return;
    }
    const isMobile = window.matchMedia("(max-width: 740px)").matches;
    const offset = isMobile ? 86 : 24;
    const top = window.scrollY + element.getBoundingClientRect().top - offset;
    monthSelectionGuardUntil.current = Date.now() + 1100;
    setActiveMonth(month);
    window.scrollTo({
      behavior: "smooth",
      top: Math.max(0, top)
    });
  };

  useEffect(() => {
    let frame = 0;

    const updateActiveMonth = () => {
      frame = 0;
      if (Date.now() < monthSelectionGuardUntil.current) {
        return;
      }
      const isMobile = window.matchMedia("(max-width: 740px)").matches;
      const targetY = window.innerHeight * (isMobile ? 0.24 : 0.38);
      let nextActive = 1;
      let nearestDistance = Number.POSITIVE_INFINITY;

      for (let month = 1; month <= 12; month += 1) {
        const element = document.getElementById(`month-${month}`);
        if (!element) {
          continue;
        }

        const rect = element.getBoundingClientRect();
        if (rect.top <= targetY && rect.bottom >= targetY) {
          nextActive = month;

          break;
        }

        const distance = Math.abs(rect.top - targetY);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nextActive = month;
        }
      }

      setActiveMonth((current) => (current === nextActive ? current : nextActive));
    };

    const scheduleUpdate = () => {
      if (frame) {
        return;
      }
      frame = window.requestAnimationFrame(updateActiveMonth);
    };

    updateActiveMonth();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);

    return () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
      }
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

  const scrollMonthFromPointer = (event: ReactPointerEvent<HTMLElement>) => {
    const rail = event.currentTarget;
    const rect = rail.getBoundingClientRect();
    const offset = Math.min(Math.max(event.clientY - rect.top, 0), rect.height - 1);
    const month = Math.min(12, Math.max(1, Math.floor((offset / rect.height) * 12) + 1));
    scrollToMonth(month);
    event.preventDefault();
  };
  const handleMonthRailPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    scrollMonthFromPointer(event);
  };
  const handleMonthRailPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.buttons === 0 && event.pointerType !== "touch") {
      return;
    }
    scrollMonthFromPointer(event);
  };
  const groups = useMemo(() => {
    const map = new Map<number, PublicBirthday[]>();
    for (const item of birthdays.data ?? []) {
      const month = item.occurrence?.date.month;
      if (!month) {
        continue;
      }
      map.set(month, [...(map.get(month) ?? []), item]);
    }
    return Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      birthdays: map.get(index + 1) ?? []
    }));
  }, [birthdays.data]);

  return (
    <div className="page-flow months-page-flow">
      <PageTitle title="按下次日期查看" />
      {birthdays.error ? <Notice tone="danger">{birthdays.error}</Notice> : null}
      <div className="months-layout">
        <nav
          className="month-rail"
          aria-label="月份导航"
          onPointerDown={handleMonthRailPointerDown}
          onPointerMove={handleMonthRailPointerMove}
        >
          {groups.map((group) => (
            <a
              aria-current={activeMonth === group.month ? "true" : undefined}
              className={activeMonth === group.month ? "active" : undefined}
              href={`#month-${group.month}`}
              key={group.month}
              onClick={(event) => {
                event.preventDefault();
                scrollToMonth(group.month);
              }}
            >
              <span className="month-rail-line" />
              <span className="month-rail-label">{group.month}月</span>
            </a>
          ))}
        </nav>
        <div className="month-board">
          {groups.map((group) => (
            <section className="month-lane" id={`month-${group.month}`} key={group.month}>
              <header>
                <span>{group.month}</span>
                <small>月</small>
              </header>
              <div className="month-lane-list">
                {birthdays.loading ? (
                  <InlineLoading />
                ) : group.birthdays.length > 0 ? (
                  group.birthdays.map((item) => (
                    <CompactBirthday key={item.id} birthday={item} />
                  ))
                ) : (
                  <span className="muted">暂无记录</span>
                )}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BirthdayGrid({
  birthdays,
  fillRowColumns = 0,
  loading
}: {
  birthdays: PublicBirthday[];
  fillRowColumns?: number;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="birthday-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="birthday-card skeleton" key={index} />
        ))}
      </div>
    );
  }
  if (birthdays.length === 0) {
    return <EmptyState title="没有匹配的生日" />;
  }
  const placeholderCount =
    fillRowColumns > 1 ? (fillRowColumns - (birthdays.length % fillRowColumns)) % fillRowColumns : 0;
  return (
    <div className="birthday-grid">
      {birthdays.map((birthday) => (
        <BirthdayCard key={birthday.id} birthday={birthday} />
      ))}
      {Array.from({ length: placeholderCount }, (_, index) => (
        <div className="birthday-card-placeholder" aria-hidden="true" key={`placeholder-${index}`} />
      ))}
    </div>
  );
}

export function BirthdayCalendarView({
  birthdays,
  loading
}: {
  birthdays: PublicBirthday[];
  loading: boolean;
}) {
  const monthGroups = useMemo(() => buildBirthdayCalendarMonths(birthdays), [birthdays]);
  if (loading) {
    return (
      <div className="birthday-calendar-board">
        {Array.from({ length: 3 }, (_, index) => (
          <div className="birthday-calendar-month skeleton" key={index} />
        ))}
      </div>
    );
  }
  if (birthdays.length === 0) {
    return <EmptyState title="没有匹配的生日" />;
  }
  if (monthGroups.length === 0) {
    return <EmptyState title="暂无可展示的日历日期" />;
  }
  return (
    <div className="birthday-calendar-board">
      {monthGroups.map((month) => (
        <section className="birthday-calendar-month" key={`${month.year}-${month.month}`}>
          <header>
            <div>
              <strong>{month.month}月</strong>
              <span>{month.year}</span>
            </div>
            <small>{month.count} 人</small>
          </header>
          <div className="calendar-weekdays" aria-hidden>
            {["日", "一", "二", "三", "四", "五", "六"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="calendar-days">
            {month.cells.map((cell) => {
              const visibleBirthdays = cell.birthdays.slice(0, 2);
              const extra = cell.birthdays.length - visibleBirthdays.length;
              return (
                <div
                  className={[
                    "calendar-day",
                    cell.day ? "" : "empty",
                    cell.isToday ? "is-today" : "",
                    cell.birthdays.length > 0 ? "has-birthday" : "",
                    cell.birthdays.some((birthday) => birthday.occurrence?.daysUntil === 0)
                      ? "today-birthday"
                      : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  key={cell.key}
                >
                  {cell.day ? <span className="calendar-day-number">{cell.day}</span> : null}
                  {visibleBirthdays.map((birthday) => (
                    <small key={birthday.id} title={birthdayDateText(birthday)}>
                      {birthday.name}
                    </small>
                  ))}
                  {extra > 0 ? <em>+{extra}</em> : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export function BirthdayCard({ birthday }: { birthday: PublicBirthday }) {
  const days = birthday.occurrence?.daysUntil;
  return (
    <article className={`birthday-card ${days === 0 ? "today-birthday" : ""}`}>
      <div className="card-topline">
        <span className="countdown">{formatCountdown(days)}</span>
      </div>
      <div className="card-name">
        <h3>{birthday.name}</h3>
        {birthday.group ? <small>{birthday.group}</small> : null}
      </div>
      <p className="date-pair">
        <span>{birthdayDateText(birthday)}</span>
        <span>下次 {birthday.occurrenceDateText}</span>
      </p>
      {birthday.occurrence?.note ? <p className="note-line">{birthday.occurrence.note}</p> : null}
      <MetaLine birthday={birthday} />
    </article>
  );
}

export function BirthdaySpotlight({ birthday }: { birthday: PublicBirthday }) {
  return (
    <article className="spotlight-card today-birthday">
      <span className="spotlight-star" aria-hidden="true" />
      <div className="spotlight-copy">
        <strong>{birthday.name}</strong>
        <small>{birthdayDateText(birthday)}</small>
      </div>
    </article>
  );
}

export function BirthdayGreetingBox({
  greeting,
  onShuffle
}: {
  greeting: string;
  onShuffle: () => void;
}) {
  return (
    <div className="greeting-box">
      <div>
        <span>
          <Sparkles size={14} aria-hidden />
          今日祝福
        </span>
        <p>{greeting}</p>
      </div>
      <button className="ghost-button" type="button" onClick={onShuffle}>
        换一句
      </button>
    </div>
  );
}

export function CompactBirthday({ birthday }: { birthday: PublicBirthday }) {
  return (
    <article className={`compact-birthday ${birthday.occurrence?.daysUntil === 0 ? "today-birthday" : ""}`}>
      <strong>{birthday.name}</strong>
      <span className="compact-date">
        <span>{birthdayDateText(birthday)}</span>
        <small>下次 {birthday.occurrenceDateText}</small>
      </span>
    </article>
  );
}

export function birthdayDateText(birthday: Pick<PublicBirthday, "calendarLabel" | "originalDateText">) {
  return `${birthday.calendarLabel} ${birthday.originalDateText.replace(/^\d{1,4}年/, "")}`;
}

export function buildBirthdayCalendarMonths(birthdays: PublicBirthday[]): BirthdayCalendarMonth[] {
  const groups = new Map<string, PublicBirthday[]>();
  for (const birthday of birthdays) {
    const date = birthday.occurrence?.date;
    if (!date) {
      continue;
    }
    const key = `${date.year}-${date.month}`;
    groups.set(key, [...(groups.get(key) ?? []), birthday]);
  }

  return Array.from(groups.entries())
    .map(([key, records]) => {
      const [year, month] = key.split("-").map(Number);
      return {
        year,
        month,
        records: records.sort(
          (left, right) =>
            (left.occurrence?.date.day ?? 0) - (right.occurrence?.date.day ?? 0) ||
            left.name.localeCompare(right.name, "zh-CN")
        )
      };
    })
    .sort((left, right) => left.year - right.year || left.month - right.month)
    .map(({ year, month, records }) => {
      const byDay = new Map<number, PublicBirthday[]>();
      for (const record of records) {
        const day = record.occurrence?.date.day;
        if (!day) {
          continue;
        }
        byDay.set(day, [...(byDay.get(day) ?? []), record]);
      }
      return {
        year,
        month,
        count: records.length,
        cells: buildCalendarCells(year, month, byDay)
      };
    });
}

export function buildCalendarCells(
  year: number,
  month: number,
  byDay: Map<number, PublicBirthday[]>
): BirthdayCalendarCell[] {
  const today = new Date();
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: BirthdayCalendarCell[] = [];
  for (let index = 0; index < firstWeekday; index += 1) {
    cells.push({ key: `empty-start-${index}`, birthdays: [] });
  }
  for (let day = 1; day <= dayCount; day += 1) {
    cells.push({
      key: String(day),
      day,
      isToday:
        today.getFullYear() === year &&
        today.getMonth() + 1 === month &&
        today.getDate() === day,
      birthdays: byDay.get(day) ?? []
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ key: `empty-end-${cells.length}`, birthdays: [] });
  }
  return cells;
}

export function MetaLine({ birthday }: { birthday: PublicBirthday }) {
  const items = [
    birthday.group,
    birthday.age !== undefined ? `${birthday.age} 岁` : undefined,
    ...birthday.tags
  ].filter(Boolean);
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="meta-line">
      {items.map((item) => (
        <span key={item}>{item}</span>
      ))}
    </div>
  );
}

export function birthdayGreetingOptions(
  today: PublicBirthday[],
  templates: string[]
): string[] {
  if (today.length === 0) {
    return [];
  }
  const names = formatNameList(today.map((item) => item.name));
  const subject = today.length > 1 ? "你们" : "你";
  return templates.map((template) =>
    template
      .replaceAll("{names}", names)
      .replaceAll("{subject}", subject)
      .replaceAll("{count}", String(today.length))
  );
}

export function formatCountdown(days?: number): string {
  if (days === undefined) {
    return "待计算";
  }
  if (days === 0) {
    return "今天";
  }
  return `${days} 天`;
}

export function matchRange(item: { occurrence?: { daysUntil: number } }, range: RangeFilter): boolean {
  if (range === "all") {
    return true;
  }
  const days = item.occurrence?.daysUntil;
  if (typeof days !== "number") {
    return false;
  }
  if (range === "today") {
    return days === 0;
  }
  return days >= 0 && days <= Number(range);
}

export function matchBirthdayQuery(
  item: Pick<
    BirthdayView,
    "name" | "group" | "note" | "originalDateText" | "occurrenceDateText" | "tags"
  >,
  normalized: string
): boolean {
  return (
    !normalized ||
    [item.name, item.group, item.note, item.originalDateText, item.occurrenceDateText, item.tags.join(" ")]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(normalized)
  );
}

export function formatNameList(names: string[]): string {
  if (names.length <= 2) {
    return names.join("、");
  }
  return `${names.slice(0, 2).join("、")} 等 ${names.length} 位星星`;
}
