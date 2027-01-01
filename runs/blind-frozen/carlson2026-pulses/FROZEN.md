# Frozen results, stage 2 (pulses)

Frozen 2026-12-31 13:36:45 -0800, before any variation was run. Key, paper and its text not opened; no comparison made; remarks that reached the runners: NOTE-blindness.md. Setup: SETUP.md, model.yaml, unchanged since HASHES-before.txt. Numbers: RESULTS.json, SUMMARY.txt (summary.py), results/ (main, checks, layer, trials).
Joint of 5.3 W/(m2 K). Calibrated layer 5.8369e-8 W/K, source 120.43 mK, decay of the absorber event 8.199 ms (n 6, input, goal 8.2 ms).

| Target | Main run | Finer steps | Finer mesh | Stand-in layers 20 um |
|---|---|---|---|---|
| n 5 peak of the chip hit over peak of the absorber event (graded) | 40.83 | 42.17 | 40.82 | 40.84 |
| n 10 peak of the absorber event, pW at 1 pJ (report only) | 31.39 | 30.70 | 31.39 | 31.37 |

Peak of the chip hit: 1281.6 pW, 6.7 us after the start of the event, that is while energy still arrives. Peak of the absorber event: 55 us after the start.

## Numerical error
- n 5: the main run is low by 3.3 % against steps about half as long. If the error falls with the square of the step, 1.1 % more remains, so about 4.4 % in all (estimate). Mesh and stand-in layers: below 0.05 %.
- n 10: high by 2.2 %, by the same estimate 2.9 %. Cause: the steps of the main run count 3.05 % too much event energy, the finer ones 0.73 %. The value of the main run stays the frozen one.
- Decay time: +0.08 % finer steps, +0.01 % finer mesh, +0.10 % stand-in layers.

## Checks
- Balance of the solver: within 5e-12. Event energy against heat to the bath, missing heat from the layer and stored heat: -0.18 % (absorber), -1.1 % (chip); with finer steps -0.04 and -0.22 %.
- No event over 160 ms: the signal changes by at most 2.5e-12 pW.

## Not graded
Ideal joint: even with a layer of 1e-10 W/K the absorber event falls to 1/e in 7.00 ms, below the 8.2 ms of the calibration. By the rule in SETUP.md nothing is graded for it.
