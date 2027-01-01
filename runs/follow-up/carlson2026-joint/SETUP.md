# Not blind: made after the comparison. Joint between sensor and ribbon, pulses on the sensor chip CSPEC06

Written 2026-12-31 18:51 -0800, before any solve of this follow-up. The published values and the miss are known (../../blind-frozen/carlson2026-pulses/COMPARISON.md). Key, paper and its text not opened.
Question: how do the results depend on the thermal joint between sensor and ribbon (printed 5.3 W/(m2 K)), and can it account for the difference?
This is a sensitivity study, not a fit. No joint value is searched for, none is proposed as an input. Limits, verdict, frozen files and the published model stay as they are.

## Joint values (fixed here, W/(m2 K))
- Joint at the sensor only: 0.053, 0.53, 1.7, 5.3, 17, 53, 530, 5300, ideal (gold through and through).
- The same value also at the square pad and the two attachment pads: 0.053, 0.53, 5.3, 53, 530, 5300. All ideal is the ideal case above.

## Held constant
All other inputs of the main run: sizes, material laws, bath 20 mK, full plate, 1 pJ per event, power t exp(-t / 5 us), places and volumes of the events, bath link, electron-phonon constant.

## Two families, kept apart
- (a) Feedback layer of the main run, 5.8369e-8 W/K. Only the source temperature is set anew, so that the mean of the sensor film is 92 mK within 1e-7 K.
- (b) Layer set anew for each joint so that the absorber event falls to 1/e in 8.2 ms (within 0.02 ms), source temperature as in (a). Searched between 1e-10 and 1e-4 W/K. If 8.2 ms lies outside the decay times at these two ends: "cannot be reached", no events.

## Quantities
Signal: fall of the heat from the feedback layer into the sensor since time 0, as in the main run.
1. Peak of the chip hit, peak of the absorber event (largest absolute change at any time step), their ratio.
2. Slow part: signal of the chip hit over signal of the absorber event, both 2 ms after the start of the event, straight line between time steps. One definition for all runs, the one of COMPARISON.json. 2 ms is 200 times the mean time of the event and about a quarter of the decay.
3. Decay of the absorber event from its peak to 1/e; "over 20" if not reached at 20 ms.
4. Share of the event energy that returns through the feedback layer in 20 ms, over the energy the time formula counts.
5. Rest: mean temperature of sensor film, square pad film, absorber, silicon; heat into the sensor.
6. For the explanation: extra heat through each layer (integral of k dT/dz over its volume over its thickness) and extra heat stored in silicon and gold over time.

## Published values beside them (from COMPARISON.md)
Ratio of the peaks 0.043 +- 0.012 (plot), about 0.1 (text). Absorber event 130 +- 3 pW, decay 8.2 +- 1.0 ms. Chip hit 4 to 6 pW (own reading there). Slow part: not given as such; the plot resolves 0.94 ms, so the plotted ratio is also the only published bound on it. Temperatures at rest: of these COMPARISON.md gives none.

## How it is judged
Over all joint values of both families:
- Yes: at one joint value both the ratio of the peaks and the slow part are 0.1 or less.
- Partly: not so, but at some joint value the slow part is 0.1 or less, or the ratio of the peaks is at least 10 times smaller than with the printed joint.
- No: otherwise.
A "yes" or "partly" would name a mechanism, not a better value of the joint; decay and peak of the absorber event at that value are then stated beside it.

## Numerics
Series on the coarse model sims/tes-chip-pulses.yaml (linear elements, 2750 nodes, 93 steps). First the unchanged file, to repeat its known offsets to the frozen run: ratio 42.7 (+4.6 %), absorber event 30.9 pW (-1.6 %), chip hit 1319 pW (+2.9 %), decay 8.06 ms (-1.7 %), sensor 91.83 mK.
Then on the fine setup (model.yaml of the frozen run, quadratic elements, 25917 nodes), family (a), joint at the sensor only or also on the pads as it comes: the joint with the smallest ratio of the peaks, and the joint with the smallest slow part; if both are the same run, also the largest slow part. The printed joint exists as the frozen run.
Energy check for every event: event energy = extra heat to the bath + missing heat from the layer + rise of the stored heat.

## Estimate
Lumped heat paths with conductances and temperatures of the model at rest, labelled as an estimate.
