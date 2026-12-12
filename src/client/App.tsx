import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { RequireAdmin } from "./lib/admin.js";
import { Layout } from "./components/layout.js";
import { EmptyState, LoadingState } from "./components/ui.js";
import { HomePage } from "./pages/home.js";
import { YearPage } from "./pages/year.js";
const AdminLoginPage = lazy(() => import("./pages/admin.js").then((m) => ({ default: m.AdminLoginPage })));
const AdminPage = lazy(() => import("./pages/admin.js").then((m) => ({ default: m.AdminPage })));
const AdminImportPage = lazy(() => import("./pages/admin-tools.js").then((m) => ({ default: m.AdminImportPage })));
const AdminAuditPage = lazy(() => import("./pages/admin-tools.js").then((m) => ({ default: m.AdminAuditPage })));
const AdminLogsPage = lazy(() => import("./pages/admin-tools.js").then((m) => ({ default: m.AdminLogsPage })));
const AdminSettingsPage = lazy(() => import("./pages/admin-tools.js").then((m) => ({ default: m.AdminSettingsPage })));

function NotFound() {
  return (
    <div className="page-stack">
      <EmptyState title="这颗星不在图上" hint="页面不存在，回到首页看看吧。" />
      <p className="center-link">
        <a className="btn btn-primary" href="/xingxing/">
          回到首页
        </a>
      </p>
    </div>
  );
}

export function App() {
  return (
    <Suspense fallback={<LoadingState />}>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="year" element={<YearPage />} />
        <Route path="all" element={<Navigate to="/year" replace />} />
        <Route path="months" element={<Navigate to="/year" replace />} />
        <Route path="admin/login" element={<AdminLoginPage />} />
        <Route
          path="admin"
          element={
            <RequireAdmin>
              <AdminPage />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/import"
          element={
            <RequireAdmin>
              <AdminImportPage />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/audit"
          element={
            <RequireAdmin>
              <AdminAuditPage />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/logs"
          element={
            <RequireAdmin>
              <AdminLogsPage />
            </RequireAdmin>
          }
        />
        <Route
          path="admin/settings"
          element={
            <RequireAdmin>
              <AdminSettingsPage />
            </RequireAdmin>
          }
        />
        <Route path="admin/*" element={<Navigate to="/admin" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
