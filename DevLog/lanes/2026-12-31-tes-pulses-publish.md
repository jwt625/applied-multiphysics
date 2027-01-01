# Heat pulses on the sensor chip (Carlson et al. 2026): comparison and site

Branch `tes-pulses`. The first part of the same paper: `2026-12-30-tes-chip-publish.md`. Example type "Published simulation".

## Plan
1. Check the freeze, the key against the paper, then compare with the limit of the blind run.
2. Case, stored comparison, catalog entry, texts, pictures.
3. Browser at 1440 and 390 px, tests.

## Result
- One graded value, one miss: peak of the chip hit over peak of the absorber event 40.8, published 0.043 +- 0.012 (plot of the authors' simulation), limit 35 %. Report only: peak of the absorber event 31.4 against 130 pW. The decay of 8.2 ms is an input. Full text: `runs/blind-frozen/carlson2026-pulses/COMPARISON.md`.
- The paper states no length of the event. The size of the miss depends on our choice (137 at 1 us, 3.8 at 50 us), the miss does not: the slow part of the chip hit alone is 0.23 to 0.25 of the absorber event in all 12 stored pairs of runs. Seen after the comparison, not graded. Cause open.
- Fault of the inputs sheet: length of the event N/A, not in its list of missing inputs, no range or rule, though the graded value depends on it. Limits and verdict unchanged, no new run.

## What was done
- Case `HT-72` with `x-frozen`. The frozen RESULTS.json has another layout than the script of the site reads, so `compare.py` writes COMPARISON.json from it; `compared-models.ts --frozen HT-72` takes the values from there.
- `sims/tes-chip-pulses.yaml`: text and header comment only. Physics, mesh and parameters unchanged.
- Catalog, example type, reference, notes, pictures, README counts (282 models, 216 cases), changelog.

## Time of the model page
- Headless browser: 38 s (absorber event) and 45 s (chip hit); page process 745 MB at most for the absorber event, not sampled for the chip hit. Same values as in Node: 30.9 and 1319 pW, ratio 42.7.
- Steady chip: 12 to 14 s. Proposal: keep 38 to 45 s and say so in the text, as now. Fewer steps would be faster, but lose more of the event energy (about 1 % at a first step of 0.5 us and growth 1.1, 3 % at 1 us and 1.15).

## Open
- Proposal, not done: track the inputs sheet and the key under `DevLog/research/paper-pool/runs/blind/`, as for other finished papers. They stayed local only because the pulses were blind. Before that: read both once for wording of the paper, and decide whether the third chip (CSPEC04) is ever to be run blind, because the key holds its values.
- Proposal: a rule for inputs sheets. An input that is N/A and moves a graded value by more than its limit needs an assumption and a range in the list of missing inputs, or the value is report only.
- Cause of the miss. Dropped variations (pad and ribbon sizes, joint on the other pads, electron-phonon constant) were not run.

## Checks, 2026-12-31 16:40:31 -0800

- `pnpm check` 0; web tests 582, spec 76, eval 158, none failed; `plot-check` without fault; browser smoke of the model passes; `compared-models.ts --check` 0 rows to correct.
- The dry run of the case found a missing key (a tolerance, required also for a value that is only reported) that the eval tests do not find. Corrected with the reading error of the plot, as other cases do; the eval tests and four web test files that read it pass again.
- Looked at: signal of both events and Compared at 1440 px, signal of the absorber event and Compared at 390 px, chip in 3D, card.
