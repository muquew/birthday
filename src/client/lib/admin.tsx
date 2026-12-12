import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { api, ApiError } from "./api.js";
import {
  normalizeLog,
  normalizeSettings,
  toPersonViews,
  todayLocal,
  type LogView,
  type PersonView,
  type SiteSettings
} from "./model.js";
import { LoadingState } from "../components/ui.js";

export interface AdminData {
  people: PersonView[];
  settings: SiteSettings;
  logs: LogView[];
  version?: unknown;
}

export function useAdminData() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const state = await api.adminState();
      const today = todayLocal();
      setData({
        people: toPersonViews(state.people ?? [], today),
        settings: normalizeSettings(state.settings),
        logs: Array.isArray(state.logs) ? state.logs.map(normalizeLog) : [],
        version: state.version
      });
      setError(undefined);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // Session expired mid-admin: go to login instead of an error
        // page whose retry can never succeed.
        if (!window.location.pathname.endsWith("/admin/login")) {
          window.location.replace("/xingxing/admin/login");
        }
        return;
      }
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload };
}

/** Gate admin pages behind the session; bounce to login when signed out. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "in" | "out" | "error">("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState("checking");
    api
      .me()
      .then((session) => {
        if (!cancelled) setState(session.authenticated ? "in" : "out");
      })
      .catch((err: unknown) => {
        // Only a real 401 means signed out; a network/server failure
        // must not bounce a signed-in admin to the login page.
        if (!cancelled) setState(err instanceof ApiError && err.status === 401 ? "out" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state === "checking") return <LoadingState label="正在确认登录状态…" />;
  if (state === "out") return <Navigate to="/admin/login" replace />;
  if (state === "error")
    return (
      <div className="state-box" role="alert">
        <p className="state-title">没能确认登录状态</p>
        <p className="state-hint">网络或服务器暂时有问题，稍后再试。</p>
        <button type="button" className="btn btn-primary" onClick={() => setAttempt((a) => a + 1)}>
          重新加载
        </button>
      </div>
    );
  return <>{children}</>;
}
