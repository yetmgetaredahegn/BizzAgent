import type { NextConfig } from "next";

/*
 * In live mode the browser talks to this origin only and Next forwards /v1 to
 * the backend, and /mcp for people's own agents, so the session cookie stays first-party (docs/ops/RUNBOOK.md).
 */
const nextConfig: NextConfig = {
  // A self-contained server for the container image. `next start` does not use it.
  output: process.env.BIZZAGENT_STANDALONE ? "standalone" : undefined,
  async rewrites() {
    if (process.env.NEXT_PUBLIC_API_MODE !== "http") return [];
    const backend = (process.env.BIZZAGENT_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
    return [
      { source: "/v1/:path*", destination: `${backend}/v1/:path*` },
      { source: "/mcp", destination: `${backend}/mcp` },
    ];
  },
};

export default nextConfig;
