---
name: publish-measured
description: Turn a finished blind run into what visitors see - geometry recheck of misses, engine gaps, evaluation case MEAS-NNN, generated result record, workbench model and dashboard entry. Use when a paper in runs/ has a RESULT.md and is not yet on the dashboard, when a miss needs a cause, or when a published case needs a later finding. Not for running the paper (run-blind) and not for commit and deploy (release-site).
---

# From a finished run to the dashboard

Goal: the same numbers and verdicts as the frozen run, shown with their misses, on a model that opens and solves in the browser. A paper counts as reproduced only when all four pieces exist (model, case, record, gap rows) and the dashboard shows it.

Contract, read first: `DevLog/DevLog-082-measured-examples-loop.md`, sections 1 and 2. Examples: `eval/cases/b/MEAS-020.yaml` with `eval/measured/MEAS-020.json` and `sims/heated-plate-thermal-stress.yaml`. Logs of earlier sets: `DevLog/lanes/2026-12-26-measured-models*.md`.

Order: A and B as soon as a batch reports; C when no open question is left on the paper; D after C.

## A. Recheck the geometry of misses
For each paper with a miss or a one-sided error, and for a few that passed, chosen at random. Agent who did not run the paper.
1. Read the paper first, with the figures as images; then compare record and model: dimensions, what covers what, conditions, measured quantity and its definition (10 to 90 % or 1/e, peak or mean, per part or per length, drive signal, detector), reference plane.
2. Start from the paper, not from the miss. Report differences that make the agreement worse in the same way.
3. Reruns happen in scratch and are marked **not blind**. Frozen setups, results, limits and verdicts stay.
4. If nothing is found and a simple estimate does well, solve the case once with a small independent code before blaming paper or engine.
5. Result: a section in `DevLog/research/paper-pool/runs/GEOMETRY-RECHECK.md`: fault with page, figure and size of effect, or "no geometry fault found". Clear reading errors are corrected in the record with a dated line.

A slower or shifted result can also be the instrument: a thermal response that overshoots contains more than heat conduction.

## B. Feed the engine
One row per workaround in `DevLog/research/paper-pool/ENGINE-FEEDBACK.md`: gap, runs and papers hit, evidence with file and line, risk (**silent**, extra work, blocked), size, action, test that proves it. Check each against the code. Silent wrong answers come first. No engine edit while blind runs are active: write it as a proposal or a patch in scratch. A wrong reference or label found on the way is reported, not changed in passing.

## C. Case, record, model
1. Next free number: `ls eval/cases/b | grep MEAS | tail -1`.
2. Model: the run's `sims/<id>.yaml`. Add one last line `# eval: [MEAS-NNN]`. No change of physics, mesh or parameters. A view or evaluation may be added if the graded values stay identical. The old hash is then broken: the frozen copy is in `attempt-<n>/inputs/`.
3. Case: copy targets, limits, uncertainty and reference values **by script** from setup, comparison and key, never by hand. Targets point to the model with `{sim, params, study}`. Block `x-measured`: `simple_formula`, `known_issue`, `unc`, optional `later_findings: [{date, text}]`.
4. Run and write the record (this solves the case):
   ```
   nice -n 10 node --max-old-space-size=1536 packages/eval/src/cli.ts --case MEAS-NNN --dry-run --no-log
   nice -n 10 node --max-old-space-size=1536 packages/eval/scripts/measured-record.ts --case MEAS-NNN
   ```
   A case that misses a graded value ends with exit code 2. That is right.
5. Compare each target with the frozen run: 1e-3 relative or an explanation, every verdict equal, number of graded values equal. Count the misses in `RESULT.md` and in the record.
6. `pnpm --filter @amp/eval test`, `pnpm --filter @amp/spec test`.

Text for visitors (`label`, `note`, `simple_formula`, `known_issue`, titles) is plain: no case numbers, batch letters, attempts, file names. It must say, where true:
- which values miss and by how much; "cause open" if it is open;
- that a simple formula passes too, so the case checks the inputs;
- **not strictly blind**: a value was remembered, or a hint was in the input file;
- what was assumed; which numbers are the authors' own calculation (not graded, not counted).

The published result is the blind one. A corrected model or a second attempt stands beside it, dated and marked not blind. A frozen miss is never left out or turned into context.

## D. Dashboard
In `apps/web`:
```
node scripts/measured-models.ts            # facts from the sims files; --check only compares
# add title, category and tags of each new model to src/lib/library/catalog-measured.ts, then:
pnpm measured                              # facts, a build with test hooks in build/, missing previews; one agent at a time
node --test test/measured.test.ts test/filters.test.ts test/readme.test.ts   # the last one names the README line to correct
nice -n 10 node --max-old-space-size=1536 scripts/e2e-smoke.ts --only <id>,<id> --skip-play --tag <name>
```
Look at each new model at 1440 and 390 px: default view shows the measured quantity, preview framed on the feature, limits carry a unit, Result column visible, a known issue readable without a click where a miss needs it. Serve locally on a free port and hand over the address before any deploy.

## Known failures
| What happened | Guard |
|---|---|
| two frozen misses were missing in a case, found by the release audit | step C5, count both sides |
| records written to `eval/results/`, which git ignores | records live in `eval/measured/` |
| an evaluation used a name the solver does not report: N/A in the table | open the model and read the table |
| default view was an empty frame (0.1 um wide, 237 um tall) | look at the default view |
| absolute limits without a unit beside errors in percent read as failures | unit on every limit |
| a case with two sets of constants was counted per set, the paper rule per point | count by the paper's frozen rule |

## Brief for an agent
> Use the skill publish-measured, part `<A, B, C or D>`, for `<papers>`. Cases from MEAS-`<n>`. You own `<files>`; other agents work in `<files>`. Rules: `.claude/skills/run-agents/brief-rules.md`. Report under 300 words: table of case, model, pass, miss, not graded, largest difference from the frozen run; disclosures added; what could not be expressed; changes needed in shared files; tests with counts.

## Done
Four pieces per paper, verdicts equal to the frozen run, tests pass, model looked at in the browser, one dated line in the DevLog of the pool.

Time (2026-12-26): 5 to 9 papers into cases in 15 to 60 min; one paper rechecked in a few minutes; previews and dashboard for 17 models one to two hours. Solves of one case: seconds to 3 min, up to 1.7 GB.

Checked while writing: dry run of a case, `measured-models.ts --check`, the flags. Not run: writing a record, `pnpm measured`, the smoke test.
