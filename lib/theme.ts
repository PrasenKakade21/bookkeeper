/**
 * Appearance theme: accent color + light/dark mode.
 *
 * Implementation notes:
 * - Every component styles itself with the shared tokens (forest-*, cream-*,
 *   ink-*, line, card), so an accent is just an override of the four
 *   `--color-forest-*` variables and dark mode is an override of the whole
 *   palette (see globals.css). Switching is a `data-*` attribute flip on
 *   `<html>` — no class rewrites anywhere.
 * - Persisted in localStorage; a blocking inline script in the root layout
 *   applies it before first paint to avoid a flash.
 */

export const THEME_KEY = "bookkeeper:theme:v1";

export type ThemeMode = "light" | "dark";

export type AccentId = "forest" | "terracotta" | "ocean" | "plum" | "amber";

export interface Accent {
  id: AccentId;
  name: string;
  /** Dot shown in the selector. */
  swatch: string;
}

export const ACCENTS: Accent[] = [
  { id: "forest", name: "Forest", swatch: "#435c46" },
  { id: "terracotta", name: "Terracotta", swatch: "#a96647" },
  { id: "ocean", name: "Ocean", swatch: "#3d5f8f" },
  { id: "plum", name: "Plum", swatch: "#75517a" },
  { id: "amber", name: "Amber", swatch: "#9c7426" },
];

export interface ThemeState {
  mode: ThemeMode;
  accent: AccentId;
}

export const DEFAULT_THEME: ThemeState = { mode: "light", accent: "forest" };

function isAccentId(v: unknown): v is AccentId {
  return ACCENTS.some((a) => a.id === v);
}

export function loadTheme(): ThemeState {
  try {
    if (typeof window === "undefined" || !("localStorage" in window)) {
      return DEFAULT_THEME;
    }
    const raw = window.localStorage.getItem(THEME_KEY);
    if (!raw) return DEFAULT_THEME;
    const parsed = JSON.parse(raw) as Partial<ThemeState>;
    return {
      mode: parsed.mode === "dark" ? "dark" : "light",
      accent: isAccentId(parsed.accent) ? parsed.accent : "forest",
    };
  } catch {
    return DEFAULT_THEME;
  }
}

/** Persist + apply to `<html>` (data-theme / data-accent). */
export function applyTheme(t: ThemeState): void {
  try {
    window.localStorage.setItem(THEME_KEY, JSON.stringify(t));
  } catch {
    // Theme is best-effort; the app works with defaults.
  }
  try {
    const el = document.documentElement;
    el.setAttribute("data-theme", t.mode);
    el.setAttribute("data-accent", t.accent);
  } catch {
    // Non-DOM environment (SSR) — the inline script handles first paint.
  }
}

/**
 * Blocking inline script for the root layout: mirrors loadTheme/applyTheme
 * without imports so themed pixels render on the very first paint.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=JSON.parse(localStorage.getItem(${JSON.stringify(THEME_KEY)})||"{}");var e=document.documentElement;e.setAttribute("data-theme",t.mode==="dark"?"dark":"light");var a=["forest","terracotta","ocean","plum","amber"];e.setAttribute("data-accent",a.indexOf(t.accent)>-1?t.accent:"forest");}catch(e){}})();`;
