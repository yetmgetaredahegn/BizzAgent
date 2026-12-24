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

const LIVE_AI_ERRORS = [
  "key_rejected",
  "ai_quota",
  "model_not_found",
  "ai_unreachable",
  "ai_bad_output",
  "ai_request_refused",
  "ai_declined",
  "ai_unsupported",
  "ai_not_set",
  "endpoint_refused",
  "vault_unavailable",
  "idea_missing",
  "rate_limited",
  "validation_error",
  "forbidden_action",
  "too_many_leads",
  "too_many_connectors",
  "lead_closed",
];

/** Errors of the AI key, the drafts and the customer list. */
export function agentError(error: unknown): MessageId {
  const code = error instanceof Error ? error.message : "";
  if (code === "email_unconfirmed") return "acc.err.email_unconfirmed";
  return `aix.err.${LIVE_AI_ERRORS.includes(code) ? code : "generic"}` as MessageId;
}

/** The multi-line version of `field`. */
export const area = "rounded-stamp bg-surface p-3 text-base ring-1 ring-line-strong focus-visible:ring-2 focus-visible:ring-stamp";
