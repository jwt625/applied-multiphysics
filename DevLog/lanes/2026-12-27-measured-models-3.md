# Lane log: measured examples as shared models, round five (DevLog-082)

## Plan (written after the start, 2026-12-27 00:30 PST; work started 00:13)
- [x] Recount the graded results of the seven blind runs from their comparison files
- [x] Cases MEAS-063 to 069 by script from setup and comparison; records from CLI runs; comparison with the frozen runs
- [x] Gap rows, each checked against the code; geometry recheck added to runs/GEOMETRY-RECHECK.md and to the later findings
- [x] Catalog, previews and browser checks in the web build, including the memory of the default study of clustered-hole-resonator

## Log

| Case | Paper | Model | Pass / miss / reported | Largest relative difference from the frozen run |
|---|---|---|---|---|
| MEAS-063 | Sun 2022 | aln-plate-resonator-six-fingers | 3 / 2 / 4 | 0 |
| MEAS-064 | Burgess 1923 | railway-wheel-hot-rim | 4 / 6 / 3 | 9e-12 |
| MEAS-065 | Brooke 2020 | pancake-absorber-stack | 6 / 2 / 0 | 0 |
| MEAS-066 | Stang 1943 | perforated-column-plate | 8 / 1 / 18 | 1.9e-5 |
| MEAS-067 | Levy 1949 | pin-loaded-reinforced-hole | 8 / 4 / 2 | 0 |
| MEAS-068 | Hickmann 2002 | plastic-pipe-stack-microwaves | 0 / 2 / 4 | 2.5e-7 |
| MEAS-069 | Hersh 1979 | clustered-hole-resonator | 15 / 0 / 14 | 0 |

- Sum 44 of 61 graded values within the limits, equal to the frozen runs. Every target of the frozen comparisons with a reference value is in a case; targets without one are left out.
- Burgess: the second attempt (7 of 10) and the corrected drawing (7 of 10, other places) are not blind and stand only in the later findings. The numbers of the recheck reruns are not in this repository, so only their counts and directions are quoted.
- Sun: the mode is chosen in the original run by a rule that a case cannot express; the case names the mode by its number (margin 3 um: 30, 6 um: 31, 12 um: 39; second strongest 44 and 37).
- Taken from the frozen run through `paper_run`, all not graded: three places of the largest stress (Stang), middle and width of the stop band (Hickmann).
- `measured-record.ts`: when only ungraded values come from the paper run, the command in the record says "values not computed by the case".
- Models, results sections only: Stang two evaluations (load, largest compression on the hole edge) and a table; Hickmann four datasets and four averages behind the stack; Levy a first plot with the strain; Sun the default plot shows the main mode (385 MHz) instead of the first of six. Last line `# eval:` in all seven.
- Peak memory of the CLI runs: 0.55 to 1.95 GB; MEAS-069 2.4 GB in one process for 18 solves, 195 s.
- Row 51 of ENGINE-FEEDBACK.md corrected: inch, psi and ksi are accepted.

## Dashboard, 2026-12-27
- All seven cases solved again on the released state with the phone view repair (f5601f9): every value and verdict equal to the records.
- Catalog lines, facts, 21 preview images, README counts (147 models, 74 with measurements from 67 papers, 400 within, 109 miss, 4 pending).
- Stang: the first plot now shows strain times modulus. The stress itself was unreadable, because the thickness of the angles is folded into the modulus there (scale down to -4290 MPa). Graded evaluations unchanged.
- Browser memory of one Compute, all processes of the browser: clustered-hole-resonator 1186 MB with 16 holes, so the default stays; the other six 570 to 930 MB.
- MEAS-069 does not run in CI (only class a cases do). `measured-record.ts --all` solves all cases in one process; eval/README.md says to run this one by itself.

## After the audit, 2026-12-27
- RIGHTS.md: rows for the seven papers. MEAS-065: air friction and the width of the spacer rings said plainly, cause open; no value, limit or verdict changed.
- All plots of the seven models have a readable name, and the toolbar shows a plot's `label` instead of its id when there is one. Levy: `strain_map` drew the movement and is now `uy_map`.

## Pipe stack, later finding, 2026-12-27 11:18 PST
- Fig. 2 of the journal version read a second time, independently: the printed lengths are those of the field amplitude. MEAS-068: known issue rewritten, one later finding added, record made again with `measured-record.ts`. Values, limits and verdicts unchanged (0 of 2).
