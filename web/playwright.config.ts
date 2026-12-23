import { defineConfig } from "@playwright/test";

/*
 * Drives the product in a real browser against a real backend and an empty
 * database. Build first: NEXT_PUBLIC_API_MODE=http BIZZAGENT_API_URL=http://127.0.0.1:8100 npm run build
 */
const WEB = "http://localhost:3100";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: WEB, actionTimeout: 10_000, trace: "retain-on-failure" },
  webServer: [
    {
      command: "node e2e/backend.mjs",
      url: "http://127.0.0.1:8100/health",
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    },
    { command: "npx next start -p 3100", url: WEB, env: { NEXT_PUBLIC_API_MODE: "http", BIZZAGENT_API_URL: "http://127.0.0.1:8100" } },
  ],
});
