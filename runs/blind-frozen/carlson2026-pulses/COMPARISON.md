# Heat pulses on the sensor chip (Carlson et al. 2026): comparison with the published simulation

Written after the freeze, 2026-12-31, by a reader who did not build or run the model. Limits are those of the inputs sheet. The published values are the authors' own simulation, not a measurement. Numbers: COMPARISON.json (compare.py, solves nothing).

## Result
| Quantity | Published | Ours (main run) | Error | Limit | Verdict |
|---|---|---|---|---|---|
| peak of the chip hit over peak of the absorber event | 0.043 +- 0.012 | 40.8 | 950 times too large | 35 % | MISS |
| peak of the absorber event, pW | 130 +- 3 | 31.4 (1 pJ, our assumption) | -76 % | none, report only | not graded |
| decay of the absorber event to 1/e, ms | 8.2 +- 1.0 | 8.20 | - | - | input of the calibration, not a result |
| ideal joint | - | N/A, decay cannot be reached (7.00 ms at most) | - | - | nothing graded, by the rule set before |

One graded value, one miss. In the paper a hit in the silicon gives a far smaller signal than an event in the absorber; in our run it gives a far larger one.

## 1. Freeze
- All 8 files of HASHES-before.txt match. Of the 17 files of HASHES-frozen.txt 15 match; results/layer.jsonl and results/trials.jsonl have grown.
- Those two: their first 2 and 12 lines are byte for byte the frozen files (compared with the commit "main results frozen before the variations", whose files have the frozen hashes). The 2 and 12 added lines are the calibrations to 7.2 and 9.2 ms.
- That the key was not opened rests on the statements of the runners.

## 2. Published values checked against the paper (accepted author's version)
| Value | Place | Own reading | Key |
|---|---|---|---|
| ratio | Fig. 4b, p. 3, 1.21 pW per pixel | chip hit 4 to 6 pW, absorber event 130 pW: 0.03 to 0.05 | 0.043 +- 0.012, agrees |
| peak of the absorber event | Fig. 4b | 130 pW | 130 +- 3, agrees |
| decay to 1/e | Fig. 4b, 0.94 ms per pixel | 8.3 ms | 8.2 +- 1.0, agrees |
- The text (p. 2) puts the chip hit at about a tenth of an absorber event, the plot at a twentieth to a thirtieth. Which counts was fixed before any run: the plot. Against 0.1 our value would be 410 times too large.
- The paper also says (pp. 3, 4) that a spike on this chip, with the energy put directly under the sensor, stays below 10 % of the slow part of the pulse.
- An arrow in the figure covers part of the chip-hit curve after its peak.

## 3. Length of the event
The paper gives none. It speaks of a momentary heat source that may be spread over a few time steps (p. 2), and gives neither the steps nor a shape. So our 5 us is a choice, and the size of the miss depends on it: 137 at 1 us, 40.8 at 5 us, 3.8 at 50 us.

The verdict does not depend on it, as far as our runs show:
- At 50 us the ratio is still 88 times the published one.
- After the spike our chip hit has a slow part that follows the absorber event. It is 0.23 to 0.25 of the absorber event in all 12 stored pairs of runs, whatever the event length, energy, absorber thickness, calibration, steps or mesh. That alone is 5 to 6 times the published ratio, and 2.4 times the tenth of the text. A longer event removes the spike, not this part.
- The spike is 190 times the slow part (17 times at 50 us); the paper allows a tenth. In our model the spike carries 12 to 17 fJ of the 1 pJ. To stay below a tenth of the slow part the time constant would have to be about 6 to 8 ms (estimate, no run). That is as long as the decay, while the published absorber event rises within about 2 ms.
- The slow part and the spike were looked at after the published values were known. They explain; they are not graded.

Had the value agreed at 5 us, it would have shown little, because a neighbouring choice would have missed.

## 4. What the comparison shows
- Our model, with the inputs as printed and the sizes as read, does not reproduce the published weak response to chip hits. It does not support the paper's conclusion for this chip, and it does not refute it: the steady state of the same model already disagrees with the paper (joint and temperatures, ../carlson2026/).
- The decay agrees because it was set. It is no evidence for the model.
- The peak of the absorber event tests mostly the assumed energy. Still, in our run only 0.24 of the 1 pJ comes back through the feedback layer within 20 ms; the rest leaves by other paths.

Cause: open. Candidates, none tested:
- The joint between sensor and ribbon. The printed value is in doubt since the steady state; it holds back the heat from the absorber and not the heat from the silicon. The ideal joint could not be run under the rule of this stage.
- The coupling of the sensor film to the silicon right above the hit, and the size of the heated volume (0.1 mm cube here, a point in the paper).
- Time steps of the published run. Steps longer than some tens of microseconds would flatten or skip a short spike. They would not explain the slow part.
- Unequal energies of the two published events. The paper does not say that they are equal.
- Dropped variations, see below.

2026-12-31, later: the joint was tested, see runs/follow-up/carlson2026-joint/RESULT.md.

## 5. Faults of sheet and key
- Sheet: the length of the event is marked N/A under the heat input but is missing from the list of missing inputs, with no assumption, range or rule. The graded ratio depends on it by a factor of 36 over 1 to 50 us. The gap itself is the paper's; that a value with such a dependence was graded without a rule is a fault of the sheet. No run was or will be tuned to it.
- Sheet: "largest change" does not separate a spike from the slow part, and a plot with 0.94 ms per pixel cannot show whether a short spike was there.
- Sheet: the limit of 35 % is hardly wider than the reading error of the published value (28 %).
- Key: no wrong value found. Plot and text of the paper differ by a factor of two; the key says so.
Limits, setup and verdict stay as they are.

## 6. Blindness
- First runner: a background note reached it before its first graded solve, with a temperature difference that may describe the steady comparison. Second runner: a remark of the same kind. Third runner: a message and an index of notes without a result. Nothing on pulses in any of them; the setup was written before and matches its hashes (NOTE-blindness.md).
- Released on purpose: the decay of 8.2 ms. The limit of 35 % hints at a small signal.

## 7. Numerical error
The main run is low by about 4 % in the ratio and high by about 3 % in the peak of the absorber event (FROZEN.md). No role in the verdict.

## 8. Not done
- Dropped before the freeze and not run: attachment pads 0.1 and 0.3 mm, long and square pads smaller and larger, ribbon sizes, joint also on the other pads, electron-phonon constant 1.4e9 and 3.8e9 W/(m3 K5). Their effect on the ratio is not known.
- No solve was repeated for this comparison. The final edited version of the paper was not read.
