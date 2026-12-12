import { Palette } from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, type AdminUser } from "../api.js";
import { CustomSelect } from "../components/controls.js";
import { THEME_STORAGE_KEY, themeOptions, type AppTheme, type ThemeState } from "../theme.js";
import { LoadingScreen } from "./ui.js";

export type AuthState = {
  user?: AdminUser;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

export const AuthContext = createContext<AuthState | undefined>(undefined);

export const ThemeContext = createContext<ThemeState | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isAppTheme(stored) ? stored : "classic";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme: setThemeState }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error("ThemeContext is missing");
  }
  return value;
}

export function isAppTheme(value: string | null): value is AppTheme {
  return themeOptions.some((option) => option.value === value);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | undefined>();
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const result = await api.me();
      setUser(result.user ?? undefined);
    } catch {
      setUser(undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const value: AuthState = {
    user,
    loading,
    refresh,
    login: async (username, password) => {
      const result = await api.login(username, password);
      setUser(result.user);
    },
    logout: async () => {
      await api.logout();
      setUser(undefined);
    }
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("AuthContext is missing");
  }
  return value;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (auth.loading) {
    return <LoadingScreen label="正在确认管理员身份" />;
  }
  if (!auth.user) {
    return <Navigate to="/admin/login" replace />;
  }
  return <>{children}</>;
}

export function ThemeSelect({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <div className={`theme-control ${compact ? "compact" : ""}`}>
      <Palette size={16} aria-hidden />
      <CustomSelect
        ariaLabel={`界面主题 ${themeOptions.find((o) => o.value === theme)?.label ?? ""}`}
        className="theme-select"
        value={theme}
        onChange={setTheme}
        options={themeOptions}
      />
    </div>
  );
}
