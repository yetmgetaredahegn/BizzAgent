import { LIVE } from "@/api/mode";

const PROTOTYPE = ["language", "appearance", "memory", "autonomy", "ai", "instructions", "connectors", "notifications"] as const;
const PRODUCT = ["account", "ai", "language", "appearance"] as const;

export type Section = (typeof PROTOTYPE)[number] | (typeof PRODUCT)[number];

export const SECTIONS: readonly Section[] = LIVE ? PRODUCT : PROTOTYPE;
