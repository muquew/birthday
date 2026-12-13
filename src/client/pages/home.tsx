import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CalendarPlus, Cake, Check, Copy, Dices, MailQuestion } from "lucide-react";
import { calendarHttpUrl, calendarSubscribeUrl } from "../lib/api.js";
import {
  FALLBACK_GREETINGS,
  formatShort,
  lunarLabel,
  renderGreeting,
  weekdayLabel
} from "../lib/model.js";
import { copyText, useSite, useToast } from "../lib/store.js";
import { CountUp, isPlainClick, transitionNavigate, useParallax, useReveal } from "../lib/motion.js";
import { Avatar, PersonList } from "../components/person.js";
import { BigDipper } from "../components/stars.js";
import { EmptyState, ErrorState, LoadingState, SectionHead } from "../components/ui.js";

/**
 * One-shot celebration burst for today's birthday card: deterministic
 * sparkle particles fanning out from the avatar, transform/opacity
 * only, hidden entirely under prefers-reduced-motion (styles.css).
 */
// Elliptical radial burst around the avatar: wider than tall, leftward
// travel halved so sparks stay on-card/page, sizes large enough to read
// as gold star sparkles at arm's length (not dust).
const SPARKS = Array.from({ length: 26 }, (_, i) => {
  const angle = (-168 + (336 / 25) * i) * (Math.PI / 180);
  const distance = 84 + ((i * 47) % 118);
  const cos = Math.cos(angle);
  return {
    tx: Math.round(cos * distance * (cos < 0 ? 0.5 : 1)),
    ty: Math.round(Math.sin(angle) * distance * 0.62 - 18),
    rot: (i * 53) % 220 - 110,
    delay: 120 + (i % 7) * 65,
    size: 14 + ((i * 31) % 15),
    gold: i % 4 !== 2
  };
});

function CelebrationSparks() {
  return (
    <span className="celebration-sparks" aria-hidden>
      {SPARKS.map((spark, i) => (
        <span
          key={i}
          className={`celebration-spark${spark.gold ? " is-gold" : " is-accent"}`}
          style={
            {
              "--tx": `${spark.tx}px`,
              "--ty": `${spark.ty}px`,
              "--rot": `${spark.rot}deg`,
              "--spark-delay": `${spark.delay}ms`,
              width: spark.size,
              height: spark.size
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

/**
 * Today's birthday card. The celebration (glow, avatar pop, cake
 * bounce, sparkle burst) fires once when the card first scrolls into
 * view, so it is never spent below the fold.
 */
function TodayCard({ index, children }: { index: number; children: ReactNode }) {
  const ref = useRef<HTMLLIElement>(null);
  const [celebrating, setCelebrating] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setCelebrating(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setCelebrating(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <li
      ref={ref}
      className={`today-card${celebrating ? " is-celebrating" : ""}`}
      style={{ "--i": index } as React.CSSProperties}
    >
      {celebrating && <CelebrationSparks />}
      {children}
    </li>
  );
}

function GreetingCard() {
  const { settings, todayPeople } = useSite();
  const toast = useToast();
  const templates = settings.greetingTemplates.length ? settings.greetingTemplates : FALLBACK_GREETINGS;
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [shuffleCount, setShuffleCount] = useState(0);
  const names = todayPeople.map((p) => p.name);
  const greeting = renderGreeting(templates[index % templates.length], names);

  return (
    <div className="greeting-card">
      <p key={index} className="greeting-text greeting-flip">{greeting}</p>
      <div className="greeting-actions">
        <button
          type="button"
          className={`btn btn-primary${copied ? " is-copied" : ""}`}
          onClick={async () => {
            const ok = await copyText(greeting);
            if (ok) {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }
            toast(ok ? "祝福已复制" : "复制失败，请手动选取文字");
          }}
        >
          <span key={copied ? "check" : "copy"} className="copy-icon-pop">
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </span>
          {copied ? "已复制" : "复制祝福"}
        </button>
        {templates.length > 1 && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setShuffleCount((c) => c + 1);
              setIndex((i) => i + 1 + Math.floor(Math.random() * (templates.length - 1)));
            }}
          >
            <span key={shuffleCount} className={shuffleCount ? "dice-spin" : undefined}>
              <Dices size={15} />
            </span>
            换一句
          </button>
        )}
      </div>
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const toYear = (event: React.MouseEvent) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    transitionNavigate(navigate, "/year");
  };
  const { status, error, settings, people, today, todayPeople, reload } = useSite();
  const toast = useToast();
  const skyRef = useParallax<HTMLDivElement>();
  const todayRevealRef = useReveal<HTMLElement>();
  const upcomingRevealRef = useReveal<HTMLElement>();
  const subscribeRevealRef = useReveal<HTMLElement>();
  const [linkCopied, setLinkCopied] = useState(false);
  // One thin gold streak after the constellation draws in, once per
  // browser session — a rare payoff, not a looping decoration.
  const [shootingStar] = useState(() => {
    try {
      return !sessionStorage.getItem("xingxing.shooting-star");
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!shootingStar) return;
    try {
      sessionStorage.setItem("xingxing.shooting-star", "1");
    } catch { /* private mode: it may replay next visit, harmless */ }
  }, [shootingStar]);
  const wasLoading = useRef(status === "loading");

  const upcoming = useMemo(
    () => people.filter((p) => p.next && p.next.daysUntil > 0 && p.next.daysUntil <= settings.upcomingDays),
    [people, settings.upcomingDays]
  );
  const nearest = people.find((p) => p.next && p.next.daysUntil > 0);

  if (status === "loading") return <LoadingState />;
  if (status === "error") return <ErrorState message={error ?? "加载失败"} onRetry={reload} />;

  return (
    <div className={`home${wasLoading.current ? " content-crossfade" : ""}`}>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow hero-rise" style={{ "--i": 0 } as React.CSSProperties}>今日这一页</p>
          <h1 className="hero-date hero-rise" style={{ "--i": 1 } as React.CSSProperties}>
            {today.month}月{today.day}日
            <span className="hero-weekday">{weekdayLabel(today)}</span>
          </h1>
          <p className="hero-lunar hero-rise" style={{ "--i": 2 } as React.CSSProperties}>
            {today.year}年 · {lunarLabel(today)}
          </p>
          <p className="hero-lede hero-rise" style={{ "--i": 3 } as React.CSSProperties}>
            {todayPeople.length > 0
              ? `今天是${todayPeople.map((p) => p.name).join("、")}的生日。`
              : nearest?.next
                ? `今天没有生日。下一位是${nearest.name}，${formatShort(nearest.next.date)}。`
                : "星海还空着，等第一位星星入驻。"}
          </p>
        </div>
        <div className="hero-sky" aria-hidden={false} ref={skyRef}>
          {shootingStar && <span className="shooting-star" aria-hidden />}
          <BigDipper litCount={todayPeople.length} />
          <p className="hero-sky-caption">
            {todayPeople.length > 0 ? "今日点亮" : "北斗七星，守着每个日子"}
          </p>
        </div>
      </section>

      <section className="section" aria-labelledby="today-title" ref={todayRevealRef}>
        <SectionHead id="today-title" title="今日生日" />
        {todayPeople.length > 0 ? (
          <>
            <ul className="today-grid">
              {todayPeople.map((person, index) => (
                <TodayCard key={person.id} index={index}>
                  <Avatar person={person} size="lg" />
                  <div className="today-main">
                    <p className="today-name">
                      {person.name}
                      {person.age !== undefined && <span>{person.age} 岁</span>}
                    </p>
                    <p className="today-meta">
                      {person.calendarType === "lunar" ? "农历" : "公历"} · {person.originalText}
                      {person.group ? ` · ${person.group}` : ""}
                    </p>
                  </div>
                  <Cake className="today-cake" size={26} aria-hidden />
                </TodayCard>
              ))}
            </ul>
            <GreetingCard />
          </>
        ) : (
          <EmptyState
            title="今天没有生日"
            hint={nearest?.next ? `${formatShort(nearest.next.date)} 是 ${nearest.name} 的生日。` : "可以先去翻翻年册。"}
            action={
              <Link className="btn btn-ghost" to="/year" onClick={toYear}>
                翻开年册 <ArrowRight size={15} />
              </Link>
            }
          />
        )}
      </section>

      <section className="section" aria-labelledby="upcoming-title" ref={upcomingRevealRef}>
        <SectionHead
          id="upcoming-title"
          title={
            <>
              接下来 <CountUp value={settings.upcomingDays} delayMs={200} /> 天
            </>
          }
          action={
            <Link className="text-link" to="/year" onClick={toYear}>
              年册 <ArrowRight size={14} />
            </Link>
          }
        />
        {upcoming.length > 0 ? (
          <PersonList people={upcoming} />
        ) : (
          <EmptyState title={`近 ${settings.upcomingDays} 天没有生日`} hint="星空暂时安静，可以订阅日历，到了日子自动提醒。" />
        )}
      </section>


      <section
        className={`section${settings.correctionContact.trim() ? " duo" : ""}`}
        ref={subscribeRevealRef}
      >
        <div className="panel subscribe-panel">
          <span className="panel-icon" aria-hidden>
            <CalendarPlus size={20} />
          </span>
          <h3>订阅到日历</h3>
          <p>放进手机日历，提前一天提醒。</p>
          <div className="panel-actions">
            <a className="btn btn-primary" href={calendarSubscribeUrl()}>
              订阅日历
            </a>
            <button
              type="button"
              className={`btn btn-ghost${linkCopied ? " is-copied" : ""}`}
              onClick={async () => {
                const ok = await copyText(calendarHttpUrl());
                if (ok) {
                  setLinkCopied(true);
                  window.setTimeout(() => setLinkCopied(false), 1800);
                }
                toast(ok ? "订阅链接已复制" : "复制失败，请重试");
              }}
            >
              <span key={linkCopied ? "check" : "copy"} className="copy-icon-pop">
                {linkCopied ? <Check size={15} /> : <Copy size={15} />}
              </span>
              {linkCopied ? "已复制" : "复制链接"}
            </button>
          </div>
        </div>
        {settings.correctionContact.trim() && (
        <div className="panel">
          <span className="panel-icon" aria-hidden>
            <MailQuestion size={20} />
          </span>
          <h3>日期不对？</h3>
          <p>{settings.correctionContact}</p>
        </div>
        )}
      </section>
    </div>
  );
}
