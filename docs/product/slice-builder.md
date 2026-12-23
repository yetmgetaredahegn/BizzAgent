# First vertical slice: the Builder

> **What this is:** the first user BizzAgent automates end to end. It covers who they are, the "Start my business" mission as user stories with acceptance criteria, what the agent may and may not do, and how we measure it.
> **Who reads it:** everyone planning or building PRs V1–V6. Read this before [journeys](journeys.md) J8.
> **Last reviewed:** 2026-12-11

Related: [personas](personas.md) · [journeys J8](journeys.md#j8-kidus-and-mahlet-from-a-side-project-to-a-designated-startup-english--amharic) ·
[differentiation §5](differentiation.md#5-builders-why-bizzagent-and-not-an-ai-co-founder-tool) ·
[roadmap](roadmap.md) · [ADR-0035 Choose your AI](../architecture/adr/0035-choose-your-ai.md) ·
[ADR-0036 Device model runner](../architecture/adr/0036-device-model-runner.md) ·
SRS `FR-BLD-*`, `FR-AI-*`, `FR-DEV-*`

## 1. Why one slice

The original roadmap built every skill for every persona (PRs C1–C6) before wiring anything to
the web, so no user got a real outcome until the end. Instead, we now build **one user's whole
job first**. Every platform piece the slice needs is built properly (accounts, `calc`, `rules`,
packs, the mission core, the verifiers), and other personas reuse those pieces later.

## 2. Who: the Builder

A **developer or builder, alone or with one to three friends**. They can build software. They
don't know:

- what to build, or whether anyone will pay for it
- how to price it, or how long their savings last
- whether to register, which legal form to pick, and how to do it
- how to get paid by local and foreign customers
- which programmes, hackathons or incentives they qualify for

Personas: **Kidus and Mahlet** (team, the main fixture), **Selam** (explorer) and **Abel**
(one-member PLC). See [personas](personas.md).

**Why this user first:**

- **Real, recent rails to aim at.** These are reported by secondary sources and listed as
  research leads in the [Ethiopia pack](../knowledge/ethiopia/README.md). The product states none
  of them until a pack entry quotes the official text.
  - The Startup Proclamation No. 1396/2025, with designation through the StartupET platform
    ([Mondaq](https://www.mondaq.com/corporate-and-company-law/1728380/ethiopias-new-startup-proclamation-no-13962025),
    [GEN](https://www.genglobal.org/atlas/startup-proclamation)).
  - Online registration and licensing on the e-Trade portal
    ([Mondaq](https://www.mondaq.com/shareholders/1763736/how-to-register-a-company-in-ethiopia-step-by-step-legal-guide-2026)).
  - Local payment gateways that accept cards
    ([Shega](https://shega.co/news/chapa-officially-launches-payment-gateway-service)).
- **The sources disagree.** For example, they give different age limits for startup
  designation and name different bodies as responsible for sole-proprietor registration. A cited,
  dated answer that says "no verified answer" when it has to is what a general assistant can't
  give.
- **Builders already use AI tools and API keys.** Letting them choose how the AI runs
  ([ADR-0035](../architecture/adr/0035-choose-your-ai.md)) is a real reason for them to pick
  BizzAgent.

## 3. The mission: "Start my business"

The journey planner sequences these templates from the builder's time, money and goal
([agent operating model §3](../architecture/agent-operating-model.md#3-missions)):

```mermaid
flowchart LR
  A[B1 Profile] --> B[B2 Plan]
  B --> C[Validate my idea<br/>B3 · B4 · B5]
  C -->|go| D[Price and runway<br/>B6]
  C -->|pivot| C
  D --> E[Launch my MVP<br/>B7]
  E --> F[Register my business<br/>B8]
  D --> G[Get startup designation<br/>B9]
  F --> H
  G --> H[Get into a programme<br/>B10]
  H --> I[Weekly loop<br/>B11]
```

**The rule throughout:** the agent does the work, `calc` and `rules` own every number and
verdict, and the builder owns every signature, send and submission.

## 4. User stories and acceptance criteria

Moat codes are from [differentiation §3](differentiation.md#3-the-moat-test).

### B1. Profile in five minutes (D)

*As a builder with no idea where to begin, I say who I am, what I can do, how much time and money
I have, and what I want, so that BizzAgent has a starting point.*

- The onboarding interview runs by voice or text in en, am or om, and asks at most about 8
  questions, with "Finish later" always visible.
- Context can come from an imported ChatGPT, Claude or Gemini history
  ([ADR-0025](../architecture/adr/0025-learning-memory-and-import.md)), or a pasted repository
  README. Imported facts are `unverified` until read back.
- Personal runway (months) comes from `calc.runway` with a trace. Savings and personal costs stay
  in the private personal space.
- A team workspace invites a co-founder as `co_founder`.

### B2. A dated plan with my next three actions (D, L)

*As a builder, I get a plan with dates and my next three actions, so that I know where to begin.*

- The planner produces a mission DAG from the templates above, with owners, dependencies, due
  dates (EC and GC) and a credit estimate. The deterministic validator rejects invalid plans.
- The plan and its CostTicket are shown before anything runs. Nothing starts without the
  builder's approval.
- Home shows at most 3 next actions, each with a reason and the skill that handles it
  (`FR-JRN-002`).

### B3. A testable idea (K)

*As a builder, I turn my skill or rough idea into something I can test.*

- The idea clarifier produces an `IdeaCanvas` version: one-liner, problem, customer, solution,
  alternatives and positioning. The builder approves or edits it (`FR-IDE-001`).
- It lists the riskiest assumptions, scored by a rubric and labelled as assumptions until they
  are tested.
- Any market fact is cited (pack entry or URL) or marked unknown. Competitors are never invented.
- **Built:** with an own key, `agents/drafts.py` drafts who to talk to first, the riskiest beliefs with what
  you would hear if they were wrong, and interview questions. A number that is not in the idea sends the
  draft back once and then discards it. Without a key the screen shows five fixed questions. The full
  `IdeaCanvas` is not built.

### B4. Evidence before building (D, L)

*As a builder, I find out whether people will pay before I build.*

- An interview script in the builder's language, plus outreach drafts for the channels they
  name, for example Telegram groups.
- Sending outreach is an L2 action: nothing is sent without an approval card.
- Interviews are logged by voice or text. Each logged result is evidence with a source (the
  transcript turn) and appears on the `EvidenceBoard`.
- **Built:** the builder pastes rough notes and the model fills the interview form. Each answer must quote
  words that are in the notes, and an amount must appear in its quote; otherwise the field stays empty. The
  builder checks and logs. The notes are not stored. Voice is not built.

### B5. Go, pivot or stop, against rules I set first (D)

*As a builder, I decide against thresholds I set before the interviews, so that I can't fool
myself and BizzAgent can't flatter me.*

- Thresholds are set and confirmed **before** the first interview is logged, for example "at
  least 5 of 10 say they would pay at least Br 500 a month". After that they are locked for that
  round. New thresholds apply only to a new round, which is allowed after a `pivot` verdict while
  rounds remain; they must be confirmed again before any interview is logged. Earlier rounds keep
  their own thresholds and verdicts.
- The verdict (`go`, `pivot`, `stop` or `not enough evidence`) comes from `rules.validation`
  over the logged evidence, with a trace. The model only phrases it.
- The model never states a verdict that `rules` didn't produce (`builder/verdict_uses_user_thresholds`).

### B6. Price, costs and runway (D)

*As a builder, I know my price, costs, break-even and owner's pay.*

- Unit economics, pricing from cost, break-even and runway come from `calc`, each with a
  calculation trace (`FR-NUM-001`, `FR-NUM-004`).
- Inputs show their source. Guesses are `unverified` and say so.
- Personal figures never appear in the workspace unless the builder shares an aggregate.

### B7. Launch an MVP correctly (K)

*As a builder, I know what I may do before registering and what a correct launch needs.*

- What may be done before registering is stated only from cited pack entries. Otherwise
  "no verified answer, ask a professional" (`FR-LCH-001`).
- The technical launch checklist covers domain, hosting, privacy policy, terms, payments and
  analytics (`FR-LCH-002`).
- Landing page copy and first-customer experiments are drafts (L1) for the builder to approve.

### B8. Pick a legal form and register (K, H, R)

*As a builder, I pick a legal form and register without getting lost.*

- The legal-form recommendation comes from `rules.setup_rules` over the country pack, with
  reasons and citations (`FR-SET-002`, `FR-SET-003`).
- For a team, the co-founder equity split and vesting are calculated by `calc.equity` and
  **explained only**, with "not legal advice" and an advisor offered.
- The registration checklist (portal steps, documents, TIN) is a `LegalSetupPlan` with
  citations. BizzAgent prepares the forms; the **builder submits them on the official portal**.
  BizzAgent never submits to a government portal in v1.

### B9. Startup designation (K, R)

*As a builder, I find out whether I can be a designated startup and get the application ready.*

- **Registering first is not required.** Article 7(2) of Proclamation 1396/2025 lets an individual
  who is not registered be designated, so the journey offers designation as soon as the verdict is
  `go`, next to registration and not after it.
- Eligibility comes from `rules.designation` over cited pack entries and the builder's own answers. Every criterion that has no
  verified entry is shown as `TODO(source needed)` and the result says "likely eligible" or
  "can't tell yet". It never says "eligible" on unverified criteria.
- A `DesignationPack` artifact is assembled from the Business File: the profile, the
  `LegalSetupPlan`, the `EvidenceBoard` and the `FinancialSheet`, with each field's provenance.
- **Readiness.** The builder writes what they can show for each of the seven Early-Stage criteria in
  Directive No. 1154/2026, Article 21(1). `rules.readiness` adds up the most points that evidence could
  earn and names the most valuable gap. It is never called a score: only the committee gives points.
  Interviews already logged are shown next to the criteria they support.
- The pack also lists what the application asks for (Article 7(6)).
- The builder applies on the official platform. The expected answer date counts five working days for the
  check of the papers and thirty to decide (Articles 7(2) and 8). Reminders in EC and GC are not built.

### B10. Get into a programme (N, R)

*As a builder, I get into a hackathon, incubator or accelerator that fits.*

- Matches come only from the cited opportunity catalogue, with a source URL, a freshness date
  and scam flags (`FR-OPP-*`).
- The Common Application fills each programme's questions from the Business File, within their
  character limits (`FR-ACL-001`). A mock interview by voice gives rubric feedback.
- Submitting is an L2 action with an approval card.

### B11. Keep momentum (D, N)

*As a builder, I keep moving every week.*

- A weekly check-in respects snooze, opt-out and quiet hours (`FR-JRN-003`).
- Deadline and opportunity watchers add inbox cards.
- Tasks can be assigned to co-founders, and the Passport grows as facts become `established`.

### B12. First customers (D, L)

*As a builder, I know who to contact, what to say and when to try again, because finding the first
customers is where I get stuck.*

- **Why:** builders name finding first customers as their hardest step in founder forums. That is
  anecdotal, so we measure it ourselves (people contacted, replies, customers) and claim nothing.
- The builder lists people by a short description, where to reach them and why them.
- The message fits the stage: until the verdict is `go` it asks for a conversation and does not sell.
  After `go` it asks them to be a first customer. A fixed template works without AI; the builder's own
  model can draft a personal one.
- BizzAgent never sends anything. The builder copies the message, sends it and says so.
- Reminder days come from `rules.outreach`: four days after the first message, seven after the first
  reminder, then never again. These are product conventions, not researched numbers.
- The builder's next actions show a due reminder first, ask for people to talk to while evidence is
  missing, and after `go` point to the first customer.
- Not built yet: finding people for the builder.

### B13. Use it from my own agent (K, D)

*As a builder who already works with an AI agent, I ask it about my business, so I need no second
subscription and no API key.*

- Settings → AI creates a connection for one workspace. The token is shown once, lasts 90 days, and
  ends when the builder disconnects it, changes their password or leaves the workspace.
- The agent can read the next steps, the business file, the cited local rules and the customer list,
  and use the calculators. If allowed, it can add people to contact.
- It cannot record interviews or sent messages, or change pass marks: the verdict rests on them, so
  only a person enters them. Private savings are never returned.
- Not built yet: sign-in through a browser window (OAuth), which some apps require.

## 5. What the agent never does

- Sign anything, including a co-founder agreement.
- Submit to a government portal (v1 prepares; the builder submits).
- Send outreach or messages without an approval card.
- Make a legal, tax or investment determination.
- Pay a third party.
- Read or move personal-space data.

These are the L3 hard limits, plus "no government submission" for this slice
([agent operating model §2](../architecture/agent-operating-model.md#2-autonomy-levels)).

## 6. How we measure it

No source shows that AI tools raise startup success, so we claim nothing and measure our own
numbers.

| Metric | Target | How |
|---|---|---|
| Time from sign-up to the first plan (B2) | < 10 min median | analytics |
| Interviews logged per validation | tracked | DB |
| Verdicts that come from the builder's own thresholds | 100% | `builder/verdict_uses_user_thresholds` |
| Days from idea to registration | tracked | DB (registration date is user-reported) |
| Designation packs completed | tracked | DB |
| Fabricated facts on the Builder golden set | **0** | `make eval` |

## 7. Out of scope for this slice

- Submitting to government portals, and any registry lookup that has no official API.
- Hiring, payroll and the growth coach beyond the weekly check-in.
- Running models on the phone ([ADR-0035](../architecture/adr/0035-choose-your-ai.md)).
- Other personas' journeys. They stay on the mock client until their own slice.
