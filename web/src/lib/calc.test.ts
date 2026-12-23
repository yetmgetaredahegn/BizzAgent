import { describe, expect, it } from "vitest";

import { breakEven, budgetLeft, cashFlow, equitySplit, grossMargin, loan, markup, marketSize, netWorth, profitMargin, runway, savingsMonths, sumCosts, vestedPercent, weightedScore } from "./calc";

describe("calculators", () => {
  it("gross margin: (150 − 102) ÷ 150 = 32.0%", () => {
    const r = grossMargin(150, 102);
    expect(r.value).toBe(32);
    expect(r.steps.map((s) => s.value)).toEqual([150, 102, 48, 150, 32]);
    expect(r.warnings).toEqual([]);
  });

  it("warns when cost is above price and never exceeds 100%", () => {
    expect(grossMargin(100, 120).warnings).toContain("calc.warn.costAbovePrice");
    expect(grossMargin(100, 0).value).toBe(100);
  });

  it("markup: (150 − 102) ÷ 102 = 47.1%", () => {
    expect(markup(150, 102).value).toBe(47.1);
  });

  it("break-even rounds up to whole units", () => {
    // 10,000 fixed ÷ (150 − 102 = 48) = 208.33 → 209 units
    expect(breakEven(10_000, 150, 102).value).toBe(209);
  });

  it("flat loan: 100,000 at 12% flat for 12 months pays 9,333.33 a month", () => {
    const r = loan(100_000, 12, 12, "flat");
    expect(r.monthlyPayment).toBeCloseTo(9333.33, 2);
    expect(r.totalInterest).toBeCloseTo(12_000, 0);
  });

  it("declining loan: 100,000 at 12% a year for 12 months pays 8,884.88 a month", () => {
    const r = loan(100_000, 12, 12, "declining");
    expect(r.monthlyPayment).toBeCloseTo(8884.88, 2);
    // Declining balance at 12% nominal has an effective annual rate of 12.68%.
    expect(r.effectiveAnnualRate).toBeCloseTo(12.7, 1);
  });

  it("the same stated rate costs more as a flat loan than as declining balance", () => {
    const flat = loan(100_000, 12, 12, "flat");
    const declining = loan(100_000, 12, 12, "declining");
    expect(flat.effectiveAnnualRate).toBeGreaterThan(declining.effectiveAnnualRate);
    expect(flat.totalInterest).toBeGreaterThan(declining.totalInterest);
  });

  it("the effective rate makes the payment stream worth the principal", () => {
    const r = loan(250_000, 18, 24, "flat");
    const i = (1 + r.effectiveAnnualRate / 100) ** (1 / 12) - 1;
    const pv = (r.monthlyPayment * (1 - (1 + i) ** -24)) / i;
    expect(pv).toBeCloseTo(250_000, -2);
  });

  it("cash flow tracks the balance and warns when it goes negative", () => {
    const ok = cashFlow(1000, [
      { inflow: 500, outflow: 300 },
      { inflow: 400, outflow: 350 },
    ]);
    expect(ok.balances).toEqual([1200, 1250]);
    expect(ok.warnings).toEqual([]);
    expect(cashFlow(100, [{ inflow: 0, outflow: 500 }]).warnings).toContain("calc.warn.cashNegative");
  });

  it("market size: 40,000 buyers × 5% × Br 900 = Br 1,800,000", () => {
    const r = marketSize(40_000, 5, 900);
    expect(r.steps.map((step) => step.value)).toEqual([40_000, 5, 2_000, 900, 1_800_000]);
    expect(r.value).toBe(1_800_000);
    expect(() => marketSize(100, 120, 10)).toThrow();
  });

  it("weighted score: (30×4 + 20×3 + 50×5) ÷ (100×5) = 86.0%", () => {
    const r = weightedScore([
      { label: "a", weight: 30, score: 4 },
      { label: "b", weight: 20, score: 3 },
      { label: "c", weight: 50, score: 5 },
    ]);
    expect(r.value).toBe(86);
    expect(() => weightedScore([{ label: "a", weight: 1, score: 6 }])).toThrow();
  });

  it("sums cost lines and rejects negatives", () => {
    expect(sumCosts([{ label: "a", amount: 1000 }, { label: "b", amount: 250 }]).value).toBe(1250);
    expect(() => sumCosts([{ label: "a", amount: -1 }])).toThrow();
  });

  it("profit margin: (500,000 − 380,000) ÷ 500,000 = 24.0%", () => {
    const r = profitMargin(500_000, 380_000);
    expect(r.steps.map((step) => step.value)).toEqual([500_000, 380_000, 120_000, 500_000, 24]);
    expect(profitMargin(100, 150).warnings).toContain("calc.warn.costAbovePrice");
    expect(() => profitMargin(0, 10)).toThrow();
  });

  it("budget left can go negative and warns", () => {
    expect(budgetLeft(10_000, [{ label: "a", amount: 6_000 }, { label: "b", amount: 3_000 }]).value).toBe(1_000);
    const over = budgetLeft(5_000, [{ label: "a", amount: 6_000 }]);
    expect(over.value).toBe(-1_000);
    expect(over.warnings).toContain("calc.warn.overBudget");
  });

  it("savings: (60,000 − 15,000) ÷ 4,000 = 11.25, rounded up to 12 months", () => {
    expect(savingsMonths(60_000, 15_000, 4_000).value).toBe(12);
    expect(savingsMonths(10_000, 12_000, 1_000).value).toBe(0);
    expect(() => savingsMonths(1, 0, 0)).toThrow();
  });

  it("net worth is assets minus liabilities", () => {
    expect(netWorth([{ label: "a", amount: 90_000 }, { label: "b", amount: 10_000 }], [{ label: "c", amount: 30_000 }]).value).toBe(70_000);
  });
});

describe("builder calculators", () => {
  it("runway: 90,000 saved at 12,000 a month lasts 7 whole months", () => {
    const r = runway(90_000, 12_000);
    expect(r.value).toBe(7);
    expect(r.unit).toBe("months");
    expect(r.steps.map((s) => s.value)).toEqual([90_000, 12_000, 7]);
    expect(r.warnings).toEqual([]);
  });

  it("runway warns under three months and rejects impossible inputs", () => {
    expect(runway(20_000, 12_000).warnings).toContain("calc.warn.runwayShort");
    expect(runway(0, 5_000).value).toBe(0);
    expect(() => runway(1_000, 0)).toThrow();
    expect(() => runway(-1, 1_000)).toThrow();
  });

  it("equity split: 50 + 50 = 100 with no warning; 60 + 50 warns", () => {
    const even = equitySplit([{ name: "Kidus", pct: 50 }, { name: "Mahlet", pct: 50 }]);
    expect(even.value).toBe(100);
    expect(even.warnings).toEqual([]);
    expect(even.steps.map((s) => s.op)).toEqual([undefined, "+", "="]);
    expect(equitySplit([{ name: "A", pct: 60 }, { name: "B", pct: 50 }]).warnings).toContain("calc.warn.sharesNot100");
  });

  it("equity split avoids floating-point drift", () => {
    expect(equitySplit([{ name: "A", pct: 33.3 }, { name: "B", pct: 33.3 }, { name: "C", pct: 33.4 }]).value).toBe(100);
    expect(() => equitySplit([])).toThrow();
    expect(() => equitySplit([{ name: "A", pct: 120 }])).toThrow();
  });

  it("vesting: nothing before the cliff, then a steady share", () => {
    expect(vestedPercent(48, 12, 6).value).toBe(0);
    expect(vestedPercent(48, 12, 6).warnings).toContain("calc.warn.beforeCliff");
    expect(vestedPercent(48, 12, 12).value).toBe(25);
    expect(vestedPercent(48, 12, 24).value).toBe(50);
    expect(vestedPercent(48, 12, 60).value).toBe(100);
  });

  it("vesting rejects a cliff outside the period", () => {
    expect(() => vestedPercent(48, 60, 12)).toThrow();
    expect(() => vestedPercent(0, 0, 12)).toThrow();
  });
});

