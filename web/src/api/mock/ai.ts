/*
 * "Choose your AI" state for the prototype (ADR-0035, ADR-0036). The mock keeps
 * the same promises the backend will: a saved key is reduced to its last four
 * characters and never stored, a custom endpoint is refused when it points at a
 * private address, and the model check is honest about weak languages.
 *
 * The grades below are made-up demonstration values. Real grades come from a
 * probe of the chosen model; nothing here says how any real model performs.
 */

import { checkEndpoint } from "@/lib/endpoint";
import { checkKeyShape, lastFour } from "@/lib/ai-mode";
import type { AiCredential, AiMode, AiProvider, AiSettings, CheckGrade, Device, ModelCheck } from "../contract";
import { daysFromToday } from "./clock";

export interface AiState {
  mode: AiMode;
  credential: AiCredential | null;
  deviceId: string | null;
  modelCheck: ModelCheck | null;
}

export interface DeviceState extends Device {
  revoked: boolean;
}

export function newAiState(): AiState {
  return { mode: "managed", credential: null, deviceId: null, modelCheck: null };
}

type Row = { json: "pass" | "fail"; tools: "pass" | "fail"; lang: [CheckGrade, CheckGrade, CheckGrade]; vision: ModelCheck["vision"] };

/** [en, am, om] grades per source, as demonstration values. */
const DEMO_GRADES: Record<string, Row> = {
  managed: { json: "pass", tools: "pass", lang: ["strong", "strong", "weak"], vision: "pass" },
  anthropic: { json: "pass", tools: "pass", lang: ["strong", "strong", "weak"], vision: "pass" },
  openai: { json: "pass", tools: "pass", lang: ["strong", "strong", "weak"], vision: "pass" },
  gemini: { json: "pass", tools: "pass", lang: ["strong", "strong", "weak"], vision: "pass" },
  openrouter: { json: "pass", tools: "pass", lang: ["strong", "weak", "weak"], vision: "not_assigned" },
  compatible: { json: "pass", tools: "fail", lang: ["strong", "weak", "fail"], vision: "not_assigned" },
  device: { json: "pass", tools: "fail", lang: ["strong", "fail", "fail"], vision: "not_assigned" },
};

export function modelCheckFor(source: AiProvider | "managed" | "device", at: string): ModelCheck {
  const row = DEMO_GRADES[source];
  const lang = { en: row.lang[0], am: row.lang[1], om: row.lang[2] };
  return {
    json: row.json,
    tools: row.tools,
    lang,
    vision: row.vision,
    recommended: row.json === "pass" && row.tools === "pass" && Object.values(lang).every((g) => g !== "fail"),
    checkedAt: at,
  };
}

/** The check that belongs to a state's current mode, or null where no check applies. */
export function checkForState(state: AiState, at: string): ModelCheck | null {
  if (state.mode === "managed") return modelCheckFor("managed", at);
  if (state.mode === "own_key" && state.credential) return modelCheckFor(state.credential.provider, at);
  if (state.mode === "device" && state.deviceId) return modelCheckFor("device", at);
  return null;
}

export function toSettings(state: AiState, canManage: boolean, at: string): AiSettings {
  // The managed set is checked from the start; other modes are checked when they are saved.
  const modelCheck = state.modelCheck ?? (state.mode === "managed" ? checkForState(state, at) : null);
  return { mode: state.mode, credential: state.credential, deviceId: state.deviceId, modelCheck, canManage };
}

/**
 * Turns what the person pasted into what the product keeps: provider, address
 * and last four characters. The key itself is returned nowhere and stored
 * nowhere. Throws the same codes the backend uses.
 */
export function credentialFrom(input: { provider: AiProvider; apiKey: string; baseUrl?: string }, savedAt: string): AiCredential {
  const baseUrl = input.provider === "compatible" ? input.baseUrl?.trim() : undefined;
  if (input.provider === "compatible") {
    if (!baseUrl || checkEndpoint(baseUrl) !== null) throw new Error("endpoint_refused");
  }
  if (checkKeyShape(input.apiKey) !== "ok") throw new Error("key_rejected");
  return { provider: input.provider, baseUrl, last4: lastFour(input.apiKey), status: "active", savedAt };
}

/** A short code a person types into the desktop app, valid for ten minutes. */
export function newPairingCode(seed: number): { code: string; expiresAt: string } {
  const code = String(100000 + ((seed * 7919) % 900000));
  return { code, expiresAt: `${daysFromToday(0)}T23:59:00` };
}

/** The computer the demo "pairs": a laptop running a local model server. */
export function demoDevice(id: string, at: string): DeviceState {
  return { id, name: "Laptop (demo)", endpoint: "http://localhost:11434/v1", models: ["llama3.1:8b"], online: true, lastSeenAt: at, revoked: false };
}
