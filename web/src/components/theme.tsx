"use client";

import { useEffect } from "react";

import { themeStore, useStore } from "@/lib/store";
import { DARK_QUERY, resolveTheme, type ThemeChoice } from "@/lib/theme";

export function useTheme(): ThemeChoice {
  return useStore(themeStore);
}

export function setTheme(theme: ThemeChoice) {
  themeStore.set(theme);
}

/**
 * Keeps <html data-theme> and the browser bar colour in step with the chosen
 * theme. The pre-paint script in the root layout sets the first value; this
 * follows later choices, and the device setting while "system" is chosen.
 */
export function ThemeSync() {
  const theme = useTheme();
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia(DARK_QUERY);
    const apply = () => {
      root.setAttribute("data-theme", resolveTheme(theme, media.matches));
      const paper = getComputedStyle(root).getPropertyValue("--paper").trim();
      if (paper) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paper);
    };
    apply();
    if (theme !== "system") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  return null;
}
