import { describe, expect, it } from "vitest";

import { judgeCriterion, validateCriteria, verdict, type Criterion, type Evidence } from "./validation";

const pay: Criterion = { id: "pay", signal: "pay", minCount: 5, of: 10, minBirr: 500 };
const problem: Criterion = { id: "problem", signal: "problem", minCount: 6, of: 10 };

const yes = (payBirr: number | null = 600): Evidence => ({ problem: true, payBirr });
const no: Evidence = { problem: false, payBirr: null };
const many = (n: number, item: Evidence): Evidence[] => Array.from({ length: n }, () => item);

describe("validation verdict", () => {
  it("is not enough evidence while the thresholds can still be met", () => {
    const result = verdict([pay, problem], [...many(2, yes()), ...many(1, no)], 1, 2);
    expect(result.verdict).toBe("not_enough_evidence");
    expect(result.criteria.map((c) => c.status)).toEqual(["open", "open"]);
  });

  it("is go when every criterion is met, even before all interviews are logged", () => {
    const result = verdict([pay, problem], many(6, yes()), 1, 2);
    expect(result.verdict).toBe("go");
    expect(result.criteria.map((c) => c.status)).toEqual(["met", "met"]);
  });

  it("counts a criterion exactly at its threshold as met", () => {
    expect(judgeCriterion(pay, many(5, yes(500))).status).toBe("met");
    expect(judgeCriterion(pay, many(4, yes(500))).status).toBe("open");
  });

  it("does not count a payment below the minimum amount", () => {
    const result = judgeCriterion(pay, [...many(4, yes(499)), ...many(6, no)]);
    expect(result.yes).toBe(0);
    expect(result.status).toBe("failed");
  });

  it("fails early once the threshold can no longer be reached", () => {
    // 6 logged, 0 yes: 4 left, 5 needed.
    expect(judgeCriterion(pay, many(6, no)).status).toBe("failed");
    // 5 logged, 0 yes: 5 left, 5 needed. Still possible.
    expect(judgeCriterion(pay, many(5, no)).status).toBe("open");
  });

  it("is pivot after a failed first round and stop after the last allowed round", () => {
    const failing = many(10, no);
    expect(verdict([pay], failing, 1, 2).verdict).toBe("pivot");
    expect(verdict([pay], failing, 2, 2).verdict).toBe("stop");
    expect(verdict([pay], failing, 1, 1).verdict).toBe("stop");
  });

  it("a failed criterion decides the verdict even if another is met", () => {
    const evidence = [...many(6, { problem: true, payBirr: null })];
    const result = verdict([pay, problem], evidence, 1, 2);
    expect(result.criteria.map((c) => c.status)).toEqual(["failed", "met"]);
    expect(result.verdict).toBe("pivot");
  });

  it("ignores interviews beyond the planned number", () => {
    // 10 interviews with no signal, then 6 enthusiastic ones: they do not count.
    const result = judgeCriterion(pay, [...many(10, no), ...many(6, yes())]);
    expect(result.logged).toBe(10);
    expect(result.yes).toBe(0);
    expect(result.status).toBe("failed");
  });

  it("has no verdict without criteria", () => {
    expect(verdict([], many(3, yes()), 1, 2).verdict).toBe("not_enough_evidence");
  });

  it("is deterministic and does not change its inputs", () => {
    const evidence = [...many(3, yes()), ...many(2, no)];
    const snapshot = structuredClone(evidence);
    const first = verdict([pay, problem], evidence, 1, 2);
    expect(verdict([pay, problem], evidence, 1, 2)).toEqual(first);
    expect(evidence).toEqual(snapshot);
  });
});

describe("validateCriteria", () => {
  it("accepts sensible thresholds", () => {
    expect(validateCriteria([pay, problem], 2)).toBe("ok");
  });

  it("rejects an empty set, a duplicate id, an impossible count and a missing amount", () => {
    expect(validateCriteria([], 2)).toBe("none");
    expect(validateCriteria([pay, { ...pay }], 2)).toBe("duplicate");
    expect(validateCriteria([{ ...problem, minCount: 11 }], 2)).toBe("count");
    expect(validateCriteria([{ ...problem, minCount: 0 }], 2)).toBe("count");
    expect(validateCriteria([{ ...problem, of: 0 }], 2)).toBe("of");
    expect(validateCriteria([{ ...problem, of: 51 }], 2)).toBe("of");
    expect(validateCriteria([{ ...pay, minBirr: 0 }], 2)).toBe("birr");
    expect(validateCriteria([{ ...pay, minBirr: undefined }], 2)).toBe("birr");
  });

  it("limits the number of rounds", () => {
    expect(validateCriteria([pay], 0)).toBe("rounds");
    expect(validateCriteria([pay], 4)).toBe("rounds");
    expect(validateCriteria([pay], 1.5)).toBe("rounds");
  });
});
