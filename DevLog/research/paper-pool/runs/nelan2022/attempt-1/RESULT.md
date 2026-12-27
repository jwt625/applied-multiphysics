# Nitride-loaded lithium niobate modulator, line index, impedance and half-wave voltage

S. P. Nelan et al., IEEE Access 10, 100300 (2022), doi 10.1109/access.2022.3207764

**3 of 5 graded targets are within the limit.** The simple formula is within it for 0 of 5. Frozen 2026-12-26T15:34:29-08:00; key opened 2026-12-26T15:45:10-08:00.

The static line model gives the measured index of the line at 10, 20 and 40 GHz within 3 %, but the impedance is 7.8 % low (limit 6 %) and the half-wave voltage is 33 % low (limit 10 %). The three index targets are one computed number, so they are one test and not three. The simple formulas miss everything.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Index of the line, 10 GHz (static model) | 1 | 1.9 | measured | 1.85 | -2.63 | 3 % | pass | 1.5653 | -17.62 |
| Index of the line, 20 GHz (static model) | 1 | 1.87 | measured | 1.85 | -1.07 | 3 % | pass | 1.5653 | -16.30 |
| Index of the line, 40 GHz (static model) | 1 | 1.855 | measured | 1.85 | -0.27 | 3 % | pass | 1.5653 | -15.62 |
| Impedance of the line | ohm | 46 | measured | 42.394 | -7.84 | 6 % | miss | 56.552 | +22.94 |
| Half-wave voltage times length | V*cm |  |  | 2.1952 |  |  | reported |  |  |
| Half-wave voltage, 11 mm | V | 2.98 | measured | 1.9956 | -33.03 | 10 % | miss | 1.4076 | -52.77 |
| Mode index | 1 |  |  | 1.8163 |  |  | reported |  |  |
| Group index of the mode | 1 |  |  | 2.1702 |  |  | reported |  |  |
| Index of the line, cover permittivity 3 | 1 |  |  | 2.1334 |  |  | reported |  |  |
| Index of the line, cover permittivity 4 | 1 |  |  | 2.2608 |  |  | reported |  |  |

Simple formula: Line: flat coplanar electrodes on an oxide half space (conformal map). Half-wave voltage: field 2 V / (pi g) in the middle between two flat electrodes, all of the light in the film.


Uncertainty of the reference: Index of the line, 40 GHz (static model): reading +-0.01; Impedance of the line: ripple +-2; Half-wave voltage, 11 mm: no error bar.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| mode index of a plate between metal walls, unclamped constants | 1 | 1.992119 | 1.992118 | -3.3e-6 | 0.001 % |
| index change per volt in a uniform field, with sign, unclamped constants | 1/V | -0.00008436332 | -0.0000843633 | -3.0e-5 | 0.05 % |
| half-wave voltage times length of two plates with opposite fields, unclamped constants | V*cm | 0.4593228 | 0.459323 | +3.0e-5 | 0.05 % |
| line index of two plates | 1 | 5.282045 | 5.282045 | -2.0e-12 | 0.0001 % |
| impedance of two plates | ohm | 71.32281 | 71.32281 | -3.0e-10 | 0.0001 % |
| impedance of a flat coplanar line on a half space (conformal map) | ohm | 39.3285 | 39.28303 | -0.1156 | 1 % |

## Mesh
| Target | Unit | Values at element size 2, 1.4, 1 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| index_10GHz | 1 | 1.850162, 1.850027, 1.849953 | -4.0e-3 % | 0.5 % | 1.5 | 1.849843 |
| Z0 | ohm | 42.37227, 42.38747, 42.39394 | +0.0153 % | 0.5 % | 2.3 | 42.3995 |
| VpiL | V*cm | 2.192465, 2.194234, 2.195158 | +0.0421 % | 0.5 % | 1.7 | 2.196359 |

## What the result depends on
| Change | index_10GHz, % | Z0, % | VpiL, % |
|---|---|---|---|
| eps_ox = 4.7 | +1.29 | -1.28 | -4.20 |
| eps_ox = 5.5 | +2.38 | -2.33 | -7.41 |
| eps_strip = 3.9 | -0.09 | +0.09 | -1.08 |
| eps_strip = 7.5 | +0.01 | -0.01 | +0.18 |
| gaps etched 300 nm into the oxide | -1.44 | +1.46 | +0.29 |
| clamped constants | +0.00 | +0.00 | +4.49 |
| Pockels constants measured at 3390 nm with the clamped permittivity | +0.00 | +0.00 | +15.01 |
| g = 3.8 | -0.22 | -1.51 | -3.59 |
| g = 4.2 | +0.21 | +1.45 | +3.67 |
| t_film = 290 | -0.19 | +0.19 | +1.51 |
| t_film = 310 | +0.18 | -0.18 | -1.36 |
| off = -0.3 | +3.6e-3 | -3.6e-3 | -0.92 |
| off = 0.3 | -1.1e-3 | +1.0e-3 | +1.01 |
| eps_cover = 3 | +15.32 | -13.28 | -4.15 |
| eps_cover = 4 | +22.21 | -18.17 | -5.39 |
| optical window larger | -4.8e-5 | +5.8e-5 | -2.5e-4 |
| metal as conductor in the optical mode | +0.00 | +0.00 | -0.02 |
| static domain half as wide | -1.4e-4 | +4.8e-3 | -4.8e-4 |

## Mode choice
Rule: `{"kind":"value","order":"highest"}`. 3 of 3 choices are clear.

## Assumed
- Main run as fixed in the blind file: flat oxide, nitride permittivity 7.0, oxide 3.9, strips centred, air above.
- Constants of lithium niobate from materials/linbo3-congruent.yaml: clamped (44.3/27.9) for the line, unclamped (85.2/28.7, r13 10.0, r22 6.81, r33 32.2, r51 32) for the half-wave voltage.
- Oxide index of the library (silica) for the deposited oxide; the metal is replaced by air in the optical problem.
- Ideal conductors: no loss and no inner inductance, so one line index for all frequencies.
- Group index without dispersion of the nitride.
- Remembered before the first solve: that the device has a high extinction ratio. No line index, impedance or half-wave voltage is remembered.

## To note
- Nothing was flagged.
- Half-wave voltage: 2.00 V against 2.98 V measured. No variation comes near: the largest single one, Pockels constants measured at 3390 nm, gives +15 %, still 23 % low; gap, film, strip position, nitride permittivity and window change it by less than 4 %, and a higher oxide permittivity lowers it further. The plate case with a known answer is within 3e-5 %. Cause open; the measurement has no error bar and the state of the cover is not given.
- Impedance: 42.4 ohm against 46 ohm, read with a ripple of +-2 ohm. A recess of 300 nm in the gaps gives +1.5 % and a 0.2 um wider gap +1.5 %, which together would bring the error to about -5 % (sum of two single changes, not solved together), but neither is known. Cause open. Capacitance per length is index / (speed of light x impedance): 145.6 pF/m computed against 134.5 to 137.8 pF/m from the measured pairs, so the computed one is 6 to 8 % higher.
- The measured index falls with frequency; the model has one value (no loss, no inner inductance), so it cannot show this.
- The drawn section was compared with the blind file before the freeze.
- Not attempted: conductor loss, cover fluid as a graded case, the waveguide crossing of the folded line, two inputs changed together.

## Gaps
- No paper-specific code.
- A named alternative of a library material cannot be chosen, so the unclamped constants are written out in the setup (ENGINE-FEEDBACK.md row 16). A mask shift needs two solves (row 26).
- Internal inductance of thick electrodes is not in the static line result (`packages/physics/src/electrostatics/index.ts:110`), so the fall of the index with frequency cannot be computed.
- The direct-check note of the electro-optic coupling contains a voltage that differs per solve, so it is listed once per solve below (`packages/physics/src/modes/coupled.ts:419`).
- Engine note: materials.Si (materials/silicon): library values at T = 300 K (material temperature)
- Engine note: materials.LN.dn_dlambda.perp: -33912.406551745415 1/m from materials/linbo3-congruent n (perp) at lambda = 0.00000155 m, central difference h = 1.55e-10 m (smooth); source: D. E. Zelmon, D. L. Small, D. Jundt, Infrared corrected Sellmeier coefficients for congruently grown lithium niobate and 5 mol.% magnesium oxide-doped lithium n
- Engine note: materials.LN.dn_dlambda.par: -28877.27989204565 1/m from materials/linbo3-congruent n (par) at lambda = 0.00000155 m, central difference h = 1.55e-10 m (smooth); source: D. E. Zelmon, D. L. Small, D. Jundt, Infrared corrected Sellmeier coefficients for congruently grown lithium niobate and 5 mol.% magnesium oxide-doped lithium n
- Engine note: materials.SiO2.dn_dlambda: -11981.910774672144 1/m from materials/sio2-thermal-oxide n at lambda = 0.00000155 m, central difference h = 1.55e-10 m (smooth); source: I. H. Malitson, Interspecimen comparison of the refractive index of fused silica, J. Opt. Soc. Am. 55, 1205-1208 (1965), doi:10.1364/JOSA.55.001205
- Engine note: materials.Buffer.dn_dlambda: -11981.910774672144 1/m from materials/sio2-thermal-oxide n at lambda = 0.00000155 m, central difference h = 1.55e-10 m (smooth); source: I. H. Malitson, Interspecimen comparison of the refractive index of fused silica, J. Opt. Soc. Am. 55, 1205-1208 (1965), doi:10.1364/JOSA.55.001205
- Engine note: materials.Si (materials/silicon).n: the library value does not depend on temperature and is stated for T = 293 K; used as-is at the material temperature 300 K
- Engine note: em-modes dispersion: n_g with eps_g = n (n - lambda dn/dlambda) at lambda = 0.00000155 m for LN (n.perp 2.2111110086535737, n.par 2.1375596497855565, dn/dlambda perp -33912.406551745415, par -28877.27989204565 1/m); SiO2 (n 1.4444232909003691, dn/dlambda -11981.910774672144 1/m, material n_g 1.462995252601111); Buffer (n 1.4444232909003691, dn/dlambda -11981.910774672144 1/m, material n_g 1.462995252601111); Nitride (n 1.943, dn/dlambda 0 1/m, material n_g 1.943); Cover (n 1, dn/dlambda 0 1/m, material n_g 1)
- Engine note: electro-optic: Pockels materials LN; other materials have no r_eo (no linear EO effect); V_t = 1 V (terminal 'sig_t' at 1 V, other terminals and ground at 0 V)
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5665 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: VpiL = lambda / (2 |dn_A/dV - dn_B/dV|), V = full terminal voltage V_t; arm B: mirror image of arm A about x = 0 m, field-resolved; VpiLsingle = lambda / (2 |dn_A/dV|)
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5658 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: mesh: hFactor 1.4 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5663 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5427 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5245 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5604 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5675 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5681 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5920 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.6515 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5461 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5873 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5750 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5588 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5613 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5722 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5430 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5359 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.5664 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 4 | 10.6 | 699 | 2026-12-26T15:42:16-08:00 |
| converge | 6 | 15.1 | 699 | 2026-12-26T15:42:24-08:00 |
| vary | 38 | 155.4 | 754 | 2026-12-26T15:45:03-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/nelan2022/setup.yaml run` with the inputs in `attempt-1/inputs`.
