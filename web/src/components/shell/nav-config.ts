import {
  Activity,
  Briefcase,
  CircleEllipsis,
  FileText,
  FolderOpen,
  Gauge,
  Handshake,
  Home,
  Inbox,
  ListChecks,
  Route,
  FlaskConical,
  ClipboardCheck,
  MessageCircle,
  Search,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { MessageId } from "@/i18n";

export interface NavItem {
  id: string;
  label: MessageId;
  href: (ws: string) => string;
  icon: LucideIcon;
  /** Shown in the phone's bottom bar (the rest go under More). */
  primary?: boolean;
  badge?: "inbox";
  match?: (path: string, ws: string) => boolean;
}

const start = (prefix: string) => (path: string, ws: string) => path.startsWith(prefix.replace("{ws}", ws));

export const VENTURE_NAV: NavItem[] = [
  { id: "home", label: "nav.home", href: (ws) => `/w/${ws}`, icon: Home, primary: true, match: (p, ws) => p === `/w/${ws}` },
  { id: "talk", label: "nav.talk", href: (ws) => `/w/${ws}/talk`, icon: MessageCircle, primary: true, match: start("/w/{ws}/talk") },
  { id: "inbox", label: "nav.inbox", href: (ws) => `/w/${ws}/inbox`, icon: Inbox, primary: true, badge: "inbox", match: start("/w/{ws}/inbox") },
  { id: "missions", label: "nav.missions", href: (ws) => `/w/${ws}/missions`, icon: ListChecks, match: start("/w/{ws}/missions") },
  { id: "file", label: "nav.file", href: (ws) => `/w/${ws}/file`, icon: FolderOpen, primary: true, match: start("/w/{ws}/file") },
  { id: "funding", label: "nav.funding", href: (ws) => `/w/${ws}/opportunities`, icon: Search, primary: true, match: (p, ws) => ["opportunities", "common-application", "funding", "readiness", "passport"].some((s) => p.startsWith(`/w/${ws}/${s}`)) },
  { id: "money", label: "nav.money", href: (ws) => `/w/${ws}/money`, icon: Gauge, match: start("/w/{ws}/money") },
  { id: "team", label: "nav.team", href: (ws) => `/w/${ws}/team`, icon: Users, match: start("/w/{ws}/team") },
  { id: "documents", label: "nav.documents", href: (ws) => `/w/${ws}/documents`, icon: FileText, match: start("/w/{ws}/documents") },
  { id: "wallet", label: "nav.wallet", href: () => `/me/wallet`, icon: Wallet, match: (p) => p.startsWith("/me/wallet") },
  { id: "activity", label: "nav.activity", href: (ws) => `/w/${ws}/activity`, icon: Activity, match: start("/w/{ws}/activity") },
  { id: "settings", label: "nav.settings", href: () => `/me/settings`, icon: Settings, match: (p) => p.startsWith("/me/settings") },
];

/** The builder's own screens. Only idea-stage workspaces (explorer, team) get them; they sit under More on a phone. */
const BUILDER_NAV: NavItem[] = [
  { id: "journey", label: "nav.journey", href: (ws) => `/w/${ws}/journey`, icon: Route, match: start("/w/{ws}/journey") },
  { id: "validate", label: "nav.validate", href: (ws) => `/w/${ws}/validate`, icon: FlaskConical, match: start("/w/{ws}/validate") },
  { id: "setup", label: "nav.setup", href: (ws) => `/w/${ws}/setup`, icon: ClipboardCheck, match: start("/w/{ws}/setup") },
];

/** The venture menu for a workspace type: builders see their path, validation and setup screens after Missions. */
export function ventureNavFor(type: string | undefined): NavItem[] {
  if (type !== "explorer" && type !== "team") return VENTURE_NAV;
  const at = VENTURE_NAV.findIndex((item) => item.id === "missions") + 1;
  return [...VENTURE_NAV.slice(0, at), ...BUILDER_NAV, ...VENTURE_NAV.slice(at)];
}

export const PARTNER_NAV: NavItem[] = [
  { id: "overview", label: "nav.overview", href: (org) => `/p/${org}`, icon: Home, primary: true, match: (p, org) => p === `/p/${org}` },
  { id: "calls", label: "nav.calls", href: (org) => `/p/${org}/calls`, icon: Briefcase, primary: true, match: start("/p/{ws}/calls") },
  { id: "review", label: "nav.review", href: (org) => `/p/${org}/review`, icon: ListChecks, primary: true, match: start("/p/{ws}/review") },
  { id: "ventures", label: "nav.ventures", href: (org) => `/p/${org}/ventures`, icon: FolderOpen, primary: true, match: start("/p/{ws}/ventures") },
  { id: "members", label: "nav.members", href: (org) => `/p/${org}/members`, icon: Users, primary: true, match: start("/p/{ws}/members") },
  { id: "wallet", label: "nav.wallet", href: () => `/me/wallet`, icon: Wallet, match: (p) => p.startsWith("/me/wallet") },
  { id: "settings", label: "nav.settings", href: () => `/me/settings`, icon: Settings, match: (p) => p.startsWith("/me/settings") },
];

/** The partner menu depends on what the organisation does: funders review, programmes see ventures, advisors coach. */
export function partnerNavFor(kind: "funder" | "program" | "support_org" | undefined): NavItem[] {
  const drop: Record<string, string[]> = { funder: ["ventures"], program: ["review"], support_org: ["calls", "review"] };
  const hidden = kind ? (drop[kind] ?? []) : [];
  return PARTNER_NAV.filter((item) => !hidden.includes(item.id));
}

/** The product's menu on the real backend: only areas the backend serves. */
export const LIVE_NAV: NavItem[] = [
  ...BUILDER_NAV.slice(0, 2).map((item) => ({ ...item, primary: true })),
  { id: "customers", label: "nav.customers", href: (ws) => `/w/${ws}/customers`, icon: Handshake, primary: true, match: start("/w/{ws}/customers") },
  ...BUILDER_NAV.slice(2).map((item) => ({ ...item, primary: true })),
  { id: "team", label: "nav.team", href: (ws) => `/w/${ws}/team`, icon: Users, primary: true, match: start("/w/{ws}/team") },
  { id: "settings", label: "nav.settings", href: () => `/me/settings`, icon: Settings, match: (p) => p.startsWith("/me/settings") },
];

/** Prototype screens stay out of reach in the product: they would show fictional data as if it were real. */
export function isLivePath(path: string, ws: string): boolean {
  return path === "/me" || LIVE_NAV.some((item) => item.match?.(path, ws));
}

export const MORE_ICON = CircleEllipsis;
