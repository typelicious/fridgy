# Fridgy v2: Product Requirements Document

Status: draft. Risk mode: conservative. Date: 2026-12-04.
Subject baseline: `<fridgy-repo>/index.html` (main, bb6ff90, 254 lines), read-only.
Inputs: `discovery/discovery.md`, `brief.md`. Companion artifacts in this folder: `council-report.md`, `design-report.md`, `prd.json`, `progress.txt`, `agents.md`, `README.md`.

Labels used throughout: **belegt** (verifiable in the baseline code or by computation, with line refs), **plausibel**, **unbestaetigt** (hypothesis about people; no user research or analytics exists). **Assumption** marks every decision input the discovery does not evidence; each has an ID in section 12 and in `prd.json`.

## 0. Process notes and deviations

- The blueprint interview was answered from the inputs without questions to the owner, as instructed. Every unanswered point is an assumption (section 12), not a fact.
- Deviation from the skill default: artifacts are written to `prd/` (owner instruction), not to `.skillweave/`; no `.gitignore` change and no `.skillweave/config.yaml` were created, because writes are restricted to this folder.
- Council: three seats (claude-haiku, claude-sonnet, claude-opus), Chairman claude-fable, routed through Faigate, full mode. Consensus 0.75 (Chairman). Details and dissent in `council-report.md`.
- Design: `command=brief` and `command=tokens` run. `evaluate` was not run (nothing is built). Details in `design-report.md`.
- `prd.json` uses `complexity_points` (Fibonacci) and no time estimates, as instructed. The bundled `prd.schema.json` still names the field `points`; the owner stated it is out of date against practice, so `complexity_points` is used and flagged here for the promptchain stage.

## 1. Executive summary

Fridgy v1 is a weekend prototype that looks polished and does little: no AI, 9 hard-coded recipes, a ranking by a fixed `hype` number (belegt `index.html:189`), seven mandatory onboarding questions of which two are read (belegt `174`, `215-216`), and at least 39 inputs before the first result (belegt, discovery §3).

Fridgy v2 does one thing: **type 3 or more ingredient names, get dinner you can cook tonight, ranked by what you already have, with what is missing marked.** Everything else is cut. Success is one number: the **Cooked-rate**.

Key differentiators (all plausibel, none validated): ranking by coverage instead of prestige, honest have/missing view, no sign-up, nothing leaves the device.

## 2. Problem statement

Discovery draft (unbestaetigt; validate with 3-5 people):

> Berlin residents who cook for themselves or two after work do not know what they can cook from what they already have in 30 minutes, so they throw ingredients away or order food.

Current alternatives (plausibel, not researched, no network access in discovery): looking into the fridge and improvising, typing ingredients into a search engine or recipe site, repeating standard dishes, delivery, eating perishables first and discarding the rest. Competitors were not examined.

Limits of this evidence: no interviews, no usage data, no analytics in v1 (belegt: no `fetch`, `localStorage` or tracking code).

## 3. Target user

Primary persona **Lea** (discovery Frage 1): 29, Berlin, alone or with a partner, cooks on weekdays around 18:30, shops roughly weekly, from Wednesday has vegetables, eggs and leftovers but no plan, wants to cook tonight and buy nothing extra. Label: person unbestaetigt, as target plausibel.

Not targeted in v2: macro-focused users (v1 numbers are `Math.random()`, belegt `196`), hosts and hobby cooks (long recipes, v1 catalog skews this way, belegt `92-103`).

## 4. Solution overview

One flow, five screens, one action each (full detail in `design-report.md` 1.5):

| Screen | The one action |
|---|---|
| S0a Welcome + diet | Pick a diet or Skip |
| S0b Avoid | Pick items to avoid or Skip |
| S1 Fridge | Type an ingredient, press Enter |
| S2 Results | Open a recipe |
| S3 Recipe | Press `I cooked this` |

S0a and S0b appear once. S1 is the home screen. There is no navigation list, banner, paywall or settings page. Preferences are edited from a sheet on S2.

## 5. Functional requirements

### 5.1 Must-haves (maximum 2, per brief Round 2)

| # | Must | One reason | Task IDs |
|---|---|---|---|
| M1 | Name-only ingredient entry with persistence | Without input there is no dinner suggestion; effort drops from 4 fields per item to 1 (belegt `178-182`). Persistence is what makes a second visit and the 24 h metric possible (Chairman, dissent noted). | DATA-003, UI-002 |
| M2 | Recipe suggestions ranked by coverage then time, with have/missing and diet/avoid hard filter | This is the promise; v1 ranks by `hype` and puts a 135 min recipe with 2 of 23 ingredients first (belegt, discovery §3.1). The hard filter is part of M2, not a third Must (council: all three seats). | DATA-001, DATA-002, CORE-001, CORE-002, UI-004, UI-005 |

Decision note: a third Must (for example Freshness) requires the owner to name which of M1 or M2 falls.

### 5.2 Enabling work that is not a Must

Onboarding (2 skippable steps), cook log and stats export, and tests are enabling work for M1, M2 and the success metric. They carry no feature value of their own beyond that.

### 5.3 Nice (later, in this order)

1. Freshness first: optional expiry date as ranking tie-breaker (council: first candidate for v2.1).
2. Autocomplete from catalog vocabulary.
3. Real step-by-step cook mode.
4. Shopping list derived from `missing`.
5. German UI.

### 5.4 Not now (cut from v1)

Pro banner, paywall and `Upgrade`; 10-item navigation and NEW/AI/BETA badges; triple CTA; Meal Plan Studio; Macro Coach; Smart Shopping List and `Sync Smart Pantry`; Fridge Score; Pairing Lab; Chef Persona Quiz; Fridgy Feed; Save and Share; Cook Mode toast; settings pills and `Neural Pantry Mesh`; the `AI` claim; onboarding questions for name, household, skill, kitchen size and favourite chef. Line refs in discovery §4.

### 5.5 User stories

| ID | Story | Priority |
|---|---|---|
| US-1 | As Lea, I want to see what the app does the moment it opens, so that I know whether to continue | High |
| US-2 | As Lea, I want to skip any setup question, so that I reach my fridge in seconds | High |
| US-3 | As Lea, I want to add ingredients by typing only the name, so that entry takes seconds | High |
| US-4 | As Lea, I want dinner ideas ranked by what I already have, so that I buy nothing extra | High |
| US-5 | As Lea, I want to see which ingredients are missing, so that I can judge the recipe at a glance | High |
| US-6 | As a vegetarian or someone avoiding nuts, I want recipes I cannot eat hidden, so that the list is useful | High |
| US-7 | As Lea, I want my fridge to still be there tomorrow, so that I do not re-enter it | High |
| US-8 | As the team, we want to know whether people cook what we suggest, so that we can judge the product | High |

### 5.6 Acceptance criteria

Binary criteria are in `prd.json` per task (18 tasks). Cross-cutting rules:

- All text shown to users is escaped; no `innerHTML` with user input (UI-005).
- Zero network requests at runtime; CSP `connect-src 'none'` (ARCH-001, MEAS-002, TEST-001).
- No `hype`, `Math.random` or fake score anywhere in ranking (CORE-002).
- Skipping is never penalised and never hides state: the active filter state is always visible on S2 (UI-004).

## 6. Non-functional requirements

| Area | Requirement | Verified by |
|---|---|---|
| Performance | Chip add, filter change and cook confirmation respond within 100 ms (Feedback > Silence). Ranking of the full catalog (about 30 recipes, 30 items) runs well inside that budget. | UI-002, UI-003, MEAS-001 tests |
| Accessibility | WCAG 2.2 AA target: contrast computed from tokens, keyboard-only flow, labels, 44 px targets, text markers for have/missing, 320 px width and 200% zoom | A11Y-001 |
| Security | No external requests; escaped rendering; storage limits (40 chars per item, 30 items); unknown storage versions never overwritten | UI-005, DATA-003, MEAS-002 |
| Privacy | Nothing leaves the device unless the user copies the stats summary; summary has aggregates only; delete button exists | MEAS-002 |
| Compatibility | Evergreen browsers with `localStorage`; graceful in-memory fallback | DATA-003, UI-004 |
| Scalability | Not applicable: no backend, single device | n/a |
| Compliance | No personal data is collected; allergen filter is a convenience, never a safety claim (see risk 3) | UI-003, UI-005, DATA-002 |
| Language | English UI (assumption A-7) | Owner decision |

## 7. Technical architecture

Conservative choice (all three seats agreed on the shape; they disagreed only on persistence, see section 12):

- One static `fridgy-v2/index.html`, vanilla JS, no framework, no build step, no runtime dependencies, no backend, no LLM. An LLM key cannot be shipped safely without a backend (council sonnet).
- Pure core functions inside marked blocks (`core`, `data`); tests extract and run them with `node --test` (no package dependencies). Tests are not shipped.
- State: `localStorage` under one key `fridgy.v2` with `schemaVersion`.
- Catalog: inline constant, at least 30 curated recipes with explicit `diet[]` and `avoid[]` tags.
- Hosting: open the file or any static host (assumption).

```
user input -> match() -> rank(inventory, prefs, catalog) -> S2 list -> S3 recipe
                                   ^                              |
                          store (localStorage) <---- cookLog <----+
                                   |
                       stats summary (user copies) -> facilitator
```

### 7.1 Data model overview

| Entity | Fields |
|---|---|
| Recipe | `id`, `name`, `minutes`, `diet[]`, `avoid[]`, `ingredients[{name, staple}]`, `steps[]` |
| Inventory item | `name` (<= 40 chars), no quantity, date or category |
| Prefs | `diet` (none, vegetarian, vegan, pescatarian), `avoid[]`, `onboardingDone` |
| Cook log entry | `recipeId`, `openedAt`, `answer` (`yes`, `somethingElse`, `no`, `notYet`, `unknown`) |

### 7.2 Data boundaries (versioned contracts)

Prose is not a contract. Both crossings are declared in `prd.json` `boundaries` with all five contract fields.

| Boundary | Artifact | Versioning | Producer | Consumer | Compatibility |
|---|---|---|---|---|---|
| storage | localStorage record `fridgy.v2` (schemaVersion, inventory, prefs, cookLog) | integer `schemaVersion`, starts at 1 | app `store` block | UI screens, cook-log logic, stats view | additive optional fields within a version; a higher or unparseable version is never overwritten; incompatible change bumps version with a migration and a fixture |
| telemetry | stats summary text from the explicit `Copy my stats` action | integer `summaryVersion`, starts at 1 | app stats view | pilot facilitator (manual) | additive optional fields only; no ingredient lists, recipe ids, identifiers or sub-day timestamps |

Tasks: DATA-003 and MEAS-001 (storage), MEAS-002 (telemetry). Other boundaries (network, process, adapter, public API) do not exist in v2.

### 7.3 Matching and ranking rules

- Whole-token matching with alias map and singularization; tokens under 3 characters never match. Fixes the baseline case where `a,b,c,d,e` matches 20 of 23 ingredients (belegt, discovery §3.1).
- Staples (salt, pepper, oil, water) are assumed present and excluded from scoring.
- Sort: coverage desc, minutes asc, missing count asc, recipe id asc. Deterministic.
- Hard filters: diet and avoid hide recipes; they do not lower rank.
- Fixtures: the five discovery fridges are regression tests.

## 8. Success metrics (binary and testable)

### 8.1 Product metric: Cooked-rate (discovery §6)

Definition: recipe opens confirmed as cooked within 24 h divided by all recipe opens. `unknown` (unanswered after 24 h) stays in the denominator and is reported separately.

Instrument: on-device cook log and next-visit prompt (MEAS-001), aggregate export by explicit copy (MEAS-002), moderated pilot with at least 5 testers using real ingredients and a day-2 message (DOC-001, PILOT-001).

Stated honestly:
- No target number is set before a first baseline exists (discovery §6).
- The pooled rate is biased upward by non-returners who never export (Chairman). Report n and unknown separately.
- `Would you cook this tonight?` is stated intent, never reported as the Cooked-rate.
- Label of the result: unbestaetigt until PILOT-001 has run; five self-reporting testers cannot rank features.

### 8.2 Build-time acceptance metrics

| Metric | Target | Measurement |
|---|---|---|
| False matches on the `a,b,c,d,e` fixture | 0 | CORE-001, CORE-002 tests |
| Recipes over 45 min in any result list | 0 | CORE-002, TEST-001 |
| Interactions, cold start to first typed ingredient (onboarding skipped) | <= 2 | TEST-001 |
| Promise line visible at 360x640 on first launch | yes | UI-003, TEST-001 |
| Runtime network requests | 0 | MEAS-002, TEST-001 |
| Contrast of every token pair | text >= 4.5:1, non-text >= 3:1 | A11Y-001 |
| Catalog size and speed | >= 30 recipes, >= 80% at <= 30 min | DATA-001 |
| Relevance on 10 real fridges (A-9, unvalidated bar) | top result coverage >= 0.6 for 8 of 10, otherwise HOLD | RES-001 |

## 9. Scope and constraints

### In scope (phase 1)
Section 5.1 and 5.2.

### Future phases
Section 5.3.

### Out of scope
Section 5.4; accounts, backend, sync, payments, notifications, photo or barcode input, external recipe sources, nutrition data, any LLM or "AI" claim, German UI in v2.

### Constraints
Single static file, no runtime dependencies, no network, baseline file read-only, English repository text.

## 10. Timeline and milestones

No calendar dates or durations are given: the discovery provides no basis for them. Order is set by dependencies (18 tasks, 73 complexity points, levels from `prd.json`):

| Level | Tasks | Milestone |
|---|---|---|
| 0 | ARCH-001 | Skeleton and test harness |
| 1 | DATA-001, CORE-001, DATA-003, UI-001 | Catalog, matching, storage, shell |
| 2 | DATA-002, CORE-002, UI-002 | Tag review, ranking, fridge screen |
| 3 | RES-001, UI-003 | Relevance gate (human input), onboarding |
| 4-5 | UI-004, UI-005 | Results and recipe screens |
| 6-7 | MEAS-001, MEAS-002 | Cook log, stats export |
| 8 | A11Y-001, TEST-001, DOC-001 | Independent verification, docs |
| 9 | PILOT-001 | First measurement (human participants) |

Dependencies and risks: section 12. Execution: Ralph loop, attended, with human checkpoints at RES-001, PILOT-001 and the owner decisions in section 13. All code lanes write one file, so lanes serialize on `fridgy-v2/index.html` (declared in `sequence.exclusive`); parallelism is limited to tests, docs and review tasks.

## 11. Resource requirements

- Development: one implementing agent (Ops), a distinct reviewer for DATA-002, A11Y-001 and TEST-001. Repairs belong to Ops.
- Infrastructure: none at runtime. Node for tests; a headless browser as a devDependency for TEST-001 only (assumption A-10).
- Third-party services: none. No keys, no accounts.
- Humans: owner decisions (section 13); 10 real fridge lists (RES-001); at least 5 pilot testers (PILOT-001).

## 12. Assumptions, dependencies, risks

### Assumptions
A-1 to A-10 are listed with impact and validation in `prd.json` `assumptions`. The ones that decide the product:

| ID | Assumption | Validated by |
|---|---|---|
| A-1 | Lea exists as a type (unbestaetigt) | PILOT-001 |
| A-2 | People will type 3-5 names repeatedly instead of searching | PILOT-001 |
| A-3 | Token matching plus alias map is enough without an LLM | RES-001 |
| A-5 | 3 ingredients are enough to rank (v1: 5) | RES-001, PILOT-001 |
| A-6 | Recipes over 45 minutes are cut | RES-001 |
| A-7 | UI language is English | Owner |
| A-9 | 60% coverage for 8 of 10 fridges is a sensible bar (not validated) | Owner |

### Dependencies
External: none at runtime. Internal: see `dependsOn` in `prd.json`; no cycles (checked). Human: RES-001 inputs, PILOT-001 participants.

### Risks (conservative: all carry a mitigation and an owner action)

| # | Risk | P | I | Mitigation |
|---|---|---|---|---|
| 1 | Catalog too thin; real fridges yield nothing useful | high | high | 30+ quick recipes; RES-001 before UI polish; closest partial matches shown with `missing` |
| 2 | Typing the fridge loses to a web search | medium | critical | 3-item minimum; measure time-to-first-result; if no tester reaches a result, the thesis is in question, not the UI |
| 3 | False safety from the hand-tagged allergen filter | medium | critical | Second-pass review (DATA-002); wording `avoid` and `Check labels`; fallback: drop the avoid step rather than ship untrusted tags |
| 4 | Weak, upward-biased Cooked-rate | high | medium | Report n and unknown; use only to decide on a larger test |
| 5 | Single-file build serializes work | high | low | Declared exclusive surface; one lane at a time |
| 6 | Persistence adds a data model and reset flow (haiku dissent) | medium | low | One key, versioned, reset button, documented contract |

## 13. Open decisions for the owner

| ID | Decision | Default used here |
|---|---|---|
| OQ-1 | Minimum ingredient count (3 or 5) | 3 (A-5), tested |
| OQ-2 | Onboarding at first launch or after first ingredient (haiku: after) | First launch with promise line and Skip all; alternative to A/B-test in the pilot |
| OQ-3 | UI language (English, German) | English (A-7) |
| OQ-4 | Where the v2 root lives | `fridgy-v2/` (A-8) |
| OQ-5 | Browser test tool as devDependency | Allowed for TEST-001 only (A-10) |
| OQ-6 | Source of the 10 real fridge lists | Owner or named participants |

## 14. Appendix: council dissent carried into the PRD

1. Persistence (haiku against, sonnet and opus for): adopted, with a documented contract and reset (Chairman).
2. Onboarding content (time step, household step, diet plus avoid): diet plus avoid adopted; both change results.
3. Onboarding timing: first launch adopted; unobserved, kept as OQ-2.
4. Non-returners: kept as `unknown` in the denominator and reported separately.
5. Expiry: cut from v2; a one-tap "use soon" flag was rejected as a disguised third Must.
6. UI language: undecided (OQ-3).

Consensus 0.75. Peer ranking: opus (A) first for two of three reviewers, sonnet (C) second, haiku (B) last for two of three; the self-ranking bias is not controlled.
