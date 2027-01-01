# Sensor chip pulses: follow-up on the thermal joint (not blind)

Branch `tes-pulses`. Made after the comparison in `runs/blind-frozen/carlson2026-pulses/COMPARISON.md`. Everything in `runs/follow-up/carlson2026-joint/`.

## Plan, 2026-12-31 18:51 -0800 (SETUP.md there, written before any solve)
- [x] Plan with joint values, families, quantities, rule of judgement
- [x] Visitor model repeated: known offsets to the frozen run
- [x] Series (a): layer of the main run
- [x] Series (b): layer set anew to 8.2 ms
- [x] Runs on the fine setup
- [x] Estimate of the heat paths, RESULT.md

## Log
- 18:53 visitor model repeated: 30.89 and 1319.4 pW, decay 8.061 ms, the offsets stated in the frozen RESULT.md.
- 18:53 series (a) started, two lines.
- 18:54 series (a) stopped at 0.053 and 0.53: outside the slider range 1 to 50 of h_joint. Range widened in memory by the script, model file untouched; finished solves kept.
- 19:05 series (a) finished, 15 joints, energy closes within 0.5 %. Ratio of the peaks falls from 42.7 to 1.6 (ideal joint); slow part stays 0.23 to 0.26 with the joint at the sensor only, 0.087 with 5.3 also on the pads.
- 19:06 started: series (b) on one line, fine setup on the other: ideal joint and 0.053 also on the pads (rule of SETUP.md), then 5.3 also on the pads. The last is an addition to the plan: the printed value everywhere is the case that carries the statement on the slow part.
- 19:39 series (b) finished: 8.2 ms can be reached for 5.3 and 17 at the sensor only and for 53 also on the pads; elsewhere not. Where reached, ratio and slow part equal those of (a) within 1 and 4 %.
- 20:02 fine runs finished: ideal joint ratio 1.53, slow part 0.253; 5.3 also on the pads 44.5 and 0.087; 0.053 also on the pads 2583 and 0.006.
- 20:03 RESULT.md written.

## Result
The joint does not account for the difference. It sets the height of the spike (ratio of the peaks 42.8 to 1.6, published 0.043), not the slow part (0.23 to 0.26 of the absorber event), which is the share of a chip hit that enters the gold through the square pad. Next candidate, not run: that path. Nothing on the site or in the frozen folder was changed.
