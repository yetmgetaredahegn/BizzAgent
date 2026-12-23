import { afterEach, describe, expect, it, vi } from "vitest";

import { httpClient, live, liveVersion } from "./http";

const reply = (status: number, body?: unknown) => vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe("httpClient", () => {
  it("never answers an unbuilt area with demo data", async () => {
    vi.stubGlobal("fetch", reply(200, {}));
    await expect(httpClient.getMoney("w1")).rejects.toThrow("not_available");
    await expect(httpClient.listOpportunities("w1")).rejects.toThrow("not_available");
  });

  it("throws the backend's error code", async () => {
    vi.stubGlobal("fetch", reply(409, { error: { code: "round_full", message: "round_full" } }));
    await expect(httpClient.logEvidence("w1", { who: "A", problem: true, payBirr: null, note: "" })).rejects.toThrow("round_full");
  });

  it("survives an error page that is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<h1>Bad gateway</h1>", { status: 502 })));
    await expect(httpClient.me()).rejects.toThrow("server_error");
  });

  it("reloads the screen after a write that worked, and only then", async () => {
    const before = liveVersion();
    vi.stubGlobal("fetch", reply(422, { error: { code: "invalid_date" } }));
    await expect(live.setIdea("w1", "x")).rejects.toThrow();
    expect(liveVersion()).toBe(before);
    vi.stubGlobal("fetch", reply(200, {}));
    await live.setIdea("w1", "x");
    expect(liveVersion()).toBe(before + 1);
  });

  it("escapes ids in paths", async () => {
    const fetch = reply(200, {});
    vi.stubGlobal("fetch", fetch);
    await httpClient.getSetup("../me");
    expect(fetch).toHaveBeenCalledWith("/v1/workspaces/..%2Fme/setup", expect.anything());
  });
});
