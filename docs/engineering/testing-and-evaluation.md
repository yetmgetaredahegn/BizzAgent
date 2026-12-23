# Testing and evaluation

> **What this is:** the test layers, fakes, honesty invariants and the model evaluation suite.
> **Who reads it:** all engineers.
> **Last reviewed:** 2026-12-11

## 1. Layers

| Layer | Where | Runs in CI | Notes |
|---|---|---|---|
| Unit (pure) | `backend/tests/{calc,rules,knowledge,i18n,tenancy}` | yes | Hand-computed expectations; `hypothesis` property tests for calc invariants |
| Parity | `backend/tests/rules/test_parity.py` | yes | Python rules vs fixtures exported from the TS engine |
| Graph | `backend/tests/agents/**` | yes | Fake providers; drive interrupts with `Command(resume=…)` |
| API | `backend/tests/api/**` | yes | `TestClient`; tenant isolation (a foreign org gets 404) |
| Architecture | `backend/tests/test_architecture.py` | yes | Import rules; no heavy imports at startup |
| Web unit | `web/src/**/*.test.ts` (vitest) | yes | — |
| Web E2E | `web/e2e/*.spec.ts` (Playwright) | yes (PR F onward) | Personas × 3 languages at 390 and 1440; screenshots; axe |
| Evals | `backend/evals/` (`make eval`) | **no** | Against configured hosted models or Ollama |

## 2. Fakes

`bizzagent.agents.deps.Deps.fake()` provides:

- `FakeChatModel`: scripted structured outputs keyed by prompt id
- `FakeASR`: maps an audio fixture name to a transcript
- `FakeTTS`
- `FakeOCR`
- `FakeSearch`: fixture pages with snapshots
- `FakePaymentProvider`
- an in-memory Store and checkpointer

CI never calls a network model.

## 3. Honesty invariants

These are the named tests listed in
[ENGINEERING_RULES §2](ENGINEERING_RULES.md#2-honesty-and-safety-invariants-each-has-a-named-test).
They live in `backend/tests/invariants/` and run on every PR.

## 4. Evals (`make eval`)

- **Golden conversations** in am, om and en per skill, under `backend/evals/golden/<skill>/*.yaml`.
  Each holds inputs, expected artifact fields with provenance, and forbidden claims.
- **Metrics:**

  | Metric | Target |
  |---|---|
  | Fabricated facts | **0** |
  | Citation coverage | ≥ 98% |
  | Language-guard pass rate | — |
  | Calc correctness | 100% |
  | Gap recall | — |
  | Contradiction recall | — |
  | Intent accuracy per language | — |

- They run against the **production model set** before a release; development models are only
  indicative.
- **Model sets** ([ADR-0035](../architecture/adr/0035-choose-your-ai.md)): `make eval
  --model-set managed|<preset>|local-<name>`. A preset or local model is listed as
  *recommended* in Settings → AI only if it meets the targets above on its set. The language
  rows are reported per language, and am and om are never averaged with en.
- **Builder slice cases** ([slice-builder](../product/slice-builder.md)):
  `builder/kidus_plan_under_10min`, `builder/verdict_uses_user_thresholds`,
  `builder/thresholds_locked_after_first_log`, `builder/uncited_legal_refused`,
  `builder/designation_todo_kept`, `builder/designation_never_eligible_on_unverified`.
- **AI-mode tests** (pytest, not evals): `ai/key_never_in_checkpoint` (scans the checkpoint and
  Store databases for any 8-character run of the test key), `ai/key_failure_pauses_mission`,
  `ai/ssrf_private_ip_blocked`, `billing/byo_no_token_charge`,
  `device/offline_pauses_then_resumes`, `device/runner_refuses_non_localhost`.
- Results are written to `backend/evals/results/<date>.json` (gitignored) and summarised in the
  release PR.

## 5. Responsive and visual checks (web)

Playwright runs every prototype screen at these viewports:

| Viewport | Class |
|---|---|
| 320 × 640 | compact |
| 360 × 740 | phone |
| 390 × 844 | phone (design size) |
| 768 × 1024 | tablet |
| 1024 × 768 | laptop |
| 1440 × 900 | desktop |
| 1920 × 1080 | wide |
| 844 × 390 | landscape phone |

Each run asserts: **no horizontal page scroll** (`scrollWidth <= clientWidth`), every control has a
target of at least 44 × 44 px on `pointer: coarse` viewports, and the layout holds at 200% text
size. It also runs axe, and stores screenshots for light and dark and for one Ethiopic language.

## 6. What is not tested in CI

- Hosted model APIs
- Real Ollama, Whisper or Kokoro
- Real web search
- Real payment gateways

PRs state this explicitly when they touch those areas.
