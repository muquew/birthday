import { useEffect, useRef, type MouseEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, Settings2, Sparkles } from "lucide-react";
import { THEMES, useSite } from "../lib/store.js";
import { isPlainClick, transitionNavigate, useSlidingPill } from "../lib/motion.js";
import { BrandMark } from "./stars.js";

/** NavLink that routes through a View Transition on plain clicks. */
function TransitionNavLink({
  to,
  end,
  className,
  children
}: {
  to: string;
  end?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const onClick = (event: MouseEvent) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    if (location.pathname !== to) transitionNavigate(navigate, to);
  };
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) => `${className ?? ""}${isActive ? " is-active" : ""}`}
    >
      {({ isActive }) => (
        <span className="nav-link-inner" data-pill-anchor={isActive ? "true" : undefined}>
          {children}
        </span>
      )}
    </NavLink>
  );
}

const NAV = [
  { to: "/", label: "今日", icon: Sparkles, end: true },
  { to: "/year", label: "年册", icon: BookOpen, end: false },
  { to: "/admin", label: "管理", icon: Settings2, end: false }
];

function ThemeSwitcher() {
  const { themePreference, setTheme } = useSite();
  // Origin for the circular theme reveal: the tap point, or the
  // button centre for keyboard activation (clientX is 0 there).
  const pick = (next: Parameters<typeof setTheme>[0]) => (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setTheme(next, {
      x: event.clientX || rect.left + rect.width / 2,
      y: event.clientY || rect.top + rect.height / 2
    });
  };
  const switcherRef = useRef<HTMLDivElement>(null);
  const pill = useSlidingPill(switcherRef, themePreference);
  return (
    <div className="theme-switcher" role="group" aria-label="外观主题" ref={switcherRef}>
      {pill && <span className="slide-pill theme-pill" style={pill} aria-hidden />}
      <button
        type="button"
        className={`theme-dot theme-dot-system${themePreference === "system" ? " is-active" : ""}`}
        aria-pressed={themePreference === "system"}
        data-pill-active={themePreference === "system" ? "true" : undefined}
        aria-label="跟随系统主题"
        title="跟随系统"
        onClick={pick("system")}
      >
        <span aria-hidden />
        <em>系统</em>
      </button>
      {THEMES.map((item) => (
        <button
          key={item.name}
          type="button"
          className={`theme-dot theme-dot-${item.name}${themePreference === item.name ? " is-active" : ""}`}
          aria-pressed={themePreference === item.name}
          data-pill-active={themePreference === item.name ? "true" : undefined}
          aria-label={`${item.label}主题`}
          title={item.label}
          onClick={pick(item.name)}
        >
          <span aria-hidden />
          <em>{item.label}</em>
        </button>
      ))}
    </div>
  );
}

export function Layout() {
  const { settings } = useSite();
  const location = useLocation();
  const navigate = useNavigate();
  const topnavRef = useRef<HTMLElement>(null);
  const tabbarRef = useRef<HTMLElement>(null);
  const topPill = useSlidingPill(topnavRef, location.pathname);
  const tabPill = useSlidingPill(tabbarRef, location.pathname);

  useEffect(() => {
    const page =
      location.pathname === "/year"
        ? "年册"
        : location.pathname.startsWith("/admin")
            ? "管理"
            : "";
    document.title = page ? `${page} · ${settings.siteName}` : settings.siteName;
  }, [settings.siteName, location.pathname]);

  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname, location.hash]);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">跳到内容</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link
            to="/"
            className="brand"
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              event.preventDefault();
              if (location.pathname !== "/") transitionNavigate(navigate, "/");
            }}
          >
            <BrandMark />
            <span className="brand-text">
              <strong>{settings.siteName}</strong>
              <small>每位星星的日子</small>
            </span>
          </Link>
          <nav className="topnav" aria-label="主导航" ref={topnavRef}>
            {topPill && <span className="slide-pill nav-pill" style={topPill} aria-hidden />}
            {NAV.map((item) => (
              <TransitionNavLink key={item.to} to={item.to} end={item.end}>
                {item.label}
              </TransitionNavLink>
            ))}
          </nav>
          <ThemeSwitcher />
        </div>
      </header>

      <main className="page page-enter" id="main" tabIndex={-1} key={location.pathname}>
        <Outlet />
      </main>

      <footer className="footer">
        <p>{settings.siteName}</p>
        <p className="footer-sub">北斗为记，愿每位星星的日子都被记得。</p>
      </footer>

      <nav className="tabbar" aria-label="底部导航" ref={tabbarRef}>
        {tabPill && <span className="slide-pill tab-pill" style={tabPill} aria-hidden />}
        {NAV.map((item) => (
          <TransitionNavLink key={item.to} to={item.to} end={item.end}>
            <item.icon size={21} strokeWidth={1.8} />
            <span>{item.label}</span>
          </TransitionNavLink>
        ))}
      </nav>
    </div>
  );
}

export function AdminNav() {
  const location = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const pill = useSlidingPill(navRef, location.pathname);
  const items = [
    { to: "/admin", label: "工作台", end: true },
    { to: "/admin/import", label: "导入导出", end: false },
    { to: "/admin/audit", label: "数据检查", end: false },
    { to: "/admin/logs", label: "操作记录", end: false },
    { to: "/admin/settings", label: "站点设置", end: false }
  ];
  return (
    <nav className="admin-nav" aria-label="管理导航" ref={navRef}>
      {pill && <span className="slide-pill admin-pill" style={pill} aria-hidden />}
      {items.map((item) => (
        <TransitionNavLink key={item.to} to={item.to} end={item.end}>
          {item.label}
        </TransitionNavLink>
      ))}
    </nav>
  );
}
