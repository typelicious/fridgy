# Fridgy v2: first pilot protocol

Purpose: find out whether testers cook what Fridgy suggests, before any target value
is set.

## Testers

- At least 5 testers, T1 to T5, using their real ingredients in their own kitchen.
- Testers are referred to by pseudonym only. No real name, address or health data is
  recorded.
- Each tester gets the page (`index.html`) and runs it on their own device.

## Running the pilot

- Day 1: the tester opens Fridgy, skips onboarding if they want to, adds what is in
  their fridge (by name or by a photo) and cooks one weekday dinner from the result.
- Day 2: the facilitator sends each tester the message **`Did you cook? What?`**
  and records the answer.

## What is counted

- **Cooked-rate.** The share of suggestions the tester answered with `I cooked this`.
  It is computed by the facilitator from the tester's exported cook log (the
  `cookLog` list in the copied app data, answers `yes`, `somethingElse`, `no`,
  `unknown`), not from the fixed `Cooked rate` line in `Copy my stats`.
- **`unknown` bucket.** An open suggestion that is not answered within 24 hours counts
  as `unknown`. It stays in the denominator and is also reported as its own bucket
  next to the Cooked-rate. It is never silently dropped.
- **n.** Every number is reported together with `n` (the number of suggestions,
  testers or answers it is based on). No rate is reported without its `n`.
- **No target yet.** No target value is set before a baseline exists. The first pilot
  round only produces the baseline.

## Stated intent is not the Cooked-rate

The question **`Would you cook this tonight?`** records stated intent only. It is
never reported as the Cooked-rate, never mixed into the `unknown` bucket and never
counted as a cook.

## Facilitator-read probe

Fridgy's voice companion is not built and the pilot has no in-app voice. The
facilitator therefore speaks the MealCompanion question set aloud and the tester
answers aloud:

1. How much time do you have tonight?
2. What ingredients do you have?
3. How much effort do you want to spend?
4. How many people are you cooking for?
5. Is there anything extra you need for tomorrow?

The facilitator reads from a single slide titled `Not built`: it lists the voice
companion, delivery and gamification as not built and summarises the question set
above. It is the only pilot stub and it is outside the app, so no in-app button,
screen or code exists for any of those features.

The facilitator notes the answers as **stated intent**. They are kept apart from
the app data, are never reported as the Cooked-rate and are filed separately from
the stats export.

## Known biases

- **Non-returners never export.** A tester who stops using the app or loses their
  device data cannot be counted. Their cooks are missing from the Cooked-rate, so
  the measured rate can be too high.
- **Small n.** With 5 testers every single answer moves the rate a lot. The result
  shows the direction, not a stable number.
- **Testers may differ from the persona.** Testers are recruited from whoever is
  available; they may be more motivated, more tech-savvy or cook differently from
  Lea.

## Privacy and accuracy

- The photo is read on the device only. It is neither stored nor sent: only kept
  ingredients are saved, and image bytes, file name and size are never read.
- Recognition is simulated with fixtures. Choosing a sample photo lists that
  fixture. This is not image recognition.
- This protocol makes no accuracy claim about recognition and sets no accuracy
  target.
- App data stays on the tester's device. Only what a tester chooses to export (via
  `Copy my stats` and the copy of their app data) goes to the facilitator.
