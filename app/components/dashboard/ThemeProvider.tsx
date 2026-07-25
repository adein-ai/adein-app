"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type DashTheme = "dark" | "light";

const STORAGE_KEY = "cleraeo:theme";

interface ThemeContextValue {
  theme: DashTheme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
});

export function useDashTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/**
 * Design-system theme root (Turn 8b). Dark "Quiet Depth" is the default;
 * the choice persists per browser. Renders the `.dashboard-page` wrapper so
 * the `data-theme` attribute and the token layer live on the same element.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<DashTheme>("dark");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === "light" || stored === "dark") setTheme(stored);
    } catch {
      // storage unavailable — stay on default
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: DashTheme = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // best-effort persistence only
      }
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <div className="dashboard-page" data-theme={theme}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}
