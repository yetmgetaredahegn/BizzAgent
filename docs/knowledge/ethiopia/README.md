# Ethiopia pack: coverage and open TODOs

> **What this is:** the topics the Ethiopia pack must cover, and their status. **This page states no legal facts.** Facts live only in sourced entries.
> **Who reads it:** content reviewers, product.
> **Last reviewed:** 2026-12-23

Most rows below are `TODO(source needed)` until an entry with an official source exists in
`backend/knowledge/et/`.

| Topic | Entry ids (planned) | Status |
|---|---|---|
| Legal forms under the Commercial Code (sole proprietorship, partnerships, PLC, one-member PLC, share company) | `et.legal_forms.*` | TODO(source needed) |
| Commercial registration and business licensing | `et.registration.*` | TODO(source needed) |
| One-person / one-member PLC specifics | `et.legal_forms.one_member_plc` | TODO(source needed) |
| Share company basics | `et.legal_forms.share_company` | TODO(source needed) |
| Cooperatives | `et.legal_forms.cooperative` | TODO(source needed) |
| Chamber of Commerce membership | `et.chamber.*` | TODO(source needed) |
| TIN registration | `et.tax.tin` | TODO(source needed) |
| VAT / turnover tax basics and thresholds | `et.tax.vat`, `et.tax.tot` | TODO(source needed) |
| Employment basics: contracts, probation, hours, leave, termination | `et.labour.*` | TODO(source needed) |
| Income-tax brackets and pension contributions (for payroll) | `et.payroll.*` | TODO(source needed) |
| Ethiopian calendar and fiscal year | `et.calendar.*` | TODO(source needed) |
| Export basics: export permit, certificate of origin, standards bodies, trade agreements (e.g. AfCFTA) | `et.export.*` | TODO(source needed) |
| Pre-registration activity and MVP launch: what individuals may do before registering; when registration is required; receiving payments as an individual | `et.launch.*` | TODO(source needed) |
| Data protection basics for apps | `et.data_protection.*` | TODO(source needed) |
| Public registry or TIN lookup APIs, if any exist | `et.registry_api.*` | TODO(source needed) (never assume one exists) |
| Startup designation: definition, eligibility, response time, validity, changes to report, grants | `et.startup.*` | **Quoted** from the gazette copy on justice.gov.et (Proclamation 1396/2025, read 2026-12-23). `verified: false` until a content reviewer signs off. English only |
| Startup designation directive: levels, Early-Stage points, documents, deadlines, complaints, reports | `et.startup.{directive,early_stage,documents,response_time,appeal,reports}` | **Quoted** from [Directive No. 1154/2026](https://justice.gov.et/wp-content/uploads/2026/11/1154_Startup_and_Startup_Ecosystem_Builder_Designation_Issuance.pdf) (English copy on justice.gov.et) and the [StartupET portal](https://startupethiopia.et/eligibility), read 2026-12-23. The 70 % pass mark for a first application comes from the portal; Article 18(1) states it for renewal. `verified: false`. The points of the two later levels are not in the pack yet |
| Online registration and licensing through the e-Trade portal | `et.registration.etrade.*` | TODO(source needed) |
| Receiving payments: local gateways, cards, foreign-currency proceeds for service exporters | `et.payments.*` | TODO(source needed) |

Seeding rule for PR C1: add only entries whose official source the author actually opened and
quoted. Everything else stays a TODO stub with no claims.

## Research leads for the Builder slice (2026-12-11)

These are **where to look**, not facts. Most links are secondary sources (law-firm notes, news,
summaries). They are not acceptable as an entry's only source
([COUNTRY_PACKS §3](../COUNTRY_PACKS.md#3-sourcing)). An entry needs the official text: the
proclamation in the Federal Negarit Gazeta, the issuing ministry's directive, or the portal's own
pages.

| Topic | Official source to find | Secondary leads (to locate it, not to cite) | Known disagreements |
|---|---|---|---|
| `et.startup.*` | Startup Proclamation No. 1396/2025 (Negarit Gazeta); MInT designation directive; [startupethiopia.et](https://startupethiopia.et/) | [Mondaq](https://www.mondaq.com/corporate-and-company-law/1728380/ethiopias-new-startup-proclamation-no-13962025), [GEN](https://www.genglobal.org/atlas/startup-proclamation), [Dablo](https://dablolawfirm.com/ethiopias-startup-law-a-new-framework-for-innovation-driven-businesses/), [Legal Service Ethiopia](https://www.legalserviceethiopia.com/legal-updates/the-ethiopian-startup-proclamation-no-1396-2025-a-guide-to-incentives-and-legal-framework) | Settled from the gazette: five years for a licensed organisation (Art. 7(3)), no revenue cap in the proclamation, in force on publication, 2 September 2025 (Art. 44). The directive was read on 2026-12-23 |
| `et.registration.etrade.*` | The e-Trade portal (etrade.gov.et); Ministry of Trade and Regional Integration | [Mondaq 2026 guide](https://www.mondaq.com/shareholders/1763736/how-to-register-a-company-in-ethiopia-step-by-step-legal-guide-2026), [Deel](https://www.deel.com/blog/sole-proprietorship-ethiopia/) | Federal ministry vs regional bureaus for sole proprietors; which authority issues the TIN |
| `et.tax.vat` | Ministry of Revenue; the VAT proclamation | [Deel](https://www.deel.com/blog/sole-proprietorship-ethiopia/) | The VAT registration threshold must be quoted from the proclamation |
| `et.payments.*` | National Bank of Ethiopia directives; the gateway's own terms | [Shega on Chapa](https://shega.co/news/chapa-officially-launches-payment-gateway-service) | Fees and supported card networks change; quote the gateway's current terms only |
| `et.data_protection.*` | Personal Data Protection Proclamation No. 1321/2024 (Negarit Gazeta) | [DLA Piper](https://www.dlapiperdataprotection.com/?c=ET&t=law), [CIPIT](https://cipit.strathmore.edu/?p=4868) | Some notes cite it as 1324/2024; confirm the number against the gazette |
