import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import { fetchSnapshot, readCachedSnapshot } from "./api.js";
import {
  normalizeSettings,
  toPersonViews,
  todayLocal,
  type LocalDate,
  type PersonView,
  type SiteSettings,
  type Snapshot
} from "./model.js";

export type ThemeName = "warm" | "clear" | "night";
export const THEMES: { name: ThemeName; label: string }[] = [
  { name: "warm", label: "暖纸" },
  { name: "clear", label: "清透" },
  { name: "night", label: "夜空" }
];

const THEME_KEY = "xingxing.theme.v6";

function initialTheme(): ThemeName {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "warm" || saved === "clear" || saved === "night") return saved;
  } catch {
    /* ignore */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "night" : "warm";
}

interface SiteState {
  status: "loading" | "ready" | "error";
  error?: string;
  settings: SiteSettings;
  people: PersonView[];
  today: LocalDate;
  todayPeople: PersonView[];
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  reload: () => void;
}

const SiteContext = createContext<SiteState | null>(null);

export function SiteProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => readCachedSnapshot());
  const [status, setStatus] = useState<"loading" | "ready" | "error">(() =>
    readCachedSnapshot() ? "ready" : "loading"
  );
  const [error, setError] = useState<string>();
  const [theme, setThemeState] = useState<ThemeName>(initialTheme);
  const [today] = useState<LocalDate>(() => todayLocal());
  const versionRef = useRef<unknown>(snapshot ? (snapshot as { version?: unknown }).version : undefined);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  const reload = useCallback(() => {
    fetchSnapshot()
      .then((fresh) => {
        const version = (fresh as { version?: unknown }).version;
        if (version === undefined || version !== versionRef.current) {
          versionRef.current = version;
          setSnapshot(fresh);
        }
        setStatus("ready");
        setError(undefined);
      })
      .catch((err: unknown) => {
        // Keep showing the cached snapshot; only surface an error page
        // when there is nothing to show at all.
        setSnapshot((current) => {
          if (!current) {
            setStatus("error");
            setError(err instanceof Error ? err.message : "加载失败，请稍后重试。");
          }
          return current;
        });
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const value = useMemo<SiteState>(() => {
    const settings = normalizeSettings(snapshot?.settings);
    const people = toPersonViews(snapshot?.people ?? [], today);
    return {
      status,
      error,
      settings,
      people,
      today,
      todayPeople: people.filter((p) => p.next?.daysUntil === 0),
      theme,
      setTheme: setThemeState,
      reload
    };
  }, [snapshot, status, error, today, theme, reload]);

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite(): SiteState {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error("useSite outside SiteProvider");
  return ctx;
}

/* ---------------- toast ---------------------------------------------- */

const ToastContext = createContext<(message: string) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((message: string) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), message });
    timer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" aria-live="polite">
        {toast && (
          <div key={toast.id} className="toast" role="status">
            {toast.message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok: boolean;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}
