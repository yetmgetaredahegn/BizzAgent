import { describe, expect, it } from "vitest";

import { AI_MODES, canManageAi, checkKeyShape, lastFour, MODE_FACTS } from "./ai-mode";

describe("AI modes", () => {
  it("lets only owners and co-founders manage the AI", () => {
    expect(canManageAi("owner")).toBe(true);
    expect(canManageAi("co_founder")).toBe(true);
    for (const role of ["manager", "finance", "member", "helper", "advisor", "viewer"]) expect(canManageAi(role)).toBe(false);
  });

  it("shows only the last four characters of a key", () => {
    expect(lastFour("  sk-test-0123456789abcdef  ")).toBe("cdef");
    expect(lastFour("ab")).toBe("ab");
  });

  it("catches obvious paste mistakes in a key", () => {
    expect(checkKeyShape("short")).toBe("too_short");
    expect(checkKeyShape("sk-test with a space inside 12345")).toBe("whitespace");
    expect(checkKeyShape("sk-test-0123456789abcdef")).toBe("ok");
  });

  it("is honest that a computer's model stops when the computer is off", () => {
    expect(MODE_FACTS.device.runsWhenDeviceOff).toBe(false);
    expect(MODE_FACTS.managed.runsWhenDeviceOff).toBe(true);
    expect(MODE_FACTS.own_key.runsWhenDeviceOff).toBe(true);
  });

  it("charges no token credits when the person brings the model", () => {
    expect(MODE_FACTS.managed.tokenCredits).toBe(true);
    for (const mode of AI_MODES.filter((m) => m !== "managed")) expect(MODE_FACTS[mode].tokenCredits).toBe(false);
  });
});
