/*
 * Startup designation check (prototype copy of
 * backend/src/bizzagent/rules/designation.py). The rules of designation come
 * from country-pack entries. A criterion with no verified entry is never
 * counted as met, so the overall result is never "eligible" on unverified
 * ground (docs/product/slice-builder.md, B9; SRS FR-BLD-004).
 */

export type CriterionStatus = "met" | "not_met" | "unverified" | "no_source" | "needs_answer";

export type DesignationResult = "eligible" | "likely_eligible" | "cannot_tell" | "not_eligible";

/** One criterion as the pack states it, evaluated against the venture's facts. */
export interface PackedCriterion {
  id: string;
  /** The pack entry that states the rule; `null` when the pack has none. */
  entry: { id: string; verified: boolean; /** null until the builder gives the fact the rule needs. */ passes: boolean | null } | null;
}

export interface CriterionOutcome {
  id: string;
  status: CriterionStatus;
  entryId: string | null;
}

export interface DesignationCheck {
  result: DesignationResult;
  criteria: CriterionOutcome[];
  /** How many criteria still lack a verified source. */
  unsourced: number;
}

export function statusOf(criterion: PackedCriterion): CriterionStatus {
  const entry = criterion.entry;
  if (!entry) return "no_source";
  if (entry.passes === null) return "needs_answer";
  if (!entry.verified) return "unverified";
  return entry.passes ? "met" : "not_met";
}

/**
 * - not_eligible: a verified criterion is not met
 * - eligible: every criterion is met from a verified entry
 * - likely_eligible: no verified failure, every criterion has an entry, and each unverified one passes
 * - cannot_tell: anything else (a criterion with no source, or an unverified one that fails)
 */
export function checkDesignation(criteria: PackedCriterion[]): DesignationCheck {
  const outcomes: CriterionOutcome[] = criteria.map((c) => ({ id: c.id, status: statusOf(c), entryId: c.entry?.id ?? null }));
  const unsourced = outcomes.filter((o) => o.status === "no_source" || o.status === "unverified").length;
  let result: DesignationResult = "cannot_tell";
  if (outcomes.some((o) => o.status === "not_met")) result = "not_eligible";
  else if (outcomes.length > 0 && outcomes.every((o) => o.status === "met")) result = "eligible";
  else if (outcomes.length > 0 && outcomes.every((o) => o.status === "met" || (o.status === "unverified" && criteria.find((c) => c.id === o.id)?.entry?.passes))) result = "likely_eligible";
  return { result, criteria: outcomes, unsourced };
}
