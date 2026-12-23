import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BizzAgentApi } from "../contract";

/** A fresh mock database for each test, signed in as one of the demo people. */
async function boot(persona: string) {
  vi.resetModules();
  const memory = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) },
  });
  // The mock's artificial network delay is not what these tests are about.
  vi.stubGlobal("setTimeout", (fn: () => void) => {
    fn();
    return 0;
  });
  const { mockClient } = await import("./client");
  const { getDb } = await import("./db");
  await mockClient.setPersona(persona);
  return { api: mockClient as BizzAgentApi, db: getDb };
}

const WS = "kuri-team";

async function failure(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as Error).message;
  }
  return "no error";
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("validation verdicts come from the pass marks", () => {
  let api: BizzAgentApi;
  beforeEach(async () => {
    ({ api } = await boot("kidus"));
  });

  it("starts the demo round open, locked and confirmed", async () => {
    const view = await api.getValidation(WS);
    const round = view.rounds[0];
    expect(round.verdict).toBe("not_enough_evidence");
    expect(round.locked).toBe(true);
    expect(round.thresholds.confirmedAt).not.toBeNull();
    expect(round.outcomes.map((o) => [o.id, o.yes, o.logged])).toEqual([["c1", 4, 6], ["c2", 2, 6]]);
  });

  it("refuses to change the pass marks once an interview is logged", async () => {
    const criteria = (await api.getValidation(WS)).rounds[0].thresholds.criteria;
    expect(await failure(api.setThresholds(WS, { criteria: criteria.map((c) => ({ ...c, minCount: 1 })) }))).toBe("thresholds_locked");
  });

  it("turns into a pivot when a pass mark can no longer be met, whatever the builder hoped", async () => {
    for (const who of ["Office worker, post", "Office worker, hotel", "Office worker, college"]) {
      await api.logEvidence(WS, { who, problem: true, payBirr: null, note: "" });
    }
    const view = await api.getValidation(WS);
    expect(view.rounds[0].verdict).toBe("pivot");
    expect(view.canStartRound).toBe(true);
    expect(await failure(api.logEvidence(WS, { who: "One more", problem: true, payBirr: 500, note: "" }))).toBe("round_full");
  });

  it("only starts a new round after a pivot, then needs the pass marks fixed again before any interview", async () => {
    expect(await failure(api.startRound(WS, { segment: "Restaurant owners" }))).toBe("round_not_pivot");
    for (const who of ["a", "b", "c"]) await api.logEvidence(WS, { who, problem: true, payBirr: null, note: "" });
    const started = await api.startRound(WS, { segment: "Restaurant owners in Adama" });
    const round = started.rounds[1];
    expect(round.n).toBe(2);
    expect(round.thresholds.confirmedAt).toBeNull();
    expect(round.thresholds.criteria).toHaveLength(2);
    expect(await failure(api.logEvidence(WS, { who: "d", problem: true, payBirr: 300, note: "" }))).toBe("thresholds_not_confirmed");
    expect(await failure(api.startRound(WS, { segment: "Again" }))).toBe("round_not_pivot");
    await api.confirmThresholds(WS);
    const after = await api.logEvidence(WS, { who: "d", problem: true, payBirr: 300, note: "" });
    expect(after.rounds[1].evidence).toHaveLength(1);
    // Round 1 keeps its own verdict and its own pass marks.
    expect(after.rounds[0].verdict).toBe("pivot");
  });

  it("stops after the last allowed round fails", async () => {
    for (const who of ["a", "b", "c"]) await api.logEvidence(WS, { who, problem: true, payBirr: null, note: "" });
    await api.startRound(WS, { segment: "Restaurant owners" });
    await api.confirmThresholds(WS);
    // Six "no" answers make the first pass mark impossible (0 + 4 left < 5), so the round is decided there.
    for (let i = 0; i < 6; i += 1) await api.logEvidence(WS, { who: `p${i}`, problem: false, payBirr: null, note: "" });
    const view = await api.getValidation(WS);
    expect(view.rounds[1].verdict).toBe("stop");
    expect(view.canStartRound).toBe(false);
  });

  it("rejects pass marks that make no sense", async () => {
    const { api: fresh } = await boot("selam");
    expect(await failure(fresh.setThresholds("selam-idea", { criteria: [{ id: "x", signal: "problem", minCount: 11, of: 10 }] }))).toBe("invalid_thresholds");
    expect(await failure(fresh.setThresholds("selam-idea", { criteria: [{ id: "x", signal: "pay", minCount: 3, of: 10 }] }))).toBe("invalid_thresholds");
    expect(await failure(fresh.setThresholds("selam-idea", { criteria: [] }))).toBe("invalid_thresholds");
  });

  it("lets a co-founder log interviews and shows who logged them", async () => {
    const { api: mahlet } = await boot("mahlet");
    const view = await mahlet.logEvidence(WS, { who: "Office worker, mill", problem: true, payBirr: 250, note: "Ok" });
    expect(view.canManage).toBe(true);
    expect(view.rounds[0].evidence.at(-1)?.loggedBy).toBe("Mahlet Assefa");
  });
});

describe("setup, milestones and the designation check", () => {
  it("cannot tell on designation because no criterion has a verified source, and states no numbers", async () => {
    const { api } = await boot("kidus");
    const setup = await api.getSetup(WS);
    expect(setup.designation.result).toBe("cannot_tell");
    expect(setup.designation.criteria.every((c) => c.status === "no_source" && c.citation === null)).toBe(true);
    expect(setup.designation.unsourced).toBe(setup.designation.criteria.length);
  });

  it("explains the founders' own split without recommending one, with a trace", async () => {
    const { api } = await boot("kidus");
    const { equity } = await api.getSetup(WS);
    expect(equity.split.value).toBe(100);
    expect(equity.vested[0].vestedPct.steps.at(-1)?.value).toBeGreaterThan(0);
    const odd = await api.setEquity(WS, { ...equity.plan, founders: [{ name: "Kidus Mengistu", pct: 70 }, { name: "Mahlet Assefa", pct: 20 }] });
    expect(odd.equity.split.value).toBe(90);
    expect(odd.equity.split.warnings).toContain("calc.warn.sharesNot100");
    expect(await failure(api.setEquity(WS, { ...equity.plan, founders: [] }))).toBe("invalid_equity");
  });

  it("takes the builder's word for registration and never in the future, and keeps the decision after the application", async () => {
    const { api } = await boot("kidus");
    expect(await failure(api.recordMilestone(WS, { kind: "registered", date: "2999-01-01" }))).toBe("invalid_date");
    expect(await failure(api.recordMilestone(WS, { kind: "designation_decided", date: "2026-09-01" }))).toBe("milestone_order");
    const before = await api.getJourney(WS);
    expect(before.nextActions.map((a) => a.id)).not.toContain("designation");
    await api.recordMilestone(WS, { kind: "registered", date: "2026-09-20" });
    const after = await api.getJourney(WS);
    expect(after.steps.find((s) => s.id === "setup")?.state).toBe("done");
    expect(after.nextActions.map((a) => a.id)).toContain("designation");
  });

  it("charges the pack once, as an export, and never submits anything", async () => {
    const { api } = await boot("kidus");
    const before = (await api.me()).credits;
    const pack = await api.buildDesignationPack(WS);
    expect(pack.format).toBe("pdf");
    expect(pack.hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await api.me()).credits).toBe(before - 2);
    await api.buildDesignationPack(WS);
    expect((await api.me()).credits).toBe(before - 2);
    expect((await api.getSetup(WS)).pack?.id).toBe(pack.id);
  });
});

describe("the journey", () => {
  it("keeps personal runway private to the person it belongs to", async () => {
    const { api: kidus } = await boot("kidus");
    expect((await kidus.getJourney(WS)).runway?.value).toBe(6);
    const { api: mahlet } = await boot("mahlet");
    expect((await mahlet.getJourney(WS)).runway?.value).toBe(4);
    const view = await mahlet.getValidation(WS);
    expect(JSON.stringify(view)).not.toMatch(/runway|savings/i);
    expect(JSON.stringify(await mahlet.getTeam(WS))).not.toMatch(/runway|savings/i);
  });

  it("plans the start mission with dated steps and hands people's steps to the two founders in turn", async () => {
    const { api } = await boot("kidus");
    const mission = await api.planMission(WS, { template: "start" });
    expect(mission.tasks.every((t) => typeof t.due === "string")).toBe(true);
    const mine = mission.tasks.filter((t) => t.owner === "you").map((t) => t.assignee);
    expect(new Set(mine)).toEqual(new Set(["Kidus Mengistu", "Mahlet Assefa"]));
    expect(mine[0]).not.toBe(mine[1]);
  });

  it("starts an explorer at the idea step, before any pass marks", async () => {
    const { api } = await boot("selam");
    const journey = await api.getJourney("selam-idea");
    expect(journey.steps[0].state).toBe("now");
  });
});

describe("choose your AI", () => {
  it("keeps only the last four characters of a key and never stores or returns the key", async () => {
    const { api, db } = await boot("kidus");
    const key = "sk-demo-AAAABBBBCCCCDDDD-9f3k";
    const settings = await api.saveCredential(WS, { provider: "anthropic", apiKey: key });
    expect(settings.mode).toBe("own_key");
    expect(settings.credential?.last4).toBe("9f3k");
    expect(JSON.stringify(settings)).not.toContain("AAAABBBB");
    expect(JSON.stringify(db())).not.toContain("AAAABBBB");
    expect(JSON.stringify(await api.getAiSettings(WS))).not.toContain("AAAABBBB");
  });

  it("refuses a malformed key and an endpoint that points at a private address", async () => {
    const { api } = await boot("kidus");
    expect(await failure(api.saveCredential(WS, { provider: "openai", apiKey: "short" }))).toBe("key_rejected");
    expect(await failure(api.saveCredential(WS, { provider: "openai", apiKey: "has a space in the middle 123456" }))).toBe("key_rejected");
    const longKey = "sk-demo-0123456789abcdefghij";
    for (const baseUrl of ["http://models.example.com/v1", "https://169.254.169.254/latest", "https://[::ffff:127.0.0.1]/v1", "https://localhost:11434/v1", "https://user:pw@models.example.com/v1", ""]) {
      expect(await failure(api.saveCredential(WS, { provider: "compatible", apiKey: longKey, baseUrl })), baseUrl).toBe("endpoint_refused");
    }
    const ok = await api.saveCredential(WS, { provider: "compatible", apiKey: longKey, baseUrl: "https://models.example.com/v1" });
    expect(ok.credential?.baseUrl).toBe("https://models.example.com/v1");
  });

  it("adds no credit charge for using your own key or your own computer", async () => {
    const { api } = await boot("kidus");
    const before = (await api.me()).credits;
    await api.saveCredential(WS, { provider: "gemini", apiKey: "gm-demo-0123456789abcdefgh" });
    const code = await api.createPairingCode();
    const device = await api.simulatePairing(code.code);
    await api.setAiMode(WS, "device", device.id);
    await api.setAiMode(WS, "own_agent");
    await api.runModelCheck(WS);
    expect((await api.me()).credits).toBe(before);
  });

  it("lets only owners and co-founders change the AI", async () => {
    const { api } = await boot("tigist");
    expect((await api.getAiSettings("bridge")).canManage).toBe(false);
    expect(await failure(api.setAiMode("bridge", "own_agent"))).toBe("forbidden_action");
    expect(await failure(api.saveCredential("bridge", { provider: "openai", apiKey: "sk-demo-0123456789abcdefghij" }))).toBe("forbidden_action");
    const { api: mahlet } = await boot("mahlet");
    expect((await mahlet.getAiSettings(WS)).canManage).toBe(true);
  });

  it("needs a key or a paired computer before switching to them, and returns to BizzAgent AI when the key goes", async () => {
    const { api } = await boot("kidus");
    expect(await failure(api.setAiMode(WS, "own_key"))).toBe("credential_required");
    expect(await failure(api.setAiMode(WS, "device"))).toBe("device_required");
    expect(await failure(api.simulatePairing("000000"))).toBe("code_invalid");
    await api.saveCredential(WS, { provider: "openai", apiKey: "sk-demo-0123456789abcdefghij" });
    expect((await api.removeCredential(WS)).mode).toBe("managed");
  });

  it("never falls back to a paid model when the computer is revoked", async () => {
    const { api } = await boot("kidus");
    const device = await api.simulatePairing((await api.createPairingCode()).code);
    const set = await api.setAiMode(WS, "device", device.id);
    expect(set.modelCheck?.recommended).toBe(false);
    expect(set.modelCheck?.lang.am).toBe("fail");
    await api.revokeDevice(device.id);
    const after = await api.getAiSettings(WS);
    expect(after.mode).toBe("device");
    expect(after.deviceId).toBeNull();
    expect(await api.listDevices()).toEqual([]);
  });

  it("uses a pairing code once", async () => {
    const { api } = await boot("kidus");
    const { code } = await api.createPairingCode();
    await api.simulatePairing(code);
    expect(await failure(api.simulatePairing(code))).toBe("code_invalid");
  });
});
