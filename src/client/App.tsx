import { Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider, AuthProvider, RequireAdmin } from "./app/contexts.js";
import { PublicLayout, AdminLayout } from "./app/layout.js";
import { HomePage, BirthdaysPage, MonthsPage } from "./app/public-pages.js";
import { LoginPage, AdminBirthdaysPage, AdminLogsPage, AdminDataAuditPage, ImportExportPage, AdminSettingsPage } from "./app/admin-pages.js";

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<HomePage />} />
            <Route path="birthdays" element={<BirthdaysPage />} />
            <Route path="months" element={<MonthsPage />} />
          </Route>
          <Route path="admin/login" element={<LoginPage />} />
          <Route
            path="admin"
            element={
              <RequireAdmin>
                <AdminLayout />
              </RequireAdmin>
            }
          >
            <Route index element={<AdminBirthdaysPage />} />
            <Route path="birthdays" element={<Navigate to="/admin" replace />} />
            <Route path="import" element={<ImportExportPage />} />
            <Route path="audit" element={<AdminDataAuditPage />} />
            <Route path="logs" element={<AdminLogsPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  );
}
