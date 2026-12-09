# Fridgy: from a weekend prototype nobody uses to something people could use

This repository is a public, honest record of one evening: the **Claude Community Berlin** workshop
**"Make a Product Better, Together"** (4 December 2026, at The Delta) and its **"Make it usable"** challenge, and what
happened when the challenge was taken on with a stack of AI
agents, a methodology (SkillWeave, "Assay"), several models and a budget that ran out.

It contains the app, the tests, the evidence, the decisions, the costs and the mistakes.

- **Try the result:** [`fridgy-v2/`](fridgy-v2/) (see "Click through it" below).
- **Read the full story:** [`docs/process-report.md`](docs/process-report.md) (chronology, costs, learnings,
  what we would do differently, how well the tooling worked).
- **What was decided, and what was parked:** [`docs/decisions-and-backlog.md`](docs/decisions-and-backlog.md) (the two
  Musts, the Nice-to-haves in order, the "really nice" MealCompanion ideas with the council's verdicts, open
  decisions, risks).
- **The planning documents themselves:** [`docs/planning/`](docs/planning/) (PRD revisions 1, 2 and 2.1, both council
  reports, the design report).
- **The SkillWeave state itself:** [`.skillweave/`](.skillweave/) holds the three PRD revisions with raw council
  stages and the generated and validated execution sequence. The folder is normally git-ignored; here it is tracked on
  purpose as a showcase (see [`.skillweave/README.md`](.skillweave/README.md)).
- **The original workshop app (v1):** [`index.html`](index.html), untouched, as it was handed out.

---

## The challenge

Three fictional apps were built "in a weekend with AI". They look great, and nobody uses them. Each team picks one and
turns it into something people would actually use. The workshop frame was:

- Five questions before you build: *Who is it for? What problem do they have today? What is the one thing it must do
  well? What can we cut? How will we know it works?*
- Three rounds: find the person, sort features into **Must / Nice / Not now** (at most two Musts), then a prototype and
  a "first 10 seconds" test, finished by a two-minute demo.

The official briefing and the three apps are published by the organizers:
[start page](https://borghei.github.io/claude-community/workshops/berlin-dec-4/) and
[repository](https://github.com/borghei/claude-community/tree/HEAD/workshops/berlin-dec-4). The briefing is linked, not
copied, because the organizers' material carries no license (see [`NOTICE`](NOTICE)).

We picked **Fridgy** ("your AI kitchen co-pilot: tell it what is in your fridge, get dinner"). The prototype had nine
hard-coded recipes, a ranking by a fixed `hype` number, seven onboarding questions of which two were read, a paywall
1.2 seconds after the first result, and seven of ten menu items that did nothing.

## Before and after

**Before:** the original v1, a desktop web page (screenshots at 1280 x 800): a seven-step onboarding ("Calibrating
your Culinary Intelligence Profile™"), then a ten-item sidebar of which seven items do nothing, a fridge that needs
five hand-typed items with date and category before it reacts, ranking by a fixed "Synergy" number (the long lasagna
and paella on top although almost nothing of them is in the fridge), and a paywall 1.2 seconds after the first result.

| 1. Onboarding | 2. Home | 3. Results | 4. Paywall |
|---|---|---|---|
| <img src="docs/screenshots/before-v1-desktop.png" width="240"> | <img src="docs/screenshots/before-2-home.png" width="240"> | <img src="docs/screenshots/before-3-discover.png" width="240"> | <img src="docs/screenshots/before-4-paywall.png" width="240"> |

**After:** v2 as a mobile app (390 x 844): skippable onboarding, photo-first fridge screen with simulated recognition,
ranked recipes shown as dots, bottom tab bar.

| 1. Onboarding | 2. Fridge | 3. Photo recognized | 4. Tonight |
|---|---|---|---|
| <img src="docs/screenshots/after-1-onboarding.png" width="190"> | <img src="docs/screenshots/after-2-fridge.png" width="190"> | <img src="docs/screenshots/after-3-photo-recognized.png" width="190"> | <img src="docs/screenshots/after-4-tonight.png" width="190"> |

The screenshots were taken with headless Chromium. The "before" images show the organizers' original app and are
included for comparison only (see [`NOTICE`](NOTICE)).

## Click through it

You need only a browser.

```bash
# Option 1: open the file
open fridgy-v2/index.html            # macOS; or double-click it

# Option 2: serve it (recommended, same origin rules as a real deployment)
python3 -m http.server 8123 --directory fridgy-v2
# then open http://127.0.0.1:8123/index.html
```

What you will see:

1. **First visit:** a two-step, skippable onboarding (diet, things to avoid) with a visible "Skip all".
2. **Fridge:** a photo tile ("Add a photo of your fridge"), a typing fallback and chips for each ingredient. Picking
   any image **simulates** recognition (a fixed list per photo, labelled "Simulated recognition for the demo") and you
   keep or remove each ingredient.
3. **What can I cook?** opens **Tonight**: recipes ranked by how much of them you already have, shown as
   dots (never a percentage), with filters for diet, allergens and time.
4. **Recipe:** what you have, what is missing, what is assumed, and the steps.
5. **Bottom tab bar:** Fridge, Tonight, Preferences. On screens wider than 600 px the app is shown in a phone frame; on
   a phone it fills the screen.

```bash
# Tests (no dependencies, Node 20+)
node --test fridgy-v2/test/
# 251 tests, all passing, stable over repeated runs
```

## What the discovery answered

| Question | Answer (see `docs/process-report.md`, labelled by evidence level) |
|---|---|
| Who | *Lea*, 29, Berlin, cooks on weekdays around 18:30, wants to cook tonight and buy nothing extra (a persona, **not** validated with real people) |
| Problem | She cannot tell what she can cook from what she has in 30 minutes, so food is thrown away or ordered in |
| Must (max 2) | **M1** get your ingredients in (photo, review, type as fallback); **M2** recipes ranked by coverage, with have/missing and diet, allergen and time filters |
| Cut | paywall, a ten-item menu, meal plan, macro coach, feed, score, pairing lab, quiz, the "AI" claim |
| Success | one number, the **Cooked-rate** (recipes opened and confirmed cooked within 24 h, divided by all recipes opened), with no target before a baseline exists |

A council of several models decided that **none of the later "MealCompanion" ideas** (voice companion, gamification,
ADHD onboarding, delivery, recipe generation) becomes a Must. Details and dissent are in the process report.

## What was built, and what was not

Built: onboarding, photo-first fridge screen, ranking and filters, recipe screen, a local cook log and statistics
export with a "delete my data" action, an app shell with logo, app bar and tab bar, **251 tests** (about 8,200 lines
of test code for about 4,500 lines of app code) and 19 evidence files (red and green proofs).

Not built, on purpose or by necessity:

- **The photo recognition is simulated.** No model, no backend, no network (the page enforces `connect-src 'none'`).
  The UI says so. A real recognizer needs a proxy that keeps the key out of the browser and a privacy decision.
- **No real user test.** The two tasks that need people (`RES-001`: check relevance against ten real fridge lists,
  `PILOT-001`: a moderated pilot that measures the Cooked-rate) are written down but not run. The success metric is
  **unmeasured**.
- Emoji stand in for ingredient and recipe illustrations. A drawn icon set or real photos would be the next step.
- Not tested on a physical phone (touch, safe areas, keyboard).

## How it was made

An orchestrating agent (Claude Code) drove a pipeline of skills and headless agent runs:

```
Discovery -> Blueprint (PRD) -> Council (4 models) -> Design brief
          -> Promptchain generate -> validate -> execute (Assay / Unicorn, parallel lanes) -> merge, test, look at it
```

| Part | Tool |
|---|---|
| Orchestration, merges, debugging | Claude Code |
| Method (discovery, PRD, council, sequence, execution) | [**SkillWeave**](https://github.com/SkillWeave-AI/skillweave) skills, methodology **Assay**, autonomy **Unicorn** |
| Headless agent runs, one per work unit | OpenClaude |
| Model routing, fallbacks, per-purpose gateways | [**faigate**](https://github.com/fusionAIze/faigate) (local OpenAI-compatible gateway) |
| Planning models | Anthropic Claude (Sonnet, Opus, Fable, Haiku) with the workshop credit and some earlier balance |
| Implementation models | DeepSeek (Flash first, Pro on failure) |
| Visual design guidance | the `mobile-app-ui-design` skill (by `ceorkm`) and the `impeccable` skill (by `pbakaus`), both used as **markdown only**, no engine and no hooks |

Credit where due: the two design skills are other people's work, installed from their public repositories after reading
them. We did not run the engine binary that the `impeccable` project ships.

The implementation ran as 48 work units of at most three acceptance criteria each, grouped into nine phases. Lanes of
one phase ran in parallel, each in its own git worktree and branch, and were merged with `--no-ff` after the phase.
Every unit was test-first: a failing proof, the change, a passing proof (`fridgy-v2/evidence/`).

## Wins

- A working app from a sound plan: five questions answered, two Musts, a clear cut list, **251 stable tests**.
- **Test-first evidence** on the units that mattered (red then green).
- The generator for the execution sequence is **semantically deterministic**: two runs give the same content, and
  with a fixed hash seed byte-identical files.
- **Cheap implementation:** 48 units for about **4.84 USD** with DeepSeek (Flash and Pro), with automatic escalation from Flash to Pro.
- The council produced a defensible, documented decision against feature creep ("no new Must"), including the
  dissent.
- A **public cost and failure record**, instead of a polished story.

## Fails

- **Planning took 92% of the money and 75 minutes** before the first line of code (54.25 USD of 59.09 USD in total).
  Planning used up most of the budget: the 50 USD per-person workshop credit plus some balance already on the account.
  Nobody fixed time and budget at the start. A large part went into the **LLM council rounds over the Anthropic
  models** (Opus and Fable as seats and chairman, two full rounds plus three stopped runs, one round invalid because of
  a gateway parameter problem). Council rounds are the most expensive step of the chain and were run more often than
  the decisions needed. The exact split per step was not measured; Opus (29%) and Fable (28%) together account for
  57% of the Anthropic cost.
- **An agent run for a deterministic step.** Deriving the execution sequence from the PRD as an agent task took half
  an hour without a result. The generator script that ships with the SkillWeave package (`regen-sequence.py`)
  produced it in seconds. Deterministic steps belong in scripts, which is what the process intends; we deviated
  first and paid for it.
- **Lane tests did not catch the integration gaps.** The main button was an empty stub and the onboarding never
  appeared, although every unit was green. A person looking at the running app found both. The end-to-end test came
  in the last phase, too late.
- One lane wrote into another lane's file and did not report it. A merge conflict revealed it.
- The agent report is a self-report. Four runs ended with a failing verdict in the report and were accepted because a
  result existed (the tests still pass).
- **Known tooling gaps in SkillWeave.** The run doubled as a battle test of the method. The gaps it showed are
  tracked for upcoming SkillWeave releases and are not listed in detail here.

## What we would do differently

1. Fix time and budget at the start and treat them as limits: the operator names them, and the orchestrator asks when
   they are missing.
2. Keep the process. The time went into the environment and its operation (gateway, slow models, repeated runs),
   not into the planning steps.
3. Run deterministic steps with scripts, as the SkillWeave process intends; use agents for the work that needs
   judgement.
4. One gateway per purpose, with a whitelist of providers, from the start.
5. Cheap model first with a short time limit; escalate directly for UI and end-to-end units.
6. Collect new ideas in a list; do not rebuild the plan mid-run.

## Cost, in numbers

| | USD |
|---|---|
| Anthropic (planning: discovery, PRD, council, sequence; first work unit) | 54.25 |
| DeepSeek (48 work units, about 58 agent runs, 2,746 requests) | 4.84 |
| **Total** | **59.09** |

Pro accounted for 46% of the DeepSeek cost although it only ran when Flash had failed. A large part of that is repeated
work. Per-model details and the cost per phase are in the process report.

## Repository layout

```
index.html                 the original workshop app (v1), unchanged
fridgy-v2/                 the rebuilt app (vanilla JS, no build step)
  index.html, css/, js/    application code (classic scripts, one owner per file)
  assets/logo.svg          the logo
  test/                    251 tests (node --test)
  evidence/                red and green proofs, review notes
  README.md                app-level notes
  pilot-protocol.md        how the missing user test would be run
docs/process-report.md     the full process report
docs/decisions-and-backlog.md   Musts, Nice-to-haves, parked ideas, open decisions, risks
docs/planning/             PRD revisions, council reports, design report
.skillweave/                SkillWeave planning state (tracked as a showcase): PRD revs 1, 2, 2.1, council stages, sequences
```

## Honest status

A **demo-quality prototype**, not a product. The structure, the tests and the record are solid. The recognition is a
simulation, the key metric is unmeasured, and nobody except the author has used it yet.

## License

MIT, see [`LICENSE`](LICENSE), for everything that is original to this repository. The one exception is `index.html`
in the repository root, the original workshop app: it was handed out by the workshop organizers, no license was
provided for it, and the MIT license does not cover it. See [`NOTICE`](NOTICE).
