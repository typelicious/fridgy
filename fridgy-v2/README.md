# Fridgy v2

Fridgy suggests what to cook tonight from the ingredients you already have, ranked by how
much of each recipe the fridge covers and then by cook time, with the missing
ingredients shown and diet, avoid and time filters applied as hard filters.

## How to run it

Open `fridgy-v2/index.html` in a browser. It is a single static page; there is no
build step, no server and no install.

## How to run the tests

From the repository root:

```
node --test fridgy-v2/test/
```

The tests use the built-in `node:test` runner and need no dependencies. Node 20 or
newer is recommended.

## What it does

1. Two skippable onboarding steps, then the fridge.
2. Add ingredients by name, or choose a photo of your fridge and review the list.
3. Hit `What can I cook?` and open a recipe.
4. Say `I cooked this` (or `something else` / `no`) and find your stats under `#stats`.

All user text is escaped, there are zero network requests at runtime (the page CSP
sets `connect-src 'none'`) and all data is kept on the device under one local storage
key.

## Privacy

- The photo is read on the device only. It is neither stored nor sent: only the
  ingredients you keep are saved, and the image bytes, file name and size are never
  read.
- Recognition is simulated with fixtures. Choosing a sample photo lists that fixture
  and the screen states that recognition is simulated. It is not image recognition.

## Pilot

The pilot protocol for the first tester round is in
[`pilot-protocol.md`](pilot-protocol.md).

## Not built

None of the following exists, not as code and not as an in-app stub. Each line names
the gate it must pass first (prd.md section 5.5).

| Feature | Gate before it can enter v2 |
|---|---|
| Voice companion (speech in and out) | Backend and a model; a v3 decision. Pilot uses a facilitator-read probe only. |
| Gamification (sharing, points, streaks, badges) | A cook-log baseline and accounts; points on `I cooked this` would corrupt the Cooked-rate. Off roadmap. |
| Delivery of ingredients | Realistic path is an affiliate link from a shopping list, which does not exist yet; needs a baseline and partner terms. Delivery of meals needs a logistics partner. Off roadmap. |
| Runtime recipe generation | Needs an LLM and a backend and yields unreviewed `avoid` tags; runtime is a v3 decision. Only authoring-time drafting is allowed, after DATA-001/DATA-002 and an owner gate. |
| ADHD or lifestyle onboarding (habits, schedule questions) | Health data under Art. 9. Needs legal review, a consent flow and a schema bump; in v2 it is not asked, not inferred and not stored. Off roadmap. |
