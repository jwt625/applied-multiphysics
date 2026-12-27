# M8: two heating papers for the validation pool

Read 2026-12-26 under `BRIEF-pilot.md`. Two records, two observation tables with 3 rows. No engine run was made; checks are formulas of ours.

## Result

| Paper | On topic | Grade | Readiness | Formula passes | Main missing input | Minutes |
|---|---|---|---|---|---|---|
| yalon2017-mos2-channel-heating | yes | C | now | yes: the disc formula is within 5 % of a full solution, by the authors | device size behind each point; an independent conductivity of the p+ silicon | N/A, not timed |
| chalise2023-hbm-3omega | yes | C | now, with the harmonic step outside the engine | no: 330 to 350 uV estimated against 233 measured (wide heater, 0.1 Hz) | drive current of the plotted runs; every property is fitted to the same curves | N/A, not timed |

Both have report-only targets. What would raise them to B is in the `value` field of each record.

## Errors found in the papers
- chalise2023: layers add up to 770 um, the caliper gives 700; the text says about 75 um for dies that the caption gives as 80; heat capacity is printed in W/m-K.
- yalon2017: none found.

## Tables
- `observations/hbm2-stack.csv` (2 rows, fitted values) and `observations/interfaces/mos2--sio2-thermal-oxide.csv` (1 row, derived). Format check `check-observations.ts`: 0 errors, 2 warnings (no curated entry for `hbm2-stack` and `mos2`).

## Not checked
- No engine run; readiness is from reading the code.
- yalon2017: finite-element results in Figs. S10 to S12 were made with COMSOL and are not used. Printed pages 11 to 13 were not read.
- chalise2023: 5 of 13 and 4 of 20 plotted points were read, by eye.
- Cited sources were not opened. The CC BY licence of chalise2023 is from the download list, not printed on the copy.
