# ADR-0036: Device model runner: the desktop app relays model calls to the user's computer

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

[ADR-0035](0035-choose-your-ai.md) adds a `device` mode: the model runs on the user's own
computer (Ollama, LM Studio or llama.cpp). The agent runtime (LangGraph, the verifiers, the
mission core) runs on our servers. Our servers can't reach a model on `localhost` behind the
user's router, and the browser can't run the graph.

The options were:

1. **Run the whole backend on the device.** This means bundling Python (for example as a Tauri
   sidecar) and syncing with the cloud for network features. It is heavy, and it creates two
   deployments to keep in step.
2. **Call the local model from the browser.** This doesn't work, because the graph runs on the
   server and missions continue in the background.
3. **Relay model calls through the desktop app.** The backend keeps the runtime; the app forwards
   model requests to `localhost`.

## Decision

Option 3.

- **Desktop app.** Tauri 2 shell that loads the hosted web app, plus a small Rust **model
  runner**. No Python ships in the app.
- **Connection.** The runner opens an authenticated **outbound** WebSocket to `/v1/devices/runner`,
  so it needs no open ports and works behind NAT.
- **Protocol.** The backend sends OpenAI-format chat requests, including streaming. The runner
  replays them **only** to the configured local endpoint (for example `http://127.0.0.1:11434/v1`
  or `http://127.0.0.1:1234/v1`) and streams the chunks back. It refuses any other host, so the
  relay can't reach the user's network.
- **Backend side.** `ChatOpenAI(base_url=…)` is given a custom `httpx` transport that sends
  requests over the device socket. Tool calling and structured output use the local endpoint's
  OpenAI-compatible API.
- **Offline device.** The transport raises `DeviceUnavailable`. The mission graph turns it into an
  `interrupt` ("waiting for your computer") on the mission's durable thread
  ([ADR-0033](0033-missions-as-durable-threads.md)), and a job resumes it with
  `Command(resume=…)` when the device reconnects. No credits are charged for the wait.
- **Pairing and control.**
  - Pairing uses a short-lived code or QR from Settings → AI → Devices.
  - Each device gets its own token, scoped to one user and the workspaces they choose. Tokens
    are revocable and listed with `last_seen_at`.
  - The app shows a live log of every request sent to the local model.
- **Limits.** Request and response size caps, a per-call timeout, one in-flight mission call per
  device by default, and a model allow-list chosen at pairing.
- **Mobile.** The mobile app (a wrapper around the web app) does not run a runner. It can use a
  paired computer while that computer is online.

## Consequences

- One backend and one runtime for web, desktop and mobile.
- Missions in `device` mode depend on the computer being on. The UI says so before the user picks
  the mode, and the mission board shows "waiting for your computer".
- Prompts still pass through BizzAgent's servers, which also store the Business File. Product copy
  must say that `device` mode keeps prompts away from model companies, **not** that data never
  leaves the computer. Organisations that need full data residency self-host the whole stack
  (`docker compose --profile local`, [SAD §7](../SAD.md#7-deployment)).
- New surface to secure and test: device tokens, the socket, the localhost-only rule and size
  limits ([security §5](../../engineering/security-privacy-safety.md#5-threat-model-stride-highlights)).
- Follow-up: SRS `FR-DEV-*`, the `/v1/devices/*` endpoints in [api.md](../../engineering/api.md),
  and PR V6.
