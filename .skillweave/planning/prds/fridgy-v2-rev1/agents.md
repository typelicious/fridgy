# Project Patterns & Guidelines (Fridgy v2)

## Architecture Patterns
- One static index.html. Pure logic lives between `/* core:start */` and `/* core:end */`; data between `/* data:start */` and `/* data:end */`. Tests extract those blocks and run them in node:vm with no globals.
- All storage access goes through `store.load()` / `store.save()` / `store.reset()`. No other localStorage access.
- Ranking is deterministic: coverage desc, minutes asc, missing asc, id asc. No hype, no random.

## Code Standards
- Repository text is English. UI strings live in one table.
- Escape all user text (textContent). No innerHTML with user input.
- No runtime network access; CSP connect-src 'none'.
- Minimum text 14px, touch targets 44px, tokens from design-report.md section 2.

## Gotchas & Solutions
- v1 matched by substring: single letters matched 20 of 23 ingredients. Use whole tokens of >= 3 chars.
- v1 `pepper` vs `bell pepper`: bare pepper aliases to black pepper only.
- Allergen tags are curated per recipe, never inferred from ingredient strings; a reviewer other than the author re-checks them.
- Baseline <fridgy-repo>/index.html is read-only.

## Integration Notes
- No external services. Stats leave the device only through the user's explicit Copy action.
- Cooked-rate definition lives in cookedRate(log, now); never report stated intent as Cooked-rate.
