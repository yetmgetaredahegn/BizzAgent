import type {
  ActivityEvent,
  ArtifactDetail,
  BizzAgentApi,
  HomeData,
  JourneyStep,
  Role,
  SetupView,
  InboxItem,
  Me,
  Mission,
  Msg,
  CallDetail,
  CallSummary,
  CostEstimateDto,
  DocumentFormat,
  ImportRow,
  Opportunity,
  PassportShare,
  UsageRow,
} from "../contract";
import { canManageAi } from "@/lib/ai-mode";
import { breakEven, grossMargin, markup } from "@/lib/calc";
import { languageStore } from "@/lib/store";

import { daysFromToday } from "./clock";
import {
  accountStore,
  aiOf,
  buildNewAccount,
  builderOf,
  currentPersonaSeed,
  devicesOf,
  getDb,
  mutate,
  nextId,
  settingsOf,
  walletOf,
  NEW_ACCOUNT_ID,
  personaStore,
  summariesFor,
  toPersona,
  type ConvRecord,
} from "./db";
import { buildDetail } from "./artifacts";
import { BIRR_PER_CREDIT, PRICE_LIST, candidatesFrom } from "./account";
import { moneyViewOf, personalMoneyOf, previewImport, runwayOf } from "./money";
import { checkForState, credentialFrom, demoDevice, newPairingCode, toSettings } from "./ai";
import { builderFlagsOf, designationViewOf, equityError, equityViewOf, latestVerdict, thresholdsError, validationViewOf } from "./builder";
import { CRITERIA, VENTURES_SEED, validatePublish } from "./partner";
import { parseInstruction } from "./policy";
import { documentDraftsFor, documentText, publicView, sha256Hex, type DocumentDraft } from "./documents";
import { CATALOGUE, evaluateOpportunity, rankOpportunities } from "./opportunities";
import { allShares, newToken, saveShare, sharesFor, shareState, type StoredShare } from "./passport";
import { commonApplicationOf, readinessOf } from "./trust";
import { nextBestActions, type WsFlags } from "./journey";
import { advance, assignSteps, estimateFor, summaryOf, tasksFor, templateForGoal } from "./missions";
import { handleEvent, newConversation, type TalkEnv } from "./talk";

const delay = <T>(value: T, ms = 120): Promise<T> => new Promise((resolve) => setTimeout(() => resolve(value), ms));
const clone = <T>(value: T): T => structuredClone(value);

function meNow(): Me {
  const persona = currentPersonaSeed();
  return {
    personaId: persona.id,
    name: persona.name,
    language: persona.language,
    workspaces: summariesFor(persona),
    credits: getDb().credits[persona.id] ?? 0,
  };
}

const nowIso = () => `${daysFromToday(0)}T${new Date().toTimeString().slice(0, 5)}:00`;
const pendingCount = (ws: string) => (getDb().inbox[ws] ?? []).filter((i) => i.status === "pending").length;

function logActivity(ws: string, event: Omit<ActivityEvent, "id" | "at">) {
  const list = (getDb().activity[ws] ??= []);
  list.push({ id: nextId("a"), at: nowIso(), ...event });
}

/** The detail of an artifact: built from the seed on first read, rebuilt if its version changed (for example after Talk). */
function detailOf(ws: string, id: string): ArtifactDetail {
  const state = getDb();
  const seed = state.workspaces[ws];
  const summary = seed?.artifacts.find((a) => a.id === id);
  if (!summary) throw new Error("not_found");
  const cached = state.details[id];
  if (cached && cached.version === summary.version) return cached;
  const built = buildDetail(seed, summary);
  state.details[id] = built;
  return built;
}

function changeDetail<K extends ArtifactDetail["kind"]>(ws: string, id: string, kind: K, change: (detail: Extract<ArtifactDetail, { kind: K }>) => void): ArtifactDetail {
  detailOf(ws, id);
  mutate((state) => {
    const detail = state.details[id];
    if (detail.kind === kind) change(detail as Extract<ArtifactDetail, { kind: K }>);
  });
  return detailOf(ws, id);
}

/** Every catalogue entry evaluated for one workspace, with its place in the pipeline. */
function opportunitiesOf(ws: string): Opportunity[] {
  const state = getDb();
  const seed = state.workspaces[ws];
  if (!seed) throw new Error("not_found");
  const pipeline = state.pipeline[ws] ?? {};
  return CATALOGUE.map((entry) => evaluateOpportunity(seed, entry, pipeline[entry.id] ?? null));
}

/** Home shows the deadlines of opportunities that are still open in the pipeline. */
function deadlinesFor(ws: string): HomeData["deadlines"] {
  return opportunitiesOf(ws)
    .filter((o) => o.stage && o.stage !== "submitted" && o.stage !== "outcome" && o.deadline)
    .map((o) => ({ id: o.id, title: o.title, iso: o.deadline! }))
    .sort((a, b) => a.iso.localeCompare(b.iso));
}

const BASIC_FACTS = new Set(["pf.business", "pf.town", "pf.sector", "pf.legalForm", "pf.licence"]);

function toDto(share: StoredShare): PassportShare {
  const { workspaceId, ...rest } = share;
  void workspaceId;
  return { ...rest, state: shareState(share) };
}

/** Every workspace's documents, for the public verification page. */
function findDocument(id: string): { draft: DocumentDraft; issuer: string } | null {
  for (const ws of Object.values(getDb().workspaces)) {
    const draft = [...documentDraftsFor(ws), ...(getDb().exports[ws.id] ?? [])].find((d) => d.id === id);
    if (draft) return { draft, issuer: ws.name };
  }
  return null;
}

const lastPreview: Record<string, ImportRow[]> = {};

const EXPORT_CREDITS: Record<DocumentFormat, number> = { pdf: 2, docx: 2, xlsx: 1, json: 0 };

/** Credits spent in the last 30 days across every workspace a person belongs to (the spending cap counts these). */
function usageFor(personaIdValue: string): UsageRow[] {
  const state = getDb();
  const persona = state.personas[personaIdValue];
  const rows: UsageRow[] = [];
  for (const membership of persona?.memberships ?? []) {
    const ws = state.workspaces[membership.ws];
    for (const event of state.activity[membership.ws] ?? []) {
      if (event.credits > 0) rows.push({ id: `${membership.ws}-${event.id}`, at: event.at, workspaceId: membership.ws, workspace: ws?.name ?? membership.ws, agent: event.agent, action: event.action, credits: event.credits, missionId: event.missionId });
    }
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

function businessProfit(personaIdValue: string): number | null {
  const state = getDb();
  for (const membership of state.personas[personaIdValue]?.memberships ?? []) {
    const view = moneyViewOf(state.ledger[membership.ws] ?? []);
    const profit = view.kpis.find((k) => k.id === "profit");
    if (profit && view.months.length > 0) return Math.round(profit.calc.value / view.months.length);
  }
  return null;
}

const summaryOfCall = (call: { id: string; title: string; status: CallDetail["status"]; deadline: string; versions: unknown[]; applications: number }): CallSummary => ({
  id: call.id,
  title: call.title,
  status: call.status,
  deadline: call.deadline,
  version: call.versions.length,
  applications: call.applications,
});

/** A short fingerprint of one published version, so a version can never change unnoticed. */
async function callHash(callId: string, v: number, weights: Record<string, number>, deadline: string): Promise<string> {
  return (await sha256Hex(JSON.stringify({ callId, v, weights, deadline }))).slice(0, 12);
}

function walletId(): string {
  return currentPersonaSeed().id;
}

/** Everything a conversation may change besides itself: wallet, artifacts, inbox, activity. */
function talkEnv(ws: string): TalkEnv {
  return {
    credits: () => getDb().credits[walletId()] ?? 0,
    debit: (credits) => {
      getDb().credits[walletId()] -= credits;
    },
    addInbox: (item) => {
      (getDb().inbox[ws] ??= []).push(item);
    },
    saveIdea: () => {
      const w = getDb().workspaces[ws];
      const existing = w.artifacts.find((a) => a.kind === "idea");
      const version = (existing?.version ?? 0) + 1;
      const artifact = {
        id: existing?.id ?? `${ws}-idea`,
        kind: "idea" as const,
        title: "Idea canvas",
        version,
        completeness: 0.6,
        stamps: { established: 0, unverified: 3, missing: 2, contradictory: 0 },
        updatedAt: daysFromToday(0),
        producedBy: { agent: "idea" },
      };
      if (existing) Object.assign(existing, artifact);
      else w.artifacts.push(artifact);
      w.flags.ideaClarified = true;
      logActivity(ws, { agent: "idea", action: { id: "ev.ideaSaved", vars: { n: version } }, sources: ["your answers in Talk"], credits: 0 });
      return version;
    },
    saveMarket: (market, credits) => {
      const w = getDb().workspaces[ws];
      w.artifacts = w.artifacts.filter((a) => a.id !== `${ws}-entry`);
      w.artifacts.push({
        id: `${ws}-entry`,
        kind: "entry",
        title: `${market}: entry plan`,
        version: 1,
        completeness: 0.55,
        stamps: { established: 1, unverified: 2, missing: 1, contradictory: 0 },
        updatedAt: daysFromToday(0),
        producedBy: { agent: "market-entry" },
      });
      logActivity(ws, {
        agent: "market-entry",
        action: { id: "ev.chargedResearch", vars: { market } },
        sources: ["3 sources (demo)", "your confirmed facts"],
        credits,
      });
    },
  };
}

function inboxFor(ws: string): InboxItem[] {
  const credits = getDb().credits[walletId()] ?? 0;
  return clone(getDb().inbox[ws] ?? [])
    .map((item) => (item.cost ? { ...item, cost: { ...item.cost, balanceAfter: credits - item.cost.creditsMax } } : item))
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
      if (a.type !== b.type) return a.type === "approval" ? -1 : 1;
      return (b.unblocks ?? 0) - (a.unblocks ?? 0);
    });
}

function missionOf(ws: string, id: string): Mission {
  const mission = (getDb().missions[ws] ?? []).find((m) => m.id === id);
  if (!mission) throw new Error("not_found");
  return mission;
}

/** After the user approves the step a mission is waiting on, run the steps up to the next one that needs them. */
function resumeMission(ws: string, missionId: string | undefined) {
  if (!missionId) return;
  const mission = (getDb().missions[ws] ?? []).find((m) => m.id === missionId);
  if (!mission) return;
  const waiting = mission.tasks.find((t) => t.status === "waiting");
  if (waiting) waiting.status = "done";
  advance(mission);
  const [min] = [estimateFor(mission.template, 0).creditsMin];
  mission.spent = Math.max(mission.spent, Math.round(min * (mission.tasks.filter((t) => t.status === "done").length / mission.tasks.length)));
}

function approvalItemFor(ws: string, mission: Mission): InboxItem | null {
  const task = mission.tasks.find((t) => t.status === "waiting");
  if (!task) return null;
  const funder = getDb().workspaces[ws].flags.funderName;
  const base = { id: nextId("i-m"), evidence: [], missionId: mission.id, status: "pending" as const };
  if (task.approval) {
    const kind = mission.template === "hire" ? "publish" : mission.template === "accelerator" ? "send" : "submit";
    const title: Msg =
      kind === "publish"
        ? { id: "inbox.publish.title", vars: { role: "new role" } }
        : kind === "send"
          ? { id: "inbox.send.title", vars: { who: "the programme (demo)" } }
          : { id: "inbox.submit.title", vars: { funder } };
    return { ...base, type: "approval", kind, title, why: { id: kind === "publish" ? "inbox.publish.why" : kind === "send" ? "inbox.send.why" : "inbox.submit.why" }, undoMinutes: 10 };
  }
  return { ...base, type: "question", kind: "ask", title: { id: "inbox.q.step", vars: { step: `@mstep.${task.step}` } }, why: { id: "inbox.q.step.why" }, unblocks: mission.tasks.filter((t) => t.status === "pending").length, sample: "Done" };
}

const IDEA_STAGE_TYPES = new Set(["explorer", "team"]);

/** The journey planner's inputs for one workspace: the seed flags plus what is derived from live state. */
function flagsFor(ws: string): WsFlags {
  const state = getDb();
  const seed = state.workspaces[ws];
  const builder = IDEA_STAGE_TYPES.has(seed.type) ? builderFlagsOf(builderOf(state, ws)) : {};
  return {
    ...seed.flags,
    ...builder,
    interviewsDone: seed.flags.interviewsDone || builder.interviewsDone === true,
    legalFormChosen: seed.flags.legalFormChosen || builder.legalFormChosen === true,
    readiness: readinessOf(seed).score,
    pendingApprovals: (state.inbox[ws] ?? []).filter((i) => i.status === "pending" && i.type === "approval").length,
  };
}

/** The caller's role in a workspace, or `not_found` when they are not a member of it. */
function roleIn(ws: string): Role {
  const membership = currentPersonaSeed().memberships.find((m) => m.ws === ws);
  if (!membership || !getDb().workspaces[ws]) throw new Error("not_found");
  return membership.role;
}

/** The people who answer for the workspace may set pass marks, start rounds and change the AI. */
const canManage = (role: Role) => canManageAi(role);
/** Anyone who can edit may log an interview. */
const canLog = (role: Role) => role === "owner" || role === "co_founder" || role === "manager" || role === "member";

function requireManage(ws: string): Role {
  const role = roleIn(ws);
  if (!canManage(role)) throw new Error("forbidden_action");
  return role;
}

function journeySteps(ws: string): JourneyStep[] {
  const state = getDb();
  const builder = builderOf(state, ws);
  const flags = flagsFor(ws);
  const lv = latestVerdict(builder);
  const has = (kind: string) => builder.milestones.some((m) => m.kind === kind);
  const idea = state.workspaces[ws].artifacts.find((a) => a.kind === "idea");
  const done = {
    idea: flags.ideaClarified,
    validate: lv.verdict === "go",
    setup: has("registered"),
    designate: has("designation_decided"),
    programme: false,
  };
  const detail: Record<JourneyStep["id"], Msg> = {
    idea: flags.ideaClarified ? { id: "bld.j.idea.done", vars: { n: idea?.version ?? 1 } } : { id: "bld.j.idea.todo" },
    validate:
      lv.verdict === "go"
        ? { id: "bld.j.val.go", vars: { n: lv.round } }
        : lv.verdict === "pivot"
          ? { id: "bld.j.val.pivot", vars: { n: lv.round } }
          : lv.verdict === "stop"
            ? { id: "bld.j.val.stop", vars: { n: lv.round } }
            : lv.confirmed
              ? { id: "bld.j.val.open", vars: { n: lv.logged, round: lv.round } }
              : { id: "bld.j.val.set" },
    setup: done.setup ? { id: "bld.j.setup.done" } : { id: "bld.j.setup.todo" },
    designate: done.designate ? { id: "bld.j.dz.done" } : has("designation_applied") ? { id: "bld.j.dz.wait" } : { id: "bld.j.dz.todo" },
    programme: { id: "bld.j.prog.todo" },
  };
  const href: Record<JourneyStep["id"], string> = {
    idea: `/w/${ws}/talk?topic=idea`,
    validate: `/w/${ws}/validate`,
    setup: `/w/${ws}/setup`,
    designate: `/w/${ws}/setup#designation`,
    programme: `/w/${ws}/opportunities`,
  };
  const order: JourneyStep["id"][] = ["idea", "validate", "setup", "designate", "programme"];
  const now = order.find((id) => !done[id]);
  return order.map((id) => ({ id, state: done[id] ? "done" : id === now ? "now" : "later", detail: detail[id], href: href[id] }));
}

function setupViewOf(ws: string): SetupView {
  const state = getDb();
  const seed = state.workspaces[ws];
  const role = roleIn(ws);
  const builder = builderOf(state, ws);
  return {
    legal: seed.artifacts.find((a) => a.kind === "legal") ?? null,
    launch: seed.artifacts.find((a) => a.kind === "launch") ?? null,
    equity: equityViewOf(builder.equity),
    designation: designationViewOf(),
    milestones: builder.milestones,
    pack: (state.exports[ws] ?? []).find((d) => d.id === builder.packId) ?? null,
    canManage: canManage(role),
  };
}

/** Pairing codes handed out in this session: code to person. The real service keeps them for ten minutes. */
const pairingCodes = new Map<string, string>();

export const mockClient: BizzAgentApi = {
  // ---- accounts ---------------------------------------------------------------
  async listPersonas() {
    return delay(Object.values(getDb().personas).map(toPersona), 20);
  },

  async me() {
    return delay(meNow(), 30);
  },

  async setPersona(personaId) {
    const persona = getDb().personas[personaId];
    if (!persona) throw new Error(`Unknown persona ${personaId}`);
    personaStore.set(personaId);
    languageStore.set(persona.language);
    mutate(() => {});
  },

  async createAccount(input) {
    const { persona, workspace } = buildNewAccount(input);
    mutate((state) => {
      state.personas[persona.id] = persona;
      state.workspaces[workspace.id] = workspace;
      state.credits[persona.id] = persona.credits;
      state.inbox[workspace.id] = [];
      state.activity[workspace.id] = [];
      state.missions[workspace.id] = [];
    });
    accountStore.set(input);
    personaStore.set(NEW_ACCOUNT_ID);
    languageStore.set(input.language);
    return delay(meNow());
  },

  async updateLanguage(language) {
    languageStore.set(language);
    mutate((state) => {
      const persona = state.personas[personaStore.get()];
      if (persona) persona.language = language;
    });
  },

  async inboxCount(workspaceId) {
    return delay(pendingCount(workspaceId), 10);
  },

  async home(workspaceId): Promise<HomeData> {
    const persona = currentPersonaSeed();
    const membership = persona.memberships.find((m) => m.ws === workspaceId);
    const ws = getDb().workspaces[workspaceId];
    if (!membership || !ws) throw new Error("not_found");
    const workspace = summariesFor(persona).find((w) => w.id === workspaceId)!;
    const recent = [...ws.artifacts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);
    const flags = flagsFor(workspaceId);
    return delay(
      clone({
        workspace,
        stage: ws.stage ?? "idea",
        nextActions: nextBestActions(ws, flags),
        inboxCount: pendingCount(workspaceId),
        missions: (getDb().missions[workspaceId] ?? []).filter((m) => m.status !== "cancelled").map(summaryOf),
        deadlines: deadlinesFor(workspaceId),
        recent,
      }),
    );
  },

  // ---- conversations ----------------------------------------------------------
  async startConversation(workspaceId, topic = "general") {
    const id = nextId("conv");
    let created!: ConvRecord;
    mutate((state) => {
      created = newConversation(id, workspaceId, topic);
      state.conversations[id] = created;
    });
    return delay(clone(created.conv), 60);
  },

  async getConversation(id) {
    const rec = getDb().conversations[id];
    if (!rec) throw new Error("not_found");
    return clone(rec.conv);
  },

  async sendEvent(id, event) {
    const rec = getDb().conversations[id];
    if (!rec) throw new Error("not_found");
    mutate((state) => handleEvent(state.conversations[id], event, talkEnv(rec.conv.workspaceId)));
    return delay(clone(getDb().conversations[id].conv), 80);
  },

  // ---- inbox ---------------------------------------------------------------------
  async listInbox(workspaceId) {
    return delay(inboxFor(workspaceId), 40);
  },

  async decide(workspaceId, itemId, decision, via) {
    mutate((state) => {
      const item = (state.inbox[workspaceId] ?? []).find((i) => i.id === itemId);
      if (!item || item.status !== "pending") return;
      item.status = decision === "approve" ? "approved" : "declined";
      item.decidedVia = via;
      const personaName = currentPersonaSeed().name.split(" ")[0];
      logActivity(workspaceId, {
        agent: "you",
        action: { id: decision === "approve" ? "ev.approved" : "ev.declined", vars: { what: `@ev.kind.${item.kind}` } },
        sources: [typeof item.title === "string" ? item.title : item.title.id],
        approval: decision === "approve" ? { by: personaName, via } : undefined,
        credits: decision === "approve" ? (item.cost?.creditsMin ?? 0) : 0,
        missionId: item.missionId,
      });
      if (decision === "approve" && item.cost) state.credits[walletId()] -= item.cost.creditsMin;
      if (decision === "approve") resumeMission(workspaceId, item.missionId);
      const w = state.workspaces[workspaceId];
      if (decision === "approve" && item.kind === "submit") {
        const proposal = w.artifacts.find((a) => a.kind === "proposal");
        if (proposal) proposal.title = proposal.title.replace(/ \(submitted\)$/, "") + " (submitted)";
      }
      // A mission step that needed this approval may now be waiting on the next one.
      const mission = (state.missions[workspaceId] ?? []).find((m) => m.id === item.missionId);
      if (mission && decision === "approve") {
        const next = approvalItemFor(workspaceId, mission);
        if (next) state.inbox[workspaceId].push(next);
      }
    });
    const item = (getDb().inbox[workspaceId] ?? []).find((i) => i.id === itemId)!;
    return delay(clone(item), 60);
  },

  async batchApprove(workspaceId, itemIds) {
    const results: InboxItem[] = [];
    for (const id of itemIds) results.push(await this.decide(workspaceId, id, "approve", "tap"));
    return results;
  },

  async answerQuestion(workspaceId, itemId, answer) {
    mutate((state) => {
      const item = (state.inbox[workspaceId] ?? []).find((i) => i.id === itemId);
      if (!item || item.status !== "pending") return;
      item.status = "approved";
      item.answer = answer;
      logActivity(workspaceId, { agent: "you", action: { id: "ev.answered" }, sources: ["your answer (voice or text)"], credits: 0, missionId: item.missionId });
      const w = state.workspaces[workspaceId];
      w.flags.profileGaps = Math.max(w.flags.profileGaps - 1, 0);
      const profile = w.artifacts.find((a) => a.kind === "profile");
      if (profile && profile.stamps.missing > 0) {
        profile.stamps.missing -= 1;
        profile.stamps.unverified += 1;
        profile.completeness = Math.min(profile.completeness + 0.05, 1);
        profile.updatedAt = daysFromToday(0);
      }
      resumeMission(workspaceId, item.missionId);
      const mission = (state.missions[workspaceId] ?? []).find((m) => m.id === item.missionId);
      if (mission) {
        const next = approvalItemFor(workspaceId, mission);
        if (next) state.inbox[workspaceId].push(next);
      }
    });
    const item = (getDb().inbox[workspaceId] ?? []).find((i) => i.id === itemId)!;
    return delay(clone(item), 60);
  },

  // ---- missions --------------------------------------------------------------------
  async listMissions(workspaceId) {
    return delay(clone(getDb().missions[workspaceId] ?? []), 40);
  },

  async getMission(workspaceId, missionId) {
    return delay(clone(missionOf(workspaceId, missionId)), 30);
  },

  async planMission(workspaceId, input) {
    const template = input.template ?? templateForGoal(input.goal ?? "");
    const id = nextId("m");
    const balance = getDb().credits[walletId()] ?? 0;
    const mission: Mission = {
      id,
      workspaceId,
      template,
      title: input.goal && !input.template ? input.goal : { id: `mission.${template}` },
      status: "planned",
      tasks: tasksFor(id, template, 0, true),
      estimate: estimateFor(template, balance),
      spent: 0,
    };
    const names = (getDb().team[workspaceId]?.members ?? []).filter((m) => m.status === "active" && (m.role === "owner" || m.role === "co_founder")).map((m) => m.name);
    assignSteps(mission.tasks, names);
    mutate((state) => {
      (state.missions[workspaceId] ??= []).push(mission);
    });
    return delay(clone(mission), 150);
  },

  async startMission(workspaceId, missionId) {
    const mission = missionOf(workspaceId, missionId);
    if ((getDb().credits[walletId()] ?? 0) < mission.estimate.creditsMax) throw new Error("insufficient_credits");
    mutate((state) => {
      const m = (state.missions[workspaceId] ?? []).find((x) => x.id === missionId)!;
      advance(m);
      const done = m.tasks.filter((t) => t.status === "done").length;
      const spent = Math.round(m.estimate.creditsMin * (done / m.tasks.length));
      m.spent = spent;
      state.credits[walletId()] -= spent;
      const next = approvalItemFor(workspaceId, m);
      if (next) (state.inbox[workspaceId] ??= []).push(next);
    });
    return delay(clone(missionOf(workspaceId, missionId)), 150);
  },

  async setMissionStatus(workspaceId, missionId, status) {
    mutate((state) => {
      const m = (state.missions[workspaceId] ?? []).find((x) => x.id === missionId)!;
      if (status === "running") m.status = m.tasks.some((t) => t.status === "waiting") ? "waiting" : "running";
      else m.status = status;
    });
    return delay(clone(missionOf(workspaceId, missionId)), 60);
  },

  async forkMission(workspaceId, missionId) {
    const source = missionOf(workspaceId, missionId);
    const id = nextId("m");
    const fork: Mission = {
      ...clone(source),
      id,
      status: "planned",
      spent: 0,
      forkedFrom: source.id,
      tasks: source.tasks.map((t, i) => ({ ...t, id: `${id}-t${i}`, status: t.status === "done" ? "done" : "pending" })),
    };
    mutate((state) => {
      (state.missions[workspaceId] ??= []).push(fork);
    });
    return delay(clone(fork), 100);
  },

  // ---- artifacts -------------------------------------------------------------------
  async listArtifacts(workspaceId) {
    return delay(clone(getDb().workspaces[workspaceId]?.artifacts ?? []), 40);
  },

  async getArtifact(workspaceId, artifactId) {
    return delay(clone(detailOf(workspaceId, artifactId)), 40);
  },

  async calc(name, inputs) {
    const result =
      name === "margin" ? grossMargin(inputs.price, inputs.cost) : name === "markup" ? markup(inputs.price, inputs.cost) : breakEven(inputs.fixed, inputs.price, inputs.cost);
    return delay({ value: result.value, unit: result.unit, steps: result.steps, warnings: result.warnings }, 30);
  },

  async approveIdea(workspaceId, artifactId, version) {
    const detail = changeDetail(workspaceId, artifactId, "idea", (d) => {
      const v = d.versions.find((x) => x.n === version);
      if (v) v.approved = true;
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.ideaApproved", vars: { n: version } }, sources: ["idea canvas"], credits: 0 });
    return delay(clone(detail), 60);
  },

  async toggleChecklistItem(workspaceId, artifactId, itemId, done) {
    const flip = (items: { id: string; done: boolean }[]) => {
      const item = items.find((x) => x.id === itemId);
      if (item) item.done = done;
    };
    let detail = changeDetail(workspaceId, artifactId, "legal", (d) => flip(d.steps));
    detail = changeDetail(workspaceId, artifactId, "launch", (d) => flip([...d.legal, ...d.technical]));
    return delay(clone(detail), 40);
  },

  async saveDraft(workspaceId, artifactId, questionId, text) {
    const detail = changeDetail(workspaceId, artifactId, "accelerator", (d) => {
      const q = d.questions.find((x) => x.id === questionId);
      if (q) q.draft = text;
    });
    return delay(clone(detail), 40);
  },

  async explainerAction(workspaceId, artifactId, clauseId, action) {
    const detail = changeDetail(workspaceId, artifactId, "explainer", (d) => {
      const c = d.clauses.find((x) => x.id === clauseId);
      if (c) c.done = action;
    });
    logActivity(workspaceId, { agent: "explainer", action: { id: `ev.explainer.${action}` }, sources: ["document explanation"], credits: 0 });
    return delay(clone(detail), 40);
  },

  // ---- opportunities ----------------------------------------------------------------
  async listOpportunities(workspaceId, filters) {
    let list = rankOpportunities(opportunitiesOf(workspaceId));
    if (filters?.type) list = list.filter((o) => o.type === filters.type);
    if (filters?.closingSoon) list = list.filter((o) => o.closingSoon);
    return delay(clone(list), 60);
  },

  async getOpportunity(workspaceId, opportunityId) {
    const found = opportunitiesOf(workspaceId).find((o) => o.id === opportunityId);
    if (!found) throw new Error("not_found");
    return delay(clone(found), 40);
  },

  async setPipelineStage(workspaceId, opportunityId, stage) {
    mutate((state) => {
      const pipeline = (state.pipeline[workspaceId] ??= {});
      if (stage) pipeline[opportunityId] = stage;
      else delete pipeline[opportunityId];
    });
    const found = opportunitiesOf(workspaceId).find((o) => o.id === opportunityId)!;
    if (stage) logActivity(workspaceId, { agent: "funding", action: { id: "ev.pipeline", vars: { title: found.title, stage: `@pipe.${stage}` } }, sources: [found.source.domain], credits: 0 });
    return delay(clone(found), 40);
  },

  async reportOpportunity(workspaceId, opportunityId) {
    const found = opportunitiesOf(workspaceId).find((o) => o.id === opportunityId);
    if (found) logActivity(workspaceId, { agent: "you", action: { id: "ev.reported", vars: { title: found.title } }, sources: [found.source.domain], credits: 0 });
    return delay(undefined, 40);
  },

  // ---- readiness, common application, passport ------------------------------------
  async getReadiness(workspaceId) {
    const ws = getDb().workspaces[workspaceId];
    if (!ws) throw new Error("not_found");
    return delay(clone(readinessOf(ws)), 40);
  },

  async getCommonApplication(workspaceId) {
    const ws = getDb().workspaces[workspaceId];
    if (!ws) throw new Error("not_found");
    return delay(clone(commonApplicationOf(ws, rankOpportunities(opportunitiesOf(workspaceId)))), 40);
  },

  async getPassport(workspaceId) {
    const ws = getDb().workspaces[workspaceId];
    if (!ws) throw new Error("not_found");
    const profile = ws.artifacts.find((a) => a.kind === "profile");
    const detail = profile ? detailOf(workspaceId, profile.id) : null;
    return delay(
      clone({ business: ws.name, facts: detail?.kind === "profile" ? detail.rows : [], shares: sharesFor(workspaceId).map(toDto) }),
      40,
    );
  },

  async createShare(workspaceId, input) {
    const share: StoredShare = {
      id: nextId("sh"),
      token: newToken(),
      workspaceId,
      scope: input.scope,
      createdAt: daysFromToday(0),
      expiresAt: daysFromToday(input.days),
      revoked: false,
      views: [],
    };
    saveShare(share);
    logActivity(workspaceId, { agent: "you", action: { id: "ev.passportShared" }, sources: ["Passport"], credits: 0 });
    mutate(() => {});
    return delay(toDto(share), 60);
  },

  async revokeShare(workspaceId, shareId) {
    const share = sharesFor(workspaceId).find((s) => s.id === shareId);
    if (share) saveShare({ ...share, revoked: true });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.passportRevoked" }, sources: ["Passport"], credits: 0 });
    mutate(() => {});
    return delay(undefined, 30);
  },

  async openSharedPassport(token) {
    const share = allShares().find((s) => s.token === token);
    if (!share) return delay({ state: "unknown" as const }, 40);
    const state = shareState(share);
    if (state !== "ok") return delay({ state }, 40);
    const ws = getDb().workspaces[share.workspaceId];
    const profile = ws?.artifacts.find((a) => a.kind === "profile");
    const detail = ws && profile ? detailOf(ws.id, profile.id) : null;
    const rows = detail?.kind === "profile" ? detail.rows : [];
    const facts = share.scope === "full" ? rows : rows.filter((row) => typeof row.key === "object" && BASIC_FACTS.has(row.key.id));
    saveShare({ ...share, views: [...share.views, { at: `${daysFromToday(0)}T${new Date().toTimeString().slice(0, 5)}:00`, who: { id: "pp.viewer.link" } }] });
    return delay(clone({ state: "ok" as const, business: ws?.name ?? "", facts, expiresAt: share.expiresAt }), 40);
  },

  // ---- documents --------------------------------------------------------------------
  async listDocuments(workspaceId) {
    const ws = getDb().workspaces[workspaceId];
    if (!ws) throw new Error("not_found");
    const records = await Promise.all(
      documentDraftsFor(ws).map(async (draft) => ({ ...draft, hash: await sha256Hex(documentText(draft, ws.name)) })),
    );
    return clone([...(getDb().exports[workspaceId] ?? []), ...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  },

  async getDocumentText(documentId) {
    const found = findDocument(documentId);
    if (!found) throw new Error("not_found");
    return documentText(found.draft, found.issuer);
  },

  async getPublicDocument(documentId) {
    const found = findDocument(documentId);
    return delay(found ? publicView(found.draft, found.issuer) : null, 40);
  },

  async verifyDocument(documentId, sha256) {
    const found = findDocument(documentId);
    if (!found) throw new Error("not_found");
    return (await sha256Hex(documentText(found.draft, found.issuer))) === sha256 ? "match" : "altered";
  },

  // ---- money ------------------------------------------------------------------------
  async getMoney(workspaceId) {
    return delay(clone(moneyViewOf(getDb().ledger[workspaceId] ?? [])), 40);
  },

  async previewImport(workspaceId, input) {
    const preview = previewImport(getDb().ledger[workspaceId] ?? [], input);
    if (preview.ok) lastPreview[workspaceId] = preview.rows;
    return delay(preview, 80);
  },

  async commitImport(workspaceId, rows) {
    const known = lastPreview[workspaceId] ?? [];
    let added = 0;
    let skipped = 0;
    mutate((state) => {
      const ledger = (state.ledger[workspaceId] ??= []);
      for (const chosen of rows) {
        const row = known.find((r) => r.id === chosen.id);
        // A duplicate is never added twice, whatever the client sends.
        if (!row || row.duplicate) {
          skipped += 1;
          continue;
        }
        ledger.push({ id: nextId("l"), date: row.date, description: row.description, amount: row.amount, category: chosen.category, source: "statement" });
        added += 1;
      }
      if (added > 0) {
        state.workspaces[workspaceId].flags.statementImported = true;
        state.workspaces[workspaceId].flags.ledgerBacked = true;
      }
    });
    if (added > 0) logActivity(workspaceId, { agent: "numbers", action: { id: "ev.statementImported", vars: { n: added } }, sources: ["statement (csv)"], credits: 0 });
    delete lastPreview[workspaceId];
    return delay({ added, skipped }, 80);
  },

  async getPersonalMoney() {
    const state = getDb();
    const id = walletId();
    return delay(clone(personalMoneyOf(id, businessProfit(id), settingsOf(state, id).personalChecks)), 40);
  },

  async togglePersonalCheck(itemId, done) {
    mutate((state) => {
      settingsOf(state, walletId()).personalChecks[itemId] = done;
    });
  },

  // ---- wallet and exports -----------------------------------------------------------
  async getWallet() {
    const state = getDb();
    const id = walletId();
    const wallet = walletOf(state, id);
    const since = daysFromToday(-30);
    const capUsed = usageFor(id).filter((u) => u.at.slice(0, 10) >= since).reduce((total, u) => total + u.credits, 0);
    return delay(
      clone({ balance: state.credits[id] ?? 0, cap: wallet.cap, capUsed, lowAlert: wallet.lowAlert, topups: [...wallet.topups].sort((a, b) => b.at.localeCompare(a.at)), price: PRICE_LIST }),
      40,
    );
  },

  async listUsage() {
    return delay(clone(usageFor(walletId())), 40);
  },

  async topUp(provider, credits) {
    if (!Number.isInteger(credits) || credits < 20 || credits > 1000) throw new Error("invalid_amount");
    const topup = { id: nextId("tu"), at: nowIso(), provider, credits, birr: credits * BIRR_PER_CREDIT };
    mutate((state) => {
      state.credits[walletId()] = (state.credits[walletId()] ?? 0) + credits;
      walletOf(state, walletId()).topups.push(topup);
    });
    return delay(topup, 150);
  },

  async setWalletSettings(settings) {
    mutate((state) => {
      const wallet = walletOf(state, walletId());
      wallet.cap = Math.max(0, Math.round(settings.cap));
      wallet.lowAlert = Math.max(0, Math.round(settings.lowAlert));
    });
  },

  async estimateExport(format) {
    const state = getDb();
    const id = walletId();
    const credits = EXPORT_CREDITS[format];
    const used = usageFor(id).filter((u) => u.at.slice(0, 10) >= daysFromToday(-30)).reduce((total, u) => total + u.credits, 0);
    const estimate: CostEstimateDto = {
      action: { id: "doc.export" },
      creditsMin: credits,
      creditsMax: credits,
      balanceAfter: (state.credits[id] ?? 0) - credits,
      capRemaining: walletOf(state, id).cap - used,
    };
    return delay(estimate, 30);
  },

  async createExport(workspaceId, input) {
    const state = getDb();
    const seed = state.workspaces[workspaceId];
    const summary = seed?.artifacts.find((a) => a.id === input.artifactId);
    if (!seed || !summary) throw new Error("not_found");
    const cost = EXPORT_CREDITS[input.format];
    if ((state.credits[walletId()] ?? 0) < cost) throw new Error("insufficient_credits");
    const draft = {
      id: `d-${summary.id}-${input.format}-${input.language}`,
      title: summary.title,
      format: input.format,
      language: input.language,
      artifactId: summary.id,
      artifactTitle: summary.title,
      artifactKind: summary.kind,
      version: summary.version,
      createdAt: daysFromToday(0),
      provenance: summary.stamps,
    };
    const record = { ...draft, hash: await sha256Hex(documentText(draft, seed.name)) };
    mutate((s) => {
      s.credits[walletId()] -= cost;
      const list = (s.exports[workspaceId] ??= []);
      s.exports[workspaceId] = [record, ...list.filter((r) => r.id !== record.id)];
    });
    logActivity(workspaceId, { agent: "concierge", action: { id: "ev.exported", vars: { title: summary.title } }, sources: [summary.title], credits: cost });
    return clone(record);
  },

  // ---- team and consent --------------------------------------------------------------
  async getTeam(workspaceId) {
    return delay(clone(getDb().team[workspaceId] ?? { members: [], consents: [] }), 40);
  },

  async inviteMember(workspaceId, input) {
    const member = { id: nextId("u"), name: input.name, role: input.role, signatory: false, status: "invited" as const };
    mutate((state) => {
      (state.team[workspaceId] ??= { members: [], consents: [] }).members.push(member);
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.invited", vars: { name: input.name } }, sources: ["Team"], credits: 0 });
    return delay(member, 60);
  },

  async revokeConsent(workspaceId, consentId) {
    mutate((state) => {
      const grant = state.team[workspaceId]?.consents.find((c) => c.id === consentId);
      if (grant) {
        grant.revoked = true;
        grant.log.push({ at: nowIso(), what: { id: "consent.log.revoked" } });
      }
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.consentRevoked" }, sources: ["Team"], credits: 0 });
  },

  // ---- settings ------------------------------------------------------------------------
  async getAutonomy() {
    return delay(clone(settingsOf(getDb(), walletId()).autonomy), 30);
  },

  async setAutonomy(skill, level) {
    mutate((state) => {
      const item = settingsOf(state, walletId()).autonomy.find((s) => s.id === skill);
      // The limit is enforced here as well as in the UI: no client can lift a skill past its maximum.
      if (item && level <= item.max) item.level = level;
    });
  },

  async getMemory() {
    const settings = settingsOf(getDb(), walletId());
    return delay(clone({ items: settings.memory, paused: settings.paused }), 30);
  },

  async updateMemory(itemId, text) {
    mutate((state) => {
      const item = settingsOf(state, walletId()).memory.find((m) => m.id === itemId);
      if (item) {
        item.text = text;
        item.source = { id: "mem.src.edited" };
      }
    });
  },

  async forgetMemory(itemId) {
    mutate((state) => {
      const settings = settingsOf(state, walletId());
      settings.memory = settings.memory.filter((m) => m.id !== itemId);
    });
  },

  async setLearningPaused(paused) {
    mutate((state) => {
      settingsOf(state, walletId()).paused = paused;
    });
  },

  async importMemory(text) {
    return delay(candidatesFrom(text).map((c, i) => ({ id: `cand${i}`, ...c })), 80);
  },

  async confirmMemory(candidates) {
    mutate((state) => {
      const settings = settingsOf(state, walletId());
      for (const c of candidates) {
        settings.memory.push({ id: nextId("mem"), topic: c.topic, text: c.text, source: { id: "mem.src.imported" }, status: "unverified", learnedAt: daysFromToday(0) });
      }
    });
  },

  async parseInstruction(text) {
    return delay(parseInstruction(text), 60);
  },

  async listInstructions() {
    return delay(clone(settingsOf(getDb(), walletId()).instructions), 30);
  },

  async saveInstruction(text, policy) {
    mutate((state) => {
      settingsOf(state, walletId()).instructions.push({ id: nextId("si"), text, policy });
    });
  },

  async removeInstruction(instructionId) {
    mutate((state) => {
      const settings = settingsOf(state, walletId());
      settings.instructions = settings.instructions.filter((i) => i.id !== instructionId);
    });
  },

  async listConnectorTokens() {
    return delay(clone(settingsOf(getDb(), walletId()).tokens), 30);
  },

  async createConnectorToken(workspaceId, scope) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const secret = `bzg_${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    const token = { id: nextId("ct"), workspaceId, workspaceName: getDb().workspaces[workspaceId]?.name ?? workspaceId, scope, createdAt: daysFromToday(0), revoked: false, preview: `${secret.slice(0, 8)}…` };
    mutate((state) => {
      settingsOf(state, walletId()).tokens.push(token);
    });
    return delay({ token, secret }, 60);
  },

  async revokeConnectorToken(tokenId) {
    mutate((state) => {
      const token = settingsOf(state, walletId()).tokens.find((t) => t.id === tokenId);
      if (token) token.revoked = true;
    });
  },

  async getNotifications() {
    return delay(clone(settingsOf(getDb(), walletId()).notifications), 30);
  },

  async setNotifications(patch) {
    mutate((state) => {
      const settings = settingsOf(state, walletId());
      settings.notifications = { ...settings.notifications, ...patch };
    });
  },

  // ---- builder: journey, validation, setup ---------------------------------------------
  async getJourney(workspaceId) {
    const role = roleIn(workspaceId);
    void role;
    const state = getDb();
    const seed = state.workspaces[workspaceId];
    const builder = builderOf(state, workspaceId);
    const mission = (state.missions[workspaceId] ?? []).find((m) => m.template === "start" && m.status !== "cancelled") ?? null;
    return delay(
      clone({
        steps: journeySteps(workspaceId),
        nextActions: nextBestActions(seed, flagsFor(workspaceId)),
        mission,
        milestones: builder.milestones,
        runway: runwayOf(currentPersonaSeed().id),
      }),
      60,
    );
  },

  async getValidation(workspaceId) {
    const role = roleIn(workspaceId);
    return delay(clone(validationViewOf(builderOf(getDb(), workspaceId), { manage: canManage(role), log: canLog(role) })), 40);
  },

  async setThresholds(workspaceId, input) {
    requireManage(workspaceId);
    const builder = builderOf(getDb(), workspaceId);
    const round = builder.rounds[builder.rounds.length - 1];
    if (round.evidence.length > 0) throw new Error("thresholds_locked");
    const maxRounds = builder.rounds.length === 1 && input.maxRounds !== undefined ? input.maxRounds : builder.maxRounds;
    if (maxRounds < builder.rounds.length || thresholdsError(input.criteria, maxRounds)) throw new Error("invalid_thresholds");
    mutate((state) => {
      const b = builderOf(state, workspaceId);
      const r = b.rounds[b.rounds.length - 1];
      b.maxRounds = maxRounds;
      if (input.segment !== undefined) r.segment = input.segment.trim();
      r.criteria = input.criteria.map((c, i) => ({ id: `c${i + 1}`, signal: c.signal, minCount: c.minCount, of: c.of, ...(c.signal === "pay" ? { minBirr: c.minBirr } : {}) }));
      r.confirmedAt = null;
    });
    return mockClient.getValidation(workspaceId);
  },

  async confirmThresholds(workspaceId) {
    requireManage(workspaceId);
    const builder = builderOf(getDb(), workspaceId);
    const round = builder.rounds[builder.rounds.length - 1];
    if (!round.confirmedAt) {
      if (thresholdsError(round.criteria, builder.maxRounds)) throw new Error("invalid_thresholds");
      mutate((state) => {
        const b = builderOf(state, workspaceId);
        b.rounds[b.rounds.length - 1].confirmedAt = nowIso();
      });
      logActivity(workspaceId, { agent: "you", action: { id: "ev.thresholdsConfirmed", vars: { n: round.n } }, sources: ["Validate"], credits: 0 });
    }
    return mockClient.getValidation(workspaceId);
  },

  async logEvidence(workspaceId, input) {
    const role = roleIn(workspaceId);
    if (!canLog(role)) throw new Error("forbidden_action");
    const builder = builderOf(getDb(), workspaceId);
    const round = builder.rounds[builder.rounds.length - 1];
    if (!round.confirmedAt) throw new Error("thresholds_not_confirmed");
    const view = validationViewOf(builder, { manage: true, log: true }).rounds[builder.rounds.length - 1];
    const counted = Math.max(...round.criteria.map((c) => c.of));
    if (view.verdict !== "not_enough_evidence" || round.evidence.length >= counted) throw new Error("round_full");
    const who = input.who.trim();
    const note = input.note.trim();
    if (!who || who.length > 80 || note.length > 400) throw new Error("invalid_evidence");
    if (input.payBirr !== null && (!Number.isFinite(input.payBirr) || input.payBirr < 0)) throw new Error("invalid_evidence");
    const by = currentPersonaSeed().name;
    mutate((state) => {
      const b = builderOf(state, workspaceId);
      b.rounds[b.rounds.length - 1].evidence.push({ id: nextId("e"), at: nowIso(), who, problem: input.problem, payBirr: input.payBirr, note, loggedBy: by });
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.interviewLogged", vars: { n: round.evidence.length + 1 } }, sources: ["Validate"], credits: 0 });
    return mockClient.getValidation(workspaceId);
  },

  async startRound(workspaceId, input) {
    requireManage(workspaceId);
    const role = roleIn(workspaceId);
    const view = validationViewOf(builderOf(getDb(), workspaceId), { manage: canManage(role), log: canLog(role) });
    if (!view.canStartRound) throw new Error("round_not_pivot");
    const segment = input.segment.trim();
    if (!segment || segment.length > 120) throw new Error("invalid_segment");
    mutate((state) => {
      const b = builderOf(state, workspaceId);
      const previous = b.rounds[b.rounds.length - 1];
      // The new round starts from the old pass marks, unconfirmed: the builder edits or re-confirms them before any interview.
      b.rounds.push({ n: previous.n + 1, segment, criteria: structuredClone(previous.criteria), confirmedAt: null, evidence: [] });
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.roundStarted", vars: { n: view.rounds.length + 1 } }, sources: ["Validate"], credits: 0 });
    return mockClient.getValidation(workspaceId);
  },

  async getSetup(workspaceId) {
    return delay(clone(setupViewOf(workspaceId)), 50);
  },

  async setEquity(workspaceId, input) {
    requireManage(workspaceId);
    if (equityError(input)) throw new Error("invalid_equity");
    mutate((state) => {
      builderOf(state, workspaceId).equity = structuredClone(input);
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.equitySaved" }, sources: ["Setup"], credits: 0 });
    return mockClient.getSetup(workspaceId);
  },

  async recordMilestone(workspaceId, input) {
    requireManage(workspaceId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date > daysFromToday(0)) throw new Error("invalid_date");
    const builder = builderOf(getDb(), workspaceId);
    const has = (kind: string) => builder.milestones.some((m) => m.kind === kind);
    if (input.kind === "designation_decided" && !has("designation_applied")) throw new Error("milestone_order");
    const by = currentPersonaSeed().name;
    mutate((state) => {
      const b = builderOf(state, workspaceId);
      b.milestones = [...b.milestones.filter((m) => m.kind !== input.kind), { kind: input.kind, date: input.date, by }].sort((a, c) => a.date.localeCompare(c.date));
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.milestone", vars: { what: `@bld.ms.${input.kind}` } }, sources: ["Setup"], credits: 0 });
    return mockClient.getSetup(workspaceId);
  },

  async buildDesignationPack(workspaceId) {
    requireManage(workspaceId);
    const state = getDb();
    const seed = state.workspaces[workspaceId];
    const builder = builderOf(state, workspaceId);
    const existing = (state.exports[workspaceId] ?? []).find((d) => d.id === builder.packId);
    if (existing) return clone(existing);
    const summary = seed.artifacts.find((a) => a.kind === "profile");
    if (!summary) throw new Error("not_found");
    const cost = EXPORT_CREDITS.pdf;
    if ((state.credits[walletId()] ?? 0) < cost) throw new Error("insufficient_credits");
    const draft = {
      id: `d-${workspaceId}-designation-pack`,
      title: "Designation pack",
      format: "pdf" as const,
      language: currentPersonaSeed().language,
      artifactId: summary.id,
      artifactTitle: summary.title,
      artifactKind: summary.kind,
      version: summary.version,
      createdAt: daysFromToday(0),
      provenance: summary.stamps,
    };
    const record = { ...draft, hash: await sha256Hex(documentText(draft, seed.name)) };
    mutate((s) => {
      s.credits[walletId()] -= cost;
      s.exports[workspaceId] = [record, ...(s.exports[workspaceId] ?? []).filter((r) => r.id !== record.id)];
      builderOf(s, workspaceId).packId = record.id;
    });
    logActivity(workspaceId, { agent: "setup", action: { id: "ev.designationPack" }, sources: [summary.title], credits: cost });
    return clone(record);
  },

  // ---- choose your AI --------------------------------------------------------------------
  async getAiSettings(workspaceId) {
    const role = roleIn(workspaceId);
    return delay(clone(toSettings(aiOf(getDb(), workspaceId), canManage(role), nowIso())), 30);
  },

  async setAiMode(workspaceId, mode, deviceId) {
    requireManage(workspaceId);
    const state = getDb();
    const current = aiOf(state, workspaceId);
    if (mode === "own_key" && current.credential?.status !== "active") throw new Error("credential_required");
    if (mode === "device") {
      const device = devicesOf(state, currentPersonaSeed().id).find((d) => d.id === deviceId && !d.revoked);
      if (!device) throw new Error("device_required");
    }
    mutate((s) => {
      const ai = aiOf(s, workspaceId);
      ai.mode = mode;
      ai.deviceId = mode === "device" ? (deviceId ?? null) : null;
      ai.modelCheck = checkForState(ai, nowIso());
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.aiMode", vars: { mode: `@ai.mode.${mode}` } }, sources: ["Settings"], credits: 0 });
    return mockClient.getAiSettings(workspaceId);
  },

  async saveCredential(workspaceId, input) {
    requireManage(workspaceId);
    // The key is read here and reduced to its last four characters. It is not stored, logged or returned.
    const credential = credentialFrom(input, daysFromToday(0));
    mutate((s) => {
      const ai = aiOf(s, workspaceId);
      ai.credential = credential;
      ai.mode = "own_key";
      ai.deviceId = null;
      ai.modelCheck = checkForState(ai, nowIso());
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.aiKeySaved", vars: { provider: `@ai.provider.${input.provider}` } }, sources: ["Settings"], credits: 0 });
    return mockClient.getAiSettings(workspaceId);
  },

  async removeCredential(workspaceId) {
    requireManage(workspaceId);
    mutate((s) => {
      const ai = aiOf(s, workspaceId);
      ai.credential = null;
      if (ai.mode === "own_key") {
        ai.mode = "managed";
        ai.modelCheck = checkForState(ai, nowIso());
      }
    });
    logActivity(workspaceId, { agent: "you", action: { id: "ev.aiKeyRemoved" }, sources: ["Settings"], credits: 0 });
    return mockClient.getAiSettings(workspaceId);
  },

  async runModelCheck(workspaceId) {
    requireManage(workspaceId);
    mutate((s) => {
      const ai = aiOf(s, workspaceId);
      ai.modelCheck = checkForState(ai, nowIso());
    });
    return mockClient.getAiSettings(workspaceId);
  },

  async createPairingCode() {
    const pairing = newPairingCode(getDb().counter + pairingCodes.size + 1);
    pairingCodes.set(pairing.code, currentPersonaSeed().id);
    return delay(pairing, 40);
  },

  async listDevices() {
    return delay(
      clone(devicesOf(getDb(), currentPersonaSeed().id).filter((d) => !d.revoked).map((d) => ({ id: d.id, name: d.name, endpoint: d.endpoint, models: d.models, online: d.online, lastSeenAt: d.lastSeenAt }))),
      30,
    );
  },

  async revokeDevice(deviceId) {
    mutate((s) => {
      const personaId = currentPersonaSeed().id;
      const device = devicesOf(s, personaId).find((d) => d.id === deviceId);
      if (!device) return;
      device.revoked = true;
      // A workspace that used this computer keeps the "your computer" mode with nothing paired: its work waits, it never falls back to a paid model.
      for (const membership of s.personas[personaId]?.memberships ?? []) {
        const ai = aiOf(s, membership.ws);
        if (ai.mode === "device" && ai.deviceId === deviceId) {
          ai.deviceId = null;
          ai.modelCheck = null;
        }
      }
    });
  },

  async simulatePairing(code) {
    const personaId = currentPersonaSeed().id;
    if (pairingCodes.get(code) !== personaId) throw new Error("code_invalid");
    pairingCodes.delete(code);
    const device = demoDevice(nextId("dev"), nowIso());
    mutate((s) => {
      devicesOf(s, personaId).push(device);
    });
    const { revoked, ...shown } = device;
    void revoked;
    return delay(clone(shown), 80);
  },

  async simulateDeviceOnline(deviceId, online) {
    mutate((s) => {
      const device = devicesOf(s, currentPersonaSeed().id).find((d) => d.id === deviceId);
      if (device) {
        device.online = online;
        if (online) device.lastSeenAt = nowIso();
      }
    });
  },

  // ---- partner portal ----------------------------------------------------------------
  async getPartnerOverview(orgId) {
    const state = getDb();
    const org = state.workspaces[orgId];
    if (!org || org.type !== "partner") throw new Error("not_found");
    const calls = state.calls[orgId] ?? [];
    const open = calls.filter((c) => c.status === "open");
    return delay(
      clone({
        kind: org.partnerKind!,
        openCalls: open.map(summaryOfCall),
        // The funder's review queue is the demo applications; a programme counts its open calls' applications.
        awaitingReview: org.partnerKind === "funder" ? 3 : open.reduce((total, c) => total + c.applications, 0),
        ventures: (VENTURES_SEED[orgId] ?? []).length,
        members: (state.partnerMembers[orgId] ?? []).length,
      }),
      60,
    );
  },

  async listCalls(orgId) {
    return delay(clone((getDb().calls[orgId] ?? []).map(summaryOfCall)), 40);
  },

  async getCall(orgId, callId) {
    const call = (getDb().calls[orgId] ?? []).find((c) => c.id === callId);
    if (!call) throw new Error("not_found");
    const versions = await Promise.all(call.versions.map(async (v) => ({ ...v, hash: await callHash(call.id, v.v, v.weights, call.deadline) })));
    return clone({ ...call, versions });
  },

  async publishCall(orgId, callId, input) {
    const call = (getDb().calls[orgId] ?? []).find((c) => c.id === callId);
    if (!call) throw new Error("not_found");
    if (validatePublish(input.weights, input.deadline, input.languages) !== "ok") throw new Error("invalid_call");
    mutate((state) => {
      const target = state.calls[orgId].find((c) => c.id === callId)!;
      target.versions.push({ v: target.versions.length + 1, publishedAt: daysFromToday(0), note: input.note, hash: "", weights: { ...input.weights } });
      target.grid = CRITERIA.map((id) => ({ id, label: { id: `call.crit.${id}` }, weight: input.weights[id] }));
      target.deadline = input.deadline;
      target.languages = input.languages;
      target.status = "open";
    });
    logActivity(orgId, { agent: "funding", action: { id: "ev.callPublished", vars: { title: call.title } }, sources: [call.title], credits: 0 });
    return mockClient.getCall(orgId, callId);
  },

  async listVentures(orgId) {
    const state = getDb();
    return delay(
      clone(
        (VENTURES_SEED[orgId] ?? []).map(({ workspaceId, sharesReadiness, ...venture }) => ({
          ...venture,
          readiness: sharesReadiness && state.workspaces[workspaceId] ? readinessOf(state.workspaces[workspaceId]).score : null,
        })),
      ),
      40,
    );
  },

  async listPartnerMembers(orgId) {
    return delay(clone(getDb().partnerMembers[orgId] ?? []), 30);
  },

  async invitePartnerMember(orgId, input) {
    const member = { id: nextId("pm"), name: input.name, role: input.role, status: "invited" as const };
    mutate((state) => {
      (state.partnerMembers[orgId] ??= []).push(member);
    });
    return delay(member, 60);
  },

  // ---- activity --------------------------------------------------------------------
  async listActivity(workspaceId) {
    return delay([...clone(getDb().activity[workspaceId] ?? [])].sort((a, b) => b.at.localeCompare(a.at)), 40);
  },
};
