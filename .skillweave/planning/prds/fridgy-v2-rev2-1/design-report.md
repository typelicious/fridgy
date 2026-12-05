# Fridgy v2: Design Report

Commands run: `skillweave-design command="brief"`, then `command="tokens"`. Detail: `full`. Format: markdown.

Inputs: `discovery/discovery.md`, `brief.md`, `prd/council-report.md`, and the CSS of the subject `index.html` (read-only, lines 8-83). No code was written and nothing in the repo was changed.

Labels follow the discovery: **belegt** (verifiable in code or by computation), **plausibel**, **unbestaetigt**. Contrast ratios are computed (WCAG 2.x relative luminance) and only prove statements about colours, never about user behaviour.

---

## Part 1: Brief analysis (`command="brief"`)

### 1.1 What the brief asks the design to do

| Requirement | Source |
|---|---|
| One flow: enter ingredient names, get ranked dinner recipes with have/missing | council §1, discovery §3 Frage 3 |
| Persona: Lea, 29, Berlin, weeknight cook, ~18:30, wants to cook tonight | discovery Frage 1 (persona itself **unbestaetigt**) |
| 2-step onboarding, each step skippable, each step must change results | brief Round 3, council §3 |
| First 10 seconds: state the promise, reach the ingredient field | brief Round 3, discovery §3 row 5 |
| One action per screen | brief Round 3 |
| No paywall, no banner, no 10-item navigation | discovery §4 |

### 1.2 Strengths

- The scope is already reduced to one flow, so the design has no competing destinations.
- The subject app has a usable visual base: rounded cards, one strong ink colour, large type, `ui-rounded` font stack (belegt `index.html:9-18`). v2 can keep the personality and remove the noise.
- The have/missing view is concrete and testable (binary: each ingredient is either marked or not).
- The council agreed that every onboarding question must change results, which gives a hard rule for what may appear on screen.

### 1.3 Gaps (to close in the PRD or flag as assumptions)

| # | Gap | Handling |
|---|---|---|
| G1 | No language decision. The discovery is German, the council wrote English UI strings, one seat wrote German. | PRD assumption A-LANG: UI copy in English for v2 (repo content is English; the persona is in Berlin so German is a Nice follow-up). Strings live in one table so a locale can be added. **Assumption.** |
| G2 | The brief does not say whether onboarding comes before or after the first ingredient. Council: chairman kept first launch; one seat (haiku) wanted it after entry. | Design keeps first launch, but puts the promise sentence and the skip control on the first screen, so the first 10 seconds are never a form. The alternative is listed as an open test (PRD OQ-2). |
| G3 | No empty, error or zero-result states are specified. | Defined in 1.5. |
| G4 | No mobile-first statement. The subject is a desktop grid with a 250px sidebar (belegt `index.html:23-24`). | v2 is single column, mobile-first, no sidebar. The persona cooks at the kitchen counter, so a phone is **plausibel**, **unbestaetigt**. |
| G5 | No accessibility baseline. | Set in 1.6 (WCAG 2.2 AA as the target, binary checks). |
| G6 | Allergy wording could imply safety. | Copy rule: "avoid" not "allergies"; every filter screen says to check labels. |

### 1.4 Risks

| # | Risk | Label | Mitigation |
|---|---|---|---|
| R1 | Subject colours fail contrast in places that carry meaning. White on the coral primary button `#ff5a4d` is 3.08:1 (needs 4.5:1 at 16px bold). `--mute #6b7d70` on white is 4.38:1 and on the page background `#f3fbef` 4.14:1. Both belegt by computation from `index.html:9,36`. | belegt | v2 tokens darken both (Part 2). |
| R2 | The kept decorative gradient background and emoji hero (belegt `index.html:15,35`) compete with the ingredient field in the first 10 seconds. | plausibel | Remove the hero decoration on the entry screen; the field is the single visual anchor. |
| R3 | Emoji used as meaning carriers (recipe tile art, `index.html:56`) render differently per platform. | plausibel | Emoji only as decoration with `aria-hidden`; meaning is always in text. |
| R4 | Have/missing shown by colour alone would fail colour-blind users. | plausibel | Always pair colour with a text or icon marker ("have" / "missing"). |
| R5 | Skip that looks like a link next to a bold primary button reads as "do not skip". | plausibel | Skip is a real button of equal size, visible without hover (council opus rule). |
| R6 | A fast, dense chip input on a phone can cause mis-taps on the delete control. | plausibel | 44px minimum touch target for chip delete. |

### 1.5 Screens, one action each

Five screens. A persisted flag skips S0a and S0b after the first completion or skip.

| ID | Screen | The one action | Must contain | Must not contain |
|---|---|---|---|---|
| S0a | Welcome + diet | Pick a diet or Skip | Promise line: "Tell Fridgy what's in your fridge. Get dinner for tonight." Question "Any diet?" with None / Vegetarian / Vegan. Buttons Next and Skip (equal size) and "Skip all". Note: "Takes 10 seconds. Change anytime." | Step count "of 7", name field, marketing jargon |
| S0b | Avoid | Pick items to avoid or Skip | Chips: Nuts, Shellfish, Gluten, Dairy, Eggs, None. Line: "We hide recipes that list these. Always check labels." | The word "allergies" as a safety claim |
| S1 | Fridge | Type an ingredient, press Enter | One text field with focus on load, example placeholder ("e.g. eggs"), chips with delete, one primary button "What can I cook?" enabled from 3 items (assumption, tested), live hint "Add 2 more" | Quantity, expiry, category, three CTAs, banner |
| S2 | Results | Open a recipe | List sorted by coverage then minutes; each row shows title, minutes, "have X of Y"; state line "Vegetarian · no nuts · change" or "No filters set · change" | Percent "Synergy", Pro prompts, hidden filter state |
| S3 | Recipe | Press "I cooked this" | Ingredients with have/missing markers, numbered steps, one primary button "I cooked this", back to results | Save, Share, Cook Mode (removed per council) |

Support states (not extra screens):

| State | Behaviour |
|---|---|
| Fewer than 3 ingredients | Button disabled with a text reason ("Add 2 more"), never a silent disabled state |
| Duplicate ingredient | Chip is not added twice; the existing chip is briefly highlighted |
| Zero matching recipes | Message "Nothing matches yet. Try adding staples like eggs, rice or pasta." plus the closest partial matches with what is missing, if any exist |
| All recipes filtered out | "Your filters hide everything. Change filters." with one button |
| Storage unavailable | App works in memory; a one-line notice says data will not be kept |
| Next-visit cook prompt | One card at the top of S1: "Did you cook <recipe>? Yes / Something else / No" (council §4) |

### 1.6 Principle check

| Principle | Status | Note |
|---|---|---|
| Value >= Noise | pass | Navigation, banners, jargon removed by scope |
| Scan Before Read | pass | One heading plus one action per screen |
| Hierarchy of Needs | pass | Function (entry, result, have/missing) before decoration |
| Progressive Disclosure | pass | Filters and steps shown only when asked; onboarding once |
| Recognition Over Recall | pass | Chips, have/missing markers, visible filter state |
| Error Tolerance | open | Needs the support states above; no "Oops" tone, always a next step (belegt that v1 error text points to non-existent instructions, `index.html:232`) |
| Clarity > Creativity | pass | Plain verbs, no "Culinary Synergy Index" |
| Feedback > Silence | open | Add feedback within 100ms for chip add, filter toggle and cook button; testable in PRD |
| Proximity + Alignment | pass | Single column, one axis |
| Less is more | pass | Removed elements listed in council §1 |

### 1.7 First 10 seconds, design target

A **plausibel** target, not measured. Interaction counts are stated instead of seconds:

- Cold start to the first typed ingredient: at most 2 interactions with onboarding skipped (tap "Skip all", then type), and 1 interaction with a returning user (focus is already in the field).
- The promise sentence is visible on the first screen without scrolling at a 360x640 viewport. Testable.
- No screen in the flow requires a free-text answer except ingredient names.

Compare: v1 needs at least 39 inputs before the first results (belegt, discovery §3).

---

## Part 2: Design tokens (`command="tokens"`)

Source: the CSS custom properties and values of the subject (`index.html:9-11,14,18,36,45,48,52`). Every changed value is marked and justified. Format follows `references/design-tokens.md` in spirit; this is a spec only, not an implementation.

### 2.1 Colour

| Token | v1 value | v2 value | Change reason |
|---|---|---|---|
| `color.bg` | `#f3fbef` | `#f3fbef` | kept |
| `color.surface` | `#ffffff` | `#ffffff` | kept |
| `color.ink` | `#1d2b22` | `#1d2b22` | kept; 13.97:1 on bg, 14.78:1 on surface |
| `color.ink-muted` | `#6b7d70` | `#5a6b5f` | v1 fails AA (4.38:1 on white, 4.14:1 on bg); v2 is 5.67:1 on white, 5.36:1 on bg |
| `color.line` | `#dcebd5` | `#dcebd5` | kept for decoration only; 1.24:1 on white, so never the sole boundary of an input (see `color.border-input`) |
| `color.border-input` | `#dcebd5` | `#7d8f82` | v1 input border is 1.24:1 on white, below the 3:1 non-text minimum; v2 is 3.43:1 on white and 3.24:1 on bg (computed) |
| `color.primary` | `#ff5a4d` (coral) | `#c93a2f` | v1 white text is 3.08:1; v2 is 5.09:1 |
| `color.on-primary` | `#ffffff` | `#ffffff` | kept |
| `color.accent` | `#6c4cff` (violet) | `#6c4cff` | kept for focus ring and links; 5.10:1 on white |
| `color.success` | `#2fcf9a` (mint) | `#1a6b4d` text on `#e3f6ec` | "have" marker; 5.73:1 |
| `color.warn-text` / `color.warn-bg` | `#7a5600` / `#fff1c9` | same | kept; 5.91:1 |
| `color.danger-text` / `color.danger-bg` | `#b3261e` / `#ffe9e6` | same | kept; 5.62:1 |
| `color.missing-text` / `color.missing-bg` | n/a | `#8a2d10` / `#fde8e1` | new "missing" marker; 7.23:1 |
| `color.focus` | `#6c4cff44` outline | `#6c4cff` solid 3px | v1 focus ring is a translucent halo; v2 uses a solid ring so it is visible on both backgrounds |

Dropped from v1: `--lime`, `--sun`, `--mint` as fills, and the two radial-gradient backgrounds (belegt `index.html:9,15`). Reason: decoration without meaning (R2).

Notes:
- Ratios above are computed values, not visual judgements. A first candidate `#8a9a8e` measured 2.96:1 and was rejected; `#7d8f82` passes the 3:1 non-text minimum.
- `color.success` for the "have" marker must always be paired with the text "have" (R4).

### 2.2 Typography

| Token | v1 | v2 |
|---|---|---|
| `font.family` | `ui-rounded,"SF Pro Rounded","Avenir Next Rounded","Nunito","Segoe UI",system-ui,sans-serif` | same stack (system fonts only, no web font download, conservative) |
| `font.size.base` | 16px | 16px |
| `font.size.small` | 13px | 14px (v1 13px and 11px/12px elements are hard to read; minimum text size 14px) |
| `font.size.h1` | 34px / 900 | 28px / 800 (mobile first) |
| `font.size.h2` | 26px / 900 | 22px / 800 |
| `font.size.h3` | 18px / 800 | 18px / 700 |
| `font.line-height` | not set | 1.4 body, 1.2 headings |
| `font.letter-spacing.heading` | `-.02em` | `-.01em` |
| Minimum text size anywhere | 11px (belegt `index.html:65`) | 14px |

### 2.3 Spacing and shape

| Token | v1 | v2 |
|---|---|---|
| `space.1..6` | ad hoc (4, 5, 9, 12, 14, 16, 18, 22, 24) | 4, 8, 12, 16, 24, 32 |
| `radius.card` | 20px | 16px |
| `radius.control` | 14px / 99px | 12px inputs, 999px buttons and chips |
| `layout.max-width` | 1280px, 2 columns | 560px, 1 column |
| `size.touch-min` | not set | 44px x 44px for every tappable control |
| `border.width` | 2px | 2px inputs, 1px cards |
| `shadow` | `0 4px 0 #c93a2f` button depth | `0 1px 2px rgba(29,43,34,.12)` cards only; buttons flat |

### 2.4 Components (tokens bound to roles)

| Component | Tokens |
|---|---|
| Primary button | bg `color.primary`, text `color.on-primary`, min height 48px, radius pill, one per screen |
| Secondary / Skip button | bg `color.surface`, text `color.ink`, border `color.border-input`, same height as primary |
| Text input | bg `color.surface`, border `color.border-input`, height 48px, focus `color.focus` |
| Ingredient chip | bg `color.bg`, text `color.ink`, delete control 44px target |
| Have marker | `color.success` text + "have" label |
| Missing marker | `color.missing-text` on `color.missing-bg` + "missing" label |
| State line (filters) | `color.ink-muted`, `font.size.small`, always visible on S2 |
| Toast / feedback | `color.ink` bg, white text, 4s, `aria-live="polite"` |

### 2.5 Motion

| Token | Value |
|---|---|
| `motion.feedback` | chip add / toggle response within 100ms |
| `motion.transition` | 150ms ease-out, opacity or transform only |
| `motion.reduced` | respect `prefers-reduced-motion`: no transform, opacity only |
| Removed | spinner "Sync" fake wait (belegt `index.html:250`, 2200 ms), 1200 ms delayed modal (belegt `index.html:234`) |

### 2.6 Accessibility baseline (binary checks the PRD reuses)

1. Every text/background pair in 2.1 meets 4.5:1 (body) or 3:1 (large text and non-text boundaries). Verified by a script that reads the token table, not by eye.
2. Every control is reachable and operable by keyboard; focus order follows visual order; focus ring is visible.
3. Text input has a visible `<label>` (not placeholder only).
4. Have/missing is exposed as text, not colour alone.
5. Page language attribute matches the UI language.
6. Layout works at 320px width without horizontal scroll and at 200% zoom.
7. No information appears only on hover.

---

## Part 3: Handoff notes

- `frontend-design` (component generation) and `command="evaluate"` were not run: the task stops after the PRD plus the Council and Design reports.
- Open design questions, carried to the PRD: OQ-1 minimum of 3 ingredients; OQ-2 onboarding before vs after first ingredient; OQ-3 UI language; OQ-4 none open for colour; all pairs in 2.1 are computed.
