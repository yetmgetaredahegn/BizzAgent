import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { breakEven, equitySplit, grossMargin, runway, vestedPercent, type CalcResult } from "./calc";
import { checkDesignation, type PackedCriterion } from "./designation";
import { validateCriteria, verdict, type Criterion, type Evidence } from "./validation";

/* The web rules reproduce the cases shared with the backend (contracts/golden). */
const golden = (name: string) => JSON.parse(readFileSync(join(process.cwd(), "..", "contracts", "golden", name), "utf8"));

const FUNCTIONS: Record<string, (...args: never[]) => CalcResult> = {
  grossMargin,
  breakEven,
  runway,
  vestedPercent,
  equitySplit: (shares: number[]) => equitySplit(shares.map((pct, i) => ({ name: `f${i}`, pct }))),
};

describe("golden cases", () => {
  const calc = golden("calc.json") as { cases: { fn: string; args: never[]; expected: CalcResult }[]; errors: { fn: string; args: never[] }[] };
  it.each(calc.cases)("calc $fn $args", ({ fn, args, expected }) => {
    // JSON drops undefined fields, as the API does.
    expect(JSON.parse(JSON.stringify(FUNCTIONS[fn](...args)))).toEqual(expected);
  });
  it.each(calc.errors)("calc refuses $fn $args", ({ fn, args }) => {
    expect(() => FUNCTIONS[fn](...args)).toThrow();
  });

  const validation = golden("validation.json") as {
    verdicts: { name: string; criteria: Criterion[]; evidence: Evidence[]; round: number; maxRounds: number; expected: unknown }[];
    criteria: { criteria: Criterion[]; maxRounds: number; expected: string }[];
  };
  it.each(validation.verdicts)("verdict: $name", (c) => {
    expect(verdict(c.criteria, c.evidence, c.round, c.maxRounds)).toEqual(c.expected);
  });
  it.each(validation.criteria)("criteria: $expected", (c) => {
    expect(validateCriteria(c.criteria, c.maxRounds)).toBe(c.expected);
  });

  const designation = golden("designation.json") as { name: string; criteria: PackedCriterion[]; expected: { result: string; unsourced: number; statuses: string[] } }[];
  it.each(designation)("designation: $name", (c) => {
    const check = checkDesignation(c.criteria);
    expect({ result: check.result, unsourced: check.unsourced, statuses: check.criteria.map((o) => o.status) }).toEqual(c.expected);
  });
});
