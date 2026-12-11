import { describe, expect, it } from "vitest";

import { ALL_AREAS } from "@/i18n";
import { AI_MODES, AI_PROVIDERS } from "@/lib/ai-mode";

const text = (lang: "en" | "am" | "om", id: string): string => {
  for (const area of ALL_AREAS) {
    const value = (area[lang] as Record<string, string>)[id];
    if (value) return value;
  }
  throw new Error(`no message ${id}`);
};

// FR-DEV-005: the device mode must not oversell privacy.
describe("honest copy for the computer's model", () => {
  it("says prompts stay away from a model company and that BizzAgent still stores the Business File", () => {
    const en = text("en", "ai.dev.privacy");
    expect(en).toMatch(/do not go to a model company/i);
    expect(en).toMatch(/servers still store your Business File/i);
    expect(en).toMatch(/run BizzAgent yourself/i);
  });

  it("keeps the same two statements in Amharic and Afaan Oromo", () => {
    expect(text("am", "ai.dev.privacy")).toContain("የቢዝነስ ፋይልዎን");
    expect(text("om", "ai.dev.privacy")).toContain("Faayilii Daldalaa");
    expect(text("om", "ai.dev.privacy")).toMatch(/sarvaroonni/i);
  });

  it("tells the person that missions wait, and nothing is charged, when the computer is off", () => {
    expect(text("en", "ai.dev.pause")).toMatch(/wait/i);
    expect(text("en", "ai.dev.pause")).toMatch(/nothing is charged/i);
  });

  it("names the provider whose servers receive the person's data when they bring a key", () => {
    for (const lang of ["en", "am", "om"] as const) expect(text(lang, "ai.key.consent")).toContain("{provider}");
  });
});

describe("every mode and provider has a name and a description in all three languages", () => {
  it("covers the four modes", () => {
    for (const mode of AI_MODES) {
      for (const lang of ["en", "am", "om"] as const) {
        expect(text(lang, `ai.mode.${mode}`)).not.toBe("");
        expect(text(lang, `ai.mode.${mode}.d`)).not.toBe("");
      }
    }
  });

  it("covers the providers", () => {
    for (const provider of AI_PROVIDERS) for (const lang of ["en", "am", "om"] as const) expect(text(lang, `ai.provider.${provider}`)).not.toBe("");
  });

  it("never promises that the AI changes a number or a verdict", () => {
    expect(text("en", "ai.sub")).toMatch(/never changes them/i);
  });
});
