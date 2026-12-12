import { CalendarDays, FileUp, History, Home, LayoutDashboard, LogOut, Settings, ShieldCheck, Sparkles, Users } from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { usePublicSettings } from "../data-hooks.js";
import { useAuth, ThemeSelect } from "./contexts.js";

export function PublicLayout() {
  const settings = usePublicSettings();
  const siteName = settings.data?.siteName ?? "星星生日墙";
  const correctionContact = settings.data?.correctionContact?.trim();
  const publicNav = (
    <>
      <NavLink to="/">
        <Home size={17} aria-hidden />
        首页
      </NavLink>
      <NavLink to="/birthdays">
        <Users size={17} aria-hidden />
        全部
      </NavLink>
      <NavLink to="/months">
        <CalendarDays size={17} aria-hidden />
        月份
      </NavLink>
    </>
  );

  return (
    <div className="site-shell">
      <header className="public-header">
        <Link className="brand" to="/">
          <Sparkles size={24} aria-hidden />
          <span>{siteName}</span>
        </Link>
        <div className="public-header-actions">
          <nav className="nav-tabs" aria-label="公共导航">{publicNav}</nav>
          <ThemeSelect compact />
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="public-footer">
        <a className="footer-subscribe" href="webcal://birthday.muquew.com/xingxing/api/public/calendar.ics">
          订阅生日日历
        </a>
        {correctionContact ? (
          <span className="footer-correction">
            纠错 <small>{correctionContact}</small>
          </span>
        ) : null}
      </footer>
      <nav className="mobile-tabbar" aria-label="移动端公共导航">
        {publicNav}
      </nav>
    </div>
  );
}

export function AdminLayout() {
  const auth = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await auth.logout();
    navigate("/admin/login");
  };

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" to="/admin">
          <Sparkles size={22} aria-hidden />
          <span>生日后台</span>
        </Link>
        <nav className="admin-nav" aria-label="后台导航">
          <NavLink to="/admin" end>
            <LayoutDashboard size={18} aria-hidden />
            工作台
          </NavLink>
          <NavLink to="/admin/import">
            <FileUp size={18} aria-hidden />
            导入备份
          </NavLink>
          <NavLink to="/admin/audit">
            <ShieldCheck size={18} aria-hidden />
            数据巡检
          </NavLink>
          <NavLink to="/admin/logs">
            <History size={18} aria-hidden />
            操作日志
          </NavLink>
          <NavLink to="/admin/settings">
            <Settings size={18} aria-hidden />
            站点设置
          </NavLink>
        </nav>
        <ThemeSelect />
        <button className="ghost-button sidebar-button" onClick={handleLogout}>
          <LogOut size={17} aria-hidden />
          退出
        </button>
      </aside>
      <section className="admin-main">
        <Outlet />
      </section>
    </div>
  );
}
