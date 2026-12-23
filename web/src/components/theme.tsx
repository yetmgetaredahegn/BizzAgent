"use client";

import { usePathname } from "next/navigation";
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
 * The bar colour is read again on each route, because public pages are always
 * light (.always-light) whatever the theme.
 */
export function ThemeSync() {
  const theme = useTheme();
  const pathname = usePathname();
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
  }, [theme, pathname]);
  return null;
}
