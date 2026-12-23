# ADR-0035: Choose your AI: managed, your key, your computer's model, or your own agent

- **Status:** Accepted
- **Date:** 2026-12-11
- **Amends:** [ADR-0006](0006-pluggable-llm-per-role.md). Local models are no longer only for
  development; they become a supported mode per workspace.

## Context

The first slice targets builders ([slice-builder](../../product/slice-builder.md)). Many of them
already pay for an AI provider, run models locally, or work inside an MCP-capable agent. They
want to control cost, privacy and the vendor.

BizzAgent can offer that safely because the model only handles language: routing, extraction,
phrasing, drafting and judging prose. Numbers come from `calc`, eligibility and verdicts from
`rules`, and facts from cited packs ([ADR-0002](0002-deterministic-rules-in-python.md),
[ADR-0007](0007-provenance-model.md)). A weaker model can't change a result. At worst the prose
is worse, or the verifier chain says "couldn't verify" more often
([ADR-0034](0034-verifier-chain.md)).

Open models are weak in Amharic and Afaan Oromo. Benchmarks such as ProverbEval
([ACL 2025](https://aclanthology.org/2025.findings-naacl.350.pdf)) and CulturalProbe
([2026](https://www.sciencedirect.com/science/article/abs/pii/S0306457326005133)) show low scores
and confusion between Ethiopian languages. There is no public leaderboard for either language.

## Decision

1. **Four AI modes per workspace**, set in Settings → AI by `owner` or `co_founder`
   (capability `manage_ai`):

   | Mode | Where the model runs | Background missions |
   |---|---|---|
   | `managed` (default) | Our hosted model set per role (ADR-0006) | Run |
   | `own_key` | The user's provider: Anthropic, OpenAI, Gemini, OpenRouter, or any OpenAI-compatible HTTPS endpoint. Called from our servers with the user's key | Run |
   | `device` | The user's computer (Ollama, LM Studio, llama.cpp), reached through the desktop app's runner ([ADR-0036](0036-device-model-runner.md)) | Pause while the device is offline |
   | `own_agent` | The user's MCP client (Claude, ChatGPT, Cursor…). BizzAgent exposes tools only ([ADR-0028](0028-moat-test-and-connector.md)) | n/a |

2. **Resolution per role.** `llm/provider.py` resolves `(workspace, role) → model` for the roles
   `router`, `extract`, `draft`, `phrase`, `vision`, `embed` and `judge`. The order is: the
   workspace's mode and preset, then the managed set if the user has approved that for the run.
   Presets map roles to models, and a user may override single roles.
3. **Keys and model config travel in runtime context, never in state.** They are carried by
   `context_schema=RuntimeContext` (alongside org, pack and policy, see [SAD §8](../SAD.md#8-cross-cutting-concepts)).
   Graph state is checkpointed and context is not, so a key can't reach a checkpoint, a fork, the
   Store or the activity log. This seam ships in V2 with managed models, so the other modes
   become configuration.
4. **Key storage.** Envelope encryption with AES-256-GCM: a per-workspace data key wrapped by a
   master key from the secret manager (KMS later). Only `last4` is ever shown again. The key is
   decrypted only inside `provider.py` at call time, and it is redacted from logs and traces. An
   optional "keep key on this device" mode stores it in the OS keychain and routes calls through
   the device runner instead.
5. **Model check.** Saving a mode or pairing a device runs a short probe: structured JSON, tool
   calling, a 10-phrase round trip in am and om, and vision if assigned. The result is shown per
   capability ("Amharic: weak").
   - A failed language means user-facing replies in that language use reviewed locale templates,
     or the managed model if the user approves it for that run.
   - Only models that pass `make eval --model-set <set>` are listed as recommended.
     Unrecommended models are labelled **beta**.
6. **No silent fallback to paid models.** If the user's key or device fails (401, 429, quota,
   timeout), the run pauses with an inbox card. The user can fix it, or approve "use BizzAgent
   credits for this run". Role `with_fallbacks` apply only inside the same mode.
7. **Billing.** Model tokens cost 0 credits in every mode except `managed`. Platform actions
   (exports, submissions, verify pages, research fetches, hosted voice, connector calls) are
   metered as usual ([pricing](../../product/pricing-and-billing.md)).
8. **Custom endpoints on our cloud** must be HTTPS, and their resolved IPs must not be private,
   loopback or link-local (SSRF). Private endpoints are allowed only in a self-hosted deployment.
9. **Speech stays managed in v1.** Local ASR and TTS for am and om follow the speech spike
   ([roadmap](../../product/roadmap.md)).
10. **Running models on the phone is out of scope for v1.** A mobile app can use `managed`,
    `own_key`, or a paired computer in `device` mode.

## Built so far

`own_key` mode, for the builder's drafts only (idea guide, interview reader, first messages).

- Each draft is one structured call, not a graph, so the key is passed to the call directly and there is no
  state to keep it out of. The `context_schema` seam (point 3) is needed once missions are graphs.
- One model per workspace. Roles and presets are not built.
- Claude uses Anthropic's SDK. The others use the OpenAI chat format. The builder picks the model from the
  provider's own list; only Anthropic has a suggested one.
- The check is smaller than point 5: structured answers, and three simple questions each in English, Amharic
  and Afaan Oromo. The screen says that this does not show how well the model writes. A key is saved only
  after a real call with it worked.
- When a key is refused it is marked as refused and the draft fails with a message. Nothing else is tried.
- `BIZZAGENT_ALLOW_PRIVATE_ENDPOINTS=true` lets a self-hosted copy use a model on the same machine, such as
  Ollama. It must stay off on a shared service.

`own_agent` is built as a connector (`bizzagent/connector`, [slice-builder B13](../../product/slice-builder.md)):
it works next to an own key instead of replacing it. `managed` and `device` are not built.

## Consequences

- Builders can bring their own cost, privacy and vendor choices, and the honesty guarantees don't
  depend on which model they pick.
- Evals become per model set. Quality in am and om must be shown honestly in the product, and the
  template fallback must exist for every user-facing message in those languages.
- New security surface: a key vault, SSRF checks and device tokens. See
  [security §3 and §7](../../engineering/security-privacy-safety.md).
- `managed` remains the only mode that pays for tokens. Revenue from other modes comes from
  platform actions only.
- Follow-up: [ADR-0036](0036-device-model-runner.md), SRS `FR-AI-*`, and PR V5.
