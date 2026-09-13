"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  applyTheme,
  loadTheme,
  type AccentId,
  type ThemeMode,
  type ThemeState,
} from "@/lib/theme";

interface ThemeContextValue extends ThemeState {
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Lazy init is SSR-safe (loadTheme falls back without window); the inline
  // boot script in the layout already set the attributes pre-paint.
  const [theme, setTheme] = useState<ThemeState>(loadTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setMode = useCallback((mode: ThemeMode) => {
    setTheme((prev) => (prev.mode === mode ? prev : { ...prev, mode }));
  }, []);

  const setAccent = useCallback((accent: AccentId) => {
    setTheme((prev) => (prev.accent === accent ? prev : { ...prev, accent }));
  }, []);

  return (
    <ThemeContext.Provider value={{ ...theme, setMode, setAccent }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
