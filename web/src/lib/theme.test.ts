import { describe, expect, it } from "vitest";

import { DEFAULT_THEME, THEME_KEY, THEME_SCRIPT, resolveTheme, type ThemeChoice } from "./theme";

/** Runs the pre-paint script against a fake page and returns the data-theme it set. */
function runScript({ stored, prefersDark = false, storageThrows = false }: { stored?: string | null; prefersDark?: boolean; storageThrows?: boolean }) {
  const attributes: Record<string, string> = {};
  const document = { documentElement: { setAttribute: (name: string, value: string) => (attributes[name] = value) } };
  const localStorage = {
    getItem: (key: string) => {
      if (storageThrows) throw new Error("blocked");
      return key === THEME_KEY ? (stored ?? null) : null;
    },
  };
  const matchMedia = () => ({ matches: prefersDark });
  new Function("document", "localStorage", "matchMedia", THEME_SCRIPT)(document, localStorage, matchMedia);
  return attributes["data-theme"];
}

describe("theme", () => {
  it("is light by default", () => {
    expect(DEFAULT_THEME).toBe("light");
    expect(runScript({ stored: null, prefersDark: true })).toBe("light");
  });

  it("resolves each choice, following the device only for 'system'", () => {
    const cases: [ThemeChoice, boolean, "light" | "dark"][] = [
      ["light", true, "light"],
      ["dark", false, "dark"],
      ["system", true, "dark"],
      ["system", false, "light"],
    ];
    for (const [choice, prefersDark, expected] of cases) {
      expect(resolveTheme(choice, prefersDark)).toBe(expected);
      expect(runScript({ stored: JSON.stringify(choice), prefersDark })).toBe(expected);
    }
  });

  it("falls back to light when storage is blocked or the value is unreadable", () => {
    expect(runScript({ storageThrows: true, prefersDark: true })).toBe("light");
    expect(runScript({ stored: "not json", prefersDark: true })).toBe("light");
    expect(runScript({ stored: JSON.stringify("purple"), prefersDark: true })).toBe("light");
  });
});
