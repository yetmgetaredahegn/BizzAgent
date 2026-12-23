/*
 * The theme choice, shared by the pre-paint script in the root layout and by
 * ThemeSync. Light is the default; dark is a choice in Settings > Appearance
 * (docs/design/BRAND.md §4). Public pages stay light whatever is chosen.
 *
 * This module is not a client module on purpose: the root layout (a server
 * component) inlines THEME_SCRIPT as a string.
 */

export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_KEY = "bizzagent.theme";
export const DEFAULT_THEME: ThemeChoice = "light";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): Theme {
  if (choice === "system") return systemPrefersDark ? "dark" : "light";
  return choice === "dark" ? "dark" : "light";
}

/**
 * Runs in <head> before the first paint, so a saved choice never flashes the
 * other theme. It reads the JSON value the theme store writes and falls back
 * to the default when storage is blocked or the value is unreadable.
 */
export const THEME_SCRIPT = `(function(){var c=${JSON.stringify(DEFAULT_THEME)};try{var s=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(s)c=JSON.parse(s);if(c==="system")c=matchMedia(${JSON.stringify(DARK_QUERY)}).matches?"dark":"light"}catch(e){}document.documentElement.setAttribute("data-theme",c==="dark"?"dark":"light")})()`;
