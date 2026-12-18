import * as React from 'react';

const THEME_STORAGE_KEY = 'instabox-monitor-theme';

interface ThemeContextValue {
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  toggleTheme: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [darkMode, setDarkModeState] = React.useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors in private browsing
    }
  }, [darkMode]);

  const setDarkMode = React.useCallback((dark: boolean) => {
    setDarkModeState(dark);
  }, []);

  const toggleTheme = React.useCallback(() => {
    setDarkModeState((prev) => !prev);
  }, []);

  const value = React.useMemo(
    () => ({ darkMode, setDarkMode, toggleTheme }),
    [darkMode, setDarkMode, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
