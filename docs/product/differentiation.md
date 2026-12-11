# Differentiation: why BizzAgent and not a general assistant

> **What this is:** BizzAgent's positioning against ChatGPT, Claude (including Cowork), Gemini and similar, the moat test, and the unique features.
> **Who reads it:** product, marketing, anyone proposing a feature.
> **Last reviewed:** 2026-12-11

## 1. Positioning

General assistants give **answers**. BizzAgent gives **verified, stamped, submittable
outcomes**. They are tied to:

- local truth (cited, human-verified country packs)
- the user's real numbers over time (ledger, statements, artifacts)
- the people who fund them (on-platform funders and programmes)

It also works **inside** those assistants through an MCP connector, so it complements them rather
than only competing with them.

## 2. Comparison

| Need | General assistant today | BizzAgent | Moat |
|---|---|---|---|
| "How do I register a one-member PLC in Ethiopia?" | Plausible text that may be outdated or invented | A verified pack entry with a citation, verifier and review date, then a stamped checklist; escalation to a vetted local expert | K, H |
| "What's my real margin?" | Computes from whatever you type at that moment | Margin from **your ledger** (voice entries, receipts, imported statements), tracked over time and benchmarked | D |
| "Find me funding or accelerators" | A web search summary | Deterministic eligibility on on-platform calls, the Common Application, deadline watchers, a scam guard, outcome stats | N |
| "Write my proposal" | A draft document | An evidence-graded pack funders accept and can verify: QR-verifiable, tamper-evident, expert-stamped when needed, submitted on-platform | R, N |
| "Help me in Afaan Oromo on a feature phone" | Limited Oromo, needs a smartphone app | Voice-first in am/om/en, on web now and on Telegram, WhatsApp and IVR later, with helper mode | L |
| "Is my business investor-ready?" | A generic checklist | A deterministic Funding Readiness Score from evidence grades and ledger history, plus a deal room | D, N |
| "I already use ChatGPT or Claude" | — | A **BizzAgent connector (MCP)**: verified knowledge, calculators, opportunity search and, with consent, the Business File, metered from the wallet | K, D |
| "Should I build this?" | An opinion, usually encouraging | A verdict from `rules` against thresholds the builder set **before** the interviews, over evidence they logged | D |
| "How do I become a designated startup?" | A summary that may mix up drafts, the final law and blog posts | Eligibility from cited pack entries, with every unverified criterion shown as such, and a designation pack built from the Business File | K, R |
| "I want to use my own model" | Locked to one vendor | BizzAgent AI, your own key, your computer's model, or your own agent through MCP. Numbers and verdicts stay deterministic whichever you pick ([ADR-0035](../architecture/adr/0035-choose-your-ai.md)) | K, D |

## 3. The moat test

**A feature ships only if it uses at least one of these:**

1. **K: Verified local knowledge.** Human-verified country packs with citations.
2. **D: Persistent business data.** Ledger, statements, artifacts and their history.
3. **N: Network.** Funders, programmes, advisors and peers on the platform.
4. **R: Real-world rails.** Verification, submission, booking, payments and documents that
   others accept.
5. **L: Local access.** Amharic and Afaan Oromo voice, local channels, the EC calendar, birr,
   low literacy.
6. **H: Human experts.** Vetted professionals who review and stamp.

"Chat about X" features that any assistant does equally well are **not** built standalone. They
exist only as steps inside a moat feature. Feature proposals must name their moat in the
[feature catalog](feature-catalog.md).

## 4. Unique features

| Feature | What it does |
|---|---|
| **Verified Business Passport** | A consented, portable profile showing which facts are established and by what: licence check, ledger, expert stamp or field visit. Shared by link or QR with an expiry. The viewer sees the evidence grade per field. |
| **Common Application** | Apply once, reach many. The Business File maps onto each call's form (`CallConfig.field_map`), with per-funder gaps side by side. |
| **Funding Readiness Score** | Deterministic and explainable: evidence grades, ledger months, document completeness, legal status and contradictions. Shows the top 3 actions that raise it. |
| **Statement and receipt import** | Mobile-money and bank exports, plus receipt photos, feed the ledger. This turns *unverified* sales into *established* figures. Formats are verified before parsers are written. |
| **Expert Stamp marketplace** *(later)* | Vetted lawyers, accountants and BDS advisors add an `expert_review` stamp, paid from the wallet. "The agent does 80%, a professional stamps the 20%." |
| **Field verification booking** *(later)* | A partner field officer's checklist becomes `established` evidence. |
| **Tamper-evident documents** | Every export carries a content hash and a QR code linking to a public verify page. |
| **Peer benchmarks** *(later)* | Opt-in and anonymised, with k-anonymity ≥ 10 per cell. A cell is hidden if fewer businesses contribute. |
| **Funder outcome intelligence** *(later)* | Acceptance rates, award sizes and rejection themes from on-platform data. |
| **MCP connector** | Tools for knowledge search, calculators, opportunity search, the Business File (scoped and consented) and Passport sharing. |
| **Always-on watchers** | Opportunity, compliance, competitor, price and deadline watchers, inside consented scopes. |
| **Deal room** *(later)* | A consented investor data room with view tracking and revocation. |
| **Registry checks** *(later)* | Only where an official public registry or API exists. Never assumed. |
| **Community circles** *(later)* | Peer groups, mentor office hours, equb and cooperative tools. |
| **Pre-registered validation verdicts** | The builder sets go/pivot thresholds before the interviews. `rules` gives the verdict from logged evidence, so neither the builder nor the model can move the goalposts afterwards. |
| **Startup designation pack** | Eligibility against cited pack entries (unverified criteria are shown as such), and an application pack built from the Business File with per-field provenance. |
| **Choose your AI** | BizzAgent AI, your own API key, your computer's model through the desktop app, or your own agent through MCP. It is safe because the model is never a source of numbers or verdicts. |

See [ADR-0028](../architecture/adr/0028-moat-test-and-connector.md).

## 5. Builders: why BizzAgent and not an AI co-founder tool

The first vertical slice targets solo developers, builders and small teams
([slice-builder](slice-builder.md)). Research done on 2026-12-11. Vendor claims below are the
vendors' own and are not verified.

| Who's already there | What they do | Where they stop |
|---|---|---|
| ChatGPT, Claude, Gemini | Builders already use them to draft and to code | They forget the business between chats, can make up local rules, keep no validation evidence, and have no programme network |
| "AI co-founder" tools, for example CoFound AI, aicofounder, Compass AI and FounderMind ([Product Hunt](https://www.producthunt.com/products/cofound-ai), [Indie Hackers](https://www.indiehackers.com/post/compass-ai-beta-launches-april-3rd-an-ai-co-founder-that-already-knows-your-tool-900ba195b8)) | Idea feedback on personas, assumptions and risks | Global and generic. The idea score is the model's opinion. Nothing on Ethiopian registration, designation, payments or birr |
| ILO SABY, an AI business adviser on WhatsApp ([ILO](https://www.ilo.org/resource/article/ai-business-adviser-your-pocket-what-we-are-learning-ilo%E2%80%99s-saby-pilot)) | Advice alongside human trainers, piloted mainly in Kenya | Advice only. The ILO describes it as a pilot still gathering evidence |
| Innovation hubs such as iceaddis and blueMoon ([Nucamp](https://www.nucamp.co/blog/top-10-tech-coworking-spaces-and-incubators-in-ethiopia-in-2026)) | Human coaching in cohorts, coworking, hackathons | Limited seats and cohort timing. **They are partners** that publish calls on the platform, not rivals |

**Positioning for builders:** other tools give a builder opinions. BizzAgent gives them a cited
path, evidence they collected themselves, and applications that programmes accept.

1. **Cited local "how to start"** (K): registration, designation, tax basics and getting paid,
   each from a pack entry with a source and a date, or "no verified answer".
2. **Verdicts from evidence** (D): thresholds set before the interviews, and `rules` decides.
3. **The file becomes the application** (D, N, R): validation evidence and numbers feed the
   designation pack, programme applications and the Passport.
4. **Works inside your own tools** (K, D): the MCP connector brings BizzAgent's knowledge,
   calculators and Business File into Claude, ChatGPT, Cursor and other MCP clients.
5. **Choose your AI**: important to builders for cost, privacy and control. It works only
   because the moats above live outside the model.
6. **A network** (N, H): hubs and programmes publish calls; advisors stamp the equity split and
   the financials.
7. **Local access** (L): en, am and om; Telegram, the messenger Ethiopians use most
   ([Bento](https://www.bento.travel/ethiopia/messaging)); the EC calendar; birr.

We do not claim that AI raises startup success. No source we found measures it, so we report
our own [slice metrics](slice-builder.md#6-how-we-measure-it).
