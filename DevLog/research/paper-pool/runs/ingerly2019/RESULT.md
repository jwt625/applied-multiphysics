# Copper through-silicon via, resistance and capacitance (Ingerly, IEDM 2019)

Run 2026-12-26 with the repo engine, axisymmetric. **6 of 7 separate targets pass; C at 13 um misses.** The C(13)/C(7) ratio also misses, but it reuses two of the seven points. The simulation adds nothing beyond the closed form: both agree to 1e-9 or better on the finest mesh, so every error below belongs to the inputs or the model, not the solver.

| Quantity | Diameter, um | Measured | Simulated | Error, % | Limit, % | Verdict |
|---|---|---|---|---|---|---|
| R, mohm | 7 | 58 | 49.64 | -14.4 | 18 | pass |
| R, mohm | 9 | 28 | 27.35 | -2.3 | 15 | pass |
| R, mohm | 11 | 19 | 17.29 | -9.0 | 15 | pass |
| R, mohm | 13 | 12 | 11.91 | -0.7 | 15 | pass |
| C, fF | 7 | 100 | 103.1 | +3.1 | 8 | pass |
| C, fF | 9 | 136 (text 135) | 135.0 | -0.7 | none | calibration, not counted |
| C, fF | 11 | 175 | 166.9 | -4.6 | 8 | pass |
| C, fF | 13 | 217 | 198.7 | -8.4 | 8 | **miss** |
| C(13)/C(7) | | 2.17 | 1.928 | -11.2 | 6 | **miss** |

**Convergence.** Three nested meshes (0.5, 0.25, 0.125 um). The last refinement changes R by under 1e-9 % and C by under 2e-6 %.

**Input sensitivity** (one change at a time; error in % at 7 / 9 / 11 / 13 um)

| Change | R error | C error | Verdicts that change |
|---|---|---|---|
| no barrier (copper instead) | -20.5 / -7.6 / -12.9 / -4.3 | unchanged | R at 7 um misses |
| liner 0.50 um | -15.1 / -2.9 / -9.4 / -1.1 | +5.6 / +1.6 / -2.4 / -6.3 | C at 13 um passes |
| liner 0.63 um (image reading) | -6.9 / +4.0 / -4.4 / +3.4 | -18.0 / -20.7 / -23.6 / -26.4 | all C miss |
| calibration point 131 fF | -13.5 / -1.6 / -8.4 / -0.3 | 0.0 / -3.7 / -7.4 / -11.1 | none |
| calibration point 139 fF | -15.2 / -3.0 / -9.5 / -1.2 | +6.2 / +2.2 / -1.9 / -5.8 | C at 13 um passes |
| 3 mohm end contacts (added by hand) | -9.2 / +8.4 / +6.8 / +24.3 | unchanged | R at 13 um misses |

The ratio misses in every case (-10.3 to -11.3 %). Barrier 0.08 or 0.14 um and copper at 293 K move R by under 3 points and change no verdict (`results.json`). R is proportional to via length; the record gives no range.

**Assumed.** Liner 0.511 um, calibrated by closed form to 135 fF at 9 um with permittivity 3.9 and 75 um length. Quoted diameter is the hole. Tantalum barrier 0.11 um. Plated copper as annealed bulk at 300 K (1.725e-8 ohm m). Grounded silicon surface, no contacts, no end fringing.

**What the misses mean.** One constant liner does not explain the capacitances: taken one by one they need 0.526 / 0.507 / 0.488 / 0.470 um (closed form, after the run). The capacitance test is weak: scaling C with diameter gives +5.0 / -5.7 / -10.1 % at 7 / 11 / 13 um and the same verdicts.

**Record problems**
1. Runnable, but not blind: `sanity_check` already holds these answers, and I read it before writing the setup.
2. Copper "over 8 um" in the 9 um via conflicts with the assumed layers, which leave 7.76 um. An 8 um copper and a 0.11 um barrier leave a 0.39 um liner, or about 180 fF at permittivity 3.9 (hand estimate).
3. The 7 um resistance verdict rests on a barrier thickness read from an image with no scale bar.
4. Missing and not listed: liner permittivity range (only "oxide" is known), measured hole diameter or taper (only design values), test temperature, barrier resistivity (small effect).
5. `summary` says one liner thickness explains both R and C; its own ratio target says otherwise.

**Engine problems.** None blocked the run. `amp-eval` only runs cases under `eval/cases`, so the diameter sweep and limits needed `run.ts`. `prepareRun` also notes missing properties the solve does not need (permittivity of copper).

**Changes after the first result.** Setup and limits unchanged (hashes in `logs/`). The first run stopped after the main table because `run.ts` removed the barrier material while the setup still named it; the no-barrier case now swaps the material. The main table was identical in both runs.

**Repeat:** `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/ingerly2019/run.ts` (31 s; overwrites `results.json` and `results.csv`).
