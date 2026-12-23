export const SECTIONS = ["language", "appearance", "memory", "autonomy", "instructions", "connectors", "notifications"] as const;

export type Section = (typeof SECTIONS)[number];
