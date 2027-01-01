# Not blind: made after the comparison. Result of the follow-up on the joint

No: no joint between sensor and ribbon, from 0.053 W/(m2 K) to ideal, accounts for the difference. The joint controls the spike of the chip hit (the ratio of the peaks falls 27 times from the printed to the ideal joint), but not the slow part after it, which stays a quarter of the absorber event. Even with the ideal joint the chip hit peaks at 1.5 times the absorber event; published 0.043 +- 0.012 (plot) or about 0.1 (text).
By the rule of SETUP.md this is "partly": the ratio of the peaks falls more than 10 times for 530, 5300 and ideal, and the slow part falls below 0.1 if 5.3 or less also sits on the other pads. No joint value does both.

Written 2026-12-31 20:03 -0800. Plan: SETUP.md, written before any solve. Sensitivity study, not a fit: no joint value is proposed. Limits, verdict, frozen files and the published model are unchanged.

## (a) Feedback layer of the main run (5.8369e-8 W/K), sensor at 92 mK, coarse model
| Joint, W/(m2 K) | Chip hit, pW | Absorber event, pW | Ratio of peaks | Slow part | Decay, ms | Returned, absorber / chip | Square pad, absorber, silicon, mK | Heat into the sensor, pW |
|---|---|---|---|---|---|---|---|---|
| 0.053 | 2232 | 1.41 | 1585 | 0.229 | over 20 | 0.02 / 0.04 | 42.7, 42.8, 38.2 | 319 |
| 0.53 | 2110 | 8.45 | 250 | 0.230 | 19.34 | 0.10 / 0.06 | 55.3, 55.7, 43.2 | 580 |
| 1.7 | 1847 | 18.3 | 101 | 0.233 | 11.86 | 0.18 / 0.07 | 64.5, 65.4, 48.1 | 987 |
| 5.3 (printed) | 1318 | 30.8 | 42.8 | 0.241 | 8.05 | 0.23 / 0.07 | 73.5, 75.1, 53.7 | 1674 |
| 17 | 670 | 40.2 | 16.7 | 0.249 | 6.28 | 0.24 / 0.07 | 81.0, 83.3, 58.5 | 2542 |
| 53 | 293 | 44.0 | 6.67 | 0.253 | 5.59 | 0.24 / 0.07 | 85.4, 88.1, 61.4 | 3213 |
| 530 | 96.3 | 45.6 | 2.11 | 0.254 | 5.24 | 0.23 / 0.06 | 88.1, 91.2, 63.3 | 3708 |
| 5300 | 76.3 | 45.9 | 1.66 | 0.255 | 5.19 | 0.23 / 0.06 | 88.5, 91.7, 63.6 | 3785 |
| ideal | 72.1 | 46.0 | 1.57 | 0.255 | 5.17 | 0.23 / 0.06 | 88.6, 91.8, 63.6 | 3802 |
| 0.053, also pads | 2234 | 0.83 | 2680 | 0.006 | over 20 | 0.02 / 0.04 | 39.7, 60.7, 37.8 | 304 |
| 0.53, also pads | 2109 | 6.30 | 335 | 0.026 | over 20 | 0.11 / 0.04 | 46.2, 72.1, 40.8 | 444 |
| 5.3, also pads | 1306 | 28.0 | 46.7 | 0.087 | 16.12 | 0.32 / 0.05 | 62.5, 82.7, 48.7 | 1045 |
| 53, also pads | 277 | 43.9 | 6.32 | 0.185 | 7.58 | 0.31 / 0.06 | 79.8, 89.1, 58.3 | 2500 |
| 530, also pads | 89.2 | 45.7 | 1.95 | 0.242 | 5.55 | 0.25 / 0.06 | 87.1, 91.3, 62.7 | 3537 |
| 5300, also pads | 75.3 | 45.9 | 1.64 | 0.253 | 5.23 | 0.23 / 0.06 | 88.4, 91.7, 63.5 | 3760 |
| Published | 4 to 6 (read from the plot) | 130 +- 3 | 0.043 +- 0.012; text about 0.1 | not given | 8.2 +- 1.0 | not given | not in COMPARISON.md | not in COMPARISON.md |

Slow part: chip hit over absorber event, both 2 ms after the start. Returned: share of the event energy that comes back through the feedback layer in 20 ms. Also pads: same joint at the square pad and the two attachment pads.

## (b) Layer set anew to a decay of 8.2 ms
| Joint | Layer, W/K | Chip hit, pW | Absorber event, pW | Ratio of peaks | Slow part | Returned, absorber / chip |
|---|---|---|---|---|---|---|
| 5.3 | 5.073e-8 | 1194 | 28.2 | 42.4 | 0.242 | 0.21 / 0.07 |
| 17 | 7.325e-10 | 10.1 | 0.61 | 16.5 | 0.258 | 0.005 / 0.001 |
| 53, also pads | 4.354e-8 | 211 | 33.4 | 6.32 | 0.186 | 0.25 / 0.05 |

Temperatures at rest as in (a). All others: cannot be reached. Decay times between a layer of 1e-10 and of 1e-4 W/K:
- too fast: 53 (7.34 to 1.35 ms), 530 (6.84 to 0.32), 5300 (6.77 to 0.18), ideal (6.75 to 0.15), 530 also pads (7.39 to 0.32), 5300 also pads (6.84 to 0.18);
- too slow: 1.7 (14.1 to 10.7), 0.53 (over 20 to 18.7), 5.3 also pads (over 20 to 9.7), 0.053 and both lower values also pads (over 20 throughout).
The layer changes both signals alike: ratio and slow part agree with (a) within 1 % and 4 %. With a joint of 17 the longest possible decay is 8.25 ms, so that line hangs on the numerical error of the decay (2 to 3 %).

## Confirmed on the fine setup, family (a)
| Joint | Chip hit, pW | Absorber event, pW | Ratio of peaks | Slow part | Decay, ms |
|---|---|---|---|---|---|
| 5.3 (frozen run) | 1282 | 31.4 | 40.8 | 0.23 to 0.25 in all its runs | 8.20 |
| ideal | 71.8 | 46.9 | 1.53 | 0.253 | 5.32 |
| 5.3, also pads | 1271 | 28.6 | 44.5 | 0.087 | 16.20 |
| 0.053, also pads | 2201 | 0.85 | 2583 | 0.006 | over 20 |

## Where the heat goes (from the coarse model, share of the event energy)
| | Printed joint | Ideal joint | 5.3 also on the pads |
|---|---|---|---|
| Chip hit, 0.2 ms: to the bath | 0.74 | 0.75 | 0.89 |
| into the gold of absorber and ribbons | 0.233 | 0.244 | 0.085 |
| entered through the square pad | 0.20 | 0.19 | 0.05 |
| entered through the sensor film | 0.043 | 0.050 | 0.046 |
| Absorber event, 0.2 ms: still in the gold | 0.974 | 0.962 | 0.988 |
| Absorber event, 20 ms: back through the layer / into the silicon through the pads and the sensor / still in the gold | 0.23 / 0.69 / 0.08 | 0.23 / 0.74 / 0.02 | 0.32 / 0.39 / 0.29 |

- Slow part. A chip hit empties the silicon within 0.2 ms: three quarters go to the bath through the long pads, a quarter enters the gold, mostly through the square pad. From then on the gold cools as after an absorber event. The slow part is therefore the ratio of the two heats in the gold: 0.240 at 2 ms, signal ratio 0.241. The joint at the sensor acts on both alike and drops out.
- Spike. It is heat that enters the sensor film straight from the silicon below. The film passes it on to the ribbon or takes less from the layer; the better the joint, the smaller the part seen in the layer.

ESTIMATE (estimate.py, lumped, temperatures at rest from the model):
- Heat flow at the peak of the event 1 pJ / (5 us e) = 74 nW, of which 0.044 enters the film (share from the model). Printed joint: layer 5.8e-8, joint 8.4e-8, film to silicon 1.6e-8 W/K, so 0.37 of it shows in the layer: 1.2 nW (model 1.32 nW).
- Ideal joint: the contact no longer limits, but heat must still run along the film (1.1e-6 W/K per square). With three squares in parallel, a guess made after the model result was known, the chip hit comes to 93 pW (model 72).
- Absorber event: 1 pJ warms the gold by 1.0 mK (printed) or 0.8 mK (ideal): 30.9 and 47.3 pW (model 30.8 and 46.0).
- Share of a chip hit that enters the gold, from pad areas and temperatures alone, silicon as one body: 0.31 printed, 0.33 ideal, 0.11 with 5.3 also on the pads (model 0.24, 0.26, 0.09). A quarter is thus mostly the square pad (1 mm2) against the long pads (4.8 mm2), plus their different temperatures.
- The estimate does not hold for the returned share: 0.16 against 0.23 for the printed joint.

## What it shows
- A far better joint than printed removes most of the spike, and the absorber event then falls faster than published: 5.2 ms with the layer of the main run, at most 7.3 ms with any layer for 53 and above at the sensor only. A poorer joint makes the ratio worse.
- The slow part alone is above the published ratio for every joint at the sensor only: 0.229 to 0.255, 5 to 6 times the plot and more than twice the text.
- Resistance at the square pad lowers the slow part. With 5.3 there the spike stays (ratio 45) and the decay becomes 16 ms, 9.7 ms at the least.

## What it does not show
- Not that any joint value is right or wrong. The verdict MISS stands.
- Not what happens if the sensor joint and the pad joints differ, for instance an ideal joint at the sensor with resistance at the square pad. Not run.
- The rest of the ratio with an ideal joint (1.5) is still a spike, 9 times its slow part, so it still depends on the assumed length of the event.

## Numerical error
- Unchanged visitor model first: 30.89 and 1319.4 pW, ratio 42.7, decay 8.061 ms, the offsets stated in the frozen RESULT.md.
- Coarse against fine for the confirmed joints: ratio +2 to +5 %, slow part within 1.5 %, decay -0.5 to -3 %, heat into the sensor up to +3.2 %.
- The fine setup itself was low by about 4 % in the ratio for the printed joint; finer steps were not run for other joints.
- Event energy recovered within 0.5 % (coarse) and 1.3 % (fine). Nothing here comes near the factor of 36 that remains between 1.53 and 0.043.

## Departures from the plan
- One more fine run than the rule asked for: 5.3 also on the pads, because it carries the statement on the slow part.
- The first start of series (a) stopped at joints outside the slider range of h_joint (1 to 50). run.ts widens the range in memory; the model file is untouched and finished solves were kept.

## Next candidate, not run
The heat path from the silicon into the gold at the square pad: joint there independent of the sensor joint, and the sizes of square pad and long pads. Reason: in this model it alone sets the slow part, which neither the sensor joint nor the event length nor the layer moves. The electron-phonon constant is less likely: it acts on square and long pads alike and largely cancels in the share (estimate). Unequal energies of the two published events would scale both parts; no run can decide that, only the authors can.

## Not run
Different joints at sensor and pads; other event lengths, energies or hit volumes with another joint; pad and ribbon sizes; electron-phonon constant; the chip with the opening; series (b) on the fine setup; a browser run.

## Files
SETUP.md, lib.ts (changed copy of the frozen one), run.ts, table.py (TABLE.json), estimate.py, results/*.jsonl ("at" is the start of a solve, UTC).
