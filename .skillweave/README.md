# `.skillweave/` (tracked on purpose, as a showcase)

SkillWeave keeps its planning state in a `.skillweave/` folder at the root of a project. In a normal project this
folder is **git-ignored**: it is working state, not source. This repository is a public record of how Fridgy v2 was
planned and built, so the planning part is tracked here deliberately. The `.gitignore` ignores `.skillweave/*` and
re-includes only this README, `config.yaml` and `planning/`. Runtime state (state files, logs, caches) stays ignored.

## What is in here

```
.skillweave/
  config.yaml                              SkillWeave settings used for the run (mode: medium)
  planning/prds/
    fridgy-v2-rev1/                        PRD revision 1: 18 tasks, 73 points, council round 1 (invalid because of a gateway parameter problem, see the process report)
    fridgy-v2-rev2/                        PRD revision 2: 19 tasks, 79 points, after the MealCompanion council
    fridgy-v2-rev2-1/                      PRD 2.1 (the one that was executed): 21 tasks, 87 points,
                                           plus sequences/ (generated and validated execution sequence)
```

Each PRD folder holds the same set of files as SkillWeave writes them:

| File | Purpose |
|---|---|
| `prd.md` / `prd.json` | the PRD (readable and executable form; `complexity_points` in Fibonacci) |
| `agents.md` | rules handed to the agents that execute the PRD |
| `progress.txt` | iteration history of the planning |
| `council-report*.md`, `council*/stage1-3.json` | council reports and the raw stages (answers, peer review, chairman) |
| `design-report.md` | output of the design skill |
| `sequences/` | (2.1 only) `execution-sequences.yaml`, the `.validated.yaml` version and the validation report |

Revisions 1 and 2 are kept unchanged next to 2.1 so the changes can be diffed. Readable copies of the PRDs and the
council and design reports are also in [`../docs/planning/`](../docs/planning/).

## Edited for publication

Only local absolute paths were replaced by placeholders (`<fridgy-repo>`, `<workspace>`, `<home>`). Nothing else
was changed. Because of that, paths in `prd.json` and the sequences do not resolve on another machine.
