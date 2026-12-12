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
  const [state, setState] = useState<"checking" | "in" | "out">("checking");

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((session) => {
        if (!cancelled) setState(session.authenticated ? "in" : "out");
      })
      .catch((err: unknown) => {
        if (!cancelled) setState(err instanceof ApiError && err.status === 401 ? "out" : "out");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "checking") return <LoadingState label="正在确认登录状态…" />;
  if (state === "out") return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
}
