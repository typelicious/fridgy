# Validation report: fridgy-v2 execution sequence (build format)

Input: `prd/sequences/execution-sequences.yaml` (emitted by `regen-sequence.py` 1.5.11 from `prd/prd.json` v2.1). Output: `execution-sequences.validated.yaml`.
Risk mode: unicorn. Validator: no installed validator script exists; checks were run by hand against the build-format contract of the validate skill.

## Verdict: PASS with 2 corrections (both applied in the validated file)

| Check | Result |
|---|---|
| `sequence_id`, `sequence_type`, `session_boundary: batch` | pass |
| `methodology: assay`, `autonomy_policy: unicorn`, `session_schedule: batch` as three separate fields; envelope v1 `source: declared` | pass |
| `execution_mode` empty for assay (legacy adapter declares no mode, cannot route to Ralph) | pass |
| 10 phases, each `session: separate`, `dispatches_total` equals the lane dispatches (21 total) | pass |
| `mutual_exclusion`: every entry has >= 2 tasks (ARCH-001 creates every stub, the owning task fills it); ARCH-001 is level 0, so no concurrency on those surfaces | pass |
| `gate_pass_requires` per level (tip refetched with full SHA, reviewer separate from ops, red proofs exit 1 against base) | pass |
| Parallel lanes: disjoint write surfaces within a phase (widest phase: 5 lanes) | pass |
| **Each parallel lane has its own worktree and branch** (two sessions sharing a git index collide) | **FAIL, fixed**: all 21 lanes shared `wt` and `feature/fridgy-v2-20261204`; now `wt-<lane>` and `unit/<lane>` |
| **At most 3 acceptance criteria per dispatch** (operator rule) | **FAIL, fixed**: lanes carry 4 to 8 criteria; each lane now has `criteria_units` (chunks of <= 3), 53 units in total |

## Notes
- `creates` is used for every file, including those ARCH-001 stubs, because the generator only resolves `modifies` against files that already exist at generation time. The owning lane edits the stub.
- Critical path: 28 sequential units (longest lane per phase: 2,3,3,3,3,2,3,3,3,3). Units of one lane run in its own worktree one after another; lanes of a phase run in parallel.
- Cannot be validated here: whether the `tests` commands run in this environment (checked only as paths).
