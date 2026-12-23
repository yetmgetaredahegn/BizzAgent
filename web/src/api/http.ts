/*
 * The client for the real backend (docs/engineering/api.md §16). `httpClient`
 * covers the parts of the contract the backend serves; every other method
 * fails with "not_available" instead of falling back to demo data.
 * `live` holds the calls that exist only in the product.
 */

import type { BizzAgentApi, CalcResultDto, DesignationAnswers, Lang, Me, Role, SetupView, ValidationView, WorkspaceSummary } from "./contract";

let version = 0;
const listeners = new Set<() => void>();

export const liveVersion = () => version;

export function subscribeLive(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tells every `useQuery` to load again. */
export function refreshLive(): void {
  version += 1;
  for (const listener of listeners) listener();
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/v1${path}`, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("network");
  }
  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    throw new Error(failure?.error?.code ?? "server_error");
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** A write: reloads what is on screen once it has succeeded. */
async function change<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const result = await request<T>(method, path, body);
  refreshLive();
  return result;
}

const at = (workspaceId: string, path: string) => `/workspaces/${encodeURIComponent(workspaceId)}/${path}`;

export interface LiveMember {
  id: string;
  name: string;
  role: Role;
}

export interface RunwayNumbers {
  savings: number;
  monthlySpend: number;
  result: CalcResultDto;
}

export interface SignUpInput {
  email: string;
  password: string;
  name: string;
  language: Lang;
  workspace: string;
  kind: "explorer" | "team";
  idea: string;
}

export const live = {
  signUp: (input: SignUpInput) => change<void>("POST", "/auth/signup", input),
  signIn: (email: string, password: string) => change<void>("POST", "/auth/login", { email, password }),
  signOut: () => change<void>("POST", "/auth/logout"),
  deleteAccount: (password: string) => change<void>("POST", "/me/delete", { password }),
  exportUrl: "/v1/me/export",
  getRunway: () => request<RunwayNumbers | null>("GET", "/me/runway"),
  setRunway: (savings: number, monthlySpend: number) => change<RunwayNumbers>("PUT", "/me/runway", { savings, monthlySpend }),
  setIdea: (ws: string, idea: string) => change<ValidationView>("PUT", at(ws, "idea"), { idea }),
  setDesignationAnswers: (ws: string, answers: DesignationAnswers) => change<SetupView>("PUT", at(ws, "designation/answers"), answers),
  packUrl: (ws: string) => `/v1${at(ws, "designation/pack")}`,
  listMembers: (ws: string) => request<LiveMember[]>("GET", at(ws, "members")),
  removeMember: (ws: string, member: string) => change<void>("DELETE", at(ws, `members/${encodeURIComponent(member)}`)),
  invite: (ws: string, role: "co_founder" | "member" | "viewer") => request<{ code: string; expiresAt: string }>("POST", at(ws, "invitations"), { role }),
  acceptInvite: (code: string) => change<{ id: string }>("POST", "/invitations/accept", { code }),
};

type LiveMe = { name: string; email: string; language: Lang; workspaces: WorkspaceSummary[] };

const served: Partial<BizzAgentApi> = {
  async me(): Promise<Me> {
    const me = await request<LiveMe>("GET", "/me");
    return { ...me, personaId: me.email, credits: 0 };
  },
  updateLanguage: (language) => request("PATCH", "/me", { language }),
  inboxCount: async () => 0,
  getJourney: (ws) => request("GET", at(ws, "journey")),
  getValidation: (ws) => request("GET", at(ws, "validation")),
  setThresholds: (ws, input) => change("PUT", at(ws, "validation/thresholds"), input),
  confirmThresholds: (ws) => change("POST", at(ws, "validation/confirm")),
  logEvidence: (ws, input) => change("POST", at(ws, "validation/evidence"), input),
  startRound: (ws, input) => change("POST", at(ws, "validation/rounds"), input),
  getSetup: (ws) => request("GET", at(ws, "setup")),
  setEquity: (ws, input) => change("PUT", at(ws, "equity"), input),
  recordMilestone: (ws, input) => change("POST", at(ws, "milestones"), input),
};

export const httpClient = new Proxy(served, {
  get: (target, name) => Reflect.get(target, name) ?? (() => Promise.reject(new Error("not_available"))),
}) as BizzAgentApi;
