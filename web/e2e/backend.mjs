/* Starts the backend on a fresh database in a temporary folder, removed on exit. */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "bizzagent-e2e-"));
const child = spawn("uv", ["run", "--no-sync", "uvicorn", "bizzagent.main:app", "--port", "8100"], {
  cwd: join(import.meta.dirname, "../../backend"),
  stdio: "inherit",
  env: { ...process.env, BIZZAGENT_DATABASE_URL: `sqlite:///${join(dir, "e2e.db")}`, BIZZAGENT_FRONTEND_ORIGINS: "http://localhost:3100" },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => {
  rmSync(dir, { recursive: true, force: true });
  process.exit(code ?? 0);
});
