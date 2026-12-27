# Undercut modulator disk with a ring near its rim, first vibration

P. R. Stanfield, A. J. Leenheer, C. P. Michael, R. Sims, M. Eichenfield, CMOS-compatible, piezo-optomechanically tunable photonics for visible wavelengths and cryogenic temperatures, Opt. Express 27, 28588 (2019); read as arXiv 1908.09746, doi 10.1364/OE.27.028588

**1 of 1 graded targets are within the limit.** The simple formula is within it for 1 of 1. Frozen 2026-12-26T15:20:28-08:00; key opened 2026-12-26T15:20:55-08:00.

The first vibration comes out 14.8 % below the measured feature, just inside the limit of 15 %. A layered-plate formula gives 6.25 MHz, inside as well. This is a bare pass: it supports the kind of motion and the size of the frequency, not the film constants.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| First vibration of the undercut disk, order 0, mainly vertical | MHz | 7.26 | measured | 6.1827 | -14.84 | 15 % | pass | 6.246 | -13.97 |
| Next vibration of order 0 | MHz |  |  | 37.501 |  |  | reported |  |  |
| The one after that | MHz |  |  | 92.449 |  |  | reported |  |  |

Simple formula: Layered thin plate, held at r = 8.0 um and free at the rim, bending stiffness about its neutral plane, the ring counted with its stiffness and mass; lowest frequency from a polynomial of six terms (Ritz).


Uncertainty of the reference: First vibration of the undercut disk, order 0, mainly vertical: the feature is a dip with neighbours near 8 MHz.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| radial, aluminium nitride layer alone between smooth plates, breathing (order 0, plane strain) | MHz | 174.9629 | 174.9629 | +4.4e-11 | 0.01 % |
| plate, lower aluminium layer alone held at its rim, bending (thin plate) | MHz | 0.8955301 | 0.8957479 | +0.0243 | 0.2 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5, 0.25 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| f_first | MHz | 6.219566, 6.202788, 6.189409, 6.182681 | -0.1087 % | 0.2 % | 0.99 | 6.175874 |
| f_next | MHz | 37.69879, 37.61193, 37.5384, 37.501 | -0.0996 % | 0.2 % | 0.98 | 37.46228 |
| f_third | MHz | 92.90811, 92.70974, 92.53525, 92.44884 | -0.0934 % | 0.2 % | 1 | 92.36407 |

## What the result depends on
| Change | f_first, % |
|---|---|
| aluminium nitride of bulk crystal | +1.77 |
| E_sin = 233.1 | -0.33 |
| E_sin = 284.9 | +0.33 |
| rho_sin = 2843.1 | +0.18 |
| rho_sin = 3474.9 | -0.18 |
| E_ox = 70 | -1.23 |
| E_ox = 75 | +0.81 |
| held inside 7.5 um | -6.70 |
| held inside 8.5 um | +7.48 |
| silicon release layer included, held at its base | -1.25 |

## Assumed
- No measured value of this paper is remembered.
- Mode rule of the blind file: lowest mode of order 0 with more than half of its kinetic energy in the vertical motion; eight modes solved. "Next" modes are the two that follow it in frequency, whatever their motion.
- The four disk layers cover the whole disk, r = 0 to 20.4 um; the ring stands on them from r = 18.5 to 20.4 um; core from 19.0 to 19.8 um, 0.75 um above the upper aluminium.
- Held at the underside of the lowest oxide for r below 8.0 um; the 8 um pillar diameter and the 2 um via of the text are not in the main run, as the blind file prescribes.
- Flat disk without stress; isotropic layers; no metal via; no air; no piezoelectric stiffening.
- Modes of azimuthal order 1 and 2 are not solved, the engine has order 0 only on such a section.
- The simple estimate was written before the first solve.
- Attempt 1 ended at element size 0.5 with a last change of 0.216 %, above the accepted 0.2 %. Attempt 2 adds a finer mesh; nothing else is changed and the key was closed.

## To note
- This is attempt 2. Reason given: Last mesh change 0.216 %, above the accepted 0.2 %: one finer mesh added, nothing else changed. Key not opened.. The earlier attempts are kept beside it.
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- No miss, but close to one: of the runs above, that with the held area 0.5 um smaller (-6.7 %), with softer oxide or with the silicon layer (-1.2 % each) or a softer nitride (-0.3 %) would fall outside 15 %. The held radius matters most (8.5 um: +7.5 %). All upward changes added give about +11 %; the measured value needs +17 %, so the listed input ranges do not explain the difference. What lifts the measured value is open: stress in the released films, which the main run sets to zero, was not tested, nor was the shape of the held area. The measured feature is itself a dip with neighbours near 8 MHz. Not attempted: orders 1 and 2, metal via, film stress.

## Gaps
- Paper-specific code `hook.ts` (extract f_first, extract f_next, extract f_third): The command has no mode rule by the share of kinetic energy per direction combined with "the lowest that fits"; the axisymmetric vibration solver has azimuthal order 0 only.
- No mode rule by the direction of motion joined with "the lowest that fits" (`packages/post/src/modes.ts`); the axisymmetric vibration solver has order 0 only (`packages/physics/src/elastic/modal.ts:5`).
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 3 | 576 | 2026-12-26T15:20:31-08:00 |
| converge | 4 | 5.1 | 576 | 2026-12-26T15:20:34-08:00 |
| vary | 11 | 6.2 | 262 | 2026-12-26T15:20:42-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/stanfield2019/setup.yaml run` with the inputs in `attempt-2/inputs`.
