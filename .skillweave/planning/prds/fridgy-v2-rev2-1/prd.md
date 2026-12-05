# Fridgy v2 (revision 2): Product Requirements Document

Status: draft, revision 2.1 (amendment, section 16) of `prd-rev2/prd.md`. Execution declared as assay/unicorn by the owner. Date: 2026-12-04.
Subject baseline: `<fridgy-repo>/index.html` (main, bb6ff90, 254 lines), read-only.
Inputs: `ideas-mealcompanion.md` (owner ideas), `market/market-check.md`, `brief.md`, `prd-rev1/` (previous PRD, not changed), `discovery/discovery.md`. Companion artifacts in this folder: `council-report-rev2.md`, `council-rev2/` (raw stages), `prd.json`, `design-report.md` (rev1 copy, tokens unchanged), `progress.txt`, `agents.md`, `README.md`. `council-report.md` and `council/` are the rev1 council, kept for reference.

Labels: **belegt** (verifiable in code, by computation, or stated directly by a source), **plausibel**, **unbestaetigt** (hypothesis about people or a claim from vendor material only). **Assumption** marks every decision input nobody evidenced; IDs are in section 12 and in `prd.json`.

## 0. Process notes and deviations

- The blueprint interview was answered from the inputs without questions to the owner, as instructed. Every unanswered point is an assumption (section 12).
- Council rev2: three seats (claude-haiku, claude-sonnet, claude-opus), Chairman claude-fable, full mode, run through Faigate; answering models verified in the response envelope. Consensus 0.8 (Chairman estimate), peer-ranking bias not controlled. Details, dissent and raw answers: `council-report-rev2.md`. A first run was truncated by a token cap and rerun; only the rerun is kept.
- No web search was run for this revision. Market input is the owner's `market/market-check.md`, whose evidence tiers are carried over unchanged (section 3). Its sources are vendor blogs, store pages and press, not independent studies.
- Design: no new design run. Tokens are taken from `prd-rev1/design-report.md` unchanged; the one new component (time chip) reuses existing tokens (section 6, row Design).
- Artifacts are written to `prd/` only (owner instruction), not to `.skillweave/`.
- `prd.json` uses `complexity_points` (Fibonacci) and no time estimates. The bundled schema still names the field `points`; the owner stated it is out of date, so `complexity_points` is kept.
- No code, no commits, no push. `prd-rev1/` is untouched.

## 1. Executive summary

> **Amendment 2.1 (2026-12-04, owner decision, no council round):** ingredients in the fridge are recognized automatically and listed, and the user decides what to use. M1 is reworded, the number of Musts stays 2. Recognition is simulated for the workshop and labelled. See section 16.

Fridgy v1 is a weekend prototype that looks polished and does little (no AI, 9 hard-coded recipes, ranking by a fixed `hype` number, belegt `index.html:189`, seven onboarding questions of which two are read, at least 39 inputs before a first result; discovery §3).

The owner now adds the **MealCompanion** vision: lifestyle and ADHD onboarding, a voice companion, gamification, ingredient and meal delivery, recipe generation. The council ran each idea against the workshop rule (at most 2 Musts, "what can we cut").

**Result: no new Must.** M1 (name-only ingredient entry with persistence) and M2 (ranked suggestions with have/missing and hard filters) stay. The core remains: type 3 or more ingredient names, get dinner you can cook tonight, ranked by what you already have, with what is missing marked. Success remains one number, the **Cooked-rate**.

What the ideas change in v2: one small **Variant** inside M2, a `Time tonight` chip (15/30/45 min), taken from the voice companion's first question. Everything else is parked behind a named gate or kept out of the product. The pilot probes the voice idea cheaply by reading the question set aloud (a method, not a feature).

## 2. Problem statement

Unchanged from rev1 (discovery draft, unbestaetigt; validate with 3-5 people):

> Berlin residents who cook for themselves or two after work do not know what they can cook from what they already have in 30 minutes, so they throw ingredients away or order food.

Current alternatives: plausibel, not researched by this team. The market check (section 3) adds the occupied space.

## 3. Market context (from `market/market-check.md`, tiers carried over)

Only statements with their tier. Numbers are third-party claims, not recomputed.

| Statement | Tier |
|---|---|
| The space is occupied: Samsung Food, Mealime, Plan to Eat, ADHD niche apps (NeuroNutrition, Tiimo, FeedMyADHD, PantryOK), voice cooking apps (Suvio, Cookie Voice Recipes), smart speakers | belegt as existence; effectiveness unbestaetigt (vendor material) |
| Samsung Food: Food+ 6.99 USD/month or 59.99 USD/year | belegt (one source, check the store) |
| Plan to Eat: 5.95 USD/month or 49 USD/year, often recommended for ADHD | plausibel (vendor blog) |
| Yummly was shut down in December 2024 | belegt (one source) |
| Mealime prices (2.99 vs 5.99 USD/month) | unbestaetigt (sources contradict) |
| AI meal-planning market size (about 0.83 to 0.95 bn USD 2025 in two reports; one blog says 2.7 bn USD for the wider market) | unbestaetigt (paid reports, basis unclear); **not used for any decision here** |
| No product found that combines "cook tonight from what I have" with minimal effort; none found that asks time, ingredients, persons and effort by voice first | plausibel / unbestaetigt: non-finds of a single search, not proof |
| Gamified health apps: small effects, measured on steps and BMI, not on nutrition (meta-analysis 2024, PubMed 39764571, summary seen) | belegt (summary only) |
| No study found on points or streaks for cooking | gap |
| Eating-disorder and shame risk of gamification | plausibel (expert statements in press) |
| Delivery: Kitchen Stories orders via a partner; Picnic affiliate (Awin) 5 EUR first order with recipe plus 1 EUR per recipe purchase; REWE delivers via Uber Eats, Wolt, Lieferando; Flink is linked to REWE | belegt (terms may change) |
| No public API documentation found for REWE, Picnic or Flink | unbestaetigt; realistic path is an affiliate link |
| Meal delivery needs logistics and a partner | plausibel |
| An ADHD statement is health data under GDPR Art. 9 (explicit consent) | plausibel, from general knowledge, not legally reviewed |
| Voice needs speech I/O and a model; the pilot app has no backend and no AI | Assumption (A-14) |

What this means: the occupied space argues for the narrow focus, not for breadth (market-check conclusion, plausibel).

## 4. Target user

Unchanged: primary persona **Lea** (discovery Frage 1): 29, Berlin, alone or with a partner, cooks on weekdays around 18:30, shops roughly weekly, wants to cook tonight and buy nothing extra. Person unbestaetigt, as target plausibel. Not targeted: macro-focused users, hosts and hobby cooks.

The ADHD idea does not create a second persona in v2: the needs the sources name (planning, shopping, stepwise execution; plausibel) are served for everyone by one action per screen, skippable steps and plain feedback.

## 5. Functional requirements

### 5.1 Must-haves (maximum 2)

| # | Must | One reason | Change vs rev1 |
|---|---|---|---|
| M1 | Get your ingredients into the app: take a photo of the fridge, review the recognized list and keep or remove each ingredient; name-only entry stays as the fallback; kept items are saved on the device | Without input there is no dinner suggestion. Photo plus review cuts typing to one tap per ingredient and lets the user decide what to use (owner wish, amendment 2.1). Recognition is **simulated** in v2 and labelled so. | reworded (amendment 2.1, section 16) |
| M2 | Recipe suggestions ranked by coverage then time, with have/missing and diet/avoid/time hard filters | This is the promise; v1 ranks by `hype` (belegt `189`). Filters are part of M2, not a third Must. | gains the time filter (Variant, section 5.5) |

Decision note (council, unanimous): no MealCompanion idea becomes a Must. If the owner forces one, the council names M1's persistence as the candidate to give up; that would cost US-7 and the 24 h cook-log instrument (OQ-7).

### 5.2 Enabling work that is not a Must

Onboarding (2 skippable steps), cook log and stats export, tests, docs, pilot. Unchanged in kind.

### 5.3 Nice (later, in this order)

1. Freshness first: optional expiry date as tie-breaker.
2. Autocomplete from catalog vocabulary.
3. Real step-by-step cook mode.
4. Shopping list derived from `missing`.
5. **New:** ingredient delivery as an affiliate link from the shopping list (gated, see 5.5).
6. German UI.

### 5.4 Not now (v1 cuts, unchanged)

Pro banner, paywall, `Upgrade`, 10-item navigation and badges, triple CTA, Meal Plan Studio, Macro Coach, Smart Shopping List and `Sync Smart Pantry`, Fridge Score, Pairing Lab, Chef Persona Quiz, Fridgy Feed, Save and Share, Cook Mode toast, settings pills and `Neural Pantry Mesh`, the `AI` claim, onboarding questions for name, household, skill, kitchen size and favourite chef. Line refs in discovery §4.

### 5.5 MealCompanion ideas: decision per idea (council rev2)

The conflict: the ideas widen Fridgy toward a companion with voice, community and delivery; the workshop rule narrows to at most 2 Musts and "what can we cut". Resolution in two parts. First, two horizons: MealCompanion is the vision label, Fridgy v2 is the evidence step. Second, an entry rule: an idea enters v2 only as a Variant inside M1/M2 with no new infrastructure and no new stored data field; everything else is parked behind a named gate, not rejected on opinion.

| Idea | Verdict | One reason | Depends on | Order | In the one-evening prototype? |
|---|---|---|---|---|---|
| Onboarding: habits, lifestyle, schedule | **Not now.** **Variant:** `Time tonight` chip (15/30/45) in the S2 Preferences sheet, a filter inside M2 | v1 asked 7 questions and read 2 (belegt). `minutes` already exists in the recipe model (belegt, section 7.1). The chip's value is plausibel only. | M2 | 2 | chip yes, habit questions no |
| ADHD statement | **Not now** as a question; **design for it, do not ask** | Health data (Art. 9, plausibel) that changes no result in v2 | legal review, consent flow, schema bump | off roadmap | no |
| Voice companion | **Not now.** **Variant as pilot method:** facilitator reads the question set aloud | Needs speech I/O and a model (A-14); the pilot has no backend or LLM (belegt, section 7) | backend, model, quantity model | after a v3 decision | in-app no; facilitator-read yes |
| Gamification: sharing, points | **Not now** | Evidence is small effects on steps/BMI, not nutrition (belegt, summary only); points on `I cooked this` would corrupt the Cooked-rate | cook-log baseline, accounts | off roadmap | no |
| Delivery: ingredients | **Nice**, after the shopping list | Realistic path is an affiliate link (belegt, Awin entry); no public API found (unbestaetigt); pulls against "buy nothing extra" | `missing` list, shopping list, baseline, partner terms | 6 | no |
| Delivery: meals | **Not now** | It is the alternative Fridgy competes against and needs a logistics partner (plausibel) | partner | off roadmap | no |
| Recipe generation | Runtime: **Not now.** **Variant:** authoring-time drafting, offline, human-reviewed, owner-gated | Runtime needs an LLM and backend and yields unreviewed `avoid` tags (risk 3). Authoring-time drafting only addresses risk 1 (thin catalog). | DATA-001, DATA-002; runtime: RES-001 HOLD plus backend decision | variant 3, runtime v3 | runtime no; catalog yes if the owner approves (OQ-11) |

Order of work: 1 M1 and M2; 2 time chip; 3 catalog growth and RES-001; 4 PILOT-001 with the facilitator-read voice probe; 5 existing Nice list; 6 delivery affiliate link; 7 v3 gate (runtime generation, then voice).

Stubs: no in-app stubs (council 2:1 against). A dead voice or delivery button repeats v1's fake-feature failure and breaks one action per screen. The only stub is a facilitator slide marked `Not built`.

ADHD handling (health data, plausibel, not legally reviewed):
- In v2 it is **not asked, not inferred, not stored**, not even locally. The market check allows "not asked or only stored locally"; the council went further because storing locally buys nothing while no result depends on it.
- A later field would need: legal review first; explicit opt-in with a purpose tied to a real effect; a separate on-device key outside `fridgy.v2`; a delete button; exclusion from `Copy my stats`.
- Efficacy of ADHD apps is unbestaetigt (vendor material). Fridgy makes no ADHD claim.

### 5.6 User stories

| ID | Story | Priority | Change |
|---|---|---|---|
| US-1 | As Lea, I want to see what the app does the moment it opens, so that I know whether to continue | High | |
| US-2 | As Lea, I want to skip any setup question, so that I reach my fridge in seconds | High | |
| US-3 | As Lea, I want to add ingredients by typing only the name, so that entry takes seconds | High | |
| US-4 | As Lea, I want dinner ideas ranked by what I already have, so that I buy nothing extra | High | |
| US-5 | As Lea, I want to see which ingredients are missing, so that I can judge the recipe at a glance | High | |
| US-6 | As a vegetarian or someone avoiding nuts, I want recipes I cannot eat hidden | High | |
| US-7 | As Lea, I want my fridge to still be there tomorrow | High | |
| US-8 | As the team, we want to know whether people cook what we suggest | High | |
| US-9 | As Lea, I want to say how much time I have tonight, so that I only see recipes that fit | Medium | **new** |

### 5.7 Acceptance criteria

Binary criteria per task are in `prd.json` (19 tasks). Cross-cutting rules (rev1 rules kept):

- All user text is escaped; no `innerHTML` with user input (UI-005).
- Zero network requests at runtime; CSP `connect-src 'none'` (ARCH-001, MEAS-002, TEST-001).
- No `hype`, `Math.random` or fake score in ranking (CORE-002).
- Skipping never hides state: the active filter state, including a time cap, is visible on S2 (UI-004, UI-006).

New in rev2:

- No reward, points, streak, badge or reminder tied to `I cooked this` (MEAS-001).
- No question about habits, routine, schedule, household, ADHD or any health condition, in the UI, `prefs` or any storage key (UI-003, MEAS-002, TEST-001 static scan).
- No voice, microphone, speech API, delivery link, share action or LLM call in the shipped file (TEST-001 static scan).
- The time cap is a filter, not a score, and is session-only (CORE-002, UI-006).

## 6. Non-functional requirements

| Area | Requirement | Verified by |
|---|---|---|
| Performance | Chip add, filter change, time-chip change and cook confirmation within 100 ms. Ranking over the full catalog (about 30 recipes) runs well inside that. | UI-002, UI-003, UI-006, MEAS-001 |
| Accessibility | WCAG 2.2 AA target: contrast computed from tokens, keyboard-only flow, labels, 44 px targets, text markers for have/missing and for the selected time chip, 320 px width and 200% zoom | A11Y-001 |
| Security | No external requests; escaped rendering; storage limits (40 chars per item, 30 items); unknown storage versions never overwritten | UI-005, DATA-003, MEAS-002 |
| Privacy | Nothing leaves the device unless the user copies the stats summary; aggregates only; delete button | MEAS-002 |
| Compliance | No personal data collected. **No health data (GDPR Art. 9) is asked, stored or exported by design.** The allergen filter is a convenience, never a safety claim (risk 3). | UI-003, MEAS-002, TEST-001 |
| Compatibility | Evergreen browsers with `localStorage`; in-memory fallback | DATA-003, UI-004 |
| Scalability | Not applicable: no backend, single device | n/a |
| Language | English UI (A-7) | Owner decision |
| Design | Tokens unchanged from `prd-rev1/design-report.md` section 2. The time chip uses the existing chip component: unselected `color.bg` background with `color.ink` text; selected `color.ink` background with `color.surface` text (14.78:1, computed in rev1) plus a text marker; 44 px target. No new token. A11Y-001 re-verifies the selected state. | A11Y-001 |

## 7. Technical architecture

Unchanged from rev1 in shape: one static `fridgy-v2/index.html`, vanilla JS, no framework, no build step, no runtime dependencies, no backend, no LLM, state in `localStorage` key `fridgy.v2` with `schemaVersion`. Pure functions in marked `core` and `data` blocks, tested with `node --test`. Catalog inline, at least 30 curated recipes with explicit `diet[]` and `avoid[]` tags, now at least 8 of them at 15 minutes or less (A-16).

```
user input -> match() -> rank(inventory, prefs, catalog, {maxMinutes}) -> S2 list -> S3 recipe
                                   ^                                           |
                          store (localStorage) <---- cookLog{timeFilter?} <----+
                                   |
                       stats summary (user copies) -> facilitator
```

Voice, runtime generation, delivery and any health field require a backend or new data and are **out of v2**. Any of them first needs an owner decision on a backend and its privacy terms (OQ-10, OQ-12).

### 7.1 Data model overview

| Entity | Fields | Change |
|---|---|---|
| Recipe | `id`, `name`, `minutes`, `diet[]`, `avoid[]`, `ingredients[{name, staple}]`, `steps[]` | none |
| Inventory item | `name` (<= 40 chars), no quantity, date or category | none (no quantity model, so no portions or "extra for tomorrow") |
| Prefs | `diet`, `avoid[]`, `onboardingDone` | none; no time, habit or health field |
| Session state | `maxMinutes` (15, 30, 45; default 45), not persisted | **new, memory only** |
| Cook log entry | `recipeId`, `openedAt`, `answer`, optional `timeFilter` (boolean) | **additive optional field** |

### 7.2 Data boundaries (versioned contracts)

| Boundary | Artifact | Versioning | Producer | Consumer | Compatibility | Change |
|---|---|---|---|---|---|---|
| storage | localStorage record `fridgy.v2` (schemaVersion, inventory, prefs, cookLog) | integer `schemaVersion`, stays 1 | app `store` block | UI screens, cook-log logic, stats view | additive optional fields within a version; higher or unparseable version never overwritten; incompatible change bumps version with migration and fixture | `cookLog[].timeFilter` optional |
| telemetry | stats summary text from `Copy my stats` | integer `summaryVersion`, stays 1 | app stats view | pilot facilitator (manual) | additive optional fields only; no ingredient lists, recipe ids, preference values, identifiers, health data or sub-day timestamps | optional `opensWithTimeFilter` |

Tasks: DATA-003, MEAS-001 (storage), MEAS-002 (telemetry). No network, process, adapter or public API boundary exists in v2.

### 7.3 Matching and ranking rules

Rev1 rules kept (whole-token matching with alias map, staples excluded, sort by coverage desc, minutes asc, missing count asc, id asc; hard filters hide, they do not lower rank; five discovery fridges as fixtures). New: `maxMinutes` is one more hard filter applied before sorting; with 45 (default) the output equals rev1.

## 8. Success metrics (binary and testable)

### 8.1 Product metric: Cooked-rate (unchanged)

Recipe opens confirmed as cooked within 24 h divided by all recipe opens; `unknown` stays in the denominator and is reported separately. Instrument: on-device cook log, aggregate export by explicit copy, moderated pilot with at least 5 testers (DOC-001, PILOT-001).

Stated honestly:
- No target number before a baseline exists.
- The pooled rate is biased upward by non-returners who never export; report n and unknown.
- Stated intent (`Would you cook this tonight?`, and any answer in the facilitator-read voice probe) is never reported as the Cooked-rate.
- Label of the result: unbestaetigt until PILOT-001 has run.
- **New:** the time chip is not claimed to raise the Cooked-rate (A-11). PILOT-001 reports only how many testers used a chip below 45 min, with no causal claim, and keeps it apart from the rate.
- **New:** no reward or streak touches the cook confirmation, so the metric is not changed by the interface being measured.

### 8.2 Build-time acceptance metrics

| Metric | Target | Measurement |
|---|---|---|
| False matches on the `a,b,c,d,e` fixture | 0 | CORE-001, CORE-002 |
| Recipes over 45 min in any result list | 0 | CORE-002, TEST-001 |
| Recipes above the selected time cap in a result list | 0 | CORE-002, UI-006 |
| Interactions, cold start to first typed ingredient (onboarding skipped) | <= 2 | TEST-001 |
| Promise line visible at 360x640 on first launch | yes | UI-003, TEST-001 |
| Runtime network requests | 0 | MEAS-002, TEST-001 |
| Forbidden surfaces in the shipped file (points, streak, voice, health question, delivery link, LLM call) | 0 | TEST-001 static scan |
| Contrast of every token pair incl. selected chip | text >= 4.5:1, non-text >= 3:1 | A11Y-001 |
| Catalog size and speed | >= 30 recipes, >= 80% at <= 30 min, >= 8 at <= 15 min | DATA-001 |
| Relevance on 10 real fridges (A-9, unvalidated bar) | top result coverage >= 0.6 for 8 of 10, otherwise HOLD | RES-001 |

## 9. Scope and constraints

In scope (phase 1): 5.1 and 5.2 plus the time chip (UI-006).
Future phases: 5.3, then the gated items of 5.5.
Out of scope: 5.4; accounts, backend, sync, payments, notifications, photo or barcode input, external recipe sources, nutrition data, any LLM or "AI" claim, German UI, **voice, microphone or speech API, runtime recipe generation, delivery of ingredients or meals, points, streaks, sharing, lifestyle or schedule or ADHD or any health question, portions and "extra for tomorrow" (no quantity model)**.
Constraints: single static file, no runtime dependencies, no network, baseline read-only, English repository text.

## 10. Timeline and milestones

No calendar dates or durations: the inputs give no basis. Order follows dependencies (19 tasks, 79 complexity points, levels from `prd.json`):

| Level | Tasks | Milestone |
|---|---|---|
| 0 | ARCH-001 | Skeleton and test harness |
| 1 | DATA-001, CORE-001, DATA-003, UI-001 | Catalog, matching, storage, shell |
| 2 | DATA-002, CORE-002, UI-002 | Tag review, ranking with time cap, fridge screen |
| 3 | RES-001, UI-003 | Relevance gate (human input), onboarding |
| 4 | UI-004 | Results screen |
| 5 | UI-005, UI-006 | Recipe screen, time chip |
| 6-7 | MEAS-001, MEAS-002 | Cook log, stats export |
| 8 | A11Y-001, TEST-001, DOC-001 | Independent verification, docs and probe protocol |
| 9 | PILOT-001 | First measurement with the voice probe (human participants) |

Execution: Ralph loop, attended, human checkpoints at RES-001, PILOT-001 and the owner decisions in section 14. All code lanes write one file and serialize on `fridgy-v2/index.html` (`sequence.exclusive`, now including UI-006).

## 11. Resource requirements

- Development: one implementing agent (Ops), a distinct reviewer for DATA-002, A11Y-001 and TEST-001. Repairs belong to Ops.
- Infrastructure: none at runtime. Node for tests; a headless browser as a devDependency for TEST-001 only (A-10).
- Third-party services: none. No keys, no accounts.
- Humans: owner decisions; 10 real fridge lists (RES-001); at least 5 pilot testers and a facilitator who reads the question set (PILOT-001).

## 12. Assumptions, dependencies, risks

### Assumptions
A-1 to A-10 as in rev1 (`prd.json` `assumptions`). New in rev2:

| ID | Assumption | Validated by |
|---|---|---|
| A-11 | The time chip is more useful than a global 45 min cap; no effect on Cooked-rate is claimed | PILOT-001 chip usage count |
| A-12 | The time cap is a session value about tonight and is not persisted | PILOT-001 observation |
| A-13 | Chip values 15/30/45, default 45 (from the existing 45 min cap, A-6) | RES-001, PILOT-001 |
| A-14 | Voice needs speech I/O and a model; browser speech recognition may send audio to a vendor and would conflict with `connect-src 'none'` (plausibel, untested) | Owner decision OQ-10 |
| A-15 | A facilitator reading the question set aloud is a fair, low-cost probe of the voice idea | Reported as stated intent only |
| A-16 | At least 8 recipes at <= 15 min exist and suffice for the 15 min chip | DATA-001, RES-001 |
| A-17 | Authoring-time recipe drafting (offline, human-reviewed) is compatible with "any LLM out of scope" for the runtime; unresolved | Owner decision OQ-11 |

### Dependencies
External: none at runtime. Internal: `dependsOn` in `prd.json`, no cycles (checked). Human: RES-001 inputs, PILOT-001 participants. Gated future items depend on: RES-001 HOLD (runtime generation), PILOT-001 baseline (delivery, gamification), legal review (any health field), a backend decision (voice, runtime generation).

### Risks (conservative: each has a mitigation and an owner action)

| # | Risk | P | I | Mitigation |
|---|---|---|---|---|
| 1 | Catalog too thin; real fridges yield nothing useful | high | high | 30+ quick recipes; RES-001 before UI polish; closest partial matches shown |
| 2 | Typing the fridge loses to a web search | medium | critical | 3-item minimum; measure time-to-first-result; if no tester reaches a result the thesis is in question |
| 3 | False safety from the hand-tagged allergen filter | medium | critical | Second-pass review (DATA-002); wording `avoid` and `Check labels`; fallback: drop the avoid step |
| 4 | Weak, upward-biased Cooked-rate | high | medium | Report n and unknown; use only to decide on a larger test |
| 5 | Single-file build serializes work | high | low | Declared exclusive surface; one lane at a time |
| 6 | Persistence adds a data model and reset flow | medium | low | One key, versioned, reset button, documented contract |
| 7 | **Scope creep from the MealCompanion name and idea list** | medium | high | Entry rule (5.5), named gates, OBJ-4, static scan in TEST-001 |
| 8 | **15 min chip yields few or no recipes** | medium | low | >= 8 recipes <= 15 min; existing empty-state message; RES-001 reports the share |
| 9 | **Health data creeps in later through an ADHD field** | low | high | Not asked or stored in v2; schema and export tests; later field needs the conditions in 5.5 |

## 13. Changes against prd-rev1

| Area | rev1 | rev2 |
|---|---|---|
| Musts | M1, M2 | unchanged; M2 gains the time filter as a Variant |
| Onboarding | 2 skippable steps (diet, avoid) | unchanged; no habit, schedule or health question (scan-tested) |
| Results screen | state line shows diet and avoid | optional time segment `up to 30 min` |
| Preferences sheet | diet, avoid | plus `Time tonight` chip (UI-006, session-only) |
| Cooked-rate | definition and instrument | definition unchanged; optional `timeFilter` on entries and `opensWithTimeFilter` in the summary; no reward or streak may touch the confirmation |
| Architecture | single file, localStorage | unchanged; `maxMinutes` is memory-only; no new boundary |
| Compliance | no personal data | plus: no health data by design |
| Nice list | 5 items | plus delivery affiliate link (item 5, gated) |
| Out of scope | rev1 list | plus voice, runtime generation, delivery, gamification, health and lifestyle questions, portions |
| Pilot | Cooked-rate, 5 testers | plus facilitator-read voice probe and chip usage count, both as stated intent or descriptive only |
| Tokens | design-report section 2 | unchanged; selected chip state reuses existing tokens |
| Tasks | 18 tasks, 73 points | 19 tasks, 79 points: new UI-006 (3), DOC-001 2 to 3, PILOT-001 3 to 5; criteria added to DATA-001, CORE-002, UI-003, UI-004, MEAS-001, MEAS-002, A11Y-001, TEST-001 |
| Objectives | OBJ-1 to OBJ-3 | plus OBJ-4 (scope stays narrow) and a time-cap metric under OBJ-2 |
| Assumptions / risks | A-1 to A-10, 5 risks | plus A-11 to A-17, risks 7 to 9 |
| Open decisions | OQ-1 to OQ-6 | OQ-1 to OQ-6 kept, OQ-7 to OQ-14 new |

## 14. Open decisions for the owner

Kept from rev1 (defaults unchanged): OQ-1 minimum ingredient count (3), OQ-2 onboarding timing (first launch), OQ-3 UI language (English), OQ-4 v2 root (`fridgy-v2/`), OQ-5 browser test devDependency (allowed for TEST-001), OQ-6 source of the 10 real fridge lists.

New:

| ID | Decision | Default used here |
|---|---|---|
| OQ-7 | Accept "no new Must"? If not, name the idea and confirm that M1 persistence falls | Accepted: M1 and M2 stay |
| OQ-8 | Time chip inside M2: accept it, and confirm values 15/30/45 and default 45; session-only or persisted | Accepted, 15/30/45, default 45, session-only (A-12, A-13) |
| OQ-9 | ADHD: confirm it is not asked or stored in v2; is health data ever in scope (triggers legal review)? | Not asked, not stored; legal review before any future field |
| OQ-10 | Voice: approve the facilitator-read question probe in PILOT-001 and the `Not built` slide | Probe approved |
| OQ-11 | Authoring-time recipe drafting by an LLM, offline: allowed despite "any LLM out of scope"? Who reviews the output? | Not used until the owner decides; DATA-002 review applies |
| OQ-12 | Backend decision: when is it due, and does a RES-001 HOLD automatically open it (it opens a decision, not a build)? | Not before the PILOT-001 baseline; a HOLD opens the decision only |
| OQ-13 | Delivery link: acceptable against "buy nothing extra"? Is affiliate revenue a goal? Who checks the Awin terms? | Not built; Nice only, no revenue goal assumed |
| OQ-14 | Gamification: excluded outright, or re-examined after the baseline? Is `MealCompanion` the product name or a vision label only? | Not now, re-examined after the baseline; label only |

## 15. Appendix: council rev2 dissent carried into the PRD

1. Stubs: one seat wanted labelled in-app stubs; rejected 2:1 (fake-feature failure of v1).
2. Delivery ingredients: one seat said Not now; Nice adopted, gated.
3. Authoring-time generation: proposed by one seat only; adopted as owner-gated (OQ-11), with the tension to "any LLM out of scope" left open.
4. A `Companion` heading on S1: proposed by one seat only; not adopted (cosmetic, risks the promise line).
5. ADHD storage: "not even locally" adopted over the market check's "or only local".
6. Portions as a Nice: rejected, needs a quantity model and a schema change.

Consensus 0.8 (Chairman estimate). Peer ranking: one response first for two of three reviewers, a second first for one, the remaining one last for all three; self-ranking bias not controlled. Full text in `council-report-rev2.md`.

## 16. Amendment 2.1: M1 reframed to photo recognition (owner decision 2026-12-04)

Basis: `delta-m1.md`. No council round; this is an owner decision and is labelled so. Totals: 21 tasks, 87 complexity points (rev2: 19 tasks, 79 points).

### 16.1 What changes
- **M1 reworded** (see 5.1): photo of the fridge, recognized list, the user keeps or removes each ingredient, manual name entry as fallback, kept items saved on the device. M2 and the count of Musts (2) are unchanged.
- **The user's choice drives M2:** only kept ingredients count for ranking, have/missing and the cook log.
- **Recognition is simulated** (REC-001): deterministic fixtures per photo, `simulated:true` in the result contract, visible label `Simulated recognition for the demo`, no `AI` or `detected` wording anywhere. Real recognition (a vision model behind a local proxy, key never in the browser) is a later gate (OQ-16), not part of v2.
- **Privacy:** the photo is read on the device only, never stored and never sent; the UI says `Photo stays on your device`. No health or personal data.
- **Pilot:** report n, mean chips removed per photo and mean manual adds per session. No accuracy claim from a simulation.

### 16.2 Tasks
| ID | Change | Points |
|---|---|---|
| REC-001 | new: simulated recognition module, adapter contract `RecognitionResult` v1 | 3 |
| UI-007 | new: photo step and recognized list with keep/remove (M1) | 5 |
| UI-002 | now the manual path and fallback of M1 | 5 |
| ARCH-001, DATA-003, MEAS-001, MEAS-002, TEST-001, DOC-001, PILOT-001, A11Y-001 | criteria added (stubs for all modules, optional `source` and `recognitionStats`, counts, e2e, privacy text, report, text-not-colour state) | unchanged |

### 16.3 Execution declaration and parallelism
- The PRD `sequence` now declares `methodology: assay` and `autonomy_policy: unicorn` (owner). The legacy `execution_recommendation` (ralph adapter) is removed because it conflicts with the declared methodology.
- **Architecture change for parallel lanes (flagged for owner review, OQ-17):** rev2 had one inlined `index.html`, so every code lane wrote one file. Amendment 2.1 keeps vanilla JS and no build step but splits the code into classic script files under `fridgy-v2/js/` and `fridgy-v2/css/`, one owner per file; ARCH-001 creates `index.html` with all script tags and stub files so later lanes never touch `index.html`. The `exclusive` block of the sequence lists each file with its tasks.
- Lanes that can start after ARCH-001: DATA-001, CORE-001, DATA-003, UI-001 and REC-001 (five lanes, disjoint files).

### 16.4 New assumptions and risks
A-18 (labelled simulation is acceptable for the demo), A-19 (classic script split keeps `no build step`), A-20 (default-kept chips bias). Risks: audience believes the recognition is real; photo privacy. Mitigations are in `prd.json`.

### 16.5 New open decisions
| ID | Decision | Default used here |
|---|---|---|
| OQ-15 | Curate the demo fixtures per sample photo (3 photos, 6 to 10 ingredients each) | Yes, by the lane, from the catalog vocabulary |
| OQ-16 | Real recognition path (vision model behind a local proxy, key never in the browser) and photo retention policy | Not in v2; needs a privacy decision first |
| OQ-17 | Split into classic script files instead of one inlined `index.html` | Split (enables parallel lanes); revert if the owner wants a single file |
