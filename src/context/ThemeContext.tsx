import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

const THEME_STORAGE_KEY = "coursetube-theme";
const THEMES = ["paper", "coastal", "meadow", "midnight"] as const;

export type ThemeName = (typeof THEMES)[number];

interface ThemeContextValue {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getStoredTheme(): ThemeName {
  try {
    const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (THEMES.includes(storedTheme as ThemeName)) {
      return storedTheme as ThemeName;
    }
  } catch {
    return "paper";
  }
  return "paper";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeName>(getStoredTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Theme selection still works for the current page if storage is unavailable.
    }
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}