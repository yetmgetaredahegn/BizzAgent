/*
 * The client for the real backend (docs/engineering/api.md §16). `httpClient`
 * covers the parts of the contract the backend serves; every other method
 * fails with "not_available" instead of falling back to demo data.
 * `live` holds the calls that exist only in the product.
 */

import type { AiProvider, BizzAgentApi, CalcResultDto, DesignationAnswers, Lang, Me, ReadinessId, Role, SetupView, ValidationView, WorkspaceSummary } from "./contract";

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

export interface LiveAi {
  credential: {
    provider: AiProvider;
    baseUrl: string | null;
    model: string;
    last4: string;
    status: "active" | "rejected";
    savedAt: string;
    /** Whether the model answered simple questions correctly in each language. */
    understands: Record<Lang, "pass" | "fail">;
  } | null;
  canManage: boolean;
}

export interface KeyInput {
  provider: AiProvider;
  apiKey: string;
  baseUrl?: string;
}

export interface GuideView {
  ready: boolean;
  guide: { customer: string; problem: string; assumptions: { belief: string; wrongIf: string }[]; questions: string[]; model: string; at: string; outdated: boolean } | null;
}

/** What the notes say. A null means the notes do not show it. */
export interface NotesReading {
  who: string;
  problem: boolean | null;
  problemQuote: string | null;
  payBirr: number | null;
  payQuote: string | null;
  note: string;
}

export const LEAD_STATUSES = ["new", "contacted", "replied", "customer", "no"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface Lead {
  id: string;
  who: string;
  place: string;
  why: string;
  status: LeadStatus;
  message: string;
  sentCount: number;
  lastSentOn: string | null;
  followUpOn: string | null;
  followUpDue: boolean;
}

/** The user's own agent, let into one workspace through /mcp. */
export interface Connector {
  id: string;
  workspace: string;
  name: string;
  canWrite: boolean;
  expiresAt: string;
  lastUsedAt: string | null;
}

export interface CustomerBoard {
  leads: Lead[];
  /** Learn until the interviews say go, then sell. */
  goal: "learn" | "sell";
  aiReady: boolean;
  canEdit: boolean;
}

/** A model call. It changes nothing on screen, except when it finds out that the key stopped working. */
async function ask<T>(path: string, body: unknown): Promise<T> {
  try {
    return await request<T>("POST", path, body);
  } catch (error) {
    if (error instanceof Error && error.message === "key_rejected") refreshLive();
    throw error;
  }
}

const lead = (ws: string, id: string, path = "") => at(ws, `customers/${encodeURIComponent(id)}${path}`);

export const live = {
  getAi: (ws: string) => request<LiveAi>("GET", at(ws, "ai")),
  listModels: (ws: string, input: KeyInput) => request<{ models: string[]; suggested: string | null }>("POST", at(ws, "ai/models"), input),
  saveAi: (ws: string, input: KeyInput & { model: string }) => change<LiveAi>("PUT", at(ws, "ai/credential"), input),
  removeAi: (ws: string) => change<LiveAi>("DELETE", at(ws, "ai/credential")),
  getIdea: async (ws: string) => (await request<ValidationView>("GET", at(ws, "validation"))).idea,
  getGuide: (ws: string) => request<GuideView>("GET", at(ws, "guide")),
  async writeGuide(ws: string, language: Lang): Promise<void> {
    await ask(at(ws, "guide"), { language });
    refreshLive();
  },
  readNotes: (ws: string, notes: string, language: Lang) => ask<NotesReading>(at(ws, "validation/read-notes"), { notes, language }),
  getCustomers: (ws: string) => request<CustomerBoard>("GET", at(ws, "customers")),
  addLead: (ws: string, input: Pick<Lead, "who" | "place" | "why">) => change<CustomerBoard>("POST", at(ws, "customers"), input),
  setLeadStatus: (ws: string, id: string, status: LeadStatus) => change<CustomerBoard>("PATCH", lead(ws, id), { status }),
  removeLead: (ws: string, id: string) => change<CustomerBoard>("DELETE", lead(ws, id)),
  draftMessage: (ws: string, id: string, language: Lang) => ask<{ message: string }>(lead(ws, id, "/draft"), { language }),
  markSent: (ws: string, id: string, message: string) => change<CustomerBoard>("POST", lead(ws, id, "/sent"), { message }),
  listConnectors: () => request<Connector[]>("GET", "/me/connectors"),
  /** The token is only ever in this answer. */
  addConnector: (input: { workspace: string; name: string; canWrite: boolean }) => change<Connector & { token: string }>("POST", "/me/connectors", input),
  removeConnector: (id: string) => change<void>("DELETE", `/me/connectors/${encodeURIComponent(id)}`),
  signUp: (input: SignUpInput) => change<void>("POST", "/auth/signup", input),
  signIn: (email: string, password: string) => change<void>("POST", "/auth/login", { email, password }),
  /** `mail` is false when this server cannot send mail. It never says whether the account exists. */
  forgotPassword: (email: string) => request<{ mail: boolean }>("POST", "/auth/forgot", { email }),
  resetPassword: (code: string, password: string) => change<void>("POST", "/auth/reset", { code, password }),
  changePassword: (current: string, password: string) => change<void>("POST", "/me/password", { current, password }),
  /** The link from the mail. It does not sign anyone in. */
  confirmEmail: (code: string) => request<{ ok: boolean }>("POST", "/auth/confirm", { code }),
  resendConfirmation: () => request<void>("POST", "/me/email/resend"),
  changeEmail: (email: string, password: string) => change<void>("POST", "/me/email", { email, password }),
  signOut: () => change<void>("POST", "/auth/logout"),
  deleteAccount: (password: string) => change<void>("POST", "/me/delete", { password }),
  exportUrl: "/v1/me/export",
  getRunway: () => request<RunwayNumbers | null>("GET", "/me/runway"),
  setRunway: (savings: number, monthlySpend: number) => change<RunwayNumbers>("PUT", "/me/runway", { savings, monthlySpend }),
  setIdea: (ws: string, idea: string) => change<ValidationView>("PUT", at(ws, "idea"), { idea }),
  setDesignationAnswers: (ws: string, answers: DesignationAnswers) => change<SetupView>("PUT", at(ws, "designation/answers"), answers),
  setReadiness: (ws: string, evidence: Partial<Record<ReadinessId, string>>) => change<SetupView>("PUT", at(ws, "designation/readiness"), evidence),
  packUrl: (ws: string) => `/v1${at(ws, "designation/pack")}`,
  listMembers: (ws: string) => request<LiveMember[]>("GET", at(ws, "members")),
  removeMember: (ws: string, member: string) => change<void>("DELETE", at(ws, `members/${encodeURIComponent(member)}`)),
  invite: (ws: string, role: "co_founder" | "member" | "viewer") => request<{ code: string; expiresAt: string }>("POST", at(ws, "invitations"), { role }),
  acceptInvite: (code: string) => change<{ id: string }>("POST", "/invitations/accept", { code }),
};

type LiveMe = { name: string; email: string; language: Lang; workspaces: WorkspaceSummary[]; canSendMail: boolean; unconfirmedEmail: string | null };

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
