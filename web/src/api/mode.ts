/** True when the web runs on the real backend. The prototype's fictional data is never shown then. */
export const LIVE = process.env.NEXT_PUBLIC_API_MODE === "http";

/** Where "get started" leads: sign-up in the product, the demo onboarding in the prototype. */
export const START_HREF = LIVE ? "/signup" : "/start";

/** The first screen of a workspace. */
export function workspaceHome(ws: { id: string; type: string }): string {
  if (LIVE) return `/w/${ws.id}/journey`;
  return ws.type === "partner" ? `/p/${ws.id}` : `/w/${ws.id}`;
}
