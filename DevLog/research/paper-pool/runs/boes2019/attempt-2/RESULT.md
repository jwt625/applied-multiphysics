# Nitride-loaded lithium niobate guide, onset of sideways leakage of the TE mode

A. Boes, L. Chang, M. Knoerzer, T. G. Nguyen, J. D. Peters, J. E. Bowers, A. Mitchell, Opt. Express 27(17), 23919 (2019), doi 10.1364/oe.27.023919

**0 of 2 graded targets are within the limit.** Frozen 2026-12-26T16:26:06-08:00; key opened 2026-12-26T17:10:42-08:00.

The model shows the leakage of the TE mode, on the short-wavelength side only, with the TM mode unaffected. The onset comes out 48 nm too long, just outside the limit of 40 nm, and the loss next to it is 5.6 times the measured one. Both graded targets miss.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Onset of the leakage of the TE mode | nm | 1485 | measured | 1533 | +3.23 | 40 nm | miss |  |  |
| Extra TE loss, mean over the 25 nm below the onset | dB/cm | 9 | measured | 50.77 | +464.11 | factor 2 | miss |  |  |
| TE loss 100 nm above the onset | dB/cm |  |  | -0.0000058791 |  |  | reported |  |  |
| Number of index crossings from 1300 to 1750 nm | 1 |  |  | 1 |  |  | reported |  |  |
| Lowest TE share of the mode below the onset | 1 |  |  | 0.62295 |  |  | reported |  |  |
| Lowest field overlap between neighbouring wavelengths | 1 |  |  | 0.22193 |  |  | reported |  |  |
| TE loss 5 nm below the onset | dB/cm |  |  | 51.753 |  |  | reported |  |  |
| TE loss 10 nm below the onset | dB/cm |  |  | 53.066 |  |  | reported |  |  |
| TE loss 25 nm below the onset | dB/cm |  |  | 48.12 |  |  | reported |  |  |
| TE loss 50 nm below the onset | dB/cm |  |  | 37.155 |  |  | reported |  |  |
| TE loss 25 nm above the onset | dB/cm |  |  | -0.0027842 |  |  | reported |  |  |
| TM loss 15 nm below the TE onset | dB/cm |  |  | -3.0909e-8 |  |  | reported |  |  |
| TM loss 15 nm above the TE onset | dB/cm |  |  | -2.7663e-8 |  |  | reported |  |  |


Uncertainty of the reference: Onset of the leakage of the TE mode: about 5 nm (stated as approximate); Extra TE loss, mean over the 25 nm below the onset: N/A.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| slab beside the ridge, TE | 1 | 2.003587 | 2.003584 | -1.4e-4 | 0.00001 |
| slab beside the ridge, TM | 1 | 2.019135 | 2.019137 | +6.2e-5 | 0.00001 |

## Mesh
| Target | Unit | Values at element size 1.5, 1 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| onset | nm | 1533.338, 1532.987 | -0.35 nm | 2 nm |  |  |
| extra_loss | dB/cm | 49.69632, 50.77031 | +2.1611 % | 5 % |  |  |

## What the result depends on
| Change | onset, % | extra_loss, % |
|---|---|---|
| t_ln = 690 | -1.01 | -28.25 |
| t_ln = 710 | +1.56 | +15.42 |
| n_sin = 1.96 | +1.33 | +22.14 |
| n_sin = 2 | -0.81 | -30.77 |
| ordinary index 0.001 higher | +0.99 | -10.54 |
| extraordinary index 0.001 higher | -0.32 | -4.35 |
| absorbing layer 4 um farther out | -0.01 | +4.99 |
| absorbing layer twice as strong | +1.5e-4 | +0.75 |
| absorbing layer half as wide | +2.0e-4 | -1.06 |
| oxide 1 um thicker below and above | -4.4e-3 | -0.59 |

## Assumed
- Remembered before the first solve: that the leakage goes into the TM slab mode; no onset wavelength and no loss value.
- Nitride index 1.98 without dispersion, film index by Zelmon 1997 (library), oxide by Malitson 1965; 2 um of oxide below, 1 um above the ridge, metal walls outside.
- Slab mode beside the ridge from the exact equations of the layers; its TM field sees the ordinary index only.
- Mode: at 1750 nm the TE mode of highest index outside the absorbing layers, then followed down by field overlap in 25 nm steps among the modes with a TE share above one half; where there is none, next to the onset, among all modes outside the absorbing layers. Loss: trapezoid mean over the onset and 5, 10, 15, 20, 25 nm below, minus the loss 100 nm above.
- Vertical ridge walls; no scattering or absorption loss in the model.

## To note
- This is attempt 2. Reason given: key not opened; one sensitivity run (nitride index 1.96) stopped because the followed mode had a TE share below one half next to the onset. It is then followed by overlap alone. The main run always had a mode above one half and is not affected. The earlier attempts are kept beside it.
- Onset: cause open. Mesh, absorbing layers and window move it by less than 0.5 nm. The two indices cross at a small angle, so small input errors shift it a lot: 10 nm less film -15 nm, nitride index 0.02 higher -12 nm, ordinary index 0.001 higher +15 nm. No single input over its assumed range covers the 48 nm; several in the same direction could, which was not run.
- Loss: cause open. The largest change by one input is -31 % (nitride index), against the -82 % needed. The absorbing layers (moved, stronger, narrower) change it by 5 % or less. The ridge width and its walls were not varied; sideways leakage depends on the width.
- Next to the onset the mode is a mixture (TE share 0.55 at 1550 nm on the coarser mesh), and the overlap with the mode on the other side of the onset is only 0.22. The index crossing found there depends on how the mode is followed.
- There is no test with a known answer for leakage in an anisotropic film; only the two slab indices were tested.
- Not attempted: ridge width, sloped walls, dispersion of the nitride, a measured film thickness map along the 5 mm chip.

## Gaps
- Paper-specific code `hook.ts` (edit, extract onset, extract extra_loss, extract guided_loss, extract crossings, extract te_share, extract follow, extract loss_minus_5, extract loss_minus_10, extract loss_minus_25, extract loss_minus_50, extract loss_plus_25, extract tm_loss_minus_15, extract tm_loss_plus_15): a study cannot search for the wavelength at which a condition on the mode index holds, nor follow one mode by field overlap over a wavelength sweep
- Missing: search for a wavelength that meets a condition on the mode index; following one mode by field overlap over a sweep.
- Engine note: materials.LN (materials/linbo3-congruent): library values at T = 294.15 K (material temperature)
- Engine note: materials.SiO2 (materials/sio2-thermal-oxide): library values at T = 293.15 K (material temperature)
- Engine note: em-modes pml: dom:p_b x 0.000006 -> 0.000018 m; dom:p_film x 0.000006 -> 0.000018 m; dom:p_rest x 0.000006 -> 0.000018 m; dom:p_t x 0.000006 -> 0.000018 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: Arnoldi did not reach the requested tolerance; see ritzResidual per mode
- Engine note: em-modes: 7 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9610344012300083); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.961034, PML fraction 0.949), 1 (n_eff 1.955517, PML fraction 0.971), 2 (n_eff 1.945622, PML fraction 0.992), 3 (n_eff 1.939360, PML fraction 0.953), 4 (n_eff 1.934648, PML fraction 0.953), 5 (n_eff 1.910704, PML fraction 0.941), 6 (n_eff 1.904415, PML fraction 0.933), 7 (n_eff 1.879453, PML fraction 0.929), 8 (n_eff 1.869158, PML fraction 0.922), 9 (n_eff 1.844244, PML fraction 0.920) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: mesh: hFactor 1.5 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: em-modes: 7 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9718663069049474); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.971866, PML fraction 0.933), 1 (n_eff 1.968954, PML fraction 0.941), 2 (n_eff 1.949817, PML fraction 0.927), 3 (n_eff 1.945677, PML fraction 0.935), 4 (n_eff 1.925928, PML fraction 0.931), 5 (n_eff 1.917788, PML fraction 0.933), 6 (n_eff 1.909654, PML fraction 0.969), 7 (n_eff 1.885564, PML fraction 0.926), 8 (n_eff 1.884497, PML fraction 0.924), 9 (n_eff 1.849286, PML fraction 0.912) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 8 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9668788779707298); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.966879, PML fraction 0.944), 1 (n_eff 1.955540, PML fraction 0.940), 2 (n_eff 1.951856, PML fraction 0.937), 3 (n_eff 1.934074, PML fraction 0.929), 4 (n_eff 1.933783, PML fraction 0.929), 5 (n_eff 1.911729, PML fraction 0.912), 6 (n_eff 1.910523, PML fraction 1.000), 7 (n_eff 1.906335, PML fraction 0.914), 8 (n_eff 1.881941, PML fraction 0.898), 9 (n_eff 1.873385, PML fraction 0.908) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 7 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9643520085624364); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.964352, PML fraction 0.954), 1 (n_eff 1.957453, PML fraction 0.960), 2 (n_eff 1.946449, PML fraction 0.966), 3 (n_eff 1.944465, PML fraction 0.968), 4 (n_eff 1.922969, PML fraction 0.934), 5 (n_eff 1.920729, PML fraction 0.945), 6 (n_eff 1.910220, PML fraction 1.000), 7 (n_eff 1.890983, PML fraction 0.916), 8 (n_eff 1.887768, PML fraction 0.936), 9 (n_eff 1.854003, PML fraction 0.918) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 7 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9713091578860502); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.971309, PML fraction 0.933), 1 (n_eff 1.968634, PML fraction 0.941), 2 (n_eff 1.949467, PML fraction 0.927), 3 (n_eff 1.945139, PML fraction 0.934), 4 (n_eff 1.925542, PML fraction 0.931), 5 (n_eff 1.917281, PML fraction 0.933), 6 (n_eff 1.909399, PML fraction 0.969), 7 (n_eff 1.885099, PML fraction 0.926), 8 (n_eff 1.883945, PML fraction 0.923), 9 (n_eff 1.848842, PML fraction 0.912) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 7 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9724232112436375); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.972423, PML fraction 0.934), 1 (n_eff 1.969285, PML fraction 0.941), 2 (n_eff 1.950183, PML fraction 0.927), 3 (n_eff 1.946219, PML fraction 0.935), 4 (n_eff 1.926335, PML fraction 0.930), 5 (n_eff 1.918301, PML fraction 0.933), 6 (n_eff 1.909917, PML fraction 0.969), 7 (n_eff 1.886060, PML fraction 0.926), 8 (n_eff 1.885057, PML fraction 0.924), 9 (n_eff 1.849757, PML fraction 0.913) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: materials.LN (materials/linbo3-congruent): library values at T = 294.15 K (material temperature); override values as given
- Engine note: em-modes: 7 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9728271971163205); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.972827, PML fraction 0.933), 1 (n_eff 1.968989, PML fraction 0.941), 2 (n_eff 1.949871, PML fraction 0.927), 3 (n_eff 1.946643, PML fraction 0.935), 4 (n_eff 1.926007, PML fraction 0.931), 5 (n_eff 1.918758, PML fraction 0.933), 6 (n_eff 1.909763, PML fraction 0.969), 7 (n_eff 1.885708, PML fraction 0.926), 8 (n_eff 1.885474, PML fraction 0.925), 9 (n_eff 1.849515, PML fraction 0.912) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 7 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9718734824666604); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.971873, PML fraction 0.933), 1 (n_eff 1.969909, PML fraction 0.941), 2 (n_eff 1.950762, PML fraction 0.927), 3 (n_eff 1.945689, PML fraction 0.935), 4 (n_eff 1.926853, PML fraction 0.931), 5 (n_eff 1.917818, PML fraction 0.933), 6 (n_eff 1.910571, PML fraction 0.969), 7 (n_eff 1.886478, PML fraction 0.927), 8 (n_eff 1.884501, PML fraction 0.923), 9 (n_eff 1.850100, PML fraction 0.912) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes pml: dom:p_b x 0.000009999999999999999 -> 0.000022 m; dom:p_film x 0.000009999999999999999 -> 0.000022 m; dom:p_rest x 0.000009999999999999999 -> 0.000022 m; dom:p_t x 0.000009999999999999999 -> 0.000022 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: 6 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.942142120231429); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.942142, PML fraction 0.841), 1 (n_eff 1.936365, PML fraction 0.834), 2 (n_eff 1.923835, PML fraction 0.850), 3 (n_eff 1.922985, PML fraction 1.000), 4 (n_eff 1.916136, PML fraction 0.926), 5 (n_eff 1.913290, PML fraction 0.840), 6 (n_eff 1.899905, PML fraction 0.839), 7 (n_eff 1.887388, PML fraction 0.827), 8 (n_eff 1.875070, PML fraction 0.820), 9 (n_eff 1.861790, PML fraction 0.824) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 5 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9511362473818235); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.951136, PML fraction 1.000), 1 (n_eff 1.950593, PML fraction 0.893), 2 (n_eff 1.948263, PML fraction 0.888), 3 (n_eff 1.923083, PML fraction 0.875), 4 (n_eff 1.920412, PML fraction 0.886), 5 (n_eff 1.890398, PML fraction 1.000), 6 (n_eff 1.889913, PML fraction 0.866), 7 (n_eff 1.884911, PML fraction 0.860), 8 (n_eff 1.883379, PML fraction 1.000), 9 (n_eff 1.850512, PML fraction 1.000) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes pml: dom:p_b x 0.000006 -> 0.000012 m; dom:p_film x 0.000006 -> 0.000012 m; dom:p_rest x 0.000006 -> 0.000012 m; dom:p_t x 0.000006 -> 0.000012 m; s = 1 - j a xi^p (a, p per entry; defaults a 2, p 2)
- Engine note: em-modes: 7 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9782158224547723); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.978216, PML fraction 0.927), 1 (n_eff 1.975279, PML fraction 0.932), 2 (n_eff 1.959811, PML fraction 0.899), 3 (n_eff 1.960165, PML fraction 0.974), 4 (n_eff 1.953021, PML fraction 0.887), 5 (n_eff 1.929411, PML fraction 0.843), 6 (n_eff 1.919718, PML fraction 0.849), 7 (n_eff 1.895750, PML fraction 0.813), 8 (n_eff 1.880971, PML fraction 0.826), 9 (n_eff 1.855422, PML fraction 0.799) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff
- Engine note: em-modes: 6 returned mode(s) have Re n_eff above the shift n_target = 1.9 (max 1.9718847490577263); modes above the shift compete by |mu| and the list may not be the highest-n_eff set
- Engine note: em-modes: mode(s) 0 (n_eff 1.971885, PML fraction 0.946), 1 (n_eff 1.958947, PML fraction 0.938), 2 (n_eff 1.952372, PML fraction 0.915), 3 (n_eff 1.932310, PML fraction 0.918), 4 (n_eff 1.928941, PML fraction 0.921), 5 (n_eff 1.906463, PML fraction 0.942), 6 (n_eff 1.895259, PML fraction 0.930), 7 (n_eff 1.893632, PML fraction 0.963), 8 (n_eff 1.870229, PML fraction 0.937), 9 (n_eff 1.852352, PML fraction 0.905) hold more than 0.5 of int |E|^2 in the PML: PML or radiation modes, not guided or leaky modes of the window; move neffShift closer to the expected n_eff

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 262 | 703 | 2026-12-26T16:47:59-08:00 |
| converge | 2 | 449.3 | 707 | 2026-12-26T16:51:07-08:00 |
| vary | 11 | 1348 | 743 | 2026-12-26T17:10:30-08:00 |

Engine @amp/physics 0.0.1, commit 415ce3b, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/boes2019/setup.yaml run` with the inputs in `attempt-2/inputs`.
