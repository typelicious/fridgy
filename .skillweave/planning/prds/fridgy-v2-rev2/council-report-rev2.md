# Council report rev2: MealCompanion ideas for Fridgy

Date: 2026-12-04. Command: `skillweave-council topic="MealCompanion ideas for Fridgy ..." profile=expert mode=full phase=design`.
Inputs: `ideas-mealcompanion.md`, `market/market-check.md`, `brief.md`, `prd-rev1/prd.md`. Raw stages: `council-rev2/stage1.json`, `stage2.json`, `stage3.json`.

## Who answered

| Stage | Requested | Answering (from response envelope) | Finish | Attempts |
|---|---|---|---|---|
| 1 deliberation | claude-haiku | claude-haiku-5-5 | stop | 1 |
| 1 deliberation | claude-sonnet | claude-sonnet-5-5 | stop | 1 |
| 1 deliberation | claude-opus | claude-opus-5-5 | stop | 1 |
| 2 peer review | claude-haiku (label A) | claude-haiku-5-5 | stop | 1 |
| 2 peer review | claude-sonnet (label B) | claude-sonnet-5-5 | stop | 1 |
| 2 peer review | claude-opus (label C) | claude-opus-5-5 | stop | 1 |
| 3 chairman | claude-fable | claude-fable-5-2 | stop | 1 |

Three distinct answering models, so the run is not degraded. Routing: Faigate at `http://127.0.0.1:8095/v1` (the endpoint of this environment's openclaude launch scripts; the skill default 8090 also answered the model list). No web search stage (no `time_range`); market input is the owner's `market/market-check.md` with its evidence tiers.
Process note: a first stage-1 run hit the 6000-token cap for two seats (`finish: length`) and one stage-2 review came back empty; the whole council was rerun with higher limits. Only the rerun is kept.

Peer ranking (labels are anonymous, assigned at random): claude-haiku=A, claude-sonnet=B, claude-opus=C.

- Reviewer claude-haiku (label A): `## FINAL RANKING: C > A > B`
- Reviewer claude-sonnet (label B): `FINAL RANKING: B > C > A`
- Reviewer claude-opus (label C): `FINAL RANKING: C > B > A`

Self-ranking bias is not controlled.

---

# Part 1: Chairman synthesis (claude-fable)

# Chairman synthesis: MealCompanion ideas for Fridgy

**Result: no new Must (unanimous).** M1 and M2 stay, and nothing falls or merges. If the owner forces a Must, M1 persistence is the candidate (Response C), but dropping it costs US-7 and the 24 h cook-log instrument.

## Decision table

| Idea | Verdict | Reason | Depends on | Order | Pilot-capable? |
|---|---|---|---|---|---|
| Onboarding habits/lifestyle/schedule | **Not now**. **Variant:** "Time tonight" chip (15/30/45) in the S2 preferences sheet, as a filter inside M2 | v1 asked 7 questions and read 2 (belegt, prd §1). `minutes` already exists (belegt, §7.1). Chip value is plausibel. | M2 | 2 | Chip yes, habits no |
| ADHD statement | **Not now** as a question. Design for it, don't ask | Health data (Art. 9) that changes no result in v2 | Legal review, consent flow, schema bump | Off roadmap | No |
| Voice Companion | **Not now**. **Variant** as pilot method: facilitator reads the question set aloud | Needs speech I/O and a model (Assumption, market-check). Pilot has no backend or LLM (belegt, §7). | Backend, model, quantity model | After a v3 decision | In-app no, facilitator-read yes |
| Gamification sharing/points | **Not now** | Small effects, measured on steps/BMI, not nutrition (belegt, summary only). Points for "I cooked this" would corrupt the Cooked-rate. | Cook-log baseline, accounts | Off roadmap | No |
| Delivery ingredients | **Nice**, after shopping list (Nice #4) | Realistic path is an affiliate link: Picnic via Awin, 5 EUR first order plus 1 EUR per recipe purchase (belegt, Awin entry, terms may change). No public REWE/Picnic/Flink API found (unbestaetigt). Pulls against "buy nothing extra". | M2 `missing`, shopping list, Cooked-rate baseline, partner terms | 6 | No |
| Delivery meal | **Not now** | It is the alternative Fridgy competes against and needs a logistics partner (plausibel). | Partner | Off roadmap | No |
| Recipe generation | Runtime: **Not now**. **Variant:** offline drafting at authoring time, human-reviewed, owner-gated | Runtime needs LLM and backend and yields unreviewed `avoid` tags (risk 3). Authoring-time drafting addresses risk 1 (thin catalog). | DATA-001, DATA-002. Runtime: RES-001 HOLD plus backend decision | Variant 3, runtime v3 | Runtime no, catalog yes if approved |

**Order:**
1. M1 and M2.
2. Time chip.
3. Catalog growth and RES-001.
4. PILOT-001 with facilitator-read voice questions.
5. Existing Nice list, unchanged.
6. Delivery affiliate link.
7. v3 gate: runtime generation, then voice.

## ADHD handling (GDPR Art. 9)

Labelled plausibel, not legally reviewed.

- In v2 it is not asked and not stored, not even locally. That keeps "No personal data is collected" true.
- It is never inferred from behaviour.
- A later field would need:
  - legal review first;
  - explicit opt-in with a purpose tied to a real effect;
  - a separate on-device key outside `fridgy.v2`;
  - a delete button and exclusion from `Copy my stats`.
- The needs the sources name (planning, shopping, stepwise execution; plausibel) are served for everyone by one action per screen and skippable steps.
- Efficacy of ADHD apps is unbestaetigt.

## Conflict and resolution

**Conflict:** the ideas widen Fridgy toward a companion with voice, community and delivery. The workshop rule demands at most 2 Musts and "what can we cut".

**Resolution:**
- **Two horizons.** MealCompanion is the vision label. Fridgy v2 is the evidence step.
- **Entry rule.** An idea enters v2 only as a Variant inside M1/M2, with no new infrastructure and no new data field.
- **Gates, not opinion.** Everything else is parked behind a named gate: RES-001 for generation, the PILOT-001 baseline for delivery and gamification, legal review for ADHD.
- **Stubs.** No in-app stubs (B and C over A; two of three reviewers agreed). A dead voice button repeats v1's fake-feature failure and breaks one action per screen. The labelled stub lives on a facilitator slide marked "Not built".
- **Market context.** The space is occupied. No product combining "cook tonight from what I have" with minimal effort was found (plausibel, non-find of a single search). Market-size figures are unbestaetigt and not used.

## Changes to prd-rev1

- **Musts:** unchanged. M2 acceptance gains the time chip with its active value always visible, as in UI-004. Add US-9: "say how much time I have tonight".
- **Onboarding:** stays at 2 skippable steps (diet, avoid). No habits, schedule or health question.
- **Cooked-rate:** definition unchanged. New rule: no reward, points, streak or reminder is tied to the cook confirmation. Chip state is exported only as an additive optional `summaryVersion` field, and never health data.
- **Architecture:** unchanged. §9 Out of scope adds voice, runtime generation, delivery links, gamification and health data. Record that v3 needs a backend decision.
- **Compliance row:** no Art. 9 data in storage or export.
- **Tokens:** no new tokens. The chip reuses existing chip tokens and A11Y-001 covers the selected state (plausibel, `design-report.md` not seen).
- **Nice / Not now:** delivery link goes after the shopping list. Portions and "extra for tomorrow" are Not now, because there is no quantity model (belegt, §7.1).
- **Risks:** add risk 7, scope creep from the vision name, mitigated by the gates.

## Assumptions

- The time chip raises the Cooked-rate (unvalidated).
- Chip values 15/30/45 with default 45, taken from the existing cap.
- Voice needs new infrastructure; browser speech recognition would break `connect-src 'none'` (plausibel).
- Offline drafting at authoring time is compatible with §9 "any LLM out of scope". This is unresolved until the owner decides.

## Consensus and dissent

**Consensus: 0.8** (Chairman estimate). Peer ranking: C first for two of three reviewers, B first for one, A last for all three. Self-ranking bias is not controlled.

Dissent carried:
1. **Stubs:** A wanted labelled in-app stubs. Rejected 2:1.
2. **Delivery ingredients:** A said Not now. Nice adopted, gated.
3. **Authoring-time generation:** only B proposed it. Adopted as owner-gated because of the §9 tension.
4. **Companion heading on S1:** only C proposed it. Not adopted, as reviewers found it cosmetic and a risk to the promise line.
5. **ADHD storage:** A's "not even locally" adopted over the market-check's "or only local".
6. **Portions as Nice (A):** rejected, needs a schema change.

## Open decisions for the owner

1. Accept "no new Must"? If not, name the idea and confirm that M1 persistence falls.
2. Time chip: accept it inside M2, and confirm values and default.
3. ADHD: confirm it is not asked or stored in v2. Is health data ever in scope, which would trigger a legal review?
4. Voice: approve the facilitator-read question test in PILOT-001 and the "Not built" slide.
5. Authoring-time recipe drafting: allowed despite §9, and who reviews the output?
6. Does a RES-001 HOLD automatically open a v3 backend/LLM decision?
7. Delivery link: acceptable given "buy nothing extra"? Is affiliate revenue a goal, and who checks the Awin terms?
8. Gamification: excluded outright, or re-examined after the baseline?
9. "MealCompanion": product name, or vision label only?

---

# Part 2: Seat responses (stage 1, verbatim)

## claude-haiku (label A)

# Council-Entscheid: MealCompanion-Ideen fuer Fridgy

Bezug: prd-rev1, Musts M1 (Namenseingabe mit Persistenz) und M2 (Ranking nach Abdeckung, Have/Missing, Diaet/Avoid-Filter). Kern: Zutaten -> Rezepte heute.

## 1. Entscheidungen je Idee

| Idee | Entscheid | Begruendung (eine) | Bezug prd-rev1 |
|---|---|---|---|
| Onboarding Habits/Lifestyle/Schedule | **Not now** | Zusaetzliche Schritte brechen die 2-Schritt-Regel aus dem Brief. Die Zeitfrage wird am Ort der Nutzung gestellt (Variante unten), nicht im Onboarding. | §5.4 schneidet Haushalts-, Skill- und Zeitfragen bereits; bleibt so. |
| ADHS-Angabe (separat) | **Not now, nicht erheben** | Gesundheitsdatum nach Art. 9 DSGVO, ausdrueckliche Einwilligung noetig; ohne Backend und ohne Rechtspruefung nicht vertretbar (plausibel, nicht rechtlich geprueft). | Widerspricht "No personal data is collected" (§6). Bleibt so. |
| Voice Companion | **Not now** | Braucht Sprachein-/-ausgabe und ein Modell; die Pilot-App hat weder Backend noch KI (Annahme, technisch). Drei der sechs Fragen sind schon abgedeckt: Zutaten (S1), Zeit (Variante), Personen (Nice). | §7 bleibt ohne Voice. |
| Gamification Sharing/Points | **Not now** | Belegt nur kleine Effekte, und zwar bei Schritten/BMI, nicht Ernaehrung. Punkte wuerden ausserdem die Cooked-Rate verzerren (Goodhart). Sharing braucht Konten (§9 out of scope). | §9 out of scope bleibt. |
| Delivery Ingredients | **Not now** | Braucht Partner oder Affiliate; oeffentliche API nicht gefunden (unbestaetigt). Widerspricht US-4 "buy nothing extra". Die Have/Missing-Liste ist der ehrliche Uebergabepunkt (Nice 4). | Nicht in Phase 1. |
| Delivery Meal | **Not now** | Eigenes Logistikgeschaeft ohne Partner; weit ausserhalb des Kerns. | Out of scope. |
| Recipe generation | **Not now** | Braucht LLM, Backend und Schluesselschutz; alle drei sind im Workshop verboten. Die nicht-generative Form (Teilweise-Treffer mit "missing") ist bereits in M2. | §7 "no LLM" bleibt. |

**Variante (einzige Aufnahme in den Kern):** Zeitlimit als Chip in S1/S2 ("Tonight: 15 / 30 / 45 min"). Es nutzt das vorhandene Feld `minutes`, ergaenzt keine Datenfelder und keinen Screen. Es ist ein Filter innerhalb von M2, kein neues Must. Gleiche Logik wie der Diaet-Filter. Die Antwort "wie viel Zeit" aus der Voice-Idee wird damit ohne Voice beantwortet.

**Nice (ergaenzt §5.3):** Portionen (1 oder 2) als Feld; braucht Datenmodell-Erweiterung, daher nach dem Zeitfilter.

## 2. Musts

- M1 und M2 bleiben unveraendert. **Kein drittes Must.** Die Zeit-Variante wird in M2 gemerged (Filter), nicht als eigene Pflicht gezaehlt.
- Die Ideen "Voice" und "Generation" wuerden M2 ersetzen; das wird ausdruecklich verworfen.

## 3. Konflikt und Aufloesung

**Konflikt:** Die sieben Ideen erweitern den Umfang (Konten, Sprache, Partner, Modelle, Punkte). Die Workshop-Regel (max. 2 Musts, "what can we cut") verengt.

**Aufloesung:**
1. Jede Idee erhaelt ein Urteil. Wegdruecken ist ausgeschlossen. Nicht-Umsetzung ist dokumentiert, nicht ignoriert.
2. Eine Idee kommt nur in den Kern, wenn sie **keinen neuen Musts, keine neue Infrastruktur und hoechstens ein bereits vorhandenes Feld nutzt** (Zeit-Variante erfuellt das).
3. Alles, was Backend, Partner, Modell oder Gesundheitsdaten braucht, ist Not now bis eine owner-Entscheidung das Gegenteil sagt.

## 4. Abhaengigkeiten und Reihenfolge

- M1 -> M2 (Ranking braucht Eingabe) -> Zeit-Variante (braucht `minutes`-Ranking).
- M2 (Have/Missing) -> Einkaufsliste aus `missing` (Nice 4) -> ggf. Delivery Ingredients (braucht Partner, Affiliate-Konditionen belegt nur als Stand des Awin-Eintrags).
- MEAS-001 (Cook-Log) -> Cooked-Rate-Baseline -> erst dann Gamification-Frage ueberhaupt stellbar.
- Voice, Generation: abhaengig von Backend-Entscheidung (nicht vor OQ entscheidbar).
- ADHS-Modus: abhaengig von Einwilligungsflow, Rechtspruefung und Backend-Entscheidung.

Reihenfolge: (1) M1+M2 wie geplant, (2) Zeit-Variante, (3) PILOT-001 und Cooked-Rate-Baseline, (4) Einkaufsliste aus Missing, (5) erst danach Partnerfrage. Voice, Generation, Gamification, ADHS: nur nach einer Backend- oder Rechtsentscheidung neu bewerten.

## 5. Was der Workshop-Prototyp (eine Datei, kein Backend, kein LLM) tragen kann

**Kann:**
- Namenseingabe mit Chips, Ranking nach Abdeckung, Have/Missing, Diaet/Avoid-Filter (M1, M2).
- Zeit-Variante als Chip.
- Labeled Stub "Voice: nicht in diesem Prototyp" mit den sechs Fragen als statischem Text, um zu testen, ob Menschen gefragt werden wollen. Kein Sprachcode.
- Labeled Stub "Rezept generieren: nicht im Prototyp" mit Verweis auf den Teilweise-Treffer-Modus.

**Kann nicht:**
- Echte Spracheingabe oder -ausgabe, echte Generierung, Teilen, Punkte, Lieferung, geraeteuebergreifende Persistenz.
- ADHS-Angabe speichern oder abfragen: nicht, auch nicht lokal, bis die Rechtsfrage geklaert ist.
- Ein Stub darf nicht wie Funktion aussehen; er wird im UI als Stub beschriftet und in Testprotokollen als "nicht gemessen" gefuehrt.

Hinweis: prd-rev1 nutzt `localStorage` fuer M1. Ob der Workshop-Prototyp das darf oder in-memory bleibt, ist OQ unten.

## 6. Aenderungen an prd-rev1

- **Musts:** M1 und M2 unveraendert; M2 erhaelt den Zeitfilter als Teil. Keine dritte Must.
- **Onboarding:** bleibt bei Diaet und Avoid, zwei Schritte, Skip. Keine Habits, kein Lifestyle, keine ADHS-Frage.
- **Success metric:** Cooked-Rate unveraendert. Zusatz: Gamification darf die Cooked-Rate nicht als Ziel nutzen; Ergebnisse nach Zeitfilter getrennt berichten (n, unknown getrennt wie bisher).
- **Architektur:** unveraendert (statische Datei, kein Backend, kein LLM). Die Nice-Liste wird um Portionen ergaenzt; Voice und Generierung stehen als "nicht in Architektur".
- **Tokens:** der Zeitchip nutzt bestehende Chip-Tokens; kein neuer Farbton. A11Y-001 muss den neuen Zustand (ausgewaehlt, nicht ausgewaehlt) nachweisen.
- **Privacy/Compliance:** Satz "No personal data is collected" bleibt nur wahr, wenn keine ADHS-Angabe erhoben wird; das ist ausdruecklich festzuhalten.

## 7. Offene Entscheidungen fuer den Owner

1. **ADHS:** Bestaetigen, dass die Pilot-App keine ADHS-Angabe erhebt, auch nicht lokal. Ein spaeterer ADHS-Modus braucht Einwilligung nach Art. 9 Abs. 2 lit. a, Rechtspruefung und eine Backend-Entscheidung.
2. **Zeit-Variante:** Als Filter in M2 aufnehmen (Empfehlung) oder streichen?
3. **Persistenz im Workshop:** `localStorage` erlaubt oder in-memory wie in der Baseline?
4. **Stubs:** Sollen Voice- und Generierungs-Stubs im Workshop-Demo gezeigt werden, mit Beschriftung?
5. **Partner/Affiliate:** Gibt es ein Geschaeftsinteresse an Lieferung? Empfehlung: erst nach Cooked-Rate-Baseline entscheiden.
6. **Gamification:** Grundsaetzlich ausschliessen oder spaeter pruefen? Wegen Essstoerungs-Risiko (Presse, plausibel) empfehle ich Ausschluss.
7. **Portionen:** Als Datenfeld in v2.1 aufnehmen?
8. **Rechtspruefung:** Formulierung "No personal data is collected" und die Art.-9-Einordnung von einer Fachperson pruefen lassen; hier nicht rechtlich geprueft.

## claude-sonnet (label B)

## Verdicts

**Result: no new Must.** M1 (name-only entry with persistence) and M2 (coverage-ranked suggestions with have/missing and diet/avoid filter) stay. Nothing falls or merges.

| Idea | Verdict | One reason | Depends on |
|---|---|---|---|
| Onboarding: habits, schedule, lifestyle | **Not now** | v1 asked 7 questions and read 2 (belegt, prd-rev1 §1). Habits change no ranking in v2. | none |
| Time-available chip (the only part of onboarding/voice that survives) | **Variant** | Recipes already carry `minutes` (belegt, prd §7.1). One chip in the existing preferences sheet strengthens "dinner tonight" without a new screen. | M2 |
| ADHD (a): as a profile field | **Not now** | It is health data and changes no result in v2 (see handling below). | consent flow, storage bump |
| ADHD (b): as a design target | **Variant** | Fridgy already works this way: one action per screen, skippable steps, no shame mechanics. ADHD apps exist (belegt as existence), but efficacy is unbestaetigt. Plan to Eat is often recommended for ADHD (plausibel, vendor blog). | none |
| Voice Companion | **Not now** | It needs speech I/O and a model. The pilot has no backend and no LLM (belegt, prd §7). Existing voice cooking apps (belegt) mostly cover navigation and timers. A voice companion that pre-asks time, people and effort was not found (unbestaetigt, a single search's non-find). | backend, LLM, quantities |
| Voice question set, spoken by the facilitator | **Variant** (pilot method, not a feature) | It tests the five questions at no build cost. | pilot |
| "For how many people" and "extra for tomorrow" | **Not now** | The data model has no quantities (belegt, prd §7.1). | quantity model |
| Gamification: points, sharing | **Not now** | Evidence is small effects, measured on steps and BMI, not nutrition (belegt). Shame and eating-disorder risk is plausibel. No study on cooking points was found (Lücke). Points for "I cooked this" would also inflate the self-reported Cooked-rate. Sharing breaks `connect-src 'none'`. | cook log, backend for sharing |
| Delivery of ingredients | **Nice**, after the shopping list | Realistic path is an affiliate link. Picnic via Awin pays 5 EUR plus 1 EUR per recipe purchase (belegt, one entry, terms may change). A REWE/Picnic/Flink API was not found (unbestaetigt). It pulls against "buy nothing extra" (plausibel), so it comes only after the core is validated. | shopping list from `missing` (Nice #4), M2 |
| Delivery of meals | **Not now** | It is a logistics business with no integration path without a partner (plausibel). It replaces cooking instead of strengthening it. | partner |
| Recipe generation at runtime | **Not now** | An LLM key cannot ship safely without a backend (prd council, sonnet). Generated allergen tags would also be unreviewed (prd risk 3). | backend |
| Recipe generation at authoring time | **Variant** | The team drafts recipes offline and a human reviews them, including DATA-002 tag review. This attacks risk 1 (thin catalog, high/high) without touching runtime. | DATA-001, DATA-002 |

## Order

1. M1 and M2, unchanged.
2. Offline-drafted, human-reviewed catalog growth, feeding DATA-001.
3. Time chip inside the preferences sheet.
4. Pilot (PILOT-001), with the facilitator reading the voice questions aloud and noting what testers answer.
5. Only if the Cooked-rate baseline is credible: Freshness, then the shopping list, then the delivery affiliate link.

Voice, gamification, ADHD profile and generation stay gated. Each needs named evidence from the pilot before promotion.

## What the one-evening prototype can and cannot carry

- **Can:** M1, M2, the 2-step skippable onboarding, and the time chip (if the owner accepts it).
- **Cannot:** voice, profile fields, points, sharing, delivery, runtime generation.
- **Stubs:** none in the app. prd-rev1 deliberately cut fake features (`Neural Pantry Mesh`, NEW/AI/BETA badges, the "AI" claim). A dead voice button would repeat the "looks great, nobody uses it" failure. Roadmap items go on a facilitator slide, labelled "not built". Voice is tested by the facilitator speaking the questions (Wizard of Oz).

## The conflict, resolved

The ideas widen Fridgy toward "MealCompanion" (planning, voice, community, delivery). The workshop rule (at most 2 Musts, "what can we cut") narrows. I resolve it as follows:

- "MealCompanion" is a direction, not v2 scope.
- Every idea is judged by two questions: does it strengthen "ingredients → recipes today", and can this prototype carry it without backend or LLM?
- Ideas that fail are parked with a promotion gate, not dismissed.
- The market check supports the narrow focus (plausibel, from one search). The space is occupied, and no combination of "cook tonight from what's there" with minimal effort was found.

## ADHD statement: handling (GDPR Art. 9)

- It is health data (plausibel, not legally reviewed). It requires explicit consent and data minimisation.
- In v2 it is **not asked**. That is the only handling that is trivially compliant.
- If it is added later: an optional step with its own explicit-consent text and a stated purpose that matches an actual effect. It goes in a separate local key, not in `fridgy.v2`, and has a delete button. It is excluded from `Copy my stats` and never inferred from behaviour.
- Adding it needs a legal check first (unbestaetigt).

## Changes to prd-rev1

- **Musts (§5.1):** unchanged. Add a note that the new ideas displace nothing. A new Must would have to name M1 or M2 as the one that falls. Generation could only "merge" into M2 with a backend, which the constraints exclude.
- **Nice / Not now (§5.3, §5.4):** add the delivery link after the shopping list. Add voice, points/sharing, meal delivery, runtime generation, habits and ADHD profile to Not now.
- **Onboarding:** stays at 2 skippable steps (diet, avoid). No habits, schedule or ADHD step. The time chip lives in the S2 preferences sheet, so S2 keeps its one action.
- **Cooked-rate:** definition unchanged. Add a rule that no points, streaks or reminders may touch the measured behaviour. The summary never carries health data. Report time-chip use only if added as an additive `summaryVersion` field.
- **Architecture:** no change. Make "no LLM, no voice, no network at runtime" explicit. Add a compliance row: no Art. 9 data in storage or export. Any ADHD field means a schema bump and a separate contract.
- **Tokens:** `design-report.md` was not provided to me, so this is plausibel only. The time chip reuses existing chip tokens. No tokens for points, badges or a mic state.
- **Risk:** add scope creep via the "MealCompanion" name, with the gate rule as mitigation.

## Open decisions for the owner

1. Accept that there is no new Must, or name which of M1/M2 falls.
2. Time chip: Variant of M2 (default), or Nice?
3. Product name for the pilot: Fridgy, or MealCompanion as a direction only?
4. ADHD: confirm "not asked in v2", and decide whether a legal review comes before any later field.
5. Voice: approve the facilitator-read question test in PILOT-001 (the stub-free default).
6. Delivery: is an affiliate link acceptable at all given "buy nothing extra", and who checks the Awin terms?
7. Authoring-time recipe generation: allowed as a tool, with who reviews the output?
8. Gamification: confirm it stays out until the Cooked-rate baseline exists.

## claude-opus (label C)

# Council seat: MealCompanion ideas vs. Fridgy prd-rev1

## Position

**No new idea becomes a Must.** M1 (name-only entry with persistence) and M2 (coverage ranking with have/missing and hard filter) stay. Every idea is scored against one test: *does it raise the Cooked-rate for Lea tonight, without a backend, network or LLM?* Only two reduced Variants pass. Both attach to existing Musts and add no third Must.

## Per idea

| Idea | Verdict | One reason |
|---|---|---|
| Onboarding: habits, lifestyle, schedule | **Variant**: a "Time tonight" chip (15/30/45 min, default 45) in the M2 filter sheet on S2. It is not an onboarding step. | Schedule matters only as "how much time *tonight*". `minutes` already exists in the catalog, so this is a filter on M2, not a third Must. Moving it into onboarding would break the 2-step skippable rule (brief Round 3). Value plausibel, unvalidated. |
| ADHD statement (split out) | **Not now** as a question. **Design for it, don't ask for it.** | It is health data (DSGVO Art. 9, explicit consent; plausibel, not legally checked per market-check). The needs the sources name (planning, shopping, executing in steps; plausibel) are already served for everyone by one action per screen, 3 ingredients and the 45-min cap. Asking adds friction and legal risk without changing results. |
| Voice Companion | **Variant** in copy only: the companion's opening line as the S1 heading (for example "What are we cooking tonight?"), with the promise line kept. Voice itself is **Not now**. | Voice needs STT/TTS plus a model, which means new infrastructure (market-check, assumption). Browser speech recognition typically streams audio to a vendor, which breaks "zero network requests" and CSP `connect-src 'none'` (plausibel). The companion's questions (time, people, effort, leftovers) are mostly answerable by the time chip. |
| Gamification: sharing, points | **Not now** | Evidence is weak and off-target: small effects measured on steps/BMI, not on nutrition (belegt, meta-analysis 2024). Shame and eating-disorder risk is plausibel. Decisive: points for "I cooked this" reward false confirmations and corrupt the Cooked-rate. Sharing was already cut (Save and Share, §5.4). |
| Delivery: ingredients | **Nice**, after the existing Nice #4 (shopping list from `missing`) | The realistic path is an affiliate link, not an API. Picnic via Awin pays 5 EUR per first order plus 1 EUR per recipe purchase (belegt, terms can change). No public REWE/Picnic/Flink API was found (unbestaetigt). It also contradicts Lea's "buy nothing extra", so it serves an edge case. |
| Delivery: meal | **Not now** | It is a separate logistics business that needs a partner (plausibel). It *is* the alternative Fridgy competes against, so it would cannibalise the metric. |
| Recipe generation | **Not now**, with an explicit trigger: if RES-001 returns HOLD (catalog too thin, risk 1), generation becomes the first v3 candidate. | It needs an LLM and therefore a backend; a key cannot ship safely (prd §7). Generated recipes also defeat the hand-reviewed `avoid` filter (risk 3). It is the only idea that addresses the core's top risk, hence the gate. |

## Dependencies

- **Voice** depends on recipe generation or another model, a backend and a consent model. It is last in the chain.
- **Delivery ingredients** depends on M2 `missing`, Nice #4 shopping list and a partner agreement.
- **Gamification** depends on a trustworthy cook log (MEAS-001) and, for sharing, on accounts and a backend. It conflicts with the metric.
- **Recipe generation** depends on the RES-001 result, a backend decision and a reworked safety filter.
- **ADHD tailoring** depends on legal review, a consent flow and a decision on whether the data ever leaves the device.
- **Time chip** depends on M2 only.

## Order

1. Time chip (Variant)
2. Companion-tone heading (Variant)
3. prd-rev1 Nice list unchanged (Freshness → … → shopping list)
4. Delivery ingredients (affiliate)
5. Recipe generation (gated by RES-001)
6. Voice
7. Gamification and Delivery meal: not on the roadmap until evidence changes

## The conflict, named and resolved

**Conflict:** the owner's ideas widen Fridgy into a "MealCompanion" with voice, delivery and community. The workshop rule demands at most 2 Musts and an answer to "what can we cut". The ideas do not lose; they are staged.

**Resolution:**
- **Two horizons.** MealCompanion is the vision. Fridgy v2 is the evidence step. Ideas enter v2 only as Variants that strengthen M1/M2, with zero new infrastructure.
- **Evidence gates instead of opinion.** RES-001 decides on generation. PILOT-001's Cooked-rate baseline decides whether widening is worth anything at all. If people don't cook from a ranked list, a voice asking the same questions won't fix it (plausibel).
- **No disguised Musts.** The time chip is a filter inside M2, the same logic that folded the hard filter into M2. If the owner wants any idea as a full Must, M1 persistence is the one that falls (haiku dissent). M2 is the promise and cannot fall.

**Market context:** the space is occupied (Samsung Food 6.99 USD/month, belegt single source; Plan to Eat, ADHD niche apps). No product combining "cook today from what I have" with minimal effort was found (plausibel; a single search's non-find). This supports narrowness. Market-size figures are unbestaetigt and are not used.

## What the one-evening prototype can carry

**Can carry:**
- M1 and M2
- The time chip (static filter on `minutes`)
- The companion heading (copy)

**Cannot carry:**
- Voice, generation, delivery, points, ADHD question (all need a backend, LLM, network or consent)

**No in-app stubs.** v1 failed because it looked feature-rich and did nothing (fake `AI` claim, badges; belegt per discovery). A "Voice (coming soon)" button would repeat that, break one action per screen, and test curiosity instead of value. If the owner wants the vision visible, put it on a labelled roadmap slide in the pitch ("Not built: Voice, Delivery, Generation"), outside the app. The Cooked-rate must not be read as validating any of these.

## Changes to prd-rev1

- **Musts:** unchanged. M2 acceptance gains: time chip on S2 sheet, active value always visible (like UI-004), default 45, no new Must. Add US-9: "As Lea, I want to say how much time I have tonight, so that I only see what fits."
- **Onboarding:** stays S0a diet and S0b avoid. Explicitly excluded: habits, schedule, ADHD or any health question. OQ-2 unchanged.
- **Cooked-rate:** definition unchanged. Add the rule: "No reward, points or streak is ever tied to the cook confirmation." The telemetry summary gets no health or time-chip fields unless the owner decides otherwise; any addition is an additive optional field under `summaryVersion`.
- **Architecture:** unchanged (single static file, zero network). Add to §9 Out of scope: voice, recipe generation, delivery links, gamification, health data. Record that MealCompanion v3 needs a backend architecture decision.
- **Privacy/Compliance row:** "No health data is requested or stored; an ADHD or health self-disclosure is out of scope. If ever introduced: separate explicit opt-in, on-device only, excluded from stats export, deletable, prior legal review." Status: plausibel, not legally checked.
- **Tokens:** no new tokens. The time chip reuses the chip tokens. No badge, points or celebration colours. Companion tone is a copy guideline, not a token.
- **Risks:** add risk 7, "scope creep from vision". Mitigation: gates RES-001 and PILOT-001, and the roadmap lives on a slide, not in the app.

## Open decisions for the owner

1. Accept "no new Must"? If not, which idea, and confirm that M1 persistence falls for it.
2. Time chip values (15/30/45) and default (45), or only the existing 45-min cap.
3. Companion heading: replace the S1 heading, or A/B it against the promise line in the pilot.
4. ADHD: confirm "design for, don't ask" for v2. For later, decide whether health data is ever collected, which triggers a legal review.
5. Recipe generation trigger: does RES-001 HOLD automatically open a v3 backend/LLM decision?
6. Delivery ingredients: acceptable given Lea's "buy nothing extra"? Which partner, and is affiliate revenue a goal at all?
7. Roadmap slide in the workshop pitch: yes or no, and its wording.
8. Does "MealCompanion" become the product name or stay the vision label? Naming affects the promise line.

---

# Part 3: Peer reviews (stage 2, verbatim)

## Reviewer claude-haiku (label A)

## Review of the three responses

### Response A

**Strengths**
- Gives a verdict for every idea with one reason and a link to the prd-rev1 section. The Musts stay at two, and the time chip is folded into M2 as a filter rather than counted as a third Must.
- The ADHD handling is correct: it names Art. 9 Abs. 2 lit. a explicit consent and labels the legal point plausibel, not legally checked.
- It catches a real inconsistency: prd-rev1 M1 uses `localStorage`, while the workshop baseline is in-memory. It leaves this as an open question instead of assuming an answer.
- It offers labelled stubs for Voice and Generation, which the question explicitly allows, and bars them from looking like working features.

**Weaknesses**
- Delivery ingredients is "Not now", while Nice #4 (shopping list from `missing`) is kept as the honest handover point. That is defensible, but it leaves no path to the affiliate option, which the market-check does document (belegt, with caveats).
- Only one Variant survives. Recipe generation gets no reduced form, even though it addresses the top-rated risk (catalog too thin, risk 1).
- The Gamification and Voice reasons lean on general claims ("Goodhart", "Essstoerungs-Risiko") with little labelling of how strong the evidence is.
- Portions are proposed as Nice without noting that the data model has no quantity field (belegt, prd §7.1), so it is a schema change.

### Response B

**Strengths**
- The ADHD handling is the most complete of the three: an optional step, a separate local key, excluded from export and never inferred from behaviour, plus a legal check before any field is added.
- Labelling is careful. The Picnic terms are marked belegt with a caveat that they may change. The "design-report.md not provided" point is marked plausibel, which is honest.
- "Recipe generation at authoring time" as a Variant is a useful idea. It targets risk 1 without putting an LLM into the product.
- Explicit "Depends on" column and a clear order.

**Weaknesses**
- The authoring-time generation Variant conflicts with prd §9 ("any LLM ... out of scope"). The response does not mention this conflict or say how it would be reconciled.
- It rejects all in-app stubs and moves Voice to a facilitator-read test. That is a sound pilot method, but it does not answer the labelled-stub question directly.
- The ADHD "design target" Variant adds no concrete change to the product; it is a principle rather than a feature.
- Its claim that sharing "breaks `connect-src 'none'`" is a sound inference but is not labelled as one.

### Response C

**Strengths**
- The only response that states the Must rule precisely: a new Must must name the prd-rev1 Must that falls, and it names M1 (persistence, haiku dissent) as the candidate. This is the clearest handling of the max-2 rule.
- The RES-001 HOLD trigger makes generation an evidence-gated v3 candidate. That ties the one idea that addresses the top risk to a measurable condition.
- Concrete prd changes: US-9 with acceptance criteria, risk 7 "scope creep", the Cooked-rate rule against points and streaks, and a privacy row covering ADHD and health data.
- Clear "two horizons" framing that resolves the conflict without dismissing ideas.

**Weaknesses**
- The Voice "Variant" (a companion heading in copy) is cosmetic. It does not strengthen "ingredients → recipes today" in any measurable way, and the value is only plausibel.
- Some causal claims are unlabelled: that delivery "would cannibalise the metric", and that generated recipes "defeat" the avoid filter.
- Its time-chip default of 45 is taken from the existing cap; it does not justify the 15/30 values.

## FINAL RANKING: C > A > B

## Reviewer claude-sonnet (label B)

## Response A

**Strengths**
- It respects the max-2-Musts rule. M1 and M2 stay, and the time chip is merged into M2 as a filter, not counted as a third Must.
- It applies a clear admission rule: no new Must, no new infrastructure, at most an existing field.
- ADHD is handled safely. It is not asked and not stored, not even locally. It cites Art. 9(2)(a) and says "not legally reviewed" (plausibel).
- Evidence tiers are mostly right: the delivery API non-find is unbestaetigt, and the gamification evidence is belegt but off-target.
- It has a dependency chain and a long owner-decision list.

**Weaknesses**
- It is written in German although the seat instruction says English.
- It proposes in-app labelled stubs for Voice and Generation. This repeats the v1 failure that prd-rev1 deliberately cut: fake features, "looks great, nobody uses it". It also adds a second action to the screen.
- Only one Variant exists. Voice, ADHD and generation get no reduced form that strengthens the core, so it reads as "Not now" on everything.
- "Voice and Generation would replace M2" is a muddled statement. It does not say which Must falls if the owner insists, which the task asked for.
- The Cooked-rate "report by time filter" would need a telemetry field. It does not mention the additive `summaryVersion` rule.
- Delivery as Not now conflicts a little with its own chain, which leads to a delivery decision after the shopping list.
- It likely exceeds the ~1000-word limit.

## Response B

**Strengths**
- It is the only response that splits ADHD literally into two cases. As a profile field it is Not now, because it changes no result. As a design target it is a Variant.
- Its ADHD handling is the most concrete:
  - not asked in v2;
  - if added later, a separate local key with its own consent text, a delete button, exclusion from `Copy my stats`, and never inferred;
  - a legal check first (unbestaetigt).
- It has the strongest workshop-fit ideas:
  - the voice questions read aloud by the facilitator (Wizard of Oz), at no build cost;
  - authoring-time recipe generation with human review (DATA-002), which attacks risk 1 (thin catalog) without runtime LLM;
  - no in-app stubs, with the v1 fake-feature failure cited as the reason.
- Evidence tiers are carefully applied:
  - Picnic/Awin is belegt, one entry, terms may change;
  - the API non-find is unbestaetigt;
  - the Plan to Eat ADHD claim is plausibel and vendor-sourced;
  - gamification is belegt but off-target, plus a Lücke on cooking points.
- It states honestly that `design-report.md` was not provided, so the token statement is only plausibel.
- It adds a scope-creep risk with a promotion gate, and states the gamification and Cooked-rate integrity rule.

**Weaknesses**
- "Voice question set read by the facilitator" is a pilot method, not a feature. Calling it a Variant stretches the category.
- Authoring-time generation partly overlaps DATA-001, which is already planned, so it is less new than presented.
- The table is dense and the response is probably over the length limit.
- It says a new Must must name M1 or M2 but does not recommend which one (C does).
- It mixes German terms ("Lücke") into English.

## Response C

**Strengths**
- It is the best at market-tier discipline:
  - Samsung Food at 6.99 USD is labelled belegt, single source;
  - the Awin amounts are belegt, terms can change;
  - market size is explicitly unbestaetigt and not used.
- The conflict resolution is clean: two horizons (vision vs evidence step), evidence gates (RES-001, PILOT-001), and no disguised Musts. It names M1 persistence as the one that falls, and says M2 cannot fall.
- It flags the technical point that browser speech recognition streams audio out and breaks `connect-src 'none'` (plausibel).
- Its PRD changes are specific and include US-9, a risk 7 for scope creep, a privacy row, and additive `summaryVersion` handling.
- It has no stubs, with a roadmap slide instead.
- ADHD is "design for it, don't ask", with the full Art. 9 handling: opt-in, on-device only, excluded from export, deletable, legal review first.

**Weaknesses**
- The "companion heading" Variant is thin. It risks displacing the promise line (UI-003), which is only partly mitigated by the A/B option.
- The order is questionable:
  - Delivery sits ahead of generation and voice, although delivery pulls against "buy nothing extra";
  - voice is made dependent on generation, which is a doubtful dependency.
- Generation as a "first v3 candidate if RES-001 HOLDs" reaches into a backend decision. This is flagged as an owner question, but it is speculative.
- The claim that ADHD needs are "already served" by the design is plausibel, not belegt. It is labelled plausibel but still carries weight in the verdict.
- It cites council dissent (haiku) without the underlying document being available to this review.
- It is over the length limit.

FINAL RANKING: B > C > A

## Reviewer claude-opus (label C)

# Peer review: three responses on the MealCompanion ideas

Label convention: **belegt** means verifiable in the response text, prd-rev1 or market-check.md. **plausibel** is my judgement.

**ADHD handling (all three agree):** the ADHD statement is health data under GDPR Art. 9. In v2 it is neither asked nor stored, not even locally. Any later field needs explicit opt-in, on-device storage, exclusion from export, a delete function and prior legal review (not legally checked).

## Response A

**Strengths**
- Gives a verdict for every idea and keeps M1 and M2 without a third Must. The time chip is merged into M2 as a filter, mirroring how the hard filter was folded in (belegt).
- Names the conflict and resolves it with an entry rule: no new Must, no new infrastructure, existing fields only.
- Handles ADHD strictly: not collected, "auch nicht lokal". This is stricter than market-check.md's "or only local", which is defensible.
- Flags the Goodhart risk of points against the Cooked-rate.
- Adds an A11Y-001 obligation for the new chip state.
- Ends with a usable open-decisions list.

**Weaknesses**
- **Language:** written in German, though English was required (belegt). This is the biggest formal miss.
- **In-app stubs:** proposes labelled stubs for voice and generation. This works against prd-rev1's own lesson, which cut `Neural Pantry Mesh` and the NEW/AI/BETA badges. A itself says the stubs are "nicht gemessen", so they test nothing (plausibel: they reintroduce the v1 failure mode).
- **Invented Nice:** claims voice's "Personen" question is covered by a "Nice". Portions is a new Nice A invents, and it needs a quantity field that the data model lacks (belegt, prd §7.1).
- **Reopened decision:** OQ-3 ("localStorage oder in-memory") reopens M1 persistence, which prd-rev1 already settled with dissent noted.
- **Unsupported claim:** "Voice und Generation wuerden M2 ersetzen" has no source.
- **Missed variant:** no generation variant, so it misses the only lever on risk 1 (thin catalog).
- **Tier labels:** used inconsistently. The Awin terms are only hinted at, not cited with numbers and tier.

## Response B

**Strengths**
- Splits ideas cleanly into feature and variant:
  - ADHD as a profile field (Not now) versus as a design target (Variant).
  - Runtime generation (Not now) versus authoring-time generation, human-reviewed with DATA-002.
- The authoring-time variant attacks risk 1 (high/high) without touching runtime. No other response found this (belegt).
- Proposes a Wizard-of-Oz voice test: the facilitator reads the questions aloud. This tests voice at zero build cost. No in-app stubs, with the correct reference to the cut fake features.
- Tier discipline is good:
  - Awin 5 EUR + 1 EUR is labelled belegt, one entry, terms may change.
  - The missing API is unbestaetigt.
  - The voice non-find is labelled a single-search non-find.
  - The gamification gap is marked as a Lücke.
  - The tokens claim is honestly downgraded to plausibel because design-report.md was not provided.
- Max-2-Musts is explicit: a new Must must name M1 or M2 as the one that falls.
- Notes that sharing would break `connect-src 'none'`.
- Gives detailed ADHD handling: separate key, outside `fridgy.v2`, excluded from `Copy my stats`, never inferred.

**Weaknesses**
- **Offline LLM tension:** authoring-time generation implies using an LLM offline. B only parks the tension with the workshop's "no LLM" framing as OQ-7, without arguing why offline use is acceptable.
- **Category stretch:** "ADHD as design target" is a principle, not a reduced feature, so the Variant label is a stretch.
- **Variant count:** four variants dilute the "narrow" message slightly (plausibel).
- **Length:** likely over the ~1000-word budget.

## Response C

**Strengths**
- Sets one sharp test: does the idea raise the Cooked-rate tonight without a backend, network or LLM? Applies it consistently.
- Makes the strongest technical point on voice. Browser speech recognition typically sends audio to a vendor, which breaks zero network and the CSP (labelled plausibel, correctly).
- Gives an explicit Must trade-off: if a Must is forced, M1 falls, because M2 is the promise. This answers the question's "which prd-rev1 Must falls" directly and ties it to the haiku dissent (belegt).
- Has the best market-number discipline:
  - Samsung Food 6.99 USD is labelled belegt, single source.
  - Market-size figures are explicitly unbestaetigt and not used.
  - The Awin terms carry their tier.
- Makes generation a gated idea with a RES-001 HOLD trigger, linked to risk 1.
- Meal delivery "is the alternative Fridgy competes against" is a sharp argument.
- Proposes the most concrete prd-rev1 edits: US-9, M2 acceptance criteria (chip visible, default 45), a privacy row, risk 7, and §9 out-of-scope additions.
- No stubs; the roadmap goes on a slide, and C notes the Cooked-rate must not be read as validating any of it.

**Weaknesses**
- **Weak variant:** the "companion heading" adds little to the core.
- **Missed variant:** misses B's authoring-time generation, which addresses risk 1 now rather than in v3.
- **Order:** omits M1/M2 as step 0, so the time chip appears to come first.
- **Onboarding verdict:** labelled "Variant" although the chip lives on S2, not in onboarding. The label is slightly inconsistent.
- **Length:** likely over ~1000 words.

## Summary

C and B are close. C wins on:
- evidence-tier rigour,
- the explicit answer to which Must falls,
- the voice/CSP argument,
- the most actionable PRD changes.

B has the best single idea (authoring-time generation) but leaves its LLM tension open. A is last because of the language miss, stubs that contradict prd-rev1's lesson, and an invented Nice.

FINAL RANKING: C > B > A
