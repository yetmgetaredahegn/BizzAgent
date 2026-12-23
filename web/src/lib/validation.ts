/*
 * Validation verdicts (prototype copy of the pure rules that live in
 * backend/src/bizzagent/rules/validation.py). The builder sets go/pivot
 * thresholds BEFORE logging interviews; the verdict then comes from this
 * function and never from a model (docs/product/slice-builder.md, B5).
 */

export type Signal = "problem" | "pay";

export interface Criterion {
  id: string;
  signal: Signal;
  /** At least this many of the first `of` interviews must show the signal. */
  minCount: number;
  of: number;
  /** For `pay`: the least monthly amount, in birr, that counts as willing to pay. */
  minBirr?: number;
}

export interface Evidence {
  /** Whether this person described the problem as one they have regularly. */
  problem: boolean;
  /** What they said they would pay each month, in birr; null if they would not pay. */
  payBirr: number | null;
}

export type CriterionStatus = "met" | "failed" | "open";

export interface CriterionResult {
  id: string;
  status: CriterionStatus;
  /** Interviews showing the signal, among those counted. */
  yes: number;
  /** Interviews counted: the first `of` of the round. */
  logged: number;
  needed: number;
  of: number;
}

export type Verdict = "go" | "pivot" | "stop" | "not_enough_evidence";

export interface VerdictResult {
  verdict: Verdict;
  criteria: CriterionResult[];
}

export const MAX_INTERVIEWS = 50;
export const MAX_ROUNDS = 3;

export type CriteriaError = "none" | "count" | "of" | "birr" | "duplicate";

/** Why a set of criteria cannot be confirmed, or "ok". */
export function validateCriteria(criteria: Criterion[], maxRounds: number): CriteriaError | "rounds" | "ok" {
  if (criteria.length === 0) return "none";
  if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > MAX_ROUNDS) return "rounds";
  const seen = new Set<string>();
  for (const c of criteria) {
    if (seen.has(c.id)) return "duplicate";
    seen.add(c.id);
    if (!Number.isInteger(c.of) || c.of < 1 || c.of > MAX_INTERVIEWS) return "of";
    if (!Number.isInteger(c.minCount) || c.minCount < 1 || c.minCount > c.of) return "count";
    if (c.signal === "pay" && (!Number.isFinite(c.minBirr) || (c.minBirr ?? 0) < 1)) return "birr";
  }
  return "ok";
}

function shows(criterion: Criterion, item: Evidence): boolean {
  if (criterion.signal === "problem") return item.problem;
  return item.payBirr !== null && item.payBirr >= (criterion.minBirr ?? 0);
}

/**
 * The status of one criterion. Only the first `of` interviews count, so a
 * long streak of late "yes" answers cannot rescue a failing round. A criterion
 * has `failed` as soon as it cannot be met even if every remaining interview
 * shows the signal.
 */
export function judgeCriterion(criterion: Criterion, evidence: Evidence[]): CriterionResult {
  const counted = evidence.slice(0, criterion.of);
  const yes = counted.filter((item) => shows(criterion, item)).length;
  const remaining = criterion.of - counted.length;
  let status: CriterionStatus = "open";
  if (yes >= criterion.minCount) status = "met";
  else if (yes + remaining < criterion.minCount) status = "failed";
  return { id: criterion.id, status, yes, logged: counted.length, needed: criterion.minCount, of: criterion.of };
}

/**
 * The verdict for one round of interviews:
 * - every criterion met → go
 * - any criterion failed → pivot, or stop when this was the last round allowed
 * - otherwise → not enough evidence yet
 */
export function verdict(criteria: Criterion[], evidence: Evidence[], round: number, maxRounds: number): VerdictResult {
  const results = criteria.map((c) => judgeCriterion(c, evidence));
  if (results.length > 0 && results.every((r) => r.status === "met")) return { verdict: "go", criteria: results };
  if (results.some((r) => r.status === "failed")) return { verdict: round >= maxRounds ? "stop" : "pivot", criteria: results };
  return { verdict: "not_enough_evidence", criteria: results };
}
