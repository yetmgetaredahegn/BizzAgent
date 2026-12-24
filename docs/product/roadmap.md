# Roadmap

> **What this is:** the order in which BizzAgent is built, as a stack of pull requests.
> **Who reads it:** everyone planning work.
> **Last reviewed:** 2026-12-23

Build order: **docs → frontend prototype → backend → wiring.** Every PR updates the docs it
changes. A PR that diverges from the docs without updating them is not done.

## Now: the Builder slice (from 2026-12-11)

We build **one user's whole job first** ([slice-builder](slice-builder.md)), then reuse its
platform pieces for the next persona. The C-PR table below is still the full scope; its items
are now delivered slice by slice, and each V-PR names the C-items it delivers.

| PR | Branch | Scope | Delivers from | Status |
|---|---|---|---|---|
| V0 | `docs/builder-slice` | Slice spec, persona, J8, differentiation research, ADR-0035/0036, SRS `FR-BLD`/`FR-AI`/`FR-DEV`, security, pricing, SAD, pack research leads | B | done |
| V1 | `feat/builder-screens` | On the mock client ([ADR-0027](../architecture/adr/0027-frontend-first-prototype.md)): `/w/[ws]/journey`, `/w/[ws]/validate`, `/w/[ws]/setup`, `/me/settings/ai`, the `team` and `explorer` onboarding path; en/am/om keys | F | done |
| V2 | `feat/builder-core` | SQLite accounts, team workspace and roles, consent, minimal ledger; `calc` (runway, unit economics, break-even, equity); `rules` (validation verdict, designation, setup); cited pack entries; `llm/provider.py` with model config in runtime context; the mission core with interrupts, verifiers and activity events | C1, C2 | partly: accounts, roles, `calc`, `rules`, cited entries. No consent records, ledger or missions |
| V3 | `feat/builder-skills` | Idea clarifier and validation, numbers, setup and registration, launch readiness, startup designation, opportunity catalogue and Common Application for programmes | C3, C4 | partly: validation, first customers, designation pack. No opportunity catalogue or registration steps yet |
| V4 | `feat/builder-wiring` | The Builder screens on API v1; other journeys stay on the mock | D (part) | done for the Builder screens |
| V5 | `feat/choose-your-ai` | Key vault, `own_key` mode, model check, eval gating per model set, BYO billing rule, MCP connector (`own_agent` mode) | C6 (part) | partly: own key and the connector. No managed mode or billing |
| V6 | `feat/apps` | Tauri desktop app with the device model runner and pairing; `/v1/devices/runner`; mobile wrapper | new | |

Deployment on one server, database versions, password recovery and email confirmation were added outside this table.

## Full scope (C-PRs)

| PR | Branch | Scope | Status |
|---|---|---|---|
| A | `feat/web-client` | Next.js web client (proposal intake and reviewer dashboard) | open |
| A2 | `chore/repo-cleanup` | Rename to BizzAgent, src layout, remove Streamlit and the original funder branding | open |
| B | `docs/product-architecture` | This documentation set | in progress |
| F | `feat/web-prototype` | Clickable prototype of every screen on a typed mock client, new identity | next |
| C1 | `feat/platform-core` | Accounts, roles, billing wallet, knowledge packs, calculators, proposal rules, i18n, CI | |
| C2 | `feat/agent-runtime` | LangGraph concierge, voice, language routing, onboarding interview, memory, missions, inbox, verifiers | |
| C3 | `feat/skills` | Numbers, setup, launch readiness, idea, market, document explainer, funding, exports | |
| C4 | `feat/opportunities-and-markets` | Opportunity scout, accelerator coach, market entry, journey planner, Common Application, Passport, readiness | |
| C5 | `feat/team-money-growth` | Hiring, money coach (business + personal), growth coach, watchers | |
| C6 | `feat/passport-and-connector` | Statement import, MCP connector | |
| D | `feat/web-api` | Web client on API v1; delete the TS rules engine and legacy backend | |

Each PR's base is retargeted when the PR below it merges. Work stops after each PR for review.

## Later

1. `feat/funder-portal`: call builder with preview scoring, reviewer graph, overrides with an
   audit trail, invites.
2. `feat/speech-am-om`: MMS ASR/TTS after a word-error-rate spike on recorded samples.
3. Channels: `feat/channels-telegram`, then WhatsApp, then IVR/USSD.
4. The features in [feature catalog §3](feature-catalog.md#3-designed-now-built-later-priority-order),
   in order.
5. `feat/program-portal`: incubators, accelerators and hackathon organisers receive applications
   on-platform.
6. `feat/postgres-rls`: PostgreSQL checkpointer and store, plus row-level security.
   **Required before any external organisation is onboarded.**
7. `feat/self-host`: `docker compose --profile local` with Ollama, for organisations that need
   data to stay on their own servers ([ADR-0036](../architecture/adr/0036-device-model-runner.md)).
8. The next slice after the Builder: Almaz's "Get funded" (J1), reusing the mission core,
   verifiers, packs and exports.
