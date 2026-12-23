import type { BizzAgentApi } from "./contract";
import { httpClient } from "./http";
import { mockClient } from "./mock/client";
import { LIVE } from "./mode";

/*
 * NEXT_PUBLIC_API_MODE picks the client: "mock" is the prototype on fictional
 * data, "http" is the product on the real backend (docs/ops/RUNBOOK.md).
 */
export const api: BizzAgentApi = LIVE ? httpClient : mockClient;

export { AI_MODES, AI_PROVIDERS, LEDGER_CATEGORIES, MISSION_TEMPLATES, OPPORTUNITY_TYPES, PIPELINE_STAGES } from "./contract";
export type * from "./contract";
