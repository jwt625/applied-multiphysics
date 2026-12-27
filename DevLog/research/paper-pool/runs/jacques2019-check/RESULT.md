# Check of the Jacques 2019 heater times (2026-12-26, finished 12:51 PST)

**The transient heat solver is right.** A separately written solver gives the same times from the paper's own inputs. The paper's own simulation is slow in the same way. The measured curves overshoot and peak, which heat conduction under constant power cannot do, and the excess is nearly the same for both heaters. So most of the gap is in how the response was driven or detected, not in the heat model. The exact source is not identified.

## 1. Engine against exact solutions (`exact.csv`)
Run through the same path as the pilot (spec text, `prepareRun`, `runStudy`). Error in percent of the largest rise, first step included.

| Case | Largest error | Error in 1/e time |
|---|---|---|
| Slab, one side fixed, uniform heating, BDF2 (pilot's method) | 0.010 % | 0.001 % |
| Same, step 4 times longer / BDF1 / Crank-Nicolson | 0.12 / 0.09 / 0.001 % | 0.02 / 0.23 / 0.0002 % |
| Same, one half written in g/cm^3, J/(g K), W/(cm K) | 0.010 % | 0.001 % |
| Two layers, density x heat capacity 6 times apart, both orders | 0.021 / 0.009 % | 0.0005 / 0.002 % |
| Start at 320 K, no power, decay to 300 K | 0.27 % (first steps; 0.10 % after 10) | 0.13 % |
| 2D strip on oxide on a heat sink, against `fv.py` | 0.19 % (0.27 % on a coarser mesh) | 0.10 % |

Total power is correct (10 mW over 320 um gives 31.25 W/m). Units, per-region properties, initial state and time integration show no fault.

## 2. The devices, solved independently from the paper (`device.csv`, `extra.json`)
Own finite-volume code; TiN thickness and top oxide are withheld by the paper, so the pilot's 0.12 and 1 um are used for a like-for-like row.

| | TiN: own | engine | paper sim. | measured | Doped: own | engine | paper sim. | measured |
|---|---|---|---|---|---|---|---|---|
| 1/e, temperature (us) | 11.48 | 11.47 | 10.9 | - | 4.25 | 4.25 | 5.8 | - |
| 1/e, transmission, pi swing (us) | 10.20 | 10.19 | - | 3.7 / 7.2 | 3.41 | 3.42 | - | 2.2 / 2.0 |
| 3 dB bandwidth, small signal (kHz) | 14.6 | 14.7 | - | 33 | 23.5 | 23.5 | - | 85 |
| Core rise (K/mW) | 0.387 | 0.386 | - | - | 0.523 | 0.522 | - | - |

The engine's bandwidth is computed here from its stored step curve. Neither response is one exponential: the simulated bandwidths correspond to 10.9 and 6.8 us, against 1/e times of 11.5 and 4.25 us. The "common factor of 2.2 to 2.4" came from comparing a temperature time with a single-pole time. Like for like, the factors are 1.4 (fall) and 2.8 (rise) for TiN, 1.6 to 1.7 for doped in time, and 2.3 and 3.6 in bandwidth.

**Pilot YAML against the paper.** No wrong input that matters. Differences: top oxide and TiN thickness are assumed (withheld; Fig. 1(a) draws TiN about 0.17 um thick and at least 0.44 um of oxide above it); oxide index 1.444, not 1.55, and oxide dn/dT included, while the paper neglects it; mean core temperature, not the centre point; the contact metal and vias of Fig. 4 are absent; how the paper's 18 um window splits between oxide, silicon and air is not stated. **Record error:** its 10.2 us for the TiN model is the 2.0 um wide heater; Fig. 2(b) gives 10.9 us at 7.5 um.

## 3. The gap
**Shown**
- *The paper's model agrees with ours.* In Fig. 1(c) the simulated doped curve only starts to move 1.5 us after the axis zero. Shifted by a constant 1.5 to 1.6 us, it matches ours from 10 to 63 %. The 2.0 um TiN curve matches with a 1.5 to 1.7 us shift if the top oxide is 0.5 um. The printed 5.8 us therefore seems to include about 1.5 us of axis offset. The paper reports its model 3.6 us slower than measurement for both heaters.
- *The measurement contains something other than heat conduction.* Fig. 10(a) peaks by 1.5 dB (TiN) and 1.8 dB (doped) near 10 to 20 kHz; Fig. 10(b) overshoots by 16 to 20 % (5 % on the TiN fall). With constant power, conduction gives a step response that only rises and a frequency response that only falls. No change to window, oxide, heat capacity or metal can create a peak.
- *The excess is common.* Measured minus simulated response is +2.8 / +3.2 dB at 10 kHz, +4.3 / +4.6 at 20 kHz and +3.9 / +3.7 at 50 kHz (doped / TiN). It then stays near 4 dB for doped and falls to 2.3 dB at 100 kHz for TiN.
- *One filter covers most of it.* A shelf (zero 5.1, pole 8.2 kHz, +4.0 dB) fitted to the doped heater only reduces its error from 3.5 to 0.3 dB. Applied unchanged to TiN, it reduces the error from 2.9 to 1.0 dB and gives 30 kHz (measured 33) and 7.2 us if placed after the interferometer (measured fall 7.2). Doped: 1.8 us to the plateau, 2.5 us to the peak (measured 2.0 to 2.2). This is a diagnosis; the heat model was not changed.

**Remaining candidates, in order**
1. Drive or detection electronics: AC-coupled detector and oscilloscope, or pattern generator. The paper blames trace inductance, but 33 kHz with 540 ohm needs about 2.6 mH, which looks far too large for on-chip traces.
2. Size of the sine drive. If "Vpi/2 amplitude" means a swing from 0 to Vpi, saturation of the interferometer alone gives 21 to 25 kHz (TiN) and 44 to 60 kHz (doped). That is much of the bandwidth gap, but it gives no peak; 2 to 3 dB near 10 to 20 kHz stays unexplained in both. The filter above would then be weaker.
3. Thermal inputs, too small alone: top oxide 0.44 to 3 um gives 9.7 to 15.8 us (TiN) and 3.8 to 4.3 us (doped); 20 % less oxide heat capacity gives 9.3 and 3.4 us; a 400 x 200 um window makes both slower (12.4 and 4.7 us). No case run exceeds about 18 kHz (TiN) or 29 kHz (doped).
4. Second arm: 0.10 K at 200 um pitch for 10 mW in the pilot's die model, 2 to 3 % of the heated core. Too small.

**Not explained:** TiN rise of 3.7 us against fall of 7.2 us. The printed 1/e times also do not match Fig. 10(b) as read here: 4.2 to 5.2 us (TiN rise), 12.6 (TiN fall), 3.0 to 3.7 (doped), with about 2 us of timing uncertainty.

**Not checked:** heat loss along contact metal and vias (3D), film heat capacity from other sources, optical mode solve, temperature-dependent resistance, the authors' instrument settings (not in the paper).

**Use of this case:** steady switching power is a fair test. The measured times and bandwidths are not a clean test of the heat solver; comparing with the paper's simulated Fig. 1(c) curve, after removing the axis offset, is better.

Repeat, from the repo root: `exact.mjs` with node, then here `exact.py`, `digitize.py <paper pdf>`, `device.py`, `compare.py`, `common_filter.py`, `extra.py`, `drive.py` with `uv run --no-project --with numpy --with scipy python` (`--with pymupdf` for `digitize.py`). About 3 min.
