"use client";

import type { MessageId } from "@/i18n";

/** The text input style used across the builder screens (same as the settings forms). */
export const field = "h-11 rounded-stamp bg-surface px-3 ring-1 ring-line-strong focus-visible:ring-2 focus-visible:ring-stamp";

export const BLD_ERRORS = [
  "invalid_thresholds",
  "thresholds_locked",
  "thresholds_not_confirmed",
  "round_full",
  "round_not_pivot",
  "forbidden_action",
  "invalid_evidence",
  "invalid_segment",
  "invalid_equity",
  "invalid_date",
  "milestone_order",
  "insufficient_credits",
] as const;

export const AI_ERRORS = ["key_rejected", "endpoint_refused", "forbidden_action", "credential_required", "device_required", "code_invalid"] as const;

/** The message to show for an error thrown by the API: its own text when we have one, a plain "try again" otherwise. */
export function errorId(error: unknown, known: readonly string[], prefix: "bld.err" | "ai.err"): MessageId {
  const code = error instanceof Error ? error.message : "";
  return (known.includes(code) ? `${prefix}.${code}` : `${prefix}.generic`) as MessageId;
}
