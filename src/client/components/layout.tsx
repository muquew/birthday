import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { CalendarRange, House, LayoutGrid, Settings2 } from "lucide-react";
import { THEMES, useSite } from "../lib/store.js";
import { BrandMark } from "./stars.js";

const NAV = [
  { to: "/", label: "首页", icon: House, end: true },
  { to: "/all", label: "全部生日", icon: LayoutGrid, end: false },
  { to: "/months", label: "按月份", icon: CalendarRange, end: false },
  { to: "/admin", label: "管理", icon: Settings2, end: false }
];

function ThemeSwitcher() {
  const { theme, setTheme } = useSite();
  return (
    <div className="theme-switcher" role="group" aria-label="外观主题">
      {THEMES.map((item) => (
        <button
          key={item.name}
          type="button"
          className={`theme-dot theme-dot-${item.name}${theme === item.name ? " is-active" : ""}`}
          aria-pressed={theme === item.name}
          aria-label={`${item.label}主题`}
          title={item.label}
          onClick={() => setTheme(item.name)}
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

  useEffect(() => {
    const page =
      location.pathname === "/all"
        ? "全部生日"
        : location.pathname === "/months"
          ? "按月份"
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
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <BrandMark />
            <span className="brand-text">
              <strong>{settings.siteName}</strong>
              <small>把生日认真放好</small>
            </span>
          </Link>
          <nav className="topnav" aria-label="主导航">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "is-active" : "")}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <ThemeSwitcher />
        </div>
      </header>

      <main className="page">
        <Outlet />
      </main>

      <footer className="footer">
        <p>{settings.siteName}</p>
        <p className="footer-sub">北斗七星为记，愿每个日子都被记得。</p>
      </footer>

      <nav className="tabbar" aria-label="底部导航">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "is-active" : "")}>
            <item.icon size={21} strokeWidth={1.8} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function AdminNav() {
  const items = [
    { to: "/admin", label: "工作台", end: true },
    { to: "/admin/import", label: "导入导出", end: false },
    { to: "/admin/audit", label: "数据检查", end: false },
    { to: "/admin/logs", label: "操作记录", end: false },
    { to: "/admin/settings", label: "站点设置", end: false }
  ];
  return (
    <nav className="admin-nav" aria-label="管理导航">
      {items.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "is-active" : "")}>
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
