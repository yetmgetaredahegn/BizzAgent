/*
 * Facts about the four AI modes that the settings screen, the mock and the
 * tests share (docs/architecture/adr/0035-choose-your-ai.md). The model only
 * handles language; every number and verdict comes from `calc` and `rules`,
 * so changing the mode never changes a result.
 */

export const AI_MODES = ["managed", "own_key", "device", "own_agent"] as const;

export type AiMode = (typeof AI_MODES)[number];

export const AI_PROVIDERS = ["anthropic", "openai", "gemini", "openrouter", "compatible"] as const;

export type AiProvider = (typeof AI_PROVIDERS)[number];

export interface ModeFacts {
  /** Missions keep running while the person's own computer is switched off. */
  runsWhenDeviceOff: boolean;
  /** The mode needs a saved key. */
  needsCredential: boolean;
  /** The mode needs a paired computer. */
  needsDevice: boolean;
  /** Platform actions (exports, submissions) still cost credits; model use never does outside "managed". */
  tokenCredits: boolean;
  /** Labelled beta in the product until it passes the local-model evaluation. */
  beta: boolean;
}

export const MODE_FACTS: Record<AiMode, ModeFacts> = {
  managed: { runsWhenDeviceOff: true, needsCredential: false, needsDevice: false, tokenCredits: true, beta: false },
  own_key: { runsWhenDeviceOff: true, needsCredential: true, needsDevice: false, tokenCredits: false, beta: false },
  device: { runsWhenDeviceOff: false, needsCredential: false, needsDevice: true, tokenCredits: false, beta: true },
  own_agent: { runsWhenDeviceOff: false, needsCredential: false, needsDevice: false, tokenCredits: false, beta: true },
};

/** Who may change the AI mode: the people who answer for the workspace. A helper never can. */
const MANAGE_AI_ROLES = new Set(["owner", "co_founder"]);

export function canManageAi(role: string): boolean {
  return MANAGE_AI_ROLES.has(role);
}

/** The only part of a key the product ever shows again. */
export function lastFour(secret: string): string {
  return secret.trim().slice(-4);
}

export type KeyShape = "ok" | "too_short" | "whitespace";

/**
 * A cheap shape check the prototype uses in place of calling the provider.
 * The real check is a test call made by the backend; this only catches
 * obvious paste mistakes.
 */
export function checkKeyShape(secret: string): KeyShape {
  const trimmed = secret.trim();
  if (/\s/.test(trimmed)) return "whitespace";
  if (trimmed.length < 20) return "too_short";
  return "ok";
}
