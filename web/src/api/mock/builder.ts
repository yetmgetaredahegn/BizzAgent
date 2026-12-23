/*
 * Builder slice state for the prototype: validation rounds, equity, milestones
 * and the designation check. The verdict, the designation result and every
 * number come from the pure libraries in `lib/` (the prototype copies of the
 * backend `rules` and `calc`); nothing here decides anything itself
 * (docs/product/slice-builder.md).
 */

import { equitySplit, vestedPercent } from "@/lib/calc";
import { checkDesignation, type PackedCriterion } from "@/lib/designation";
import { MAX_ROUNDS, validateCriteria, verdict as judge, type Criterion } from "@/lib/validation";

import type {
  CalcResultDto,
  CriterionOutcome,
  DesignationView,
  EquityPlan,
  EquityView,
  EvidenceItem,
  Milestone,
  ThresholdCriterion,
  ValidationRound,
  ValidationView,
  Verdict,
} from "../contract";
import { daysFromToday } from "./clock";
import type { WsFlags } from "./journey";

export interface RoundState {
  n: number;
  segment: string;
  criteria: ThresholdCriterion[];
  confirmedAt: string | null;
  evidence: EvidenceItem[];
}

export interface BuilderState {
  /** The idea in the builder's own words. */
  idea: string;
  maxRounds: number;
  rounds: RoundState[];
  equity: EquityPlan;
  milestones: Milestone[];
  /** Id of the designation pack document, once built. */
  packId: string | null;
}

export const DEFAULT_MAX_ROUNDS = 2;

export function newBuilderState(idea = ""): BuilderState {
  return {
    idea,
    maxRounds: DEFAULT_MAX_ROUNDS,
    rounds: [{ n: 1, segment: "", criteria: [], confirmedAt: null, evidence: [] }],
    equity: { founders: [], vestMonths: 48, cliffMonths: 12, startedAt: daysFromToday(0) },
    milestones: [],
    packId: null,
  };
}

const ev = (id: string, daysAgo: number, who: string, problem: boolean, payBirr: number | null, note: string, loggedBy: string): EvidenceItem => ({
  id,
  at: `${daysFromToday(-daysAgo)}T10:30:00`,
  who,
  problem,
  payBirr,
  note,
  loggedBy,
});

/**
 * Kidus and Mahlet's side project, Kuri (all fictional). Six interviews are
 * logged and the round is still open: three more people who would not pay turn
 * it into a pivot, which shows a verdict that does not flatter.
 */
export const BUILDER_SEED: Record<string, BuilderState> = {
  "kuri-team": {
    idea: "Lunch from Adama restaurants to office workers in 30 minutes, ordered by voice or text, paid by mobile money.",
    maxRounds: 2,
    rounds: [
      {
        n: 1,
        segment: "Office workers in central Adama",
        criteria: [
          { id: "c1", signal: "problem", minCount: 5, of: 10 },
          { id: "c2", signal: "pay", minCount: 4, of: 10, minBirr: 200 },
        ],
        confirmedAt: `${daysFromToday(-12)}T09:00:00`,
        evidence: [
          ev("e1", 10, "Office worker, bank", true, 250, "Would order twice a week if it arrives in 30 minutes.", "Mahlet Assefa"),
          ev("e2", 9, "Office worker, school", true, null, "Price matters more than speed; would pay per order only.", "Mahlet Assefa"),
          ev("e3", 8, "Office worker, telecom", true, 300, "Skips lunch on busy days.", "Kidus Mengistu"),
          ev("e4", 6, "Office worker, clinic", false, null, "Eats at home.", "Mahlet Assefa"),
          ev("e5", 5, "Office worker, NGO", true, 150, "Already orders on Telegram from one cafe.", "Kidus Mengistu"),
          ev("e6", 4, "Office worker, shop", false, null, "Not interested.", "Mahlet Assefa"),
        ],
      },
    ],
    equity: {
      founders: [
        { name: "Kidus Mengistu", pct: 60 },
        { name: "Mahlet Assefa", pct: 40 },
      ],
      vestMonths: 48,
      cliffMonths: 12,
      startedAt: daysFromToday(-420),
    },
    milestones: [],
    packId: null,
  },
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const asCriterion = (c: ThresholdCriterion): Criterion => ({ id: c.id, signal: c.signal, minCount: c.minCount, of: c.of, minBirr: c.minBirr });

/** The rounds as the UI sees them, each with the verdict the rules give. */
export function validationViewOf(state: BuilderState, role: { manage: boolean; log: boolean }): ValidationView {
  const rounds: ValidationRound[] = state.rounds.map((round) => {
    const result = judge(round.criteria.map(asCriterion), round.evidence, round.n, state.maxRounds);
    const outcomes: CriterionOutcome[] = result.criteria.map((r) => {
      const source = round.criteria.find((c) => c.id === r.id)!;
      return { ...r, signal: source.signal, minBirr: source.minBirr };
    });
    return {
      n: round.n,
      segment: round.segment,
      thresholds: { criteria: round.criteria, confirmedAt: round.confirmedAt },
      evidence: round.evidence,
      outcomes,
      // A round with no confirmed pass marks has no verdict yet.
      verdict: round.confirmedAt ? result.verdict : "not_enough_evidence",
      locked: round.evidence.length > 0,
    };
  });
  const last = rounds[rounds.length - 1];
  return {
    idea: state.idea,
    maxRounds: state.maxRounds,
    rounds,
    canManage: role.manage,
    canLog: role.log,
    canStartRound: last.verdict === "pivot" && rounds.length < state.maxRounds,
  };
}

export function latestVerdict(state: BuilderState): { verdict: Verdict; round: number; logged: number; confirmed: boolean } {
  const round = state.rounds[state.rounds.length - 1];
  const result = judge(round.criteria.map(asCriterion), round.evidence, round.n, state.maxRounds);
  return { verdict: round.confirmedAt ? result.verdict : "not_enough_evidence", round: round.n, logged: round.evidence.length, confirmed: !!round.confirmedAt };
}

/** Why a set of pass marks is refused, or null. The same rules the backend applies. */
export function thresholdsError(criteria: ThresholdCriterion[], maxRounds: number): "invalid_thresholds" | null {
  if (criteria.some((c) => !Number.isFinite(c.minCount) || !Number.isFinite(c.of))) return "invalid_thresholds";
  return validateCriteria(criteria.map(asCriterion), maxRounds) === "ok" ? null : "invalid_thresholds";
}

export { MAX_ROUNDS };

// ---------------------------------------------------------------------------
// Equity
// ---------------------------------------------------------------------------

const dto = (r: ReturnType<typeof equitySplit>): CalcResultDto => ({ value: r.value, unit: r.unit, steps: r.steps.map((s) => ({ ...s })), warnings: r.warnings });

/** Whole months between two ISO dates (a part month is not counted). */
export function monthsBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = toIso.slice(0, 10).split("-").map(Number);
  const months = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
  return Math.max(months, 0);
}

export function equityViewOf(plan: EquityPlan): EquityView {
  const elapsed = monthsBetween(plan.startedAt, daysFromToday(0));
  const split = plan.founders.length > 0 ? dto(equitySplit(plan.founders)) : { value: 0, unit: "percent" as const, steps: [], warnings: ["calc.warn.sharesNot100"] };
  const vested = plan.founders.map((f) => ({ name: f.name, pct: f.pct, vestedPct: dto(vestedPercent(plan.vestMonths, plan.cliffMonths, elapsed)) }));
  return { plan, split, vested };
}

/** Why an equity plan is refused, or null. */
export function equityError(plan: EquityPlan): "invalid_equity" | null {
  if (plan.founders.length === 0 || plan.founders.length > 6) return "invalid_equity";
  if (plan.founders.some((f) => !f.name.trim() || !Number.isFinite(f.pct) || f.pct < 0 || f.pct > 100)) return "invalid_equity";
  if (!Number.isInteger(plan.vestMonths) || plan.vestMonths < 1 || plan.vestMonths > 120) return "invalid_equity";
  if (!Number.isInteger(plan.cliffMonths) || plan.cliffMonths < 0 || plan.cliffMonths > plan.vestMonths) return "invalid_equity";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(plan.startedAt)) return "invalid_equity";
  return null;
}

// ---------------------------------------------------------------------------
// Startup designation
// ---------------------------------------------------------------------------

/**
 * The criteria topics of the designation check. The country pack has no
 * verified entry for any of them yet, so every one stays "no source" and the
 * result is "cannot tell". No threshold or number is stated here.
 */
export const DESIGNATION_TOPICS = ["age", "innovation", "ownership", "size", "revenue"] as const;

export function designationViewOf(): DesignationView {
  const packed: PackedCriterion[] = DESIGNATION_TOPICS.map((id) => ({ id, entry: null }));
  const check = checkDesignation(packed);
  return {
    result: check.result,
    criteria: check.criteria.map((c) => ({ id: c.id, status: c.status, citation: null })),
    unsourced: check.unsourced,
  };
}

// ---------------------------------------------------------------------------
// Journey flags
// ---------------------------------------------------------------------------

/** What the journey planner needs from the builder state. */
export function builderFlagsOf(state: BuilderState | undefined): Partial<WsFlags> {
  if (!state) return {};
  const { verdict, confirmed, logged } = latestVerdict(state);
  const registered = state.milestones.some((m) => m.kind === "registered");
  let validation: WsFlags["validation"] = "open";
  if (!confirmed && logged === 0) validation = "unset";
  else if (verdict === "go" || verdict === "pivot" || verdict === "stop") validation = verdict;
  return {
    validation,
    registered,
    designationChecked: state.packId !== null,
    // Logged interviews that reached a verdict count as done interviewing.
    interviewsDone: verdict !== "not_enough_evidence",
    legalFormChosen: registered,
  };
}
