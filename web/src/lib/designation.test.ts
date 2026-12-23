import { describe, expect, it } from "vitest";

import { checkDesignation, type PackedCriterion } from "./designation";

// Test-only criteria. They are NOT real designation rules: they exercise the logic.
const verified = (id: string, passes: boolean): PackedCriterion => ({ id, entry: { id: `test.${id}`, verified: true, passes } });
const draft = (id: string, passes: boolean): PackedCriterion => ({ id, entry: { id: `test.${id}`, verified: false, passes } });
const none = (id: string): PackedCriterion => ({ id, entry: null });

describe("designation check", () => {
  it("cannot tell when no criterion has a source (today's Ethiopia pack)", () => {
    const check = checkDesignation([none("a"), none("b"), none("c")]);
    expect(check.result).toBe("cannot_tell");
    expect(check.criteria.every((c) => c.status === "no_source")).toBe(true);
    expect(check.unsourced).toBe(3);
  });

  it("is eligible only when every criterion is met from a verified entry", () => {
    expect(checkDesignation([verified("a", true), verified("b", true)]).result).toBe("eligible");
  });

  it("never says eligible while any criterion is unverified or unsourced", () => {
    expect(checkDesignation([verified("a", true), draft("b", true)]).result).toBe("likely_eligible");
    expect(checkDesignation([verified("a", true), none("b")]).result).toBe("cannot_tell");
    expect(checkDesignation([draft("a", true), draft("b", true)]).result).not.toBe("eligible");
  });

  it("is likely eligible only if every unverified criterion passes", () => {
    expect(checkDesignation([verified("a", true), draft("b", true)]).result).toBe("likely_eligible");
    expect(checkDesignation([verified("a", true), draft("b", false)]).result).toBe("cannot_tell");
  });

  it("is not eligible as soon as a verified criterion is not met", () => {
    expect(checkDesignation([verified("a", false), none("b")]).result).toBe("not_eligible");
    expect(checkDesignation([verified("a", false), verified("b", true)]).result).toBe("not_eligible");
  });

  it("does not treat an unverified failure as a verdict", () => {
    expect(checkDesignation([draft("a", false)]).result).toBe("cannot_tell");
  });

  it("has no result without criteria", () => {
    expect(checkDesignation([]).result).toBe("cannot_tell");
  });

  it("reports the entry behind each outcome", () => {
    const check = checkDesignation([verified("a", true), none("b")]);
    expect(check.criteria).toEqual([
      { id: "a", status: "met", entryId: "test.a" },
      { id: "b", status: "no_source", entryId: null },
    ]);
  });
});
