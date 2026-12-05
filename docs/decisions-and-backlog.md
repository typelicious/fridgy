# Decisions, nice-to-haves and the parked ideas

This document collects what was decided about Fridgy v2 and, just as important, what was **deliberately not built**:
the Nice-to-haves, the "really nice" ideas and the open questions. Everything is taken from the product requirements
documents (PRD revisions 1, 2 and 2.1) and the two council rounds, all of which are included in
[`docs/planning/`](planning/).

Evidence labels used throughout the planning documents: **belegt** (verifiable in code, by computation or stated
directly by a source), **plausibel** (follows from the evidence but is not checked), **unbestaetigt** (a hypothesis
about people, or a claim from vendor material only), **Assumption** (an input nobody evidenced).

---

## 1. The two Musts (workshop rule: at most two)

| # | Must | Why |
|---|---|---|
| **M1** | **Get your ingredients into the app.** Take a photo of the fridge, review the recognized list and keep or remove each ingredient. Typing a name stays as the fallback. Kept items are saved on the device. | Without input there is no dinner suggestion. A photo plus review cuts typing to one tap per ingredient and lets the user decide what to use. *Recognition is simulated in v2 and labelled so.* (Owner decision, amendment 2.1.) |
| **M2** | **Recipes ranked by what you already have**, with *have / missing* and hard filters for diet, allergens and time. | This is the product promise. v1 ranked by a fixed `hype` number instead of the fridge. Filters are part of M2, not a third Must. |

Council rule that applied to every later idea: **no new Must**. If the owner forced one, the council named M1's
persistence as the one to give up; that would cost the second-visit story and the 24-hour measurement instrument.

---

## 2. Nice-to-haves, in the agreed order

| # | Nice-to-have | Notes |
|---|---|---|
| 1 | **Freshness first**: an optional expiry date as a tie-breaker | Cut from v2 because v1 made it mandatory and never used it. Stays as an optional tie-breaker later. |
| 2 | **Autocomplete** from the catalog vocabulary | Makes typing cheaper once the catalog is bigger. |
| 3 | **Step-by-step cook mode** | v1's "Cook Mode" was a toast and nothing more. A real one is a feature, not a button. |
| 4 | **Shopping list derived from "missing"** | The `missing` marks already exist on every recipe. |
| 5 | **Ingredient delivery as an affiliate link** from the shopping list | Added by the council in round 2. Gated, see section 4. |
| 6 | **German UI** | The UI is English; the workshop and the code base are English. |

Rejected as a Nice: **portion scaling** (needs a quantity model and a schema change).

---

## 3. Cut from v1 and not coming back in v2 ("Not now")

Pro banner and paywall, `Upgrade`, the ten-item navigation and its badges, the triple call-to-action, **Meal Plan
Studio**, **Macro Coach** (its numbers were `Math.random()`), the "Smart Shopping List" and `Sync Smart Pantry`,
**Fridge Score**, **Pairing Lab**, the **Chef Persona quiz**, **Fridgy Feed**, "Save" and "Share", the Cook Mode toast,
settings pills and "Neural Pantry Mesh", the "AI" claim itself, and the onboarding questions for name, household,
skill, kitchen size and favourite chef (the app read two of the seven answers).

---

## 4. The MealCompanion ideas: what the council decided

The owner brought a vision during the evening: **MealCompanion**. The ideas widen Fridgy toward a companion with voice,
community and delivery, which collides with the workshop rule ("at most two Musts, what can we cut"). A council of
four models (three seats and a chairman) ran each idea against that rule with a market check as input.

**Resolution:** two horizons and an entry rule. MealCompanion is the **vision label**, Fridgy v2 is the **evidence
step**. An idea enters v2 **only as a Variant inside M1 or M2**, with no new infrastructure and no new stored data
field. Everything else waits behind a named gate.

| Idea | Verdict | One reason | Gate / dependency | In the evening prototype? |
|---|---|---|---|---|
| **Onboarding: habits, lifestyle, daily routine** | **Not now.** *Variant:* a **"Time tonight" chip** (15 / 30 / 45 min) in the preferences sheet, a filter inside M2 | v1 asked seven questions and read two. `minutes` already exists in the recipe model. | M2 | chip yes, habit questions no |
| **ADHD statement in onboarding** | **Not now** as a question. **Design for it, do not ask** | It is health data (GDPR Art. 9, *plausibel*, not legally reviewed) and changes no result in v2 | legal review, consent flow, schema bump | no |
| **Voice companion** ("Hey, what shall we cook together?") | **Not now.** *Variant as a pilot method:* a facilitator reads the question set aloud | Needs speech I/O and a model; the pilot has no backend or LLM | backend, model, quantity model; a v3 decision | in-app no, facilitator-read yes |
| **Gamification** (sharing, points) | **Not now** | Evidence shows small effects on steps and BMI, not nutrition. Points on "I cooked this" would corrupt the Cooked-rate | cook-log baseline, accounts | no |
| **Delivery of ingredients** | **Nice**, after the shopping list | Realistic path is an **affiliate link** (a delivery partner's affiliate programme), no public API found. Pulls against "buy nothing extra" | `missing` list, shopping list, baseline, partner terms | no |
| **Delivery of meals** | **Not now** | It is the alternative Fridgy competes against and needs a logistics partner | partner | no |
| **Recipe generation** | At runtime **Not now**. *Variant:* **drafting at authoring time**, offline, human-reviewed, owner-gated | A runtime model yields unreviewed allergen tags. Authoring-time drafting only addresses the thin catalog | catalog review; runtime: a backend decision | runtime no, catalog yes if approved |

**Order of work the council set:** 1 M1 and M2, 2 the time chip, 3 catalog growth and the relevance check, 4 the pilot
with the facilitator-read voice probe, 5 the existing Nice list, 6 the delivery affiliate link, 7 a v3 gate (runtime
generation first, then voice).

**Stubs:** no in-app stubs (council 2 : 1 against). A dead voice or delivery button repeats v1's fake-feature failure
and breaks "one action per screen". The only stub is a facilitator slide marked "Not built".

**How ADHD is handled:** in v2 it is **not asked, not inferred and not stored**, not even locally. A later field would
need a legal review first, an explicit opt-in tied to a real effect, a separate on-device key, a delete button and
exclusion from the stats export. The needs the sources describe (planning, shopping, stepwise execution) are served
for everyone by one action per screen and skippable steps. Whether ADHD-specific apps work is **unbestaetigt**
(vendor material), so Fridgy makes no ADHD claim.

### What the market check added (labelled by evidence)

- The space is occupied: large recipe and meal-planning apps, ADHD niche apps and voice cooking apps exist. Market-size
  figures disagree by a factor of three and were **not used** for any decision.
- No product was found that combines "what can I cook tonight from what I have" with minimal effort. This is a
  non-find of a single search, **not proof**.
- Gamified health apps show small effects on steps and BMI, none measured on nutrition; the risk of shame and disordered
  eating is raised by experts (*plausibel*, not measured).
- Delivery in Germany runs through partner links and affiliate programmes; no public APIs for the large grocers
  were found (*unbestaetigt*).

---

## 5. Council dissent that was kept in the record

**Round 1 (core scope)**
- Persistence: one seat was against, two for. Adopted, with a documented contract and a reset button.
- Onboarding content (time step, household step, diet plus avoid): diet and avoid adopted because both change results.
- Onboarding timing: first launch adopted, unobserved, kept as an open question.
- Non-returners stay in the denominator of the Cooked-rate as `unknown` and are reported separately.
- Expiry: cut from v2. A one-tap "use soon" flag was rejected as a disguised third Must.

**Round 2 (MealCompanion)**
1. Labelled in-app stubs: one seat wanted them, rejected 2 : 1.
2. Delivery of ingredients: one seat said Not now, a Nice with a gate was adopted.
3. Authoring-time generation: proposed by one seat only, adopted as owner-gated, with the tension to "no LLM at runtime"
   left open.
4. A "Companion" heading on the fridge screen: one seat only, not adopted (cosmetic, risks the promise line).
5. ADHD storage: "not even locally" adopted over the market check's "or only locally".
6. Portions as a Nice: rejected.

The chairman's consensus estimates were 0.75 and 0.8 (**not** a measured agreement). The peer ranking had self-ranking
bias that was not controlled.

---

## 6. Open decisions for the owner

| ID | Decision | Default used in the build |
|---|---|---|
| OQ-1 | Minimum ingredient count | 3 |
| OQ-2 | Onboarding timing | first launch, with "Skip all" |
| OQ-3 | UI language | English |
| OQ-4 | Where the v2 code lives | `fridgy-v2/` (split into classic script files for parallel work, see OQ-17) |
| OQ-5 | Browser test tool as a dev dependency | allowed for the end-to-end test only |
| OQ-6 | Source of the ten real fridge lists | the owner or named participants |
| OQ-7 | Accept "no new Must"? | accepted |
| OQ-8 | Time chip inside M2: values and persistence | 15 / 30 / 45, default 45, per session |
| OQ-9 | Is health data ever in scope? | not asked, not stored; legal review before any field |
| OQ-10 | Voice: approve the facilitator-read probe and the "Not built" slide | approved |
| OQ-11 | Authoring-time recipe drafting by a model, and who reviews it | not used until decided |
| OQ-12 | When is the backend decision due? | not before the pilot baseline |
| OQ-13 | Is a delivery affiliate link acceptable against "buy nothing extra"? | not built, a Nice only |
| OQ-14 | Gamification: excluded, or re-examined after the baseline? | not now, re-examined after the baseline |
| OQ-15 | Curate the simulated-recognition fixtures per sample photo | yes, from the catalog vocabulary |
| OQ-16 | Real recognition path (a vision model behind a local proxy, key never in the browser) and photo retention | not in v2, needs a privacy decision first |
| OQ-17 | Split the code into classic script files instead of one inlined file | split, to allow parallel lanes |

---

## 7. Assumptions worth re-checking

| ID | Assumption | How it is validated |
|---|---|---|
| A-11 | The time chip is more useful than a global 45-minute cap; no effect on the Cooked-rate is claimed | pilot: count of chip use |
| A-13 | Chip values 15 / 30 / 45 with default 45 | relevance check and pilot |
| A-14 | Voice needs speech I/O and a model; browser speech recognition may send audio to a vendor and would conflict with the no-network policy | owner decision |
| A-15 | A facilitator reading the questions aloud is a fair, cheap probe of the voice idea | reported as stated intent only |
| A-16 | At least eight recipes of 15 minutes or less exist | catalog and relevance check |
| A-18 | A labelled simulated recognition is acceptable for the demo and tests the interaction (review and decide what to use), not recognition accuracy | visible label; pilot reports removal and manual-add counts only |
| A-19 | Splitting the app into classic script files keeps "no build step" and enables parallel lanes | architecture task criterion and the end-to-end test |
| A-20 | With default-kept chips users mostly keep what they see (default bias) | pilot reports removal counts with n |

## 8. Risks (probability, impact)

1. Catalog too thin; real fridges yield nothing useful (high, high).
2. Typing the fridge loses to a web search (medium, critical). If no tester reaches a result the thesis is in question.
3. False safety from the hand-tagged allergen filter (medium, critical). Second-pass review and the wording "avoid" and
   "Check labels".
4. A weak, upward-biased Cooked-rate (high, medium). Report n and unknowns, use it only to decide on a bigger test.
5. A single-file build would serialize work (high, low). Addressed by splitting into files per owner.
6. Persistence adds a data model and a reset flow (medium, low).
7. **Scope creep from the MealCompanion name and idea list** (medium, high). The entry rule, named gates and a static
   scan in the end-to-end test.
8. The 15-minute chip yields few or no recipes (medium, low).
9. **Health data creeps in later through an ADHD field** (low, high).
10. The audience believes the photo recognition is real (medium, high). A visible label, no "AI" or "detected"
    wording, `simulated: true` in the result contract.
11. Photos carry personal data or leave the device (low, high). Read on the device only, never stored or sent.

## 9. What a v3 would need (the gates)

- **Runtime recipe generation:** a backend, a model, and a reviewed way to tag allergens, after the relevance check.
- **Voice:** a backend and a model; browser speech recognition must not send audio to a vendor.
- **Real photo recognition:** a proxy that keeps the key out of the browser, a retention policy and a privacy review.
- **Delivery and gamification:** only after the pilot baseline exists, with partner terms checked.
- **Any health field:** legal review, explicit opt-in, a separate key, delete and export exclusion.
