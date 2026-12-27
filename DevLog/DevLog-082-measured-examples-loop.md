# DevLog-082: measured examples in the library, and feedback into the engine

Wentao, 2026-12-26: (1) add the new benchmark and eval sims to the deployed dashboard; (2) reproductions must feed back into engine, FE and UI/UX, and examples and eval sets must be consistent with each other and easy for other agents and humans to understand and reproduce; (3) the coordinator tracks, subagents build.

## 1. One reproduced paper = four linked pieces
| Piece | Path | Rule |
|---|---|---|
| Model | `sims/<id>.yaml` | one parametric model per device, `# eval: [CASE]` line, header comment with citation and assumptions; opens and solves in the workbench |
| Case | `eval/cases/b/MEAS-NNN.yaml` | targets point to the model with `{sim, params, study}`; no repeated full copies unless the model really differs (reason stated) |
| Result | `eval/measured/MEAS-NNN.json` | written only by a script from a CLI run, never by hand |
| Gaps | `DevLog/research/paper-pool/ENGINE-FEEDBACK.md` | every workaround in a run is a row: gap, papers hit, evidence, action |

One command per case: `node packages/eval/src/cli.ts --case MEAS-NNN`. Paper-specific code only where the engine lacks a feature; it is named as a gap.
Blind-run setups, limits and verdicts stay as frozen. Conversion must give the same numbers as the blind run (relative 1e-3, else explained). Misses stay visible. No tuning, no tolerance change.

## 2. Result record `amp-measured/0`
`{schema, case, sims: [id], title, citation, doi, run: {date, command, harness}, targets: [{id, label, sim, params, unit, measured, measured_unc|null, simulated|null, error_rel|null, limit, gated, status: pass|fail|info|pending, note|null}], simple_formula: string|null, known_issue: string|null}`
`label`, `note`, `simple_formula`, `known_issue` are user-facing: plain words, no internal codes. "Limit" is fixed before the run.
Optional since 2026-12-26: `later_findings: [{date, text}]`, copied from `x-measured.later_findings` of the case file. It holds what was learned after the measured values were known; values and verdicts stay as they are. The key is missing when there is nothing to say, so older records do not change. User-facing text, same rules. The Measured view does not show it yet (hover text, `apps/web/src/lib/measured/`).

## 3. Lanes
| Lane | Owns | Output |
|---|---|---|
| A models and cases | `sims/` (new files), `eval/cases/b/MEAS-*`, `eval/measured/`, one script in `packages/eval/scripts/` | 8 existing cases moved to shared models; Xu, Didier, Moldover added; then Goppl, steel bars, Guo |
| B dashboard | `apps/web/` | Measured group in the library, measured vs simulated table, filter pass or miss |
| C feedback | `ENGINE-FEEDBACK.md`, `packages/physics`, `packages/post`, `packages/spec` | gap list ranked by papers hit; small fixes with tests; large items listed for chunk 4 |
| D release | nothing until A to C are done | fresh-context audit, rights and privacy check of the exact file list, full checks, commit, push, live check |

Definition of done for every later paper: all four pieces exist, and the dashboard shows it.
Release scope: only files the dashboard needs. Research notes, observation tables and inactive material drafts stay uncommitted until the rights list is settled.

## 4. Progress
- 2026-12-26 14:00 PST: plan written, lanes A to C started.
- 2026-12-26 14:00 PST: result records moved to `eval/measured/` (`eval/results/` is git-ignored and would not deploy).
- 2026-12-26 14:15 PST: Lane C finished: 30 gaps from 15 runs in ENGINE-FEEDBACK.md. Fixed or reported now: static permittivity in optical eigen solvers (warning, opt-in optical value), missed-mode check, eigen residual note, mode ranking with degenerate pairs, dropped mode-solver warnings, Q from tan_delta in axisymmetric cavities, stiffness tensor ignored by plain elasticity (now an error), ignored loads and ignored 3D box refinement (notes), azimuthal order limit 1000, linear residual returned. Agent's printed tests: physics 227/227, post 27/27, spec 65/65, agent 78/78, ten-case subset pass. Open: absorbing layer placement, edge-graded box mesh. Coordinator decisions: 0 Hz rigid modes leave the headline residual but stay listed separately; a model may name an alternative material value (additive). For Wentao: default optical permittivity. Lane E started: shared run helpers in packages/eval.
- 2026-12-26 14:15 PST: Lane B first pass: 9 models of 8 papers visible, Measured filter, table with row click; served locally and shown to Wentao. Coordinator review of screenshots: AlN default view empty, weak previews, clipped tags, colored edge in the tree; second pass started.
- 2026-12-26 14:27 PST: Lane A finished: 16 measured cases (MEAS-001 to 016) on shared models, rerun on the final engine: 100 graded pass, 10 miss, 4 pending (Goppl quality factors); counts include graded comparisons with authors' own calculations. Largest change 2.8e-6. Agent's printed tests: eval 111/111. Release audit of engine, models, cases and materials started; dashboard second pass still running.
- 2026-12-26 14:30 PST: Lane E finished: one command for reproductions (packages/eval/src/repro/, HOWTO-reproduce.md); reproduces Van Laer and two steel bars to 4e-12 relative; eval tests 119/119 (agent's print). Six blind batches start on it. Material defaults must not change while these runs are frozen.
- 2026-12-26 14:34 PST: Fix by the coordinator in repro/compare.ts: key rows with two coordinates can be named ('0,1.5'); an ambiguous row name now stops instead of taking the first row. Repro tests 8/8, type check clean. Found by batch C (Heldenfels 1952). No frozen run is affected.
- 2026-12-26 14:37 PST: Lane B second pass finished: 17 models of 16 cases, release candidate served locally from a separate tree without the unfinished new models. Agent's printed tests on that tree: 156/156, base path 27/27. Added to the release audit.
- 2026-12-26 14:43 PST: repro/compare.ts also reads nested key tables ('S182,60'); found by batch C (Mueller 2019).
- 2026-12-26 14:47 PST: Release audit: release after two fixes. Blockers: MEAS-003 had dropped two frozen misses (heater rise and fall time), and .gitignore names a private-set record. No result outside the measured cases changed (65 cases, 375 targets). Release list 153 files, without repro tooling and materials changes. Fixes handed to lanes A and C.
- 2026-12-26 14:52 PST: Engine audit fixes: optical permittivity refuses absorbing materials (k > 0.01 n), axisymmetric solver warns about outer edges without a condition; physics 229/229 (agent's print). Mode ranking patch for split degenerate pairs is tested in scratch, to be applied after the optical and acoustic runs; until then mode ranking stays out of the release if nothing listed needs it.
- 2026-12-26 14:54 PST: Measured cases corrected: 94 pass, 12 miss, 4 pending against measurements; only the two MEAS-003 rows had been dropped. Internal ids removed from two older titles. Final recheck of the release list started.
- 2026-12-26 15:01 PST: Second set converted: MEAS-017 Guo 17/17, 018 Curtis 2/2, 019 Kukkadapu 4/4, 020 Heldenfels 35/36, 021 Yang 2/2; verdicts as frozen; outside the first release. Dashboard entries and previews to follow after the release. Wei, Loi, Phinney, Xie, Krupka, Simons and Mueller are converted after the geometry recheck.
- 2026-12-26 15:04 PST: Final recheck: go (907/907 tests, agent's print). Release committed (154 files) and pushed: a2888de. Live check running.
- 2026-12-26 15:12 PST: Live check of a2888de: landing 17 measured models with the right counts, two models opened, a measured row clicked and solved without page or console errors; blog pages unaffected. CI still running at this time.
- 2026-12-26 PST (after 15:22): Browser test on GitHub failed for the first release: the smoke script read the new result tag (class `tag fail`) as the failed-to-open banner, so seven models with misses were not solved. Selector fixed; five of the seven pass, the other two solve but open on a line graph, which the script did not accept (to be fixed with the next release). All seven solve; two of them also checked on the live site (3 to 4 s, no errors).
- 2026-12-26 PST: Wentao asked for consolidated filters: dropdowns with checkbox lists for physics, dimension, example type and result, on the landing page and in the model picker. Example types come from each model's recorded reference; measured data counts only when a measured value is graded.
- 2026-12-26 15:32 PST: Filters and second set of measured models done, served locally. Four checkbox dropdowns (Physics, Dimension, Example type, Result) shared by landing page and model picker; 96 models: measured data 24, published benchmark 13, textbook 13, analytic 46, published simulation 16, another solver 11, no reference 7. Smoke now accepts a line plot; 23 of 23 measured models and the landing pass (agent's print). Independent release audit started. Materials left panel being rebuilt as a tree after the photonics atlas; style review and logo proposals started, proposals only.
- 2026-12-26 15:46 PST: Release audit passed (DevLog/audits/2026-12-26-dashboard-filters-audit.md); commit 0c67f41 pushed, 60 files taken from the audited clean tree. For the next release: units on limits in the Measured table, start frequency and preview of the piezoelectric disc, list of ungraded resonances in MEAS-017, cause text of MEAS-020, example types of cpw-sapphire and micro-coax-lgeom, later findings on MEAS-009 and MEAS-016.
- 2026-12-26 15:53 PST: Physics icons on cards, hover card, picker and workbench title built and served locally (96 cards, none wraps at 1440, 390 and 360 px, agent's print). Style review, five logo ideas and 101 icons proposed (DevLog/research/ui-style); waiting for Wentao's choice.
- 2026-12-26 16:16 PST: Decisions by Wentao: logo number 20 (system matrix), card layout 3 (icons over the preview corner), own material tables CC0, chunk 4 starts once the running simulations finish. Model tree, filter list and property heading icons are built as well (asked for earlier: icons at various points in the interface). Style changes 1 to 19 not decided.
