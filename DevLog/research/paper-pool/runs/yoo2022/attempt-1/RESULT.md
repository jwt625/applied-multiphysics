# Junction in a silicon rib modulator, capacitance against reverse bias and series resistance

S. Yoo et al., Opt. Express 30(23), 41980 (2022), doi 10.1364/oe.474256

**3 of 5 graded targets are within the limit.** The simple formula is within it for 2 of 5. Frozen 2026-12-27T03:01:54-08:00; key opened 2026-12-27T03:05:28-08:00.

The capacitance is within the limit at 1, 2 and 3 V and a miss at 0 V; all four values are too high, by 10 to 24 %. The series resistance is a clear miss: a little over half of the reference. The plate formula without field in the oxide passes at 0 and 1 V and fails at 2 and 3 V, so the field in the oxide matters; the resistance formula fails like the simulation, so the resistance tests the assumed inputs, not the solver. The references are values the authors derived, not direct measurements.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Capacitance at 0 V reverse bias | nF/m | 0.37 | derived | 0.45794 | +23.77 | 20 % | miss | 0.35439 | -4.22 |
| Capacitance at 1 V reverse bias | nF/m | 0.29 | derived | 0.33736 | +16.33 | 20 % | pass | 0.2417 | -16.66 |
| Capacitance at 2 V reverse bias | nF/m | 0.26 | derived | 0.28627 | +10.10 | 20 % | pass | 0.19509 | -24.97 |
| Capacitance at 3 V reverse bias | nF/m | 0.23 | derived | 0.2557 | +11.17 | 20 % | pass | 0.168 | -26.96 |
| Series resistance times length at 0 V | ohm*cm |  |  | 0.66489 |  |  | reported | 0.63183 |  |
| Series resistance times length at 1 V | ohm*cm |  |  | 0.65893 |  |  | reported | 0.62607 |  |
| Series resistance times length at 2 V | ohm*cm |  |  | 0.65433 |  |  | reported | 0.62174 |  |
| Series resistance times length at 3 V | ohm*cm |  |  | 0.65045 |  |  | reported | 0.61812 |  |
| Series resistance times length, mean of 0, 1, 2 and 3 V | ohm*cm | 1.2 | derived | 0.65715 | -45.24 | 25 % | miss | 0.62444 | -47.96 |
| Edge of the depleted zone on the n side at half height, 1 V, from the electrons | nm |  |  | 51.247 |  |  | reported |  |  |
| The same at 3 V | nm |  |  | 74.159 |  |  | reported |  |  |
| Capacitance at 0 V, doping step smoothed with 25 nm straggle per side | nF/m |  |  | 0.39615 |  |  | reported |  |  |
| Capacitance at 1 V, doping step smoothed with 25 nm straggle per side | nF/m |  |  | 0.31038 |  |  | reported |  |  |
| Capacitance at 2 V, doping step smoothed with 25 nm straggle per side | nF/m |  |  | 0.27034 |  |  | reported |  |  |
| Capacitance at 3 V, doping step smoothed with 25 nm straggle per side | nF/m |  |  | 0.24533 |  |  | reported |  |  |
| Capacitance at 0 V, doping step smoothed with 50 nm straggle per side | nF/m |  |  | 0.34581 |  |  | reported |  |  |
| Capacitance at 1 V, doping step smoothed with 50 nm straggle per side | nF/m |  |  | 0.27735 |  |  | reported |  |  |
| Capacitance at 2 V, doping step smoothed with 50 nm straggle per side | nF/m |  |  | 0.24592 |  |  | reported |  |  |
| Capacitance at 3 V, doping step smoothed with 50 nm straggle per side | nF/m |  |  | 0.22572 |  |  | reported |  |  |
| Capacitance at 1 V, oxide 6 um below and 5 um above the silicon | nF/m |  |  | 0.35474 |  |  | reported |  |  |

Simple formula: Capacitance of a plate with the width of the abrupt depleted zone and the height of the rib, no field in the oxide; resistance as the sum of length over conductivity and thickness, no spreading.


Uncertainty of the reference: Capacitance at 3 V reverse bias: N/A; about 10 % (our estimate); Series resistance times length, mean of 0, 1, 2 and 3 V: N/A.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| abrupt junction in a plain strip, 2 V reverse | nF/m | 0.08880994 | 0.08880271 | -0.0081 | 1 % |
| flat conductor with a contact on part of its top | ohm*cm | 0.2331786 | 0.2330749 | -0.0445 | 0.2 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| C0 | nF/m | 0.4629632, 0.4582854, 0.4579426 | -0.0748 % | 2 % | 3.8 | 0.4579155 |
| C1 | nF/m | 0.3370382, 0.3382646, 0.3373598 | -0.2675 % | 2 % |  |  |
| C2 | nF/m | 0.2864947, 0.2875962, 0.286269 | -0.4615 % | 2 % |  |  |
| C3 | nF/m | 0.2604754, 0.2554751, 0.2556985 | +0.0874 % | 2 % |  |  |
| R0 | ohm*cm | 0.6640942, 0.6646596, 0.6648924 | +0.0350 % | 2 % | 1.3 | 0.6650553 |
| R3 | ohm*cm | 0.6496907, 0.6502238, 0.6504466 | +0.0343 % | 2 % | 1.3 | 0.6506066 |
| xn1 | nm | 52.31305, 51.20694, 51.24688 | +0.0780 % | 2 % |  |  |

## What the result depends on
| Change | C0, % | C1, % | C2, % | C3, % | R0, % | R3, % |
|---|---|---|---|---|---|---|
| junction 50 nm towards the n side | +0.03 | -0.13 | -0.27 | +0.18 | +0.66 | +0.56 |
| junction 50 nm towards the p side | +0.23 | -2.2e-3 | -0.30 | -0.04 | -0.81 | -0.95 |
| doping 20 % lower | -8.13 | -8.15 | -8.05 | -7.34 | +14.55 | +14.21 |
| doping 20 % higher | +7.33 | +7.02 | +6.55 | +7.84 | -10.50 | -10.32 |
| thin part 0.5 um | -0.01 | +0.08 | -0.07 | +0.16 | -1.76 | -1.80 |
| thin part 9 um | -0.01 | -0.07 | -0.07 | +0.09 | +28.14 | +28.76 |

## Assumed
- No measured value of this paper is remembered by the runner.
- Doping abrupt at the printed values, phosphorus and boron, 1e20 cm^-3 in the contact regions; mobility and intrinsic density of materials/silicon.yaml, 300 K.
- Edge of the depleted zone in the resistance from the first integral of the abrupt junction, checked against the electrons at half height (xn1).
- The mean resistance is the mean of the values at 0, 1, 2 and 3 V.
- Bottom of the buried oxide and top of the upper oxide carry no field lines outwards; the silicon substrate is left out.
- When the junction moves, the outer ends of the N and P regions stay where they are.

## To note
- Blind: setup, limits and results were frozen before the key was in the working copy. The runner remembered no value of this paper. The second file of the paper (phase and loss) stayed closed.
- Misses: capacitance at 0 V (+24 %, limit 20 %) and mean series resistance (-45 %, limit 25 %). The mesh (below 0.5 %) and the two known cases do not explain them. No single input range that was run closes the gap in the resistance.
- Thoughts written after the comparison; nothing was solved again, cause open:
  - Oxide window: a larger window raises the capacitance (+5 % at 1 V). It moves the result away from the reference, so it does not explain the miss. The value is not settled against the window; at 1 V the larger window is 22 % above the reference, outside the limit, so the pass at 1 V depends on the window. It was not run at the other voltages.
  - Floating silicon substrate: by a plate estimate it would add about 0.11 fF/um, again in the wrong direction. If it is part of the real device, the reference must leave it out, or something else is off by more.
  - Doping profile: a smooth doping step lowers the capacitance. The frozen side runs with 25 nm straggle per side give 0.396, 0.310, 0.270 and 0.245 fF/um, 7, 7, 4 and 7 % above the references. They are report only and do not turn the miss into a pass; the paper gives no profile. Doping 20 % lower gives 8 % less capacitance and 14 % more resistance, both towards the references.
  - Contact regions: a thin part 9 um wide gives 28 % more resistance. Multiplied with 20 % lower doping and with a contact resistance of 1e-6 ohm cm^2 this is about 0.98 ohm cm (arithmetic, not solved), still 18 % below the reference. The place of the via and the real doping of the slab are open.
  - Boltzmann statistics fail at 1e20 cm^-3. The junction lies between regions of 5e17 and 6e17 cm^-3, and the resistance uses full ionization and measured mobility, so a small effect is expected; not tested.
  - How the authors derived both values, and whether their resistance holds parts outside the silicon section, was not looked up.

## Gaps
- Paper-specific code `hook.ts` (extract xn1, extract xn3): no extraction integrates carriers along a line; the hook reads the edge of the depleted zone at half height from the electrons (report only, checks the edge used for the resistance)
- The unit fF is unknown; nF/m was used (1 nF/m = 1 fF/um).
- No series resistance of a junction as an output; a second model with the conductivities typed in from the mobility law of the library was needed.
- No error function in expressions; a smooth doping step needs a long approximation.
- A quantity written as 0 um inside a longer expression is refused with "expected ')'"; 0[um] works.
- The note on the peak field is repeated for every solve with another number.
- Rows for ENGINE-FEEDBACK.md are left to the coordinator, because runners do not open that file.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: materials.silicon (materials/silicon): library values at T = 300 K (material temperature)
- Engine note: materials.oxide (materials/sio2-thermal-oxide): library values at T = 300 K (material temperature)
- Engine note: semiconductor: intrinsic density 1.004e+10 1/cm^3 at 300 K (materials/silicon, A. B. Sproul, M. A. Green, Improved value for the silicon intrinsic carrier concentration from 275 to 375 K, J. Appl. Phys. 70, 846-854 (1991), doi:10.1063/1.349645, p.852 Eq. (14); data in Table II, saturation-current column)
- Engine note: semiconductor: net doping up to 1.0e+20 1/cm^3. Boltzmann statistics and an unchanged band gap are assumed; at this density both fail. The Boltzmann form does not hold at all (estimate for a band with the mass of the free electron, 2.51e+19 states per cm^3). Built-in voltage and injection from such regions are affected
- Engine note: semiconductor: no recombination is stated, so carriers recombine at the contacts only
- Engine note: semiconductor: reverse bias with a peak field of 3.99e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 4.93e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 5.72e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 2.81e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 3.67e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 4.40e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 2.79e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 3.04e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 3.68e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: semiconductor: reverse bias with a peak field of 4.04e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 4.99e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 5.76e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 4.00e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 4.95e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 5.73e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 4.94e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: net doping up to 8.0e+19 1/cm^3. Boltzmann statistics and an unchanged band gap are assumed; at this density both fail. The Boltzmann form does not hold at all (estimate for a band with the mass of the free electron, 2.51e+19 states per cm^3). Built-in voltage and injection from such regions are affected
- Engine note: semiconductor: reverse bias with a peak field of 3.56e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 4.41e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 5.11e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: net doping up to 1.2e+20 1/cm^3. Boltzmann statistics and an unchanged band gap are assumed; at this density both fail. The Boltzmann form does not hold at all (estimate for a band with the mass of the free electron, 2.51e+19 states per cm^3). Built-in voltage and injection from such regions are affected
- Engine note: semiconductor: reverse bias with a peak field of 5.43e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 6.30e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material
- Engine note: semiconductor: reverse bias with a peak field of 5.74e+5 V/cm. Avalanche and tunnelling are not part of this physics, so no breakdown appears in the current; compare the field with the breakdown field of the material

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 17 | 55.1 | 635 | 2026-12-27T03:02:52-08:00 |
| converge | 18 | 29.2 | 635 | 2026-12-27T03:03:22-08:00 |
| vary | 42 | 47.3 | 329 | 2026-12-27T03:04:08-08:00 |

Engine @amp/physics 0.0.1, commit 7550537, source 3f57b9bc9396, Node v24.24.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/yoo2022/setup.yaml run` with the inputs in `attempt-1/inputs`.
