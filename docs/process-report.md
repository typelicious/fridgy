# Fridgy workshop: process report (4 to 5 December 2026)

Written on 5 December 2026, 01:30 CET, before the first publication. All numbers come from logs and files of the
session (driver log, gateway logs, git, repeated test runs) and from console screenshots supplied by the author
(Anthropic and DeepSeek billing). Where something is **estimated**, **not measured** or **not checked**, it says so.

---

## 1. Summary

**Task.** At the "Make it usable" workshop (Claude Community Berlin, 4 December 2026) the fictional app **Fridgy** ("built in a weekend with AI, nobody uses it") was to be made usable. The author's goal: use SkillWeave (discovery, blueprint, council, design, promptchain, **Assay methodology, Unicorn mode, maximum parallelism**) to define and build an optimized version.

**Result.**
- A running mobile-web app, `fridgy-v2` (vanilla JS, no build step): onboarding, a photo-first fridge screen (recognition **simulated** and labelled), results ranked by coverage, a recipe screen, an app shell with logo, app bar, tab bar and a phone frame.
- **48 of 48 code units** of the sequence done (53 including two units that need people, `RES-001` and `PILOT-001`), **251 tests, all green**, three consecutive runs identical.

**Cost.** About **49.61 USD** (Anthropic 44.77, DeepSeek 4.84). Planning took about 90% of that and about 75 minutes before the first line of code. The implementation cost a tenth and ran 2 h 13 min of wall-clock time.

**Core finding on SkillWeave.** The planning chain produced good artifacts (discovery, a PRD with tasks and criteria, a council with a traceable decision, a sequence with parallel lanes). **Assay was preserved as a label through every stage but not enforced as behaviour:** enforcement (lanes, merge, test gate, escalation) came from a driver script written for this session, not from SkillWeave. Parts of the tooling were outdated or missing (section 6).

**Main lesson.** Time and budget were never fixed at the start. The planning chain was too long and ran the expensive way (Anthropic, slow agent runs). The shipped generator script would have produced the same sequence in seconds, which I only used after half an hour.

---

## 2. Starting point

- **Workshop frame** (slides): five questions before you build (*Who is it for? What problem, and how do they solve it today? What is the one thing it must do well? What can we cut? How will we know it works?*), three rounds (find the person, Must / Nice / Not now with at most two Musts, prototype plus "first 10 seconds"), two-minute demos.
- **Subject:** the original `index.html` (254 lines): nine hard-coded recipes, ranking by a fixed `hype` number, seven onboarding questions of which two were read, a paywall after 1.2 seconds, seven of ten menu items doing nothing.
- **Tools:** Claude Code (orchestrator), OpenClaude (headless agent runs), faigate (local model gateway), SkillWeave skills, an Anthropic workshop key (50 USD credits) and a DeepSeek key.
- **Standing rules of the author:** no hand-written work prompts (a skill call plus at most six lines of notes), pointers instead of excerpts, at most three acceptance criteria per unit, a measurement is not evidence about architecture, shipped skill assets are not contracts, no attribution lines in commits.

---

## 3. Chronology (CET)

Times before 19:45 are **approximate**; everything else is from logs or commit timestamps.

| Time | Step | Tool / model | Result | Problem / finding |
|---|---|---|---|---|
| ~19:20–19:45 | Put the Anthropic key into the gateway, verify providers | faigate | key active, four providers (Haiku, Sonnet, Opus, Fable) with their own routing rules | substring rules sent "haiku" to another provider; `claude-haiku-3-5` retired (404); `max_tokens` 16000 / 8096 too small so requests fell through to Opus; timeouts 45–120 s too short |
| 19:45–19:54 | **Discovery** (headless, Sonnet through the gateway) | `skillweave-discovery`, OpenClaude | discovery document (20 KB): persona, five questions answered, feature inventory, 41 inputs to the first recipe | the first run silently ran on Opus (fallback) and was stopped; no `Skill` tool call in the log (slash expansion) |
| 19:54–20:02 | **Blueprint, council, design** | `skillweave-blueprint`, `-council`, `-design` | PRD v1 (18 tasks, 73 points), council report (three Claude seats, chairman Fable, consensus 0.75), design report (tokens, contrast) | the PRD declared `ralph` and `conservative` instead of Assay / Unicorn; `execution_recommendation` clashes with Assay |
| 20:02–20:09 | Owner idea "MealCompanion" (voice, gamification, ADHD, delivery, generation) | | market check (web search; the Perplexity servers were not signed in) | none used |
| 20:09–20:22 | **Council round 2** and **PRD revision** | council and blueprint skills | council report round 2 (46 KB), PRD rev 2 (19 tasks, 79 points) | the seats sent `temperature`, which newer Claude models reject (HTTP 400), the provider went into a 15-minute cooldown and the run fell back to other providers: **the round was invalid**, repeated. A header containing `→` crashed the gateway |
| 20:24–20:47 | **Generate** (three attempts, all stopped) | promptchain-generate as an agent | nothing | too slow (Sonnet 11 min without a sequence), then Fable, then a delta run; each stopped |
| ~20:33 | One slide from the PRD | artifact | one-page summary (private) | built in parallel to the chain; one text box overflowed, fixed |
| 20:46–21:00 | **PRD delta 2.1** (photo recognition, M1 reworded) | `skillweave-blueprint` | PRD 2.1 (21 tasks, 87 points), Assay / Unicorn declared, files per lane | the generator requires `execution_mode`, `worktree`, `branch`, `base`, `state_file`, `runner_shell` |
| 21:00 | **Generate** | `skillweave-promptchain-generate` and **`regen-sequence.py`** | the sequence in **seconds**: 10 phases, 21 lanes, widest phase 5 in parallel | the generator rejects `modifies` on files that do not exist yet, so `creates` was used |
| 21:00 | **Validate** | `skillweave-promptchain-validate` (by hand) | PASS with two corrections: a worktree and branch per lane; criteria split into units of at most three (53 units) | no validator script installed |
| 21:00–21:03 | First unit `ARCH-001` with Fable | OpenClaude, faigate | commit, three criteria passing in 1:39 min | Fable timed out (300 s), the gateway marked it unhealthy and the rest ran on Opus |
| 21:03 | **Author stops**: time and budget used up | | | console: 44.77 USD spent |
| 21:03–22:57 | Pause | | | nothing ran |
| 22:57–22:59 | **DeepSeek-only gateway** (Flash, Pro on failure) | faigate, driver | escalation from Flash to Pro | smoke test: 40,663 input tokens for a one-line task (the agent's system text) |
| 22:59:37–01:13:08 | **Implementation**, phases 0 to 8, driver script | OpenClaude, `skillweave-promptchain-execute` (Assay, Unicorn), DeepSeek | 48 units, 78 commits, 251 tests | a merge conflict in phase 1 (a lane wrote into another lane's file), a double start of `ARCH-001`, Flash stuck for 25 min on one UI unit |
| 00:25–01:13 | in parallel: **design** | `mobile-app-ui-design` and `impeccable` skills (markdown only) | design branch, ten commits: photo-first fridge screen, theme, tab bar, logo, phone frame, scroll cues, compact layout | found a dead start button and an onboarding that never appeared |
| ~01:20 | **Merge** of the design branch | git | 251 of 251 green | two conflicts resolved by hand, four tests repaired after the merge |
| 01:24 | Statistics and this report | | | |

---

## 4. Output

**Planning artifacts** (all in `docs/planning/`): PRD rev 1, rev 2 and 2.1 (markdown and JSON), council reports of both rounds, the design report. The discovery document and the market check were written in German and are summarised in `docs/decisions-and-backlog.md` rather than included.

**Code** (`fridgy-v2/`): about 4,500 lines of JS, CSS and HTML; **about 8,200 lines of tests** (ratio 1.8 : 1), 20 test files, **251 tests**. Modules: recipe catalog, matching and ranking, a versioned local store, the simulated recognition adapter, the shell with tab bar and art helper, four screens, a cook log with statistics and "delete my data". Documentation: `README.md`, `pilot-protocol.md`. Evidence: 19 files (6 red and 9 green proofs, plus review notes).

**Git:** 78 commits on top of the baseline, one branch per lane, merged with `--no-ff` after each phase.

**Gateway work** (not part of this repository): four Anthropic providers with routing rules, a heuristic rule, models moved to the 5.x versions, two single-purpose gateways (Anthropic only and DeepSeek only), and a separate branch in the gateway project fixing `temperature` handling, the cooldown after a 400, a header crash and a key leaking into logs.

**Skills installed** for this session: `mobile-app-ui-design` (four markdown files) and `impeccable` (the skill file and 45 reference files, **without** the engine binary, scripts or hooks).

---

## 5. Cost, models, time

**Anthropic (console, all on 4 December): 44.77 USD**

| Model | Cost | Share | Main driver |
|---|---|---|---|
| Sonnet 5.5 | 23.14 | 52% | orchestrator of every headless run |
| Fable 5.2 | 15.26 | 34% | council chairman, stopped generate runs, the first unit |
| Opus 5.5 | 6.35 | 14% | council seat, unwanted fallbacks |
| Haiku 5.5 | 0.02 | 0% | council seat |

**DeepSeek (usage page):** 4 December 3.76 (Flash 2.29, Pro 1.47), 5 December 1.08 (Flash 0.29, Pro 0.78), total **4.84 USD**; the balance fell by 4.80 USD, which matches. Pro took 46% of the cost.

**Gateway requests (DeepSeek-only instance since 22:59):** 2,424 Flash and 322 Pro, together 2,746 requests for 58 runs (47 Flash starts, 11 Pro starts), about 47 requests per run.

**Time.** Planning: 19:45 to 21:00 = **75 min** until the first implementation unit (about 55 min of that was repetition, stops and waiting, **estimated**). Implementation: 22:59:37 to 01:13:08 = **2 h 13 min**. Design: in parallel, 00:25 to 01:13, then merged.

---

## 6. SkillWeave: share and effectiveness

### 6.1 Who did what (rough split of the work, **estimate**)

| Part | SkillWeave share | Orchestrator share | Remark |
|---|---|---|---|
| Discovery | high (the skill's flow, but not visible as a `Skill` tool call) | low | the report follows the skill and states its own deviations |
| PRD (blueprint) | high | medium (the delta by hand following the skill, methodology fields corrected) | schema asset outdated |
| Council | high (the skill's scripts) | medium (gateway built so only Anthropic answers) | the `temperature` bug became a cost trap |
| Design skill (SkillWeave) | low (brief and tokens) | high | `evaluate` never ran (nothing was built yet) |
| Generate | low (the skill was loaded, the **script** `regen-sequence.py` from the SkillWeave package did the work) | medium | required fields and `creates` / `modifies` by hand |
| Validate | low (skill loaded, **hand check**, no validator) | high | two real findings |
| Execute | low to medium (a skill call per unit, methodology as metadata) | **high:** driver, gateway, escalation, merge, conflicts | see 6.2 |
| UI design, shell, other skills | **0%** (other skills) | high | not SkillWeave |

Rule of thumb: SkillWeave carried the **planning artifacts** (discovery to sequence, about 40% of the work); the orchestrator carried **operation and enforcement** (gateways, driver, merges, debugging, design).

### 6.2 The Assay methodology: what is shown and what is not

**Shown:**
- `methodology: assay`, `autonomy_policy: unicorn` and `session_schedule: batch` are **three separate fields** in the PRD's `sequence` block and in the generated `execution_envelope` (`source: declared`). The generator passed them through unchanged; the legacy `execution_mode` stayed empty (documented as correct: an empty value cannot route to Ralph).
- The generator **refuses** an `execution_recommendation` that implies another methodology (`ralph-loop-attended` against `assay`), so I had to remove that block. This is a real protection against silent substitution by Ralph.
- Every phase of the sequence carries `gate_pass_requires` (re-fetch the branch tip and name the full SHA, the reviewer is separate from the doer, **red proofs** exit 1 against the base).

**Not shown, or not done:**
- In the installed execute skill, "Assay" appears only as a **name, a schema value and a preservation rule**. An Assay-specific procedure that differs from Ralph is not in the documents. The runtime part (the `skillweave` Python module) is not installed in this environment, so I could not check it.
- **A separate reviewer gate was not dispatched.** There were no review sessions. Some lanes wrote their own proofs and an internal "independent verifier"; that is self-report, not a separate verdict.
- The actual enforcement was: **a commit exists, the lane's tests are green, no "FAIL" in the report** (the driver script). That is a simpler binary gate, not the documented Assay gate.
- "Unicorn" (few confirmations) worked indirectly: no questions, runs in `dontAsk` mode. I did not observe a Unicorn-specific shortening of documentation.

**Assessment.** Assay worked as a **metadata contract** (no methodology drift, separate fields). As a **quality methodology** it was only partly carried out: red proofs on six units, no reviewer separation, and the merge and integration checks were my own.

### 6.3 Tooling findings (concrete, checkable)

1. The **blueprint schema asset is outdated** against real PRDs (`estimated_minutes` instead of `complexity_points`). The run used `complexity_points` (Fibonacci).
2. The generator **requires fields** that the PRD scaffold does not provide: `execution_mode` (even for Assay), `worktree`, `branch`, `base`, `state_file`, `runner_shell`.
3. **`modifies` only works for files that already exist.** With "one file per owner" I had to use `creates`, so lane briefs say "creates" although the first lane stubs the files.
4. There is **no validator script** in the installed package; validate was a hand check against the build contract.
5. The **council's default profiles name other providers' model IDs.** With custom seat IDs it works, but only through a base-URL override and a dedicated gateway; otherwise a failing seat is silently answered by someone else.
6. The generator's output is **not byte-deterministic** (section 7.2).

---

## 7. Testing and determinism

### 7.1 Test strategy of the build

- **Test-first per unit:** a red proof, the change, a green proof (6 red and 9 green files in `evidence/`). Tests run with `node --test` and no dependencies; browser tests (headless Chromium) cover focus, 44-pixel targets at 320 px width, no network access and no console errors.
- **Contract tests at the boundaries:** the store (a versioned record; foreign data is never overwritten), the recognition adapter (`simulated: true` is mandatory), the statistics (only numbers are stored, never a photo or a file name).
- **Product rules as tests:** never a percentage, no "Synergy" text, no emoji hero and no radial gradient, no external URL, at most 45 minutes, contrast and target size.
- **Result:** 251 tests, about 8,200 lines of test code.

### 7.2 Determinism (measured)

| Check | Result |
|---|---|
| Test suite, three runs in a row | 251 of 251 green each time, 2.9 to 3.1 s (stable) |
| Simulated recognition | deterministic by construction (fixtures per input), a test enforces it |
| `regen-sequence.py`, two runs | **different hashes** |
| Cause | the order of entries in `mutual_exclusion` (set iteration, Python hash randomization). After sorting, the content is **identical** (checked). With `PYTHONHASHSEED=0` two runs are **byte-identical**. |
| Agent runs | **not deterministic:** of 58 runs, 11 Flash runs were not accepted (23% of the Flash attempts), and 4 Pro runs as well |

Conclusion: the **sequence** is semantically deterministic but not byte-stable, which gets in the way of checksums and review diffs. The **results of agent runs** are not deterministic; only the tests (test-first, fixed fixtures, no dependence on time, randomness or the network) make the end result reproducible and checkable.

### 7.3 What the tests did not find (and looking at the app did)

1. **The start button was an empty stub**, although three units were green on their own. No single lane had to connect the fridge screen to the results. A later run wired it; my check in a real browser had found it first.
2. **The onboarding never appeared** (the app always started on the fridge screen), although its unit was green.
3. **A merge conflict:** one lane wrote a placeholder into a file owned by another lane and violated the "forbidden files" list without reporting it.
4. **A false "FAIL" reading:** the driver read the word "FAIL" in the text. Four Pro runs were accepted anyway because a result existed (the tests stayed green).
5. **Only visible through the design work:** list spacing did not apply (CSS specificity), and a chip was scaled while a test measured it (animation).

This is the biggest gap in the method: **lane tests only test their lane.** The end-to-end test arrived in phase 8, too late to catch the early integration errors.

---

## 8. Learnings

**Process.**
1. Ask for time and budget first.
2. After the discovery build a prototype, not the whole planning chain. The workshop's five questions were answered after the discovery.
3. A skill chain costs time when each step is an LLM run. The generator as a script took seconds; the agent version had no result after 30 minutes.
4. Stopped runs cost money too: four stopped generate runs, one delta run, three council runs and two discovery runs were paid for without a usable result.
5. Fallbacks distort results silently. The council would have been answered by another provider without anyone noticing (only the log showed it).
6. An idea in the middle of planning (photo recognition) cost about 15 minutes of restarting the chain. Ideas belong in the discovery, not in a running PRD.
7. Looking at the running app beats the self-report of agents. Every integration error was found in the browser.

**Technical.**
1. The agent sends about **40,000 tokens of system text per request.** With 60 to 120 steps per unit that is millions of tokens before the task counts (measured on the smoke test).
2. The OpenAI-compatible endpoint of one provider showed **no cache usage** and rejects `temperature` for the newer models.
3. The gateway marks a provider unhealthy after three timeouts and **falls through silently.** A provider whitelist per instance prevents this.
4. **CSS specificity:** a global `#app :where(ul, ol) { margin: 0 }` overrode every class rule, and later stylesheets of equal specificity win. That cost several design rounds.
5. **Tests as specification:** several tests correctly stopped design ideas (tokens declared only once, no radial gradient, chip size when measured).
6. An environment variable `ANTHROPIC_BASE_URL` (without `/v1`) overrode the gateway configuration and produced 404s.

**Safety.** An API key appeared once in clear text in an agent's console output (it was logged by the gateway in a URL), so rotation was recommended and the leak was fixed in a gateway branch. For this repository the full history was scanned for keys (none found) and the author identity was rewritten to the GitHub noreply address before publication.

---

## 9. What changes next time

1. **Minute 0:** ask for the time frame and budget and set them as limits (for example "60 minutes, 15 USD").
2. **Discovery, then a prototype.** A PRD only if it will be built over several sessions. For a workshop: a discovery (five questions), a one-page plan, then build.
3. **Scripts for deterministic steps** (generator, validation, merge), agents for work that needs judgement. Use `PYTHONHASHSEED=0` for byte-stable sequences.
4. **One gateway per purpose** with a provider whitelist from the start, with generous timeouts.
5. **Model choice:** Flash with a **10-minute limit**, Pro **straight away** for UI and end-to-end units, the expensive models only for decisions (council chairman), not for loops.
6. **Integration early:** an end-to-end test (start, results, recipe) in **phase 1** as a red shell, turned green phase by phase.
7. **One source for design tokens first,** then the screens; a test for pseudo-elements and specificity early.
8. **A reviewer as a separate session** (it does not repair, it re-fetches the branch tip) if Assay is to be taken seriously.
9. **Collect ideas, do not build them in:** new ideas go on a list; the council only gets decision questions.
10. **Keep a live cost counter** per run, not only the console afterwards.

---

## 10. Advantages and disadvantages of the approach

**Advantages**
- **Traceability:** every decision has an artifact (discovery, a council with seats and peer ranking, a PRD with criteria, a sequence, evidence).
- **Parallelism:** five lanes at once in the widest phase, each lane in its own worktree and branch, clean merges after each phase.
- **Test-first with proof:** red and green evidence per unit; 251 stable tests.
- **Cheap implementation:** 48 units for about 4.84 USD with DeepSeek (Flash, Pro on failure).
- **Reversible:** nothing was published until the end; everything lived in branches and worktrees.
- **Honest labelling:** the simulated recognition is visibly labelled.

**Disadvantages and risks**
- **Planning dominates** (90% of the cost, 75 min before the first line of code).
- **Many moving parts** (two gateways, a driver, skills) and therefore many error sources (a port conflict, an environment variable, a double start).
- **Self-reports of agent runs** have to be checked; the tests only cover lanes.
- **File-per-lane slicing** forces an architecture decision (many small files) and produces conflicts at shared files.
- **Model non-determinism:** 23% of the Flash attempts failed, which is repeated work.
- **Tooling debt:** outdated schema, a missing validator, output that is not byte-stable.
- **Design** stayed at emoji and CSS, without its own illustrations or photos.

---

## 11. Open points and what was not checked

- **No physical device test:** touch, safe areas, keyboard over the tab bar, a real photo pick.
- **`RES-001` and `PILOT-001`** (people) are open, so there is **no real measurement of the Cooked-rate**.
- **Recognition is simulated**; real recognition needs a proxy and a privacy decision.
- **DeepSeek cost** comes from screenshots, Anthropic cost from the console; no own count.
- **The Perplexity servers** were not signed in, so market figures come from a web search (vendor material).
- **The Assay runtime** (the `skillweave` Python module) was not installed and not checked.
- **The recipe screen** only got part of the design pass.

---

## 12. Reproducing the numbers

```bash
# Tests (stable, repeat three times)
node --test fridgy-v2/test/

# Generator: byte-stable with a fixed hash seed
PYTHONHASHSEED=0 python regen-sequence.py --from-prd prd.json --out OUT --repo <worktree>
```

The driver log, gateway logs and the console screenshots are not part of the repository.
