# Fridgy v2: Council Report

Command: `deliberate`, mode `full` (stages 1, 2, 3), routed via Faigate at `http://127.0.0.1:8090/v1`. Web search (stage 0) was not used: no network research was requested and the discovery inputs are local.

Question: Fridgy v2 scope and architecture: which 2 Musts, which tech stack, how to do the 2-step skippable onboarding, how to measure the Cooked-rate. Inputs: `discovery/discovery.md`, `brief.md`.

## Who answered

| Role | Requested | Answering model (from response envelope) | Faigate provider | Status | finish_reason |
|---|---|---|---|---|---|
| Seat | claude-haiku | claude-haiku-5-5 | anthropic-haiku | answered | stop |
| Seat | claude-sonnet | claude-sonnet-5-5 | anthropic-sonnet | answered | stop |
| Seat | claude-opus | claude-opus-5-5 | anthropic-claude | answered | stop |
| Chairman | claude-fable | claude-fable-5-2 | anthropic-fable | answered | stop |

Three distinct answering models, so the `>=2` distinct-model gate holds. No seat was substituted. A first stage-1 attempt with `max_tokens=3000` was truncated (`finish_reason: length`) and discarded; the report uses the rerun with `max_tokens=12000`, where all seats finished with `stop`. Raw artifacts are in `council/`.

## Stage 2: peer review (anonymized)

Label mapping (revealed after review): A = claude-opus, B = claude-haiku, C = claude-sonnet.

| Reviewer | Ranking (best first) |
|---|---|
| claude-haiku | C > A > B |
| claude-sonnet | A > C > B |
| claude-opus | A > C > B |

Aggregate: A (claude-opus) first for two of three reviewers; C (claude-sonnet) second; B (claude-haiku) last for two of three. Reviewer claude-haiku ranked C first.

Note: reviewers could see which text they wrote only by content, not by label; self-ranking bias is possible and not controlled.

## Stage 3: Chairman synthesis (claude-fable-5-2)

# Fridgy v2: Chairman's recommendation (conservative mode)

## Decision summary

Build one flow: name-only ingredient entry, then ranked recipes showing have/missing. Keep the single static file and add `localStorage` as the only new infrastructure. Onboarding is two skippable filter steps. Cooked-rate is self-reported on the device, cross-checked by a day-2 message, with no target set. Expiry and Freshness are out of v2.

The base is Response A (ranked first by two of three reviewers), with C's onboarding split and B's visible skip state and day-2 message. I treat as evidenced only what the seats cite from the discovery: the `hype` sort, the 5-item gate, substring matching, nine recipes, and allergen-blind results. Everything else is labelled **Assumption**.

## 1 Musts & cuts

**Must 1: name-only entry.** Type, press Enter, get a chip. Quantity, expiry and category are removed, not made optional. The minimum is 3 items. **Assumption:** 3 is enough; the workshop tests it.

**Must 2: ranked suggestions with have/missing.**
- Sort by coverage, then by time. Delete `hype`.
- Match whole tokens, with a small alias map and staples ignored.
- Hard-exclude recipes by diet and avoid tags. All three seats include this filter, and it counts as part of Must 2, not a third Must.
- Grow the catalog to about 30 recipes of 30 minutes or less. **Assumption:** this is enough, and it can be curated and tagged before the workshop.

**Cut:**
- Paywall and Pro banner
- 10-item navigation and triple CTA
- Meal Plan, Macro Coach, Feed, Share, Fridge Score, Pairing Lab, Quiz
- Settings toggles and the fake shopping list
- Freshness Radar and the expiry field
- Save and Cook Mode, removed outright (C's "unless made real" is not adopted)
- The "AI" claim

## 2 Stack

- One `index.html`, vanilla JS, with no framework, build step, network, backend or PWA.
- Recipes as an inline constant.
- `localStorage` under a versioned key, holding inventory, filters and cook log, plus a "Delete all data" button.
- Matching and ranking in one pure function, tested with `node --test` against real fridge lists. The tests are not shipped.
- Hosting is a static file or local open. **Assumption:** GitHub Pages is available.

## 3 Onboarding (2 steps, skippable)

It is shown once at first launch. Each step is one question, with "Skip" and "Skip all".

1. **"Any diet?"** None / Vegetarian / Vegan.
2. **"Anything to avoid?"** Nuts, Shellfish, Gluten, Dairy, Eggs, None.

- Both steps hard-filter results, hiding recipes instead of ranking them lower.
- The results screen always shows the state: "Vegetarian · no nuts · change", or "No filters set" when skipped.
- The wording is "We hide recipes that list these ingredients. Check labels." It never claims safety.
- The choice is stored and never asked again.
- Name, household, skill, m² and chef are deleted.

A's time question is dropped because it would change little in a catalog where everything takes 30 minutes or less. B's household step is dropped because it needs a portion-scaling feature.

## 4 Cooked-rate measurement

**Definition:** recipe opens confirmed as cooked within 24 hours ÷ all recipe opens.

**Mechanics:**
- Opening a recipe logs `{recipeId, openedAt}`.
- There is one signal: an "I cooked this" button. If it was not tapped, the next visit asks "Did you cook X? Yes / Something else / No".
- A prompt unanswered after 24 hours becomes "unknown". It stays in the denominator and is reported separately.
- "Copy my stats" exports counts and app version only, and testers paste it voluntarily.
- The facilitator sends a day-2 message ("Did you cook? What?") as a cross-check. **Assumption:** about five moderated testers with real fridges.
- A workshop "Would you cook this tonight?" answer is stated intent and is never called Cooked-rate.

**Bias, stated honestly:** keeping unknowns in the denominator makes the per-device rate conservative. Testers who never return never export, which biases the pooled figure upward. Report both effects and n, and set no target before a baseline exists.

**Privacy:** nothing is sent automatically. There is no SDK and no identifiers, and one in-app line says so.

## 5 Risks

1. **Relevance.** Real fridges may match nothing useful. Before building, test the catalog against 10 real fridge lists. A's pass bar of at least 60% coverage for 8 of 10 is an **Assumption**, not a validated threshold.
2. **Friction and the status quo.** Typing 3–5 items may lose to a web search. Time each first run. If testers do not reach results, the thesis fails, not the UI.
3. **Measurement validity.** The signal is self-reported from a tiny sample and **assumes** workshop participants resemble the persona. Use it only to decide whether to run a larger test.
4. **Allergen tagging.** Hand-tagged recipes can be wrong. Tags get a second check, and the cautious wording stays.

## Consensus score: 0.75

The seats agree on both Musts, the cuts, the single-file stack, cutting expiry, and the metric's limits.

## Dissent

- **Persistence (B vs A and C).** B wants no storage in v2, to prove first-session value before building for a second. A and C say return visits need it. I sided with A and C because all three reviewers found B's in-memory metric barely functional. B's point stands that storage adds a data model and a reset flow.
- **Onboarding content.** A wants a time step, B wants household, and C wants diet and avoid split. Each was overruled in part.
- **Onboarding timing.** B wants it deferred until after ingredient entry, to protect the first 10 seconds. Reviewer 3 called this a strength; reviewers 1 and 2 called it a departure from the brief. I kept it at first launch, which nobody has observed in use.
- **Non-returners.** A wants an "unknown" bucket and C counts them as not cooked. A's "upper bound" label was disputed by reviewers 1 and 3.
- **Expiry.** All three seats cut it, but A proposes a one-tap "use soon" flag and concedes it is a third Must in disguise. It is rejected for v2 and is the first candidate for v2.1. The concern that v2 becomes a generic recipe search is unresolved.
- **UI language.** B wrote German strings and A and C wrote English. The language is undecided.

## Stage 1 positions (verbatim)

### claude-opus (Response A)

## 1. Musts and cuts

**Must 1: Ingredient entry by name only.** The user types an item, it becomes a chip, and Enter adds it. Quantity, expiry date and category are removed from the form, not merely made optional. The rule of five items becomes a soft minimum of 3.

**Must 2: Ranked suggestions with "have / missing".**
- Rank recipes by match coverage first, then by cooking time. Delete `hype`.
- Match on whole words, not partial strings. This kills the bug where "a" matches nearly everything.
- Add a small synonym map, e.g. "pasta" → "spaghetti" and "chilli" → "chili".
- Treat pantry staples (salt, oil, pepper) as assumed, not counted.
- The recipe view marks each ingredient as ✓ (have) or "missing".
- Replace the catalog with roughly 30 hand-curated recipes of 30 minutes or less. Nine recipes, most of them showpieces, cannot serve Lea.

**Explicitly cut:**
- Paywall, Pro banner and the shaming close text
- The 10-item navigation (it becomes one flow)
- Meal Plan, Macro Coach, Feed, Share, Fridge Score, Pairing Lab, Quiz
- All Settings toggles, Save, the fake Cook Mode, and the fake shopping list
- Freshness Radar and the expiry field
- The three hero CTAs, replaced by one button: "What can I cook tonight?"

## 2. Stack

- **Stay a single static `index.html`** with vanilla JS and inline CSS. No framework, no build step, no dependencies, no network.
- **Recipes:** a `const RECIPES = [...]` in the file. Fetching JSON breaks under `file://`.
- **Persistence:** `localStorage` behind a versioned key (`fridgy.v2`), holding inventory, preferences and cook log. This is the only real infrastructure change, and Lea needs it to come back.
- **Logic:** put matching and ranking in one pure function, tested with Node's built-in `node --test` from a separate file (not shipped).
- **Hosting:** GitHub Pages, or simply open the file locally.
- **Not now:** PWA and service worker.

## 3. Two-step skippable onboarding

Each step is one screen with one action, plus a visible "Skip" and a "Skip all" link. The header says what the app does: "Tell me what's in your fridge, I'll suggest dinner."

**Step 1: "Anything you don't eat?"**
- Diet chips: none, vegetarian, vegan. These hard-filter on the existing `r.diet`.
- Exclusion chips: nuts, seafood, gluten, dairy, egg. These hide recipes whose tagged ingredients match.
- The wording is "We'll hide recipes containing…", never "allergy-safe". A 30-recipe hand-tagged list cannot carry a safety claim.

**Step 2: "How much time tonight?"**
- Options: 15 min, 30 min, or "doesn't matter".
- The answer filters out slower recipes and sets the default for the session.

**Skip behaviour:**
- Skipping applies no filter and a 30-minute default.
- Both answers can be edited from a single "Preferences" link on the results screen.
- Onboarding is stored and never shown again after it is completed or skipped.

Name, household size, skill, kitchen m² and celebrity chef are deleted. Nothing is asked that does not change the output.

## 4. Measuring Cooked-rate without a backend

**Event:**
- Opening a recipe writes `{recipeId, openedAt}` to the local cook log.

**Prompt:**
- On the next app open between 1 and 24 hours later, one card appears: "Did you cook Fridge-Raid Omelette? Yes / Cooked something else / No".
- An unanswered prompt expires after 24 hours as "unknown".

**Metric:**
- Cooked-rate = Yes ÷ (Yes + No + Something else + unknown).
- Always report the unknown share separately. Users who never return are invisible, so treat the rate as an upper bound.

**Collection:**
- An in-app "Copy my stats" button produces counts only: opens, yes, no, other, unknown, and app version.
- No ingredients, no recipe names, no identifiers, no timestamps finer than the day.
- Testers paste it voluntarily into a shared sheet.
- In the workshop, run 5 moderated sessions with real fridges, plus a next-day message.

**Privacy stance:**
- Everything stays on the device and nothing is sent automatically.
- A single line in the app says so, and a "Delete all data" button clears storage.
- No analytics SDK, ever, in v2.

## 5. Risks and trade-off

**Top risks:**
1. **Relevance.** A curated catalog of about 30 recipes and word matching may still return nothing good for real fridges. Mitigation: before building, test the catalog against 10 real fridge lists, and target at least 1 recipe with 60% coverage or more for 8 of the 10.
2. **Not better than the status quo.** Typing 3–5 items may lose to a quick web search or habit. If testers do not prefer it, the product thesis fails, not the UI.
3. **Measurement validity.** The self-reported, opt-in, returner-only signal with n≈5 is directional at best. Do not set a target number before the first baseline.

**Dissent-worthy trade-off:** Cutting expiry and Freshness entirely. "Use what's about to go off" is the only thing that clearly separates Fridgy from a recipe search. Dropping it makes v2 easier to use but generic.

I accept that trade because the expiry field is the biggest input cost per item. The counter-proposal deserves a vote: an optional one-tap "use soon" flag on a chip, which boosts ranking. It adds no form field, but it is arguably a third Must in disguise.

### claude-sonnet (Response C)

## 1. Musts and cuts

**Must 1: Fast ingredient entry.** Name-only chips, with a minimum of 3 items instead of 5. Quantity, date and category are removed or optional.

**Must 2: "What can I cook tonight?"** One button gives a ranked list. Sort by share of ingredients already in the fridge, then by cooking time, never by `hype`. Each recipe shows "have / missing" and its steps.

These two are one flow, not two products. The brief allows two Musts, and I'd use both only because they form a single path.

**Explicitly cut:**
- the 7-question onboarding (replaced by the 2 steps in §3)
- the Pro banner and paywall
- the triple CTA
- the 10-item navigation
- Meal Plan, Macro Coach, Fridge Score, Pairing Lab, Chef Quiz, Feed, Share, the fake Settings and the fake Smart List
- "Save" and "Cook Mode", unless they are made real

Keep one honest line: "Tell us what's in your fridge, get dinner." Drop the "AI" claim, since there is no AI.

## 2. Stack (conservative)

- Keep the **single `index.html`** with vanilla JS, no framework and no build step. Every added dependency costs more than it returns for a workshop prototype.
- **`localStorage`** holds inventory, filter choices and the cook log. Persistence is the minimum needed for a second visit.
- **Recipes as an inline JSON constant.** Grow the catalog from 9 to about 30 quick recipes (≤30 min), each tagged with `diet` and `allergens`.
- **Matching:**
  - lowercase and trim
  - whole-word token match, which fixes the "a,b,c" substring bug
  - a small alias map ("chilli"/"chili", "pasta"/"spaghetti")
  - staples ignored (salt, oil, pepper, water)
- Put a ~20-line Node test around the matching function, using real fridge lists.
- Host as a static file (GitHub Pages) or open it locally. There is no backend, no service worker and no PWA work.

## 3. Onboarding (2 steps, skippable)

- **Step 1: "Any diet?"** Chips: None / Vegetarian / Vegan.
- **Step 2: "Anything to avoid?"** Chips: Nuts, Shellfish, Gluten, Dairy, Eggs, None.

Each step has one question, a visible **Skip** button, and a one-line value promise above it. Name, household size, skill, m² and favourite chef are all dropped.

**Skip** means no filter. The choice is stored so we never ask again, and it stays reachable through a "Filters · change" link on the results screen.

**What the answers affect:** they are a hard exclusion filter on recipes (hidden, not ranked low), using the `diet` and `allergens` tags. The results screen always shows the active state ("Vegetarian · no nuts · change"). If a step doesn't filter anything, it doesn't ship.

Allergy wording must be honest: "We hide recipes that list these ingredients. Check labels." It must not read as a safety guarantee.

## 4. Measuring Cooked-rate without a backend

**Definition:** Cooked-rate = recipe opens followed by a tap on "I cooked this" within 24h ÷ all recipe opens.

**Mechanics:**
- The app writes `{recipeId, openedAt, cookedAt?}` to `localStorage`.
- The recipe screen has "I cooked this". On the next visit, one prompt asks "Did you cook Omelette yesterday? Yes / No".
- A hidden `#stats` view shows the counts.
- **Workshop collection:** testers use their real ingredients. The facilitator tallies by hand, or testers tap "Copy my stats", which exports counts only, and paste them into a shared sheet.
- At the workshop, "Would you cook this tonight? Y/N" is only a stated-intent proxy. Label it that way and never call it Cooked-rate.

**Privacy stance:**
- no network calls and no identifiers
- ingredients and names never leave the device
- export is user-initiated and contains counts only
- a "Delete my data" button
- one plain-language footer line saying all this

**Honest limits:**
- It is self-reported and the sample is tiny, so it is directional only.
- People who never return count as not cooked.
- Set no target until the first baseline exists.

## 5. Risks and dissent

**Top 3 risks:**
1. **Catalog and matching coverage.** With 66 distinct ingredients over 9 recipes, a 5-item fridge gets 1–3 hits per recipe. Empty or irrelevant results kill the only metric. Mitigation: 30 recipes, aliases, and a test against 5 real fridges before any polish.
2. **Input friction.** Typing 3–5 items on a phone may still be too much, and photo or barcode input is out of scope. Mitigation: suggested chips for common items, and test whether 3 items is enough.
3. **Allergy filter trust and the metric's validity.** Mis-tagged recipes create a false safety promise. Separately, a self-reported Cooked-rate is easy to over-read. Mitigation: tag carefully, use cautious wording, and report n alongside every rate.

**Dissent-worthy trade-off:** I cut Freshness/expiry-first ranking and make expiry optional or absent. The persona story ("use up leftovers") and the waste framing both point to expiry as the differentiator, and a council member could reasonably swap it in for Must 1's polish.

I reject that for v2 because:
- without a working suggest-and-cook loop, expiry ranking has nothing to rank
- it adds a date-entry burden to the most friction-sensitive step
- Cooked-rate can be validated without it

If the baseline shows people do cook, expiry-first ranking becomes the first v2.1 candidate.

### claude-haiku (Response B)

**1. Musts and cuts**

Must 1: **ingredient entry by name only.** Chips or a single text field, Enter to add, no required quantity, date, or category. Gate at 3 items, not 5 (`232`). Testing whether 3 is enough is part of the prototype.

Must 2: **recipe suggestions ranked by coverage, then time.** Match whole normalized tokens, not substrings, so "a" stops matching everything. Show "da" and "fehlt" per ingredient. Sort by coverage and then by minutes, not by `hype` (`189`).

Cut for v2: the 10-item navigation, the Pro banner and paywall, the Hero triple CTA, Meal Plan, Macro Coach, Pairing Lab, Feed, Chef Quiz, Fridge Score, and the settings pills. Save, Share, and Cook Mode are removed, not relabelled. Shopping list and Freshness Radar go to Nice. Freshness is the best differentiator later, but it cannot be a third Must.

**2. Stack**

Stay with what exists: one `index.html`, vanilla JS, no framework, no build step, no network, no backend. Recipe data is a static array in the file. The matching function is pure and small enough to test with a throwaway Node script outside the repo. Hosting is a static file. Persistence is **out of scope** for v2 (see §5). If it becomes necessary, `localStorage` is the only addition I would accept, and only for the inventory.

**3. Two-step onboarding**

- **Step 1: Allergien & Unverträglichkeiten.** This is the only answer that must affect output. Recipes whose tags conflict are excluded from ranking. Skipping must not look like "safe": show "Allergien nicht angegeben, Filter aus" on the result list. The skip default is "keine Filter", and that state is visible.
- **Step 2: Haushalt (1 / 2 / 3+).** It only scales the portion count shown on the recipe. Skip defaults to 2.

Everything else (name, skill, m², celebrity chef) is removed. Neither step is shown before the user has entered an ingredient. Onboarding is asked at the first recipe view, not as a gate before the app. That keeps the first 10 seconds on the ingredient field.

Caveat: this makes the allergy filter part of Must 2 in practice. It is a small exclusion rule, and I consider it non-optional, because the app currently serves Wellington with chestnuts and paella with seafood to anyone (`95-100`).

**4. Measuring Cooked-rate without tracking**

Definition: in a moderated test, the share of recipe openings followed by a "Gekocht ✓" tap within 24 h, reported by the tester.

Mechanics:
- The app has one button, "Gekocht ✓", shown on the recipe view. It increments an in-memory counter visible to the facilitator on screen. Nothing is stored or sent.
- Five testers, pseudonymised T1–T5, use their real ingredients. The facilitator notes openings and taps on paper.
- Day 2: each tester replies with one message: "Hast du gekocht? ja/nein, was?" The facilitator records the answer.
- Cooked-rate = confirmed cooks ÷ recipe openings, per tester. Reported with n=5 and no target number set in advance.

Privacy stance: no analytics SDK, no pixel, no identifiers, no fridge photos uploaded. Data kept is the pseudonym plus three facts. Testers see what is recorded. Because a button press is the only signal, this measures stated cooking, not verified cooking. Label it that way in the write-up.

**5. Top 3 risks and the dissent**

Risks:
1. **Empty results for real fridges.** Nine recipes will yield 1–3 matches for typical five-item fridges (`§3.1`). The first real test ends in "nichts gefunden". Mitigation: grow the catalogue to about 25 simple recipes before 4 December, and show the closest partial matches with what is missing.
2. **Input burden still too high.** Even with name-only entry, five items plus onboarding is the abandonment point, and nobody has observed it. Mitigation: time the first run of each tester and stop the test if no one reaches a result list.
3. **A false signal from five testers.** Workshop participants are not Lea, and five cooking claims cannot rank features. Mitigation: label every finding as hypothesis, and do not use Cooked-rate to decide anything beyond whether to run a larger test.

Dissent-worthy trade-off: **no persistence in v2.** Without storage, nothing survives a reload, and there is no return visit to measure. I accept this because persistence adds a privacy question, a data model, and a "reset" flow that none of the Musts need. The strongest counter-position is that a cooking app with no memory will not be used twice. I agree, and that is the point of the workshop test: find out whether the first session delivers value before building the second.
