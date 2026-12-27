# Thin-film lithium niobate modulator for visible light, half-wave voltage against gap and wavelength

D. Renaud et al., Nat. Commun. 14, 1496 (2023), doi 10.1038/s41467-023-36870-w

**10 of 14 graded targets are within the limit.** The simple formula is within it for 0 of 14. Frozen 2026-12-26T15:34:30-08:00; key opened 2026-12-26T15:42:04-08:00.

**By the rule of the blind file (a point passes only if the clamped and the unclamped result are both within 12 %), 4 of 7 points pass:** gaps 2.5 and 4 um at 738 nm, and 532 and 738 nm of the wavelength series. Gaps 3 and 5 um and 638 nm miss. The count of 10 of 14 above takes each set of constants alone. The computed voltage is above the measured one at every graded point except 532 nm. The simple formula, without an overlap factor, misses all points by 35 to 47 %, so the field and mode solution matter here.

| Point | Measured, V | Clamped, error | Unclamped, error | Both within 12 % |
|---|---|---|---|---|
| gap 2.5 um | 0.47 | +6.3 % | +1.2 % | pass |
| gap 3 um | 0.535 | +15.0 % | +9.6 % | miss |
| gap 4 um | 0.79 | +8.4 % | +3.5 % | pass |
| gap 5 um | 0.925 | +20.3 % | +15.0 % | miss |
| 532 nm | 0.42 | -2.9 % | -7.0 % | pass |
| 638 nm | 0.45 | +13.7 % | +8.4 % | miss |
| 738 nm | 0.55 | +11.9 % | +6.6 % | pass |

The run is not strictly blind: about 0.55 V cm at 738 nm was remembered from the abstract, which is one of the graded values.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Half-wave voltage times length, gap 2.5 um, 738 nm, clamped crystal | V*cm |  |  | 0.49979 |  |  | reported |  |  |
| Half-wave voltage, gap 2.5 um, 738 nm, clamped crystal | V | 0.47 | measured | 0.49979 | +6.34 | 12 % | pass | 0.28782 | -38.76 |
| Overlap factor, gap 2.5 um, 738 nm, clamped crystal | 1 |  |  | 0.57587 |  |  | reported |  |  |
| Half-wave voltage times length, gap 2.5 um, 738 nm, unclamped crystal | V*cm |  |  | 0.4755 |  |  | reported |  |  |
| Half-wave voltage, gap 2.5 um, 738 nm, unclamped crystal | V | 0.47 | measured | 0.4755 | +1.17 | 12 % | pass | 0.2753 | -41.42 |
| Overlap factor, gap 2.5 um, 738 nm, unclamped crystal | 1 |  |  | 0.57898 |  |  | reported |  |  |
| Half-wave voltage times length, gap 3 um, 738 nm, clamped crystal | V*cm |  |  | 0.61537 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 738 nm, clamped crystal | V | 0.535 | measured | 0.61537 | +15.02 | 12 % | miss | 0.34538 | -35.44 |
| Half-wave voltage, gap 3 um, 738 nm, clamped crystal, wavelength series | V | 0.55 | measured | 0.61537 | +11.89 | 12 % | pass | 0.34538 | -37.20 |
| Overlap factor, gap 3 um, 738 nm, clamped crystal | 1 |  |  | 0.56126 |  |  | reported |  |  |
| Half-wave voltage times length, gap 3 um, 738 nm, unclamped crystal | V*cm |  |  | 0.58646 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 738 nm, unclamped crystal | V | 0.535 | measured | 0.58646 | +9.62 | 12 % | pass | 0.33037 | -38.25 |
| Half-wave voltage, gap 3 um, 738 nm, unclamped crystal, wavelength series | V | 0.55 | measured | 0.58646 | +6.63 | 12 % | pass | 0.33037 | -39.93 |
| Overlap factor, gap 3 um, 738 nm, unclamped crystal | 1 |  |  | 0.56332 |  |  | reported |  |  |
| Half-wave voltage times length, gap 4 um, 738 nm, clamped crystal | V*cm |  |  | 0.85648 |  |  | reported |  |  |
| Half-wave voltage, gap 4 um, 738 nm, clamped crystal | V | 0.79 | measured | 0.85648 | +8.42 | 12 % | pass | 0.46051 | -41.71 |
| Overlap factor, gap 4 um, 738 nm, clamped crystal | 1 |  |  | 0.53768 |  |  | reported |  |  |
| Half-wave voltage times length, gap 4 um, 738 nm, unclamped crystal | V*cm |  |  | 0.81783 |  |  | reported |  |  |
| Half-wave voltage, gap 4 um, 738 nm, unclamped crystal | V | 0.79 | measured | 0.81783 | +3.52 | 12 % | pass | 0.44049 | -44.24 |
| Overlap factor, gap 4 um, 738 nm, unclamped crystal | 1 |  |  | 0.5386 |  |  | reported |  |  |
| Half-wave voltage times length, gap 5 um, 738 nm, clamped crystal | V*cm |  |  | 1.1127 |  |  | reported |  |  |
| Half-wave voltage, gap 5 um, 738 nm, clamped crystal | V | 0.925 | measured | 1.1127 | +20.29 | 12 % | miss | 0.57564 | -37.77 |
| Overlap factor, gap 5 um, 738 nm, clamped crystal | 1 |  |  | 0.51735 |  |  | reported |  |  |
| Half-wave voltage times length, gap 5 um, 738 nm, unclamped crystal | V*cm |  |  | 1.0634 |  |  | reported |  |  |
| Half-wave voltage, gap 5 um, 738 nm, unclamped crystal | V | 0.925 | measured | 1.0634 | +14.97 | 12 % | miss | 0.55061 | -40.47 |
| Overlap factor, gap 5 um, 738 nm, unclamped crystal | 1 |  |  | 0.51776 |  |  | reported |  |  |
| Half-wave voltage times length, gap 3 um, 532 nm, clamped crystal | V*cm |  |  | 0.40797 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 532 nm, clamped crystal, wavelength series | V | 0.42 | measured | 0.40797 | -2.87 | 12 % | pass | 0.23252 | -44.64 |
| Half-wave voltage times length, gap 3 um, 532 nm, unclamped crystal | V*cm |  |  | 0.39056 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 532 nm, unclamped crystal, wavelength series | V | 0.42 | measured | 0.39056 | -7.01 | 12 % | pass | 0.22241 | -47.05 |
| Half-wave voltage times length, gap 3 um, 638 nm, clamped crystal | V*cm |  |  | 0.51148 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 638 nm, clamped crystal, wavelength series | V | 0.45 | measured | 0.51148 | +13.66 | 12 % | miss | 0.29139 | -35.25 |
| Half-wave voltage times length, gap 3 um, 638 nm, unclamped crystal | V*cm |  |  | 0.48774 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 638 nm, unclamped crystal, wavelength series | V | 0.45 | measured | 0.48774 | +8.39 | 12 % | pass | 0.27872 | -38.06 |
| Half-wave voltage times length, gap 3 um, 838 nm, clamped crystal | V*cm |  |  | 0.72436 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 838 nm, clamped crystal, wavelength series | V | 0.85 | measured | 0.72436 | -14.78 | 12 % | reported | 0.39856 | -53.11 |
| Half-wave voltage times length, gap 3 um, 838 nm, unclamped crystal | V*cm |  |  | 0.69012 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 838 nm, unclamped crystal, wavelength series | V | 0.85 | measured | 0.69012 | -18.81 | 12 % | reported | 0.38123 | -55.15 |
| Half-wave voltage times length, gap 3 um, 938 nm, clamped crystal | V*cm |  |  | 0.84086 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 938 nm, clamped crystal, wavelength series | V | 0.8 | measured | 0.84086 | +5.11 | 12 % | reported | 0.45128 | -43.59 |
| Half-wave voltage times length, gap 3 um, 938 nm, unclamped crystal | V*cm |  |  | 0.80093 |  |  | reported |  |  |
| Half-wave voltage, gap 3 um, 938 nm, unclamped crystal, wavelength series | V | 0.8 | measured | 0.80093 | +0.12 | 12 % | reported | 0.43166 | -46.04 |
| Mode index at 532 nm | 1 |  |  | 2.1109 |  |  | reported |  |  |
| TE share of that mode | 1 |  |  | 0.96263 |  |  | reported |  |  |

Simple formula: Uniform field V/g and all of the light in the film: lambda g / (2 n_e^3 r33 L). It leaves out the overlap factor, so it should be low.


Uncertainty of the reference: Half-wave voltage, gap 5 um, 738 nm, unclamped crystal: reading +-0.01 V; 0.50 to 0.55 V at 3 um (trace against label); Half-wave voltage, gap 3 um, 638 nm, unclamped crystal, wavelength series: Fig. 2a reads 0.47 at 638 nm and 0.56 at 738 nm; Half-wave voltage, gap 3 um, 938 nm, unclamped crystal, wavelength series: 0.81 V drawn at 838 nm; +-0.02 V reading at 938 nm.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| mode index of a plate between metal walls, clamped constants | 1 | 2.151818 | 2.151818 | +9.5e-7 | 0.001 % |
| index change per volt in a uniform field, with sign, clamped constants | 1/V | -0.00008129817 | -0.00008129815 | -3.5e-5 | 0.05 % |
| half-wave voltage times length of two plates with opposite fields, clamped constants | V*cm | 0.2269424 | 0.2269424 | +3.5e-5 | 0.05 % |
| mode index of a plate between metal walls, unclamped constants | 1 | 2.151818 | 2.151818 | +9.5e-7 | 0.001 % |
| index change per volt in a uniform field, with sign, unclamped constants | 1/V | -0.00008499355 | -0.00008499352 | -3.4e-5 | 0.05 % |
| half-wave voltage times length of two plates with opposite fields, unclamped constants | V*cm | 0.2170753 | 0.2170754 | +3.4e-5 | 0.05 % |

## Mesh
| Target | Unit | Values at element size 2, 1.4, 1 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| VpiL_3um_738nm_clamped | V*cm | 0.6143699, 0.6145722, 0.6153724 | +0.1302 % | 0.5 % | 4.4 | 0.6156053 |
| VpiL_3um_738nm_unclamped | V*cm | 0.5854295, 0.5856779, 0.5864618 | +0.1338 % | 0.5 % | 3.7 | 0.5867752 |
| VpiL_2p5um_738nm_clamped | V*cm | 0.4987642, 0.4991055, 0.4997943 | +0.1380 % | 0.5 % | 2.3 | 0.5003694 |
| VpiL_3um_532nm_clamped | V*cm | 0.4075701, 0.4075193, 0.4079652 | +0.1094 % | 0.5 % |  |  |

## What the result depends on
| Change | VpiL_3um_738nm_clamped, % | VpiL_3um_738nm_unclamped, % |
|---|---|---|
| side walls 55 degrees | -0.76 | -0.73 |
| side walls 75 degrees | +2.04 | +1.97 |
| ws = 10 | +0.17 | +0.16 |
| ws = 50 | -0.07 | -0.07 |
| g = 2.8 | -7.55 | -7.60 |
| g = 3.2 | +7.65 | +7.70 |
| film 10 nm thinner with the same etch | +2.43 | +2.48 |
| film 10 nm thicker with the same etch | -2.18 | -2.23 |
| t_slab = 110 | +3.61 | +3.68 |
| t_slab = 130 | -3.36 | -3.42 |
| off = -0.3 | -2.60 | -2.61 |
| off = 0.3 | +0.09 | +0.07 |
| top oxide 1 um above the rib | +0.51 | +0.50 |
| optical window larger | +0.01 | +0.02 |
| metal as conductor in the optical mode | -6.5e-7 | -5.9e-7 |
| static domain half as large | +0.01 | +0.01 |

## Mode choice
Rule: `{"kind":"value","order":"highest"}`. 18 of 18 choices are clear.

## Assumed
- Main run and all assumed values as fixed in the blind file: side walls 60 degrees, 20 um signal, 100 um grounds, ribs centred, oxide between the electrodes up to 1 um above the slab and none on the metal, air above.
- Constants of lithium niobate from materials/linbo3-congruent.yaml, clamped (eps 44.3/27.9, r13 8.6, r22 3.4, r33 30.8, r51 28) and unclamped (85.2/28.7, 10.0, 6.81, 32.2, 32); no dispersion of the Pockels coefficients.
- Optical index from the library at each wavelength; the metal is replaced by air in the optical problem.
- Fundamental TE mode: highest index with a TE share above 0.5. A plot at 532 nm is checked for nodes.
- A shorter electrode (3 to 8 percent, tapers) raises the half-wave voltage by 3 to 9 percent; not solved.
- Remembered before the first solve: the abstract of this paper gives a half-wave voltage times length of about 0.55 V cm at 738 nm, without the gap. No other value of the figure is remembered. So this run is not strictly blind. The value was not used.

## To note
- Nothing was flagged.
- Gap 5 um misses with both sets of constants; gap 3 um and 638 nm miss only with the clamped set. Cause open.
- The same device (3 um, 738 nm) is 0.535 V in one figure and 0.55 V in the other; its clamped result passes one and misses the other.
- Measured voltage per um of gap: 0.188, 0.178, 0.198 and 0.185 V at 2.5, 3, 4 and 5 um, so no steady trend. Computed (clamped): 0.200, 0.205, 0.214, 0.223, a steady rise. The scatter of the measured points is as large as several of the errors.
- At 838 nm the measured value (0.85 V) is above the one at 938 nm (0.80 V); the model cannot give that order. These two points are reported only.
- A gap 0.2 um off changes the result by 7.6 %, a 10 nm etch error by 3.5 %. Single input changes inside the stated ranges could close the 3 um and 638 nm misses, but none was measured, and the variations were computed at 3 um and 738 nm only. A shorter electrode would raise the computed voltage and make the misses larger.
- A shift of both ribs in one direction by 0.3 um (one arm nearer the signal, the other farther) gives -1.3 % (clamped, from the mean of the two arms in the table).
- Mode at 532 nm: the plotted field Ex has one sign and one maximum in the middle of the rib, so it is the fundamental TE mode. The highest mode there is TM; the TE filter leaves it out.
- The drawn section was compared with the blind file before the freeze: oxide fills the gap to 1.0 um above the slab, none on the metal.
- Not attempted: measured side-wall angle, electrode taper, Pockels dispersion, acoustic resonances at 1 MHz. The values that the paper computed with COMSOL were not used.

## Gaps
- No paper-specific code.
- The setup cannot state that two results must both be within the limit for one measured point; the points above were counted by hand.
- A named alternative of a library material cannot be chosen, so the unclamped constants are written out in the setup (ENGINE-FEEDBACK.md row 16). A mask shift needs two solves (row 26).
- The direct-check note of the electro-optic coupling contains a voltage that differs per solve, so it is listed once per solve below (`packages/physics/src/modes/coupled.ts:419`).
- Engine note: materials.Si (materials/silicon): library values at T = 300 K (material temperature)
- Engine note: electro-optic: Pockels materials LN; other materials have no r_eo (no linear EO effect); V_t = 1 V (terminal 'sig_t' at 1 V, other terminals and ground at 0 V)
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2206 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: VpiL = lambda / (2 |dn_A/dV - dn_B/dV|), V = full terminal voltage V_t; arm B: mirror image of arm A about x = 0 m, field-resolved; VpiLsingle = lambda / (2 |dn_A/dV|)
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2077 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2547 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2405 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.3357 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.3178 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.4234 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.4016 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2672 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2548 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2309 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2178 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2924 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2762 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.3417 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.3231 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2203 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2545 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2403 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2668 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: mesh: hFactor 1.4 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2204 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2537 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2396 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2576 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2433 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2406 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2404 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2269 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2700 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2551 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2677 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2528 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2458 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2320 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2669 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2520 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2467 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2330 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2432 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2610 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2464 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2544 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.2402 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.3335 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points
- Engine note: electro-optic: direct check = central difference of two re-solves at +-0.3179 V (first-order |dneff| = 1e-5 for the most sensitive mode, numerical choice), triangle-mean d eps, modes matched by TE fraction and n_eff; first order uses d eps at the 6 quadrature points

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 16 | 134.2 | 815 | 2026-12-26T15:36:48-08:00 |
| converge | 12 | 60.6 | 807 | 2026-12-26T15:37:15-08:00 |
| vary | 34 | 269.3 | 853 | 2026-12-26T15:41:46-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/renaud2023/setup.yaml run` with the inputs in `attempt-1/inputs`.
