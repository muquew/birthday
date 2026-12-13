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
import { flushSync } from "react-dom";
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
/** What the visitor picked; "system" follows prefers-color-scheme live. */
export type ThemePreference = ThemeName | "system";
export const THEMES: { name: ThemeName; label: string }[] = [
  { name: "clear", label: "星海" },
  { name: "warm", label: "暖纸" },
  { name: "night", label: "北斗夜" }
];

const THEME_KEY = "xingxing.theme.v7";

function savedTheme(): ThemeName | null {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "warm" || saved === "clear" || saved === "night") return saved;
  } catch {
    /* ignore */
  }
  return null;
}

function systemTheme(): ThemeName {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "night" : "clear";
}

interface SiteState {
  status: "loading" | "ready" | "error";
  error?: string;
  settings: SiteSettings;
  people: PersonView[];
  today: LocalDate;
  todayPeople: PersonView[];
  theme: ThemeName;
  themePreference: ThemePreference;
  setTheme: (theme: ThemePreference, origin?: { x: number; y: number }) => void;
  reload: () => void;
}

const SiteContext = createContext<SiteState | null>(null);

export function SiteProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => readCachedSnapshot());
  const [status, setStatus] = useState<"loading" | "ready" | "error">(() =>
    readCachedSnapshot() ? "ready" : "loading"
  );
  const [error, setError] = useState<string>();
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => savedTheme() ?? "system");
  const [theme, setThemeState] = useState<ThemeName>(() => savedTheme() ?? systemTheme());
  const [today, setToday] = useState<LocalDate>(() => todayLocal());
  const versionRef = useRef<unknown>(snapshot ? (snapshot as { version?: unknown }).version : undefined);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const color = theme === "night" ? "#0a1128" : theme === "clear" ? "#eef3fb" : "#f6efe3";
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", color));
  }, [theme]);

  // "system" is a first-class entry in the switcher, not just the
  // absence of a pick: it follows the OS live and clears the stored
  // manual choice so first paint agrees.
  useEffect(() => {
    if (themePreference !== "system") return;
    setThemeState(systemTheme());
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setThemeState(systemTheme());
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [themePreference]);

  const setTheme = useCallback((next: ThemePreference, origin?: { x: number; y: number }) => {
    const apply = () => {
      setThemePreference(next);
      setThemeState(next === "system" ? systemTheme() : next);
    };
    // Circular reveal from the switcher button via View Transition:
    // the new theme grows as a circle from where the user tapped, so
    // the change visibly originates from its control. Named transition
    // elements (page/topbar/tabbar) are suppressed during the reveal
    // (html.theme-vt-circle in styles.css) so the root clip-path
    // covers the whole viewport. Falls back to a brief colour-
    // transition window where VT is unavailable; instant under
    // reduced motion.
    const doc = document as Document & {
      startViewTransition?: (update: () => void) => { finished: Promise<void> };
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (doc.startViewTransition && !reduced) {
      const root = document.documentElement;
      const x = origin?.x ?? window.innerWidth / 2;
      const y = origin?.y ?? window.innerHeight / 2;
      const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );
      root.style.setProperty("--theme-x", `${x}px`);
      root.style.setProperty("--theme-y", `${y}px`);
      root.style.setProperty("--theme-r", `${radius}px`);
      root.classList.add("theme-vt-circle");
      try {
        const transition = doc.startViewTransition(() => flushSync(apply));
        const done = () => root.classList.remove("theme-vt-circle");
        transition.finished.then(done, done);
      } catch {
        root.classList.remove("theme-vt-circle");
        apply();
      }
    } else {
      if (!reduced) {
        const root = document.documentElement;
        root.classList.add("theme-animating");
        window.setTimeout(() => root.classList.remove("theme-animating"), 480);
      }
      apply();
    }
    try {
      if (next === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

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

  // A tab/PWA left open overnight must not keep showing yesterday:
  // re-check the date every minute and on return to foreground.
  useEffect(() => {
    const check = () => {
      const now = todayLocal();
      setToday((prev) => {
        if (prev.year !== now.year || prev.month !== now.month || prev.day !== now.day) {
          reload();
          return now;
        }
        return prev;
      });
    };
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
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
      themePreference,
      setTheme,
      reload
    };
  }, [snapshot, status, error, today, theme, themePreference, setTheme, reload]);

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
  const [toast, setToast] = useState<{ id: number; message: string; leaving: boolean } | null>(null);
  const timers = useRef<number[]>([]);
  const show = useCallback((message: string) => {
    timers.current.forEach((t) => window.clearTimeout(t));
    const id = Date.now();
    setToast({ id, message, leaving: false });
    // Exit animation before unmount: sink/fade out, then remove. A new
    // toast replaces the old one immediately (entrance replays by key).
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timers.current = [
      window.setTimeout(() => {
        setToast((current) => (current?.id === id ? { ...current, leaving: true } : current));
      }, reduced ? 3200 : 2850),
      window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
      }, reduced ? 3200 : 3200)
    ];
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" aria-live="polite">
        {toast && (
          <div key={toast.id} className={`toast${toast.leaving ? " is-leaving" : ""}`} role="status">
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
