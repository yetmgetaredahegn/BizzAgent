/* Starts the backend on a fresh database in a temporary folder, removed on exit, and a fictional model server. */
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REPLIES = {
  Answers: { answers: [8, 7, 6, 8, 7, 5, 8, 7, 6] },
  Guide: {
    customer: "Office workers without a canteen",
    problem: "Lunch takes too much of their break",
    assumptions: [{ belief: "They are short of time at lunch", sign_it_is_wrong: "They describe a calm lunch" }],
    questions: ["What did you do for lunch yesterday?"],
  },
  Reading: {
    who: "Bank clerk",
    problem: true,
    problem_quote: "she skips lunch twice a week",
    pay_birr: 900,
    pay_quote: "would happily pay 900 birr",
    summary: "Skips lunch when the queue is long.",
  },
  Message: { message: "Hello Hana, how do you get lunch on a busy day? Kidus" },
};

const dir = mkdtempSync(join(tmpdir(), "bizzagent-e2e-"));
const cwd = join(import.meta.dirname, "../../backend");
const env = {
  ...process.env,
  BIZZAGENT_DATABASE_URL: `sqlite:///${join(dir, "e2e.db")}`,
  BIZZAGENT_VAR_DIR: dir,
  BIZZAGENT_ALLOW_PRIVATE_ENDPOINTS: "true",
  BIZZAGENT_FRONTEND_ORIGINS: "http://localhost:3100",
  BIZZAGENT_SMTP_HOST: "",
};

/* Speaks the OpenAI chat format. The key decides whether it answers; the schema name decides what. */
const model = createServer(async (request, response) => {
  // What the person who runs the service does when a server cannot send mail.
  if (request.url.startsWith("/reset-link/"))
    return execFile("uv", ["run", "--no-sync", "python", "-m", "bizzagent.services.reset_link", decodeURIComponent(request.url.slice(12))], { cwd, env }, (_, out) => response.end(out.split("\n")[0]));
  let text = "";
  for await (const chunk of request) text += chunk;
  const send = (status, body) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  if (request.headers.authorization !== "Bearer sk-fictional-key-1234") return send(401, {});
  if (request.method === "GET") return send(200, { data: [{ id: "tiny-model" }] });
  const reply = REPLIES[JSON.parse(text).response_format.json_schema.name];
  send(200, { choices: [{ message: { content: JSON.stringify(reply) } }] });
}).listen(8101, "127.0.0.1");

const child = spawn("uv", ["run", "--no-sync", "uvicorn", "bizzagent.main:app", "--port", "8100"], { cwd, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => {
  model.close();
  rmSync(dir, { recursive: true, force: true });
  process.exit(code ?? 0);
});
