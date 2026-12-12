import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import type { PersonView } from "../lib/model.js";
import { useSite } from "../lib/store.js";
import { PersonList } from "../components/person.js";
import { EmptyState, ErrorState, LoadingState } from "../components/ui.js";

const MONTH_NAMES = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];

export function MonthsPage() {
  const { status, error, people, today, reload } = useSite();
  const location = useLocation();

  const byMonth = useMemo(() => {
    const map = new Map<number, PersonView[]>();
    for (const person of people) {
      if (!person.next) continue;
      const month = person.next.date.month;
      map.set(month, [...(map.get(month) ?? []), person]);
    }
    for (const list of map.values()) list.sort((a, b) => (a.next!.date.day - b.next!.date.day) || a.name.localeCompare(b.name, "zh-CN"));
    return map;
  }, [people]);

  useEffect(() => {
    if (status !== "ready" || !location.hash) return;
    const target = document.querySelector(location.hash);
    target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, [status, location.hash]);

  if (status === "loading") return <LoadingState />;
  if (status === "error") return <ErrorState message={error ?? "加载失败"} onRetry={reload} />;

  // Start from the current month so the page opens on what's next.
  const order = Array.from({ length: 12 }, (_, i) => ((today.month - 1 + i) % 12) + 1);

  return (
    <div className="page-stack">
      <header className="page-head">
        <h1>按月份</h1>
        <p className="page-lede">从本月开始，往后十二个月。</p>
      </header>

      <nav className="month-nav" aria-label="月份快速导航">
        {order.map((month) => {
          const count = byMonth.get(month)?.length ?? 0;
          return (
            <a
              key={month}
              href={`#month-${month}`}
              className={`${month === today.month ? "is-current" : ""}${count === 0 ? " is-empty" : ""}`}
              onClick={(e) => {
                e.preventDefault();
                history.replaceState(null, "", `#month-${month}`);
                document.querySelector(`#month-${month}`)?.scrollIntoView({
                  behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
                  block: "start"
                });
              }}
            >
              {month}月
              {count > 0 && <em>{count}</em>}
            </a>
          );
        })}
      </nav>

      {people.length === 0 ? (
        <EmptyState title="星星墙还空着" hint="管理员添加生日后，这里会按月份排好。" />
      ) : (
        order.map((month) => {
          const list = byMonth.get(month) ?? [];
          return (
            <section key={month} id={`month-${month}`} className="month-section">
              <div className="month-section-head">
                <h2>
                  {MONTH_NAMES[month - 1]}
                  {month === today.month && <span className="current-tag">本月</span>}
                </h2>
                <span>{list.length > 0 ? `${list.length} 位生日` : ""}</span>
              </div>
              {list.length > 0 ? (
                <PersonList people={list} />
              ) : (
                <p className="month-empty-line">这个月没有生日。</p>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
