# Jacques 2019 heaters: pilot result (2026-12-26)

Steady state works: both switching powers are within the limits, 11 % above measurement and within 1 % of the paper's own model. The doped-heater time constants miss. Limits (`limits.json`) and setups (`metal.yaml`, `doped.yaml`) were saved at 12:28 PST, before the first run, and not changed afterwards.

| Quantity | Measured | Simulated | Error | Limit | Verdict |
|---|---|---|---|---|---|
| Switching power (pi), TiN | 29.2 mW | 32.30 mW | +10.6 % | 15 % | pass |
| Switching power (pi), doped Si | 22.8 mW | 25.38 mW | +11.3 % | 15 % | pass |
| Same, TiN, against the paper's model | 32.2 mW (simulated) | 32.30 mW | +0.3 % | 10 % | pass |
| Same, doped Si, against the paper's model | 25.5 mW (simulated) | 25.38 mW | -0.5 % | 10 % | pass |
| 1/e time, doped Si, rise / fall | 2.2 / 2.0 us | 3.42 us (both) | +55 / +71 % | 50 % | miss / miss |
| 1/e time, TiN, rise / fall | 3.7 / 7.2 us | 10.19 us (both) | +175 / +41 % | none | report only |
| Power increase, arm pitch 200 to 50 um, TiN | 2.3 mW | 0.73 mW | factor 3.1 low | factor 2 | miss |
| Power increase, arm pitch 200 to 50 um, doped Si | 0.5 to 0.6 mW | 0.43 mW | factor 1.2 to 1.4 low | factor 2 | pass |

Powers and times use the paper's 40 x 18 um window. The pitch rows use a 725 um die, 4 mm wide, with the second arm heated through the die. That die model gives 31.01 mW (TiN, +6.2 %) and 24.62 mW (doped, +8.0 %) at 200 um pitch, also inside 15 %. Times are in interferometer transmission over a pi swing; in temperature they are 11.5 us (TiN) and 4.25 us (doped).

**Convergence.** Three nested meshes: TiN 32.305, 32.301, 32.300 mW; doped 25.385, 25.384, 25.384 mW. Times change under 0.1 % with a halved mesh or time step. Optical window: under 0.01 %. Thermal window: 80 x 36 um gives -1.5 % (TiN) and -1.1 % (doped); 160 x 72 um gives -2.8 % and -2.1 %. The 18 um depth is the paper's choice, not converged.

**Input sensitivity** (switching power, mW)

| Input (range) | TiN | Doped Si |
|---|---|---|
| Oxide above heater 0.5 / 3 um (record range) | 30.9 / 36.1 | 24.9 / 26.5 |
| TiN thickness 50 / 200 nm (record range) | 31.3 / 33.1 | - |
| Both together, low / high corner | 29.9 / 36.8 | - |
| Die 300 / 750 um, 200 um pitch | 31.05 / 31.01 | 24.64 / 24.62 |
| Oxide index 1.55 as printed | 33.3 | 25.9 |

With 3 um of oxide above the heater both devices would miss the 15 % limit (+24 % and +16 %), so both passes rest on the assumed 1 um. The doped time spans 3.06 to 3.51 us over the oxide range: still a miss on fall, and a miss on rise except at 3 um (+39 %).

**Assumed.** 120 nm TiN and 1 um of oxide above it (record); the same chip surface for the doped device; doped strips as thick as the slab, power split equally, undoped density, heat capacity and dn/dT; air at 300 K; oxide index and dn/dT from `materials/`; phase proportional to mean core temperature in the transient; infinitely long heaters; no metal routing.

**Record problems** (good enough for steady state; paper checked after the first results)
- Missing, but the paper gives them: doped strips on the 90 nm slab; density and heat capacity of the silicon films; 300 K ambient; silica dn/dT 1.0e-5 /K, neglected in the paper's model; 3 dB bandwidths 33 kHz (TiN) and 85 kHz (doped); heater resistances 0.54 and 1.02 kohm; simulated 23.9 mW for a 2.0 um wide TiN heater (here 24.9 mW).
- TiN thickness range may be wrong: 0.54 kohm with the listed conductivity gives 34 nm if the heater is one 320 um strip (31.0 mW). The wiring was not checked.
- Stated effects are off: top oxide moves the TiN power -4 to +12 %, not 5 to 10 %; the die is not negligible (die model at zero crosstalk: -6 % TiN, -5 % doped).

**Engine problems** (none blocked the run)
- No command runs a spec file outside the evaluation cases; `run.mjs` calls the packages directly.
- Thermo-optic coupling uses only the last heat step and one arm, so times and pitch rows are post-processed.

**Corrections.** The first script multiplied the engine's switching power by the heater length again and printed 0.0103 instead of 32.3 mW; the log is kept and the model was not touched. The die runs hit the mesh size limit and were rerun with a 40 um maximum element.

Repeat: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/jacques2019/run.mjs metal-first metal doped metal-die doped-die metal-step doped-step extra`. About 10 min.
