/*
 * The BizzAgent API contract the prototype is built on (docs/engineering/api.md).
 * `mockClient` implements it over fictional seed data; PR D adds `httpClient`
 * and checks it against OpenAPI-generated types.
 *
 * Differences from the HTTP contract, for the prototype only: text the backend
 * would localise is returned as a message id plus variables (`Msg`) and
 * translated in the UI.
 */

import type { Stage } from "@/components/ds/fidel-journey";
import { AI_MODES, AI_PROVIDERS, type AiMode, type AiProvider } from "@/lib/ai-mode";
import type { FieldStatus, Lang } from "@/lib/types";

export type { Lang, Stage };

// ---------------------------------------------------------------------------
// Shared
// ---------------------------------------------------------------------------

export interface Msg {
  id: string;
  vars?: Record<string, string | number>;
}

export type FieldStatusCounts = {
  established: number;
  unverified: number;
  missing: number;
  contradictory: number;
};

// ---------------------------------------------------------------------------
// Accounts, workspaces, roles
// ---------------------------------------------------------------------------

export type WorkspaceType = "explorer" | "team" | "business" | "collective" | "partner";

export type LegalForm =
  | "informal"
  | "sole_proprietorship"
  | "one_member_plc"
  | "plc"
  | "share_company"
  | "general_partnership"
  | "limited_partnership"
  | "other"
  | "cooperative"
  | "association_cso"
  | "ngo"
  | "savings_group";

export type PartnerKind = "funder" | "program" | "support_org";

export type Role =
  | "owner"
  | "co_founder"
  | "manager"
  | "finance"
  | "member"
  | "helper"
  | "advisor"
  | "viewer"
  | "org_admin"
  | "program_manager"
  | "reviewer"
  | "mentor"
  | "platform_admin"
  | "content_reviewer"
  | "moderator";

export interface WorkspaceSummary {
  id: string;
  name: string;
  type: WorkspaceType;
  legalForm?: LegalForm;
  partnerKind?: PartnerKind;
  role: Role;
  /** Only authorised signatories can tick declarations and submit. */
  signatory: boolean;
  stage?: Stage;
}

export interface Persona {
  id: string;
  name: string;
  /** Developer-only description shown in the prototype's persona switcher. */
  blurb: string;
  language: Lang;
  kind: "venture" | "partner";
  workspaces: WorkspaceSummary[];
}

export interface Me {
  personaId: string;
  name: string;
  language: Lang;
  workspaces: WorkspaceSummary[];
  credits: number;
  /** Real accounts only. */
  email?: string;
  canSendMail?: boolean;
  /** An address whose link was not opened yet: the account's own, or the one it moves to. */
  unconfirmedEmail?: string | null;
}

export interface CreateAccountInput {
  phone: string;
  language: Lang;
  path: WorkspaceType;
  legalForm?: LegalForm;
  partnerKind?: PartnerKind;
  name?: string;
  /** Facts gathered by the onboarding interview (each confirmed by read-back). */
  profile?: { business?: string; activity?: string; town?: string; staff?: number };
}

// ---------------------------------------------------------------------------
// Artifacts (summary; detail shapes are added with each artifact view)
// ---------------------------------------------------------------------------

export type ArtifactKind =
  | "profile"
  | "legal"
  | "launch"
  | "idea"
  | "validation"
  | "market"
  | "entry"
  | "finance"
  | "proposal"
  | "accelerator"
  | "growth"
  | "explainer"
  | "hiring";

export interface ArtifactSummary {
  id: string;
  kind: ArtifactKind;
  title: string;
  version: number;
  /** 0..1 */
  completeness: number;
  stamps: FieldStatusCounts;
  updatedAt: string;
  producedBy?: { agent: string; missionId?: string };
}

// ---------------------------------------------------------------------------
// Home and the journey planner
// ---------------------------------------------------------------------------

export interface NextAction {
  id: string;
  title: Msg;
  /** Why this action: always names the gap, deadline or approval behind it. */
  why: Msg;
  href: string;
  skill: string;
  highlight?: boolean;
}

export interface Deadline {
  id: string;
  title: string;
  /** ISO date (Gregorian). The UI shows it as a DualDate. */
  iso: string;
}

export interface HomeData {
  workspace: WorkspaceSummary;
  stage: Stage;
  nextActions: NextAction[];
  inboxCount: number;
  missions: MissionSummary[];
  deadlines: Deadline[];
  recent: ArtifactSummary[];
}

export interface MissionSummary {
  id: string;
  title: Msg;
  status: "planned" | "running" | "waiting" | "done" | "paused";
  progress: { done: number; total: number };
  nextStep?: Msg;
}

// ---------------------------------------------------------------------------
// Calculations (shared by sheets and artifacts)
// ---------------------------------------------------------------------------

export interface CalcStepDto {
  label: string;
  op?: "+" | "−" | "×" | "÷" | "=";
  value: number;
  input?: string;
  unit?: "birr" | "percent" | "count" | "months";
}

export interface CalcResultDto {
  value: number;
  unit: "birr" | "percent" | "count" | "months";
  steps: CalcStepDto[];
  warnings: string[];
}

export interface CostEstimateDto {
  action: Msg;
  creditsMin: number;
  creditsMax: number;
  balanceAfter: number;
  capRemaining: number | null;
}

// ---------------------------------------------------------------------------
// Conversations (concierge)
// ---------------------------------------------------------------------------

export type TalkTopic = "general" | "numbers" | "idea" | "setup" | "entry";

export type Turn =
  | { id: string; role: "agent"; msg: Msg }
  | { id: string; role: "user"; text: string; via: "voice" | "text" }
  | { id: string; role: "stage"; msg: Msg };

export type Pending =
  | { kind: "ask"; prompt: Msg; why?: Msg; sample?: Msg; field: string }
  | { kind: "readback"; text: Msg | string; field: string }
  | { kind: "cost"; estimate: CostEstimateDto }
  | { kind: "choice"; options: { id: string; label: Msg; href?: string }[] }
  | null;

export interface SheetMargin {
  kind: "margin";
  inputs: { price: number; cost: number };
  base: CalcResultDto;
  whatIf?: { price: number; result: CalcResultDto };
}

export interface SheetIdea {
  kind: "idea";
  version: number;
  approved: boolean;
  fields: { key: "oneLiner" | "customer" | "problem" | "solution" | "alternatives"; value: string | null; status: FieldStatus }[];
}

export interface SheetEntry {
  kind: "entry";
  market: string;
  rows: { key: string; value: Msg | string; status: FieldStatus; demo?: boolean }[];
  competitors: { name: string; reach: "global" | "local"; source: string }[];
}

export interface SheetAdvisor {
  kind: "advisor";
  owners?: string;
  questions: Msg[];
}

export type Sheet = SheetMargin | SheetIdea | SheetEntry | SheetAdvisor;

export interface Conversation {
  id: string;
  workspaceId: string;
  topic: TalkTopic;
  turns: Turn[];
  pending: Pending;
  sheet: Sheet | null;
  /** Increments whenever the sheet changes (the UI badges the Sheet tab). */
  sheetVersion: number;
  canUndo: boolean;
}

export type ConversationEvent =
  | { type: "text"; text: string; via: "voice" | "text" }
  | { type: "confirm" }
  | { type: "fix" }
  | { type: "choose"; id: string }
  | { type: "costConfirm" }
  | { type: "costCancel" }
  | { type: "undo" };

// ---------------------------------------------------------------------------
// Inbox (approvals and questions)
// ---------------------------------------------------------------------------

export type InboxKind = "submit" | "share" | "send" | "publish" | "spend" | "advisor" | "ask";

export interface InboxItem {
  id: string;
  type: "approval" | "question";
  kind: InboxKind;
  title: Msg | string;
  why: Msg | string;
  evidence: { label: string; status: FieldStatus }[];
  cost?: CostEstimateDto;
  /** Minutes the user can undo after approving; absent when the action cannot be undone. */
  undoMinutes?: number;
  missionId?: string;
  /** For questions: how many tasks answering it unblocks. */
  unblocks?: number;
  status: "pending" | "approved" | "declined";
  decidedVia?: "tap" | "voice";
  /** For questions: a sample answer used by the prototype's voice input. */
  sample?: string;
  answer?: string;
}

// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

export const MISSION_TEMPLATES = ["start", "designate", "funded", "register", "launch", "accelerator", "market", "validate", "hire", "monthly"] as const;

export type MissionTemplate = (typeof MISSION_TEMPLATES)[number];

export type MissionStatus = "planned" | "running" | "waiting" | "done" | "paused" | "cancelled";

export type TaskStatus = "done" | "running" | "waiting" | "pending";

export interface MissionTask {
  id: string;
  /** Step vocabulary id, translated as `mstep.<step>`. */
  step: string;
  owner: string;
  status: TaskStatus;
  /** A step that needs the user's approval before it can run. */
  approval?: boolean;
  verifiers?: { name: "grounding" | "rules" | "language" | "policy"; result: "pass" | "revised" | "unverified" }[];
  artifactId?: string;
  /** ISO date (Gregorian) the step should be done by. The UI shows it as a DualDate. */
  due?: string;
  /** The team member who owns a step that waits for a person (a member name from the team list). */
  assignee?: string;
}

export interface Mission {
  id: string;
  workspaceId: string;
  template: MissionTemplate;
  title: Msg | string;
  status: MissionStatus;
  tasks: MissionTask[];
  estimate: CostEstimateDto;
  spent: number;
  forkedFrom?: string;
}

export interface MissionsApi {
  listMissions(workspaceId: string): Promise<Mission[]>;
  getMission(workspaceId: string, missionId: string): Promise<Mission>;
  planMission(workspaceId: string, input: { template?: MissionTemplate; goal?: string }): Promise<Mission>;
  startMission(workspaceId: string, missionId: string): Promise<Mission>;
  setMissionStatus(workspaceId: string, missionId: string, status: "paused" | "running" | "cancelled"): Promise<Mission>;
  forkMission(workspaceId: string, missionId: string): Promise<Mission>;
}

// ---------------------------------------------------------------------------
// Activity log
// ---------------------------------------------------------------------------

export interface ActivityEvent {
  id: string;
  /** ISO date-time. */
  at: string;
  agent: string;
  action: Msg | string;
  sources: string[];
  approval?: { by: string; via: "tap" | "voice" };
  credits: number;
  missionId?: string;
}

// ---------------------------------------------------------------------------
// Business File: artifact details
// ---------------------------------------------------------------------------

/** A source shown as a CitationSlip. Every research or legal row has one, or says it has none. */
export interface Citation {
  title: string;
  /** Domain or pack entry id. */
  origin: string;
  retrieved?: string;
  url?: string;
  /** The sentence of the source the statement relies on. */
  excerpt?: string;
  /** Prototype data is fictional and marked as such. */
  demo: boolean;
  verified: boolean;
}

export interface FieldRow {
  key: Msg | string;
  value: Msg | string;
  status: FieldStatus;
  source?: Msg | string;
}

export interface ChecklistItem {
  id: string;
  text: Msg;
  done: boolean;
  status: FieldStatus;
  /** `null` means "no verified answer": the UI says so instead of guessing. */
  citation: Citation | null;
}

export interface IdeaVersion {
  n: number;
  approved: boolean;
  fields: Record<"oneLiner" | "customer" | "problem" | "solution" | "alternatives", string>;
}

export interface Assumption {
  id: string;
  text: string;
  /** 1..5 each; risk = impact × uncertainty (computed by the rubric, never by the model). */
  impact: number;
  uncertainty: number;
  confidence: "assumed" | "tested";
  experiment?: string;
}

export interface Competitor {
  name: string;
  reach: "global" | "local";
  note: string;
  citation: Citation;
}

export interface RubricRow {
  criterion: Msg;
  weight: number;
  /** 1..5 */
  score: number;
  status: FieldStatus;
}

export interface AcceleratorQuestion {
  id: string;
  prompt: string;
  limit: number;
  draft: string;
  /** The artifacts every claim in the draft traces to. */
  claims: { label: string; kind: ArtifactKind }[];
}

export interface ExplainerClause {
  id: string;
  page: number;
  /** A quoted span of the (fictional) document. */
  quote: string;
  kind: "obligation" | "date" | "money" | "term" | "risk";
  explanation: Msg;
  redFlag: boolean;
  action?: "calendar" | "expert" | "task";
  done?: "calendar" | "expert" | "task";
}

export interface Candidate {
  id: string;
  /** Fictional first name only; screening shows no photo and no protected attributes. */
  name: string;
  criteria: { criterion: Msg; weight: number; score: number; quote: string }[];
}

export interface Objective {
  id: string;
  title: Msg;
  kpis: { label: Msg; value: number; unit: "birr" | "percent" | "count"; basis: "ledger" | "target" }[];
  initiatives: Msg[];
}

interface ArtifactBase {
  id: string;
  title: string;
  version: number;
  updatedAt: string;
  completeness: number;
  stamps: FieldStatusCounts;
  producedBy?: { agent: string; missionId?: string };
}

export type ArtifactDetail = ArtifactBase &
  (
    | { kind: "profile"; rows: FieldRow[] }
    | {
        kind: "finance";
        inputs: { label: Msg; value: number; unit: "birr" | "percent" | "count"; status: FieldStatus; source: Msg }[];
        results: { id: string; label: Msg; calc: CalcResultDto }[];
        whatIf: { price: number; cost: number } | null;
        cashFlow?: { month: string; inflow: number; outflow: number; balance: number }[];
      }
    | { kind: "legal"; form: LegalForm; reasons: Msg[]; steps: ChecklistItem[] }
    | { kind: "launch"; legal: ChecklistItem[]; technical: ChecklistItem[] }
    | { kind: "idea"; versions: IdeaVersion[] }
    | { kind: "validation"; assumptions: Assumption[]; interviews: { id: string; who: string; learned: string }[] }
    | {
        kind: "market";
        market: string;
        sizing: CalcResultDto;
        sizingInputs: { label: Msg; value: number; unit: "birr" | "percent" | "count" }[];
        competitors: Competitor[];
        gaps: { dimension: Msg; note: string }[];
      }
    | {
        kind: "entry";
        market: string;
        rubric: RubricRow[];
        attractiveness: CalcResultDto;
        entryMode: { id: string; reasons: Msg[] };
        costToEnter: CalcResultDto;
        breakEven: CalcResultDto;
        requirements: { text: Msg; citation: Citation | null }[];
      }
    | { kind: "proposal"; funder: string; call: string; provisionalScore: number | null; gaps: number; submitted: boolean; href: string }
    | { kind: "accelerator"; programme: string; deadline: string; questions: AcceleratorQuestion[] }
    | { kind: "explainer"; document: string; summary: Msg; clauses: ExplainerClause[] }
    | {
        kind: "hiring";
        role: string;
        jd: Record<Lang, string>;
        candidates: Candidate[];
      }
    | { kind: "growth"; objectives: Objective[] }
  );

export type CalcName = "margin" | "markup" | "breakEven";

export interface ArtifactsApi {
  listArtifacts(workspaceId: string): Promise<ArtifactSummary[]>;
  getArtifact(workspaceId: string, artifactId: string): Promise<ArtifactDetail>;
  calc(name: CalcName, inputs: Record<string, number>): Promise<CalcResultDto>;
  approveIdea(workspaceId: string, artifactId: string, version: number): Promise<ArtifactDetail>;
  toggleChecklistItem(workspaceId: string, artifactId: string, itemId: string, done: boolean): Promise<ArtifactDetail>;
  saveDraft(workspaceId: string, artifactId: string, questionId: string, text: string): Promise<ArtifactDetail>;
  explainerAction(workspaceId: string, artifactId: string, clauseId: string, action: NonNullable<ExplainerClause["action"]>): Promise<ArtifactDetail>;
}

// ---------------------------------------------------------------------------
// Opportunities
// ---------------------------------------------------------------------------

export const OPPORTUNITY_TYPES = [
  "grant_call",
  "incubator",
  "accelerator",
  "investor",
  "hackathon",
  "competition",
  "fellowship",
  "tender",
  "trade_fair",
  "loan_product",
] as const;

export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];

export const PIPELINE_STAGES = ["found", "shortlisted", "preparing", "submitted", "outcome"] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export interface Opportunity {
  id: string;
  type: OpportunityType;
  title: string;
  provider: string;
  /** ISO date, or null for a rolling opportunity. */
  deadline: string | null;
  daysLeft: number | null;
  closingSoon: boolean;
  benefit: string;
  languages: Lang[];
  source: { kind: "platform" | "curated" | "discovered"; domain: string; retrieved: string };
  onPlatform: boolean;
  /** Deterministic: "likely" means a fact it rests on is still unverified. */
  eligibility: { state: "eligible" | "likely" | "not"; reasons: Msg[]; confirm: Msg[] };
  fit: Msg[];
  /** Scam-guard reasons; empty when nothing was flagged. */
  scam: Msg[];
  requirements: { text: Msg; kind: ArtifactKind; status: FieldStatus; artifactId?: string }[];
  stage: PipelineStage | null;
  demo: true;
}

export interface OpportunityFilters {
  type?: OpportunityType;
  closingSoon?: boolean;
}

export interface OpportunitiesApi {
  listOpportunities(workspaceId: string, filters?: OpportunityFilters): Promise<Opportunity[]>;
  getOpportunity(workspaceId: string, opportunityId: string): Promise<Opportunity>;
  setPipelineStage(workspaceId: string, opportunityId: string, stage: PipelineStage | null): Promise<Opportunity>;
  reportOpportunity(workspaceId: string, opportunityId: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// Funding readiness, common application, passport and document verification
// ---------------------------------------------------------------------------

export interface ReadinessComponent {
  id: "evidence" | "ledger" | "documents" | "legal" | "consistency";
  points: number;
  max: number;
  note: Msg;
}

export interface ReadinessAction {
  id: string;
  title: Msg;
  /** Points the score would gain if this were done. */
  raises: number;
  href: string;
}

export interface Readiness {
  score: number;
  components: ReadinessComponent[];
  /** The three that raise the score most, never more. */
  actions: ReadinessAction[];
}

export interface CommonField {
  id: string;
  label: Msg;
  status: FieldStatus;
  source: Msg;
  /** Ids of the calls whose form asks for this answer. */
  requiredBy: string[];
}

export interface CommonApplication {
  calls: { id: string; title: string }[];
  fields: CommonField[];
}

export interface PassportShare {
  id: string;
  token: string;
  scope: "basic" | "full";
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
  /** Worked out by the API from the dates and the revoke switch. */
  state: "ok" | "expired" | "revoked";
  views: { at: string; who: Msg }[];
}

export interface PassportData {
  business: string;
  facts: FieldRow[];
  shares: PassportShare[];
}

export type SharedPassport =
  | { state: "ok"; business: string; facts: FieldRow[]; expiresAt: string }
  | { state: "expired" | "revoked" | "unknown" };

export type DocumentFormat = "docx" | "pdf" | "xlsx" | "json";

export interface DocumentRecord {
  id: string;
  title: string;
  format: DocumentFormat;
  language: Lang;
  artifactId: string;
  artifactTitle: string;
  artifactKind: ArtifactKind;
  version: number;
  createdAt: string;
  /** SHA-256 of the file, hex. The footer shows the first 12 characters. */
  hash: string;
  provenance: FieldStatusCounts;
}

/** What the public verification page may show: the issuer's name only, never the content. */
export interface PublicDocument {
  id: string;
  title: string;
  issuer: string;
  format: DocumentFormat;
  createdAt: string;
  provenance: FieldStatusCounts;
  verifiers: ("grounding" | "rules" | "language")[];
}

export interface TrustApi {
  getReadiness(workspaceId: string): Promise<Readiness>;
  getCommonApplication(workspaceId: string): Promise<CommonApplication>;
  getPassport(workspaceId: string): Promise<PassportData>;
  createShare(workspaceId: string, input: { scope: PassportShare["scope"]; days: number }): Promise<PassportShare>;
  revokeShare(workspaceId: string, shareId: string): Promise<void>;
  /** Public: opens a shared Passport by its token and records the view. */
  openSharedPassport(token: string): Promise<SharedPassport>;
  listDocuments(workspaceId: string): Promise<DocumentRecord[]>;
  /** The text of the prototype's sample file for a document (a real export would be DOCX, PDF or XLSX). */
  getDocumentText(documentId: string): Promise<string>;
  /** Public: summary for the verification page, or null when there is no such document. */
  getPublicDocument(documentId: string): Promise<PublicDocument | null>;
  /** Public: compares the SHA-256 of a file the visitor holds with the one recorded at export. */
  verifyDocument(documentId: string, sha256: string): Promise<"match" | "altered">;
}

// ---------------------------------------------------------------------------
// Money: business ledger, statement import, personal space
// ---------------------------------------------------------------------------

export const LEDGER_CATEGORIES = ["sales", "materials", "wages", "rent", "transport", "utilities", "other"] as const;

export type LedgerCategory = (typeof LEDGER_CATEGORIES)[number];

/** Where a ledger line came from. Statement and receipt lines are established; a voice entry is only the user's word. */
export type LedgerSource = "voice" | "statement" | "receipt" | "manual";

export interface LedgerEntry {
  id: string;
  date: string;
  description: string;
  /** Positive is money in, negative is money out. */
  amount: number;
  category: LedgerCategory;
  source: LedgerSource;
}

export interface MoneyView {
  entries: LedgerEntry[];
  months: { month: string; inflow: number; outflow: number }[];
  kpis: { id: "in" | "out" | "profit" | "margin"; label: Msg; calc: CalcResultDto }[];
}

export interface ImportRow {
  id: string;
  date: string;
  description: string;
  amount: number;
  /** A rule suggests the category; the user must confirm it before it is saved. */
  category: LedgerCategory;
  duplicate: boolean;
}

export type ImportPreview = { ok: true; rows: ImportRow[] } | { ok: false; reason: "columns" | "empty"; headers: string[] };

export type ImportInput =
  | { kind: "sample" }
  | { kind: "csv"; text: string; columns?: { date: string; amount: string; description: string } };

export interface PersonalMoney {
  budget: { income: number; lines: { label: string; amount: number }[]; left: CalcResultDto };
  goals: { id: string; title: string; target: number; saved: number; monthly: number; months: CalcResultDto }[];
  netWorth: { assets: { label: string; amount: number }[]; liabilities: { label: string; amount: number }[]; calc: CalcResultDto };
  ownersPay: { pay: number; businessProfit: number | null };
  separate: { id: string; text: Msg; done: boolean }[];
}

export interface MoneyApi {
  getMoney(workspaceId: string): Promise<MoneyView>;
  previewImport(workspaceId: string, input: ImportInput): Promise<ImportPreview>;
  commitImport(workspaceId: string, rows: { id: string; category: LedgerCategory }[]): Promise<{ added: number; skipped: number }>;
  /** The personal space has no workspace: only the signed-in person can read it. */
  getPersonalMoney(): Promise<PersonalMoney>;
  togglePersonalCheck(itemId: string, done: boolean): Promise<void>;
}

// ---------------------------------------------------------------------------
// Wallet, documents and export
// ---------------------------------------------------------------------------

export type PaymentProvider = "chapa" | "telebirr" | "card";

export interface TopUp {
  id: string;
  at: string;
  provider: PaymentProvider;
  credits: number;
  birr: number;
}

export interface WalletView {
  balance: number;
  cap: number;
  capUsed: number;
  lowAlert: number;
  topups: TopUp[];
  price: { version: string; effective: string; birrPerCredit: number; items: { action: Msg; unit: Msg; credits: number }[] };
}

export interface UsageRow {
  id: string;
  at: string;
  workspaceId: string;
  workspace: string;
  agent: string;
  action: Msg | string;
  credits: number;
  missionId?: string;
}

export interface ExportInput {
  artifactId: string;
  format: DocumentFormat;
  language: Lang;
}

export interface WalletApi {
  getWallet(): Promise<WalletView>;
  listUsage(): Promise<UsageRow[]>;
  topUp(provider: PaymentProvider, credits: number): Promise<TopUp>;
  setWalletSettings(settings: { cap: number; lowAlert: number }): Promise<void>;
  estimateExport(format: DocumentFormat): Promise<CostEstimateDto>;
  createExport(workspaceId: string, input: ExportInput): Promise<DocumentRecord>;
}

// ---------------------------------------------------------------------------
// Team and consent
// ---------------------------------------------------------------------------

export interface Member {
  id: string;
  name: string;
  role: Role;
  signatory: boolean;
  status: "active" | "invited";
}

export interface ConsentGrant {
  id: string;
  grantee: string;
  scope: Msg;
  artifacts: string[];
  expiresAt: string;
  revoked: boolean;
  log: { at: string; what: Msg }[];
}

export interface TeamData {
  members: Member[];
  consents: ConsentGrant[];
}

export interface TeamApi {
  getTeam(workspaceId: string): Promise<TeamData>;
  inviteMember(workspaceId: string, input: { name: string; role: Role }): Promise<Member>;
  revokeConsent(workspaceId: string, consentId: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// Settings: autonomy, memory, standing instructions, connectors, notifications
// ---------------------------------------------------------------------------

export type AutonomyLevel = 0 | 1 | 2 | 3;

export interface AutonomySkill {
  id: string;
  level: AutonomyLevel;
  /** Highest level this skill may be set to. Signing, submitting and paying others are never L3. */
  max: AutonomyLevel;
}

export interface MemoryItem {
  id: string;
  topic: "business" | "goals" | "people" | "preferences";
  text: string;
  source: Msg;
  status: FieldStatus;
  learnedAt: string;
}

export interface MemoryView {
  items: MemoryItem[];
  paused: boolean;
}

export interface MemoryCandidate {
  id: string;
  topic: MemoryItem["topic"];
  text: string;
}

export type Policy =
  | { kind: "alert"; what: string; maxBirr: number | null }
  | { kind: "draft"; minFit: number }
  | { kind: "budget"; credits: number };

export type ParsedInstruction = { ok: true; policy: Policy } | { ok: false };

export interface StandingInstruction {
  id: string;
  text: string;
  policy: Policy;
}

export interface ConnectorToken {
  id: string;
  workspaceId: string;
  workspaceName: string;
  scope: "read" | "write";
  createdAt: string;
  revoked: boolean;
  /** Only the first characters; the full secret is shown once, when it is created. */
  preview: string;
}

export interface NotificationSettings {
  web: boolean;
  weekly: boolean;
  quiet: { from: string; to: string };
}

export interface SettingsApi {
  getAutonomy(): Promise<AutonomySkill[]>;
  setAutonomy(skill: string, level: AutonomyLevel): Promise<void>;
  getMemory(): Promise<MemoryView>;
  updateMemory(itemId: string, text: string): Promise<void>;
  forgetMemory(itemId: string): Promise<void>;
  setLearningPaused(paused: boolean): Promise<void>;
  /** Turns pasted text from another assistant into candidates. Nothing is saved until the user confirms. */
  importMemory(text: string): Promise<MemoryCandidate[]>;
  confirmMemory(candidates: MemoryCandidate[]): Promise<void>;
  parseInstruction(text: string): Promise<ParsedInstruction>;
  listInstructions(): Promise<StandingInstruction[]>;
  saveInstruction(text: string, policy: Policy): Promise<void>;
  removeInstruction(instructionId: string): Promise<void>;
  listConnectorTokens(): Promise<ConnectorToken[]>;
  createConnectorToken(workspaceId: string, scope: ConnectorToken["scope"]): Promise<{ token: ConnectorToken; secret: string }>;
  revokeConnectorToken(tokenId: string): Promise<void>;
  getNotifications(): Promise<NotificationSettings>;
  setNotifications(patch: Partial<NotificationSettings>): Promise<void>;
}

// ---------------------------------------------------------------------------
// Builder: journey, validation and setup (docs/product/slice-builder.md)
// ---------------------------------------------------------------------------

export type Verdict = "go" | "pivot" | "stop" | "not_enough_evidence";

export type ThresholdSignal = "problem" | "pay";

/** One pass mark the builder sets BEFORE the first interview of a round. */
export interface ThresholdCriterion {
  id: string;
  signal: ThresholdSignal;
  /** At least this many of the first `of` interviews must show the signal. */
  minCount: number;
  of: number;
  /** For `pay`: the least monthly amount, in birr, that counts. */
  minBirr?: number;
}

export interface Thresholds {
  criteria: ThresholdCriterion[];
  /** When the builder confirmed them; null while still being edited. Interviews can only be logged after this. */
  confirmedAt: string | null;
}

export interface EvidenceItem {
  id: string;
  at: string;
  /** Who was interviewed (a first name or a label; never a phone number). */
  who: string;
  problem: boolean;
  /** What the person said they would pay each month, in birr; null if nothing. */
  payBirr: number | null;
  note: string;
  loggedBy: string;
}

export interface CriterionOutcome {
  id: string;
  signal: ThresholdSignal;
  status: "met" | "failed" | "open";
  yes: number;
  logged: number;
  needed: number;
  of: number;
  minBirr?: number;
}

export interface ValidationRound {
  n: number;
  /** Who this round talks to, in the builder's words. */
  segment: string;
  thresholds: Thresholds;
  evidence: EvidenceItem[];
  outcomes: CriterionOutcome[];
  verdict: Verdict;
  /** Once the first interview is logged the thresholds cannot change in this round. */
  locked: boolean;
}

export interface ValidationView {
  /** The idea in the builder's own words, from the Business File. */
  idea: string;
  maxRounds: number;
  rounds: ValidationRound[];
  /** The caller may set thresholds and start rounds (owner or co-founder). */
  canManage: boolean;
  /** The caller may log interviews (any member who can edit). */
  canLog: boolean;
  /** The last round ended in a pivot and rounds remain. */
  canStartRound: boolean;
}

export type JourneyStepId = "idea" | "validate" | "setup" | "designate" | "programme";

export interface JourneyStep {
  id: JourneyStepId;
  state: "done" | "now" | "later";
  detail: Msg;
  href: string;
}

export type MilestoneKind = "registered" | "designation_applied" | "designation_decided";

/** Something that happened outside BizzAgent, reported by the builder. BizzAgent never submits for them. */
export interface Milestone {
  kind: MilestoneKind;
  /** ISO date (Gregorian). */
  date: string;
  by: string;
}

export interface JourneyView {
  steps: JourneyStep[];
  nextActions: NextAction[];
  /** The "Start my business" mission, or null before it is planned. */
  mission: Mission | null;
  milestones: Milestone[];
  /** Personal runway from the caller's own private numbers; null when they have none. Never shared with the team. */
  runway: CalcResultDto | null;
}

export interface Founder {
  name: string;
  pct: number;
}

export interface EquityPlan {
  founders: Founder[];
  vestMonths: number;
  cliffMonths: number;
  /** ISO date the vesting clock started. */
  startedAt: string;
}

export interface EquityView {
  plan: EquityPlan;
  split: CalcResultDto;
  /** Per founder: how much of their share has vested today, with the calculation trace. */
  vested: { name: string; pct: number; vestedPct: CalcResultDto }[];
}

export type DesignationStatus = "met" | "not_met" | "unverified" | "no_source" | "needs_answer";

export type DesignationResultId = "eligible" | "likely_eligible" | "cannot_tell" | "not_eligible";

/** What the builder says about their startup. A missing answer stays unanswered. */
export interface DesignationAnswers {
  fitsDefinition?: boolean;
  ownsProduct?: boolean;
  founderPct?: number;
  publicCompany?: boolean;
  status?: "unregistered" | "licensed";
  establishedOn?: string;
}

export const READINESS_IDS = ["problem", "solution", "team", "prototype", "market", "pivot", "funding"] as const;
export type ReadinessId = (typeof READINESS_IDS)[number];

export interface DesignationReadiness {
  atMost: number;
  passMark: number;
  enough: boolean;
  missing: ReadinessId[];
  criteria: { id: ReadinessId; points: number; evidence: string }[];
  /** Interviews already logged, which can support "problem" and "pivot". */
  recorded: { interviews: number; withProblem: number; rounds: number };
  body: string;
  citation: Citation;
  directive: string;
}

export interface DesignationView {
  result: DesignationResultId;
  /** `title` and `body` are pack text (English until a reviewer signs off a translation). */
  criteria: { id: string; status: DesignationStatus; citation: Citation | null; title?: string; body?: string; passes?: boolean | null }[];
  unsourced: number;
  /** Product only: the builder's own answers and the cited facts around designation. */
  answers?: DesignationAnswers;
  facts?: { id: string; title: string; body: string; citation: Citation }[];
  /** Product only: the most points the builder's written evidence could earn at Early-Stage. */
  readiness?: DesignationReadiness;
  /** Five working days to check the papers and thirty to decide, Monday to Friday; public holidays are not counted. */
  answerExpectedBy?: string | null;
}

export interface SetupView {
  /** Latest legal-form and launch-readiness artifacts, with the checklist items the builder can tick. */
  legal: ArtifactSummary | null;
  launch: ArtifactSummary | null;
  equity: EquityView;
  designation: DesignationView;
  milestones: Milestone[];
  /** The StartupET pack document, once the builder has built it. */
  pack: DocumentRecord | null;
  canManage: boolean;
}

export interface BuilderApi {
  getJourney(workspaceId: string): Promise<JourneyView>;
  getValidation(workspaceId: string): Promise<ValidationView>;
  /** Only while the current round has no interview logged (`thresholds_locked` otherwise). */
  setThresholds(workspaceId: string, input: { criteria: ThresholdCriterion[]; maxRounds?: number; /** Who this round talks to. */ segment?: string }): Promise<ValidationView>;
  confirmThresholds(workspaceId: string): Promise<ValidationView>;
  logEvidence(workspaceId: string, input: { who: string; problem: boolean; payBirr: number | null; note: string }): Promise<ValidationView>;
  /** Allowed only after a pivot verdict while rounds remain (`round_not_pivot`). The new round starts with unconfirmed thresholds. */
  startRound(workspaceId: string, input: { segment: string }): Promise<ValidationView>;
  getSetup(workspaceId: string): Promise<SetupView>;
  setEquity(workspaceId: string, input: EquityPlan): Promise<SetupView>;
  recordMilestone(workspaceId: string, input: { kind: MilestoneKind; date: string }): Promise<SetupView>;
  /** Assembles the designation pack from the Business File as a document. Metered as an export. */
  buildDesignationPack(workspaceId: string): Promise<DocumentRecord>;
}

// ---------------------------------------------------------------------------
// Choose your AI (ADR-0035, ADR-0036)
// ---------------------------------------------------------------------------

export { AI_MODES, AI_PROVIDERS, type AiMode, type AiProvider };

/** What the product keeps of a saved key. The key itself is never returned again. */
export interface AiCredential {
  provider: AiProvider;
  baseUrl?: string;
  last4: string;
  status: "active" | "rejected";
  savedAt: string;
}

export type CheckGrade = "strong" | "weak" | "fail";

export interface ModelCheck {
  json: "pass" | "fail";
  tools: "pass" | "fail";
  lang: Record<Lang, CheckGrade>;
  vision: "pass" | "fail" | "not_assigned";
  recommended: boolean;
  checkedAt: string;
}

export interface Device {
  id: string;
  name: string;
  /** The local address the desktop app talks to. The relay only ever reaches this one. */
  endpoint: string;
  models: string[];
  online: boolean;
  lastSeenAt: string;
}

export interface PairingCode {
  code: string;
  expiresAt: string;
}

export interface AiSettings {
  mode: AiMode;
  credential: AiCredential | null;
  deviceId: string | null;
  modelCheck: ModelCheck | null;
  /** The caller may change the mode (owner or co-founder). Everyone else can only read. */
  canManage: boolean;
}

export interface AiApi {
  getAiSettings(workspaceId: string): Promise<AiSettings>;
  /** `credential_required` or `device_required` when the mode needs one first. */
  setAiMode(workspaceId: string, mode: AiMode, deviceId?: string): Promise<AiSettings>;
  /** Saves the key, keeps only its last four characters, switches to "own key" and runs the model check. */
  saveCredential(workspaceId: string, input: { provider: AiProvider; apiKey: string; baseUrl?: string }): Promise<AiSettings>;
  removeCredential(workspaceId: string): Promise<AiSettings>;
  runModelCheck(workspaceId: string): Promise<AiSettings>;
  createPairingCode(): Promise<PairingCode>;
  listDevices(): Promise<Device[]>;
  revokeDevice(deviceId: string): Promise<void>;
  /** Prototype only: stands in for the desktop app calling POST /devices/pair with a code. */
  simulatePairing(code: string): Promise<Device>;
  /** Prototype only: stands in for the desktop app going offline or coming back. */
  simulateDeviceOnline(deviceId: string, online: boolean): Promise<void>;
}

// ---------------------------------------------------------------------------
// Partner portal: calls, ventures, members
// ---------------------------------------------------------------------------

export interface CallVersion {
  v: number;
  publishedAt: string;
  note: string;
  /** Short SHA-256 of the configuration, so a published version can never change unnoticed. */
  hash: string;
  weights: Record<string, number>;
}

export interface CallDetail {
  id: string;
  title: string;
  status: "draft" | "open" | "closed";
  deadline: string;
  languages: Lang[];
  submission: "on-platform" | "export";
  /** Criteria with their current weights; the weights add up to 100. */
  grid: { id: string; label: Msg; weight: number }[];
  gate: Msg[];
  exclusions: Msg[];
  declarations: Msg[];
  versions: CallVersion[];
  applications: number;
}

export interface CallSummary {
  id: string;
  title: string;
  status: CallDetail["status"];
  deadline: string;
  version: number;
  applications: number;
}

export interface PartnerOverview {
  kind: PartnerKind;
  openCalls: CallSummary[];
  awaitingReview: number;
  ventures: number;
  members: number;
}

export interface Venture {
  id: string;
  name: string;
  stage: Stage;
  status: Msg;
  /** Only the pages the venture chose to share. */
  shared: string[];
  consentUntil: string;
  /** Shown only when the venture shared it. */
  readiness: number | null;
}

export interface PartnerMember {
  id: string;
  name: string;
  role: Role;
  status: "active" | "invited";
}

export interface PartnerApi {
  getPartnerOverview(orgId: string): Promise<PartnerOverview>;
  listCalls(orgId: string): Promise<CallSummary[]>;
  getCall(orgId: string, callId: string): Promise<CallDetail>;
  /** Publishing makes a new immutable version. The weights must add up to 100. */
  publishCall(orgId: string, callId: string, input: { weights: Record<string, number>; deadline: string; languages: Lang[]; note: string }): Promise<CallDetail>;
  listVentures(orgId: string): Promise<Venture[]>;
  listPartnerMembers(orgId: string): Promise<PartnerMember[]>;
  invitePartnerMember(orgId: string, input: { name: string; role: Role }): Promise<PartnerMember>;
}

// ---------------------------------------------------------------------------
// The API
// ---------------------------------------------------------------------------

export interface AccountsApi {
  listPersonas(): Promise<Persona[]>;
  me(): Promise<Me>;
  setPersona(personaId: string): Promise<void>;
  createAccount(input: CreateAccountInput): Promise<Me>;
  updateLanguage(language: Lang): Promise<void>;
  home(workspaceId: string): Promise<HomeData>;
  inboxCount(workspaceId: string): Promise<number>;
}

export interface ConversationsApi {
  startConversation(workspaceId: string, topic?: TalkTopic): Promise<Conversation>;
  getConversation(id: string): Promise<Conversation>;
  sendEvent(id: string, event: ConversationEvent): Promise<Conversation>;
}

export interface InboxApi {
  listInbox(workspaceId: string): Promise<InboxItem[]>;
  decide(workspaceId: string, itemId: string, decision: "approve" | "decline", via: "tap" | "voice"): Promise<InboxItem>;
  batchApprove(workspaceId: string, itemIds: string[]): Promise<InboxItem[]>;
  answerQuestion(workspaceId: string, itemId: string, answer: string): Promise<InboxItem>;
}

export interface ActivityApi {
  listActivity(workspaceId: string): Promise<ActivityEvent[]>;
}

export type BizzAgentApi = AccountsApi & ConversationsApi & InboxApi & MissionsApi & ActivityApi & ArtifactsApi & OpportunitiesApi & TrustApi & MoneyApi & WalletApi & TeamApi & SettingsApi & BuilderApi & AiApi & PartnerApi;
