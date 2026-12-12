import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarPlus, Cake, Copy, Dices, MailQuestion, Sparkles } from "lucide-react";
import { calendarHttpUrl, calendarSubscribeUrl } from "../lib/api.js";
import {
  FALLBACK_GREETINGS,
  formatShort,
  lunarLabel,
  renderGreeting,
  weekdayLabel
} from "../lib/model.js";
import { copyText, useSite, useToast } from "../lib/store.js";
import { Avatar, PersonList } from "../components/person.js";
import { BigDipper } from "../components/stars.js";
import { EmptyState, ErrorState, LoadingState, SectionHead } from "../components/ui.js";

const MONTH_NAMES = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];

function GreetingCard() {
  const { settings, todayPeople } = useSite();
  const toast = useToast();
  const templates = settings.greetingTemplates.length ? settings.greetingTemplates : FALLBACK_GREETINGS;
  const [index, setIndex] = useState(0);
  const names = todayPeople.map((p) => p.name);
  const greeting = renderGreeting(templates[index % templates.length], names);

  return (
    <div className="greeting-card">
      <p className="greeting-text">{greeting}</p>
      <div className="greeting-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={async () => toast((await copyText(greeting)) ? "祝福已复制，去送给 TA 吧" : "复制失败，请手动选取文字")}
        >
          <Copy size={15} /> 复制祝福
        </button>
        {templates.length > 1 && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setIndex((i) => i + 1 + Math.floor(Math.random() * (templates.length - 1)))}
          >
            <Dices size={15} /> 换一句
          </button>
        )}
      </div>
    </div>
  );
}

export function HomePage() {
  const { status, error, settings, people, today, todayPeople, reload } = useSite();
  const toast = useToast();

  const upcoming = useMemo(
    () => people.filter((p) => p.next && p.next.daysUntil > 0 && p.next.daysUntil <= settings.upcomingDays),
    [people, settings.upcomingDays]
  );
  const monthCounts = useMemo(() => {
    const counts = new Array(12).fill(0) as number[];
    for (const person of people) if (person.next) counts[person.next.date.month - 1] += 1;
    return counts;
  }, [people]);
  const nearest = people.find((p) => p.next && p.next.daysUntil > 0);

  if (status === "loading") return <LoadingState />;
  if (status === "error") return <ErrorState message={error ?? "加载失败"} onRetry={reload} />;

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">今日星历</p>
          <h1 className="hero-date">
            {today.month}月{today.day}日
            <span className="hero-weekday">{weekdayLabel(today)}</span>
          </h1>
          <p className="hero-lunar">
            {today.year}年 · {lunarLabel(today)}
          </p>
          <p className="hero-lede">
            {todayPeople.length > 0
              ? `今天有 ${todayPeople.length} 颗星星被点亮，别忘了送上祝福。`
              : nearest?.next
                ? `今天没有生日。下一颗星是 ${nearest.name}，在 ${formatShort(nearest.next.date)}。`
                : "星星墙还空着，等第一位寿星入驻。"}
          </p>
          <div className="hero-stats" aria-label="站点概览">
            <span>
              <strong>{people.length}</strong> 位星星
            </span>
            <span>
              <strong>{todayPeople.length}</strong> 今日生日
            </span>
            <span>
              <strong>{upcoming.length}</strong> 近 {settings.upcomingDays} 天
            </span>
          </div>
        </div>
        <div className="hero-sky" aria-hidden={false}>
          <BigDipper litCount={todayPeople.length} />
          <p className="hero-sky-caption">
            {todayPeople.length > 0 ? "北斗为记，今日点亮" : "北斗七星，守着每个日子"}
          </p>
        </div>
      </section>

      <section className="section" aria-labelledby="today-title">
        <SectionHead eyebrow="TODAY" title="今日生日" />
        {todayPeople.length > 0 ? (
          <>
            <ul className="today-grid">
              {todayPeople.map((person) => (
                <li key={person.id} className="today-card">
                  <Avatar person={person} size="lg" />
                  <div>
                    <p className="today-name">
                      {person.name}
                      {person.age !== undefined && <span>{person.age} 岁</span>}
                    </p>
                    <p className="today-meta">
                      {person.calendarType === "lunar" ? "农历" : "公历"} · {person.originalText}
                      {person.group ? ` · ${person.group}` : ""}
                    </p>
                  </div>
                  <Cake className="today-cake" size={20} aria-hidden />
                </li>
              ))}
            </ul>
            <GreetingCard />
          </>
        ) : (
          <EmptyState
            title="今天没有生日"
            hint={nearest?.next ? `下一位是 ${nearest.name}，${formatShort(nearest.next.date)} 见。` : "可以先去看看全部生日。"}
            action={
              <Link className="btn btn-ghost" to="/all">
                查看全部生日 <ArrowRight size={15} />
              </Link>
            }
          />
        )}
      </section>

      <section className="section" aria-labelledby="upcoming-title">
        <SectionHead
          eyebrow="UPCOMING"
          title={`接下来 ${settings.upcomingDays} 天`}
          action={
            <Link className="text-link" to="/all">
              全部生日 <ArrowRight size={14} />
            </Link>
          }
        />
        {upcoming.length > 0 ? (
          <PersonList people={upcoming} />
        ) : (
          <EmptyState title={`近 ${settings.upcomingDays} 天没有生日`} hint="星空暂时安静，可以订阅日历，到了日子自动提醒。" />
        )}
      </section>

      <section className="section" aria-labelledby="months-title">
        <SectionHead eyebrow="MONTHS" title="按月份找" />
        <div className="month-grid">
          {MONTH_NAMES.map((name, i) => (
            <Link
              key={name}
              to={`/months#month-${i + 1}`}
              className={`month-cell${today.month === i + 1 ? " is-current" : ""}${monthCounts[i] === 0 ? " is-empty" : ""}`}
            >
              <span className="month-name">{name}</span>
              <span className="month-count">{monthCounts[i] > 0 ? `${monthCounts[i]} 位` : "—"}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="section duo">
        <div className="panel subscribe-panel">
          <span className="panel-icon" aria-hidden>
            <CalendarPlus size={20} />
          </span>
          <h3>订阅到日历</h3>
          <p>把所有生日放进手机日历，到了日子自动提醒，不用惦记。</p>
          <div className="panel-actions">
            <a className="btn btn-primary" href={calendarSubscribeUrl()}>
              订阅日历
            </a>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={async () =>
                toast((await copyText(calendarHttpUrl())) ? "订阅链接已复制" : "复制失败，请重试")
              }
            >
              <Copy size={15} /> 复制链接
            </button>
          </div>
        </div>
        <div className="panel">
          <span className="panel-icon" aria-hidden>
            <MailQuestion size={20} />
          </span>
          <h3>日期不对？</h3>
          <p>{settings.correctionContact}</p>
          <div className="panel-actions">
            <span className="panel-note">
              <Sparkles size={14} /> 公历、农历与闰月都按规则换算
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
