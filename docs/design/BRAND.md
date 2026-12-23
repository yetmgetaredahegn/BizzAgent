# BizzAgent brand: "Stamped"

> **What this is:** the visual identity: concept, logo, colour (with measured contrast), typography, signature components, layout, imagery, voice and the review process.
> **Who reads it:** designers and front-end engineers. Tokens are in [tokens.json](tokens.json); components are in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
> **Last reviewed:** 2026-12-10 · **Status:** brand board v2 awaiting the owner's logo pick; the colour changed from violet to stamp-ink blue on 2026-12-10 (§4)

## 1. Brief

| | |
|---|---|
| **Subject** | An agent that turns what a person says into business paperwork they can trust. |
| **Audience** | Ethiopian founders and small businesses, many of them low-literacy or voice-first; funders and partners. |
| **The UI's single job** | Make every number and claim feel **checked**, like a document that has been stamped. |

## 2. Concept: "Stamped"

The identity borrows from the material world of Ethiopian business paperwork, where trust is
physical:

- the rubber stamp on a licence
- the carbon-copy receipt book (white original, pink and yellow copies)
- the hand-ruled ledger
- the Ge'ez fidel chart

These objects are used as **information design**, not ornament:

| Paperwork object | UI role |
|---|---|
| Evidence stamps | The four provenance states |
| Carbon copies | Document roles: original / draft copy / file copy |
| Receipt tape | Calculation traces |
| The fidel grid's 7 orders | The 7-stage journey |

Ethiopian context comes through **content and conventions**: birr, the EC calendar, kebele,
Ge'ez script and local examples. There are **no** flags, tibeb borders, coffee-cup clip art or
stock "Africa" imagery.

**Balance.** The identity is simple but not plain. The creative layer is paperwork objects that
each carry meaning (see [ux-principles §4](ux-principles.md#4-balanced-creativity)), under a strict
per-screen budget.

**Generic directions explicitly avoided:**

- cream + serif display + terracotta
- near-black + one acid-green or vermilion pop
- broadsheet hairline columns
- purple-to-blue or blue-to-cyan gradient heroes and bands, and colour blobs
- Inter / Space Grotesk / IBM Plex as "safe" faces
- emoji section markers
- centred-everything layouts
- uniform `rounded-lg` cards with accent rails
- glows and glass
- decorative 01/02/03 numbering

## 3. Logo and name

**Name.** The product is **BizzAgent**, written **ቢዝኤጀንት** in Amharic (confirmed by the owner).
The Amharic name starts with **ቢ** (bi). An earlier draft of the mark used ብ (bə); that was wrong
and is withdrawn. Two story names were shown as alternatives (Mahtem ማኅተም "seal" and Wekil ወኪል
"agent"); the owner may choose one. A rename is a separate PR and needs a trademark, domain and
existing-company check first.

**The story.** *You say it, and it becomes a stamped, trusted paper that travels with you.*

**Concepts** (SVG sources in [logo/](logo/); all are built from the real ቢ letterform outline):

| | Concept | Story | Notes |
|---|---|---|---|
| A | **Voice becomes record** | A sound wave under the letter settles into a stamp | Modern; least "paperwork" |
| B | **The round office stamp** | Ethiopian office stamps are round with rim text: ቢዝኤጀንት above, BIZZAGENT below, a speech bubble with ቢ in the middle | Most recognisably official. Rim text is too fine below about 40 px, so small sizes drop to two rings and ቢ |
| C | **The clipped receipt** | A torn receipt slip with ቢ, held by a paper clip: your business papers, kept together and checked | Friendly, ownable, ties to the interface motifs |
| D | **The receipt roll** | A roll feeds a printed receipt with ቢ, two lines of work and a checked stamp | Best "step by step" story; generic at small sizes |

**Recommendation.** **C is the product logo. B is the document seal**, stamped on every export
next to the verification QR code. The final choice is recorded here after the owner picks.
**Working default for the prototype: C (logo) and B (seal).** The logo is one component
(`Logo`, `LogoMark`), so changing the choice is a one-file change.

**Rules (all concepts):**

- **Wordmark.** "BizzAgent" in Familjen Grotesk 700, with the "zz" kerned tight like a stamped
  serial number. Amharic wordmark "ቢዝኤጀንት" in Noto Sans Ethiopic 700.
- **Small marks.** Each concept has a simplified mark for 16–32 px (favicon, tab, app list).
- **Colour.** One colour: stamp ink. A knock-out ring in the page colour keeps the paper clip
  readable over the slip. On stamp-ink backgrounds, the mark is `on-stamp`.
- **Lockups:** mark only (app icon, favicon), horizontal (header), stacked Amharic.
- **Clear space** = the height of the ቢ. **Minimum size** 20 px (16 px with the small mark).
- **Cultural check: required before launch.** A native reviewer confirms the use of ቢ, the
  spelling "ቢዝኤጀንት" and the rim text.

## 4. Colour

**Theory:**

- **Primary hue: stamp-ink blue.** The ink of the office stamp (ማኅተም) on a licence or a
  receipt. Blue and violet are both everyday stamp-pad inks in Ethiopia: both are sold in Addis
  Ababa today ([Jiji, Addis Ababa](https://jiji.com.et/addis-ababa/285-ink-stamp-pads);
  [Jiji, Ethiopia](https://jiji.com.et/285-ink-stamp-pads)), and violet official handstamps were
  used on Ethiopian Government stationery in the 1940s
  ([Doig](https://www.doigsden.com/ALHandstamps.htm)). The owner reports that these two are the
  inks offices, banks and businesses use for seals. Which one is most common:
  `TODO(source needed)`.
- **Why blue and not the earlier violet `#4A2FBF`.** The owner's decision (2026-12-10): blue
  reads lighter and more open. Blue is also the usual fintech colour, so the brand stays
  distinct through its concept (stamps, receipts, the ledger) and the Meskel complement, not
  through its hue.
- **Complement: Meskel yellow.** From the adey abeba flower and the yellow carbon copy. Against
  blue ink it is close to a true complement, and it is the palette's one contrast pair. It is
  used **only as a highlight fill behind dark text**: "needs your attention", the active
  question, the underline in the landing headline. **Never as text.**
- **Sky** is analogous to the ink and adds no contrast, so it is decoration only: a
  low-opacity wash or tint. **Never text, an icon on its own, or a focus ring.**
- **Neutrals** are cool and biased toward the ink: a blue-white paper and navy ink. Never warm
  cream. Screens stay 85–90 % neutral, with at most one gradient on a page (the sky wash behind
  the landing receipt).
- **Semantic colours** are separate from the brand hues and **always paired with a stamp shape
  and a label**. Colour is never the only signal.
- **Carbon-copy tints** mark document roles.
- **Tints.** A tint behind text of the same colour (hover, selected, a status box) is at
  most 8 % (`bg-stamp/8`, 4.6:1 on paper; the status colours do better). At 10 % stamp falls
  below 4.5:1.

**Themes.** Light is the default. Dark is a navy set that a person chooses in Settings ›
Appearance; the device setting never forces it unless they pick "same as this device". Public
pages (`app/(marketing)`: landing, passport, verify) are always light, through the generated
`.always-light` class, so the first impression is the same for everyone (owner's feedback,
2026-12-10: the old dark version looked wrong).

**Measured contrast.** WCAG 2.x relative luminance, computed by script and rounded down. The
figures are against `paper`. In dark, `surface` is lighter than `paper`, so text on it measures
a little lower: the lowest is 6.0 (`contradictory`), and `line-strong` is 3.1.

| Token | Light | Dark | Use | Contrast light / dark |
|---|---|---|---|---|
| `paper` | `#F5F9FC` | `#0E1A2A` | page ground | — |
| `surface` | `#FFFFFF` | `#15263A` | sheets, panes | — |
| `ink` | `#15263A` | `#EAF1F8` | text | 14.4 / 15.3 |
| `muted` | `#55697C` | `#A5B7C9` | secondary text | 5.3 / 8.5 |
| `line` | `#E4EDF4` | `#24384F` | decorative dividers only | 1.1 / 1.4 (**not** for controls) |
| `line-strong` | `#768CA0` | `#5A7590` | input and control borders | 3.2 / 3.6 (≥ 3:1 non-text) |
| `stamp` | `#0A6FA8` | `#4FB0EA` | primary actions, links, logo | 5.1 / 7.2; white on stamp 5.4; dark paper on dark stamp 7.2 |
| `stamp-strong` | `#0C5F8F` | `#8FCDF3` | pressed / hover | 6.5 / 10.1; white on it 6.8 / dark paper on it 10.1 |
| `sky` | `#16A8D9` | `#16A8D9` | decoration fill only | 2.5 / — (**never** text) |
| `scrim` | `#15263A` at 40 % | `#050B14` at 70 % | dialog backdrop: dims the page in both themes | — |
| `meskel` | `#F2C230` | `#F2C230` | highlight fill only; text on it is `on-meskel` (light ink / dark paper) | 9.1 / 10.4 |
| `copy-pink` | `#FBE9EE` | `#38252C` | drafts awaiting approval | ink on it 13.1 / 12.5 |
| `copy-yellow` | `#FFF6D6` | `#342A19` | file copies / exports | ink on it 14.1 / 12.3 |
| `established` | `#1C6E47` | `#5CC98F` | solid double-ring stamp | 5.8 / 8.5 |
| `unverified` | `#8A5300` | `#F0B44C` | dashed-ring stamp | 5.9 / 9.4 |
| `missing` | `#5B6878` | `#9DB0C3` | empty ring | 5.3 / 7.8 |
| `contradictory` | `#B42A22` | `#FF7A6E` | double-struck stamp | 6.0 / 6.8 |

Every text colour above also passes on the carbon-copy tints (the lowest is `stamp` on light
`copy-pink`, 4.6). `web/src/styles/contrast.test.ts` checks both palettes in
[tokens.json](tokens.json) and runs with `npm test`. It fails below 4.5:1 for text on `paper`,
`surface` and both copy tints, below 3:1 for control borders, and below 4.5:1 for stamp and the
four status colours on an 8 % tint of themselves.

## 5. Typography

| Role | Face | Why |
|---|---|---|
| Display | **Familjen Grotesk** 500–700 | A grotesque with ink-trap character, used with restraint: titles, big figures, the wordmark |
| UI / body | **Atkinson Hyperlegible Next** | Designed for low-vision legibility; fits a low-literacy, voice-first audience |
| Figures | **Atkinson Hyperlegible Mono** | Tabular numerals for money, receipt tape and tables |
| Ge'ez | **Noto Sans Ethiopic** (UI) · **Noto Serif Ethiopic** (Amharic display headings) | Large x-height; `:lang(am)` line height 1.7 |

All five faces are open source (SIL OFL) and ship with the web app as `@fontsource-variable/*`
packages, so a build does not depend on a font server.

- **Scale:** 12 / 14 / 16 / 18 / 22 / 28 / 36 / 48. At most 3 sizes per screen. Body text is at
  least 16 px on mobile.
- **Money:** "Br 12,500" / "ብር 12,500", with tabular figures.
- **Dual dates:** "21 Meskerem 2019 EC · 1 Oct 2026".

## 6. Signature components

They are specified in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#3-signature-components):

- **EvidenceStamp**
- **ReceiptTape**
- **CarbonSheet**
- **FidelJourney**
- **CitationSlip**
- **CostTicket**
- **VoicePill**
- **ScamFlag**
- **DualDate**
- **BirrAmount**
- **TermTooltip**

**The one orchestrated motion:** the EvidenceStamp "press". A 140 ms animation (scale
1.06 → 1, plus the ink settling) plays when a field becomes established. With reduced motion,
the change is instant.

## 7. Layout and composition

- Asymmetric, left-aligned, editorial-tool layouts.
- The workspace is a **ledger spread**: the conversation is a narrow "receipt roll" column and
  the artifact is a wide sheet.
- **Radius scale:** 2 px (stamps, tickets: paper-like), 8 px (sheets), full (pills). Never uniform
  rounding.
- A shadow appears **only on the active sheet**. Separation comes from surface tint and spacing,
  not borders on everything.
- 4 px base / 8 px rhythm. 12 columns on desktop, 4 on mobile.

## 8. Imagery and icons

- Lucide icons at a 1.75 px stroke.
- **Real user photos** (their licence, their workshop) are the imagery.
- Empty states use a single-colour line drawing of the relevant paperwork object (a stamp pad, a
  receipt book) in stamp ink. No 3D art, no stock people.

## 9. Voice and tone

Plain, warm, specific, never hype. Always say where a number came from. "I don't know yet" is
acceptable copy. See [content guidelines](content-guidelines.md).

## 10. Review process

1. This document, [tokens.json](tokens.json) and a **brand board with key-screen mockups**
   (published as a private artifact: [brand board v2](https://claude.ai/artifact/UAUbLsy9cXYWMkSHCwMizy);
   it predates the change to blue)
   are reviewed by the owner. The mockups cover onboarding,
   Home, Talk with ReceiptTape, Opportunities and CostTicket, at 390 and 1440, in light and dark,
   in 3 languages.
2. Optionally, the same frames and a component library go to Figma.
3. **The owner approves the brand board before PR F starts.**
4. PR F generates `web/src/styles/tokens.css` from `tokens.json` (`npm run tokens`). A test fails
   if they drift.
