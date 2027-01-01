# Heat pulses on the sensor chip CSPEC06 (doi 10.1109/tasc.2026.3766672), blind stage 2

Written 2026-12-31 16:26 -0800. No comparison with the paper: the key was not opened. Main results frozen in FROZEN.md before any variation was run. Blindness and the remarks that reached the runners: NOTE-blindness.md.

## Setup
Chip model of stage 1 with heat capacities, started from the steady state (sensor 92 mK, bath 20 mK). 1 pJ appears in the middle of the absorber, or in a cube of 0.1 mm in the silicon under the sensor, with the power t exp(-t / 5 us). One linear layer on the free face of the sensor stands for bias power and feedback. Its conductance, 5.8369e-8 W/K, was set once so that the absorber event falls to 1/e in 8.2 ms, a value read from a plot of the paper (+-1.0 ms). Details: SETUP.md.

## Results, joint of 5.3 W/(m2 K)
| Quantity | Value | Numerical error | Range over the variations |
|---|---|---|---|
| n 5 peak of the chip hit over peak of the absorber event (graded) | 40.8 | main run low by 3.3 % (finer steps: 42.2), about 4.4 % with the estimated rest | 3.8 to 137 |
| n 10 peak of the absorber event, pW (report only) | 31.4 | main run high by 2.2 %, about 2.9 % with the rest | 15.9 to 51.2 at 1 pJ; 15.7 to 46.9 for 0.5 to 1.5 pJ |
| n 6 decay of the absorber event to 1/e, ms | 8.20 | 0.1 % | input of the calibration, not a result |

Mesh and stand-in layers move n 5 by less than 0.05 %. Energy is balanced (FROZEN.md).

## Variations, one input at a time
| Input | n 5 | change | n 10, pW | decay, ms |
|---|---|---|---|---|
| main run | 40.83 | | 31.39 | 8.20 |
| time constant of the event 1 us | 137.2 | +236 % | 31.46 | 8.19 |
| time constant of the event 50 us | 3.77 | -91 % | 29.85 | 8.26 |
| energy 0.5 pJ | 37.26 | -9 % | 15.75 | 8.21 |
| energy 1.5 pJ | 42.39 | +4 % | 46.91 | 8.19 |
| absorber 30 um | 27.99 | -31 % | 45.82 | 5.58 |
| absorber 60 um | 53.68 | +31 % | 23.87 | 10.82 |
| calibrated to 7.2 ms (1.5258e-7 W/K) | 43.30 | +6 % | 51.16 | 7.20 |
| calibrated to 9.2 ms (2.2808e-8 W/K) | 38.92 | -5 % | 15.88 | 9.20 |

- The length of the event decides n 5. The chip hit peaks while its energy still arrives (6.7 us after the start), so its height follows the power of the event. The paper's inputs give no length ("momentary"); 5 us is our choice. A value of n 5 therefore tests the model only for a known event length, and agreement or disagreement at 5 us says little.
- With the absorber thickness the conductance was kept, as set in SETUP.md, so the decay no longer matches 8.2 ms in those two runs. The chip hit itself does not change (below 0.1 %).
- Checks of the variations: solver balance within 1.1e-11, event energy recovered within 1.2 %. They use the steps of the main run (first step 0.2 us for the 1 us event); finer steps were not run for them.
- All numbers: VARIATIONS.txt, VARIATIONS.json, results/vary.jsonl, results/range.jsonl.

## Not graded
Ideal joint: with a layer of 1e-10 W/K the absorber event already falls to 1/e in 7.00 ms, so 8.2 ms cannot be reached. The rule for this case was in SETUP.md before the first graded solve.

## Departures from SETUP.md
- Variations listed there but dropped by the coordinator before the freeze, not run: attachment pads 0.1 and 0.3 mm, long and square pads smaller and larger, ribbon sizes, joint also on the other pads, electron-phonon constant 1.4e9 and 3.8e9 W/(m3 K5). Their effect on n 5 is not known.
- Setup, model and scripts are unchanged since HASHES-before.txt. HASHES-frozen.txt holds the state at the freeze; results/layer.jsonl and results/trials.jsonl have since grown by the calibrations at 7.2 and 9.2 ms, their earlier lines are unchanged. The frozen state is in the commit "main results frozen before the variations".

## Visitor model
sims/tes-chip-pulses.yaml: same inputs, linear elements, 2750 nodes, 93 steps, 39 s (absorber) and 49 s (chip hit) in Node, about 0.6 GB. Against the frozen run: n 5 42.7 (+4.6 %), absorber peak 30.9 pW (-1.6 %), chip peak 1319 pW (+2.9 %), decay 8.06 ms (-1.7 %), sensor at rest 91.83 instead of 92.00 mK. Not solved in a browser.

## Not checked
Finer steps together with a finer mesh; several inputs changed together; other places or volumes of the two events; the heat capacity laws outside 20 to 100 mK, which the hit reaches for some microseconds (hottest point 187 mK, 270 mK for the 1 us event).
