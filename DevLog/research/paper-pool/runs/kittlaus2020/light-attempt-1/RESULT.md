# Phase matching of two guided light modes by a surface acoustic wave, silicon ridge

E. A. Kittlaus, W. M. Jones, P. T. Rakich, N. T. Otterstrom, R. E. Muller, M. Rais-Zadeh, Electrically driven acousto-optics and broadband non-reciprocity in silicon photonics, Nature Photonics (2020); read as arXiv 2004.01270 with its supplement, doi 10.1038/s41566-020-00711-9

**0 of 0 graded targets are within the limit.** Frozen 2026-12-26T14:56:51-08:00; key opened 2026-12-26T14:57:41-08:00.

Context only, nothing graded. The two guided modes of the ridge meet the acoustic wave at wavelengths 3.0 to 3.7 % longer than measured, at all five angles.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Wavelength of best mode conversion, transducer angle 6.02 degrees | nm | 1488 | measured | 1536 | +3.22 | 5 % | reported |  |  |
| Wavelength of best mode conversion, transducer angle 6.15 degrees | nm | 1525 | measured | 1570.4 | +2.98 | 5 % | reported |  |  |
| Wavelength of best mode conversion, transducer angle 6.3 degrees | nm | 1553 | measured | 1610.7 | +3.72 | 5 % | reported |  |  |
| Wavelength of best mode conversion, transducer angle 6.36 degrees | nm | 1569 | measured | 1627 | +3.70 | 5 % | reported |  |  |
| Wavelength of best mode conversion, transducer angle 6.49 degrees | nm | 1604 | measured | 1662.8 | +3.66 | 5 % | reported |  |  |


Uncertainty of the reference: Wavelength of best mode conversion, transducer angle 6.49 degrees: +/- 3 nm (figure_read); 1604 nm is from the text.

## Known answers
None: The mode solver has its own exact and published checks in eval/cases (rib and strip waveguides); the target here is context only.

## Mesh
| Target | Unit | Values at element size 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| angle_602 | nm | 1537.336, 1535.97 | -0.0888 % | 0.5 % |  |  |
| angle_615 | nm | 1571.862, 1570.42 | -0.0918 % | 0.5 % |  |  |
| angle_630 | nm | 1612.257, 1610.72 | -0.0953 % | 0.5 % |  |  |
| angle_636 | nm | 1628.604, 1627.029 | -0.0967 % | 0.5 % |  |  |
| angle_649 | nm | 1664.445, 1662.781 | -0.1000 % | 0.5 % |  |  |

## What the result depends on
| Change | angle_630, % |
|---|---|
| w = 1480 | -2.35 |
| w = 1520 | +2.40 |
| etch = 85 | +2.68 |
| etch = 95 | -2.20 |

## Assumed
- Silicon index 3.48 at every wavelength (value of the paper, no slope), oxide index of the library at each wavelength, vertical walls, oxide on all sides; the aluminium nitride 700 nm above the ridge is left out.
- The blind file states no limit for this target (context only); the 5 % entered here is only there because the command wants a number, and grades nothing.

## To note
- Nothing was flagged.
- A ridge 20 nm narrower or an etch 5 nm deeper lowers the wavelength by 2.2 to 2.4 %, so ordinary size errors could make up most of the offset; no such error is known. The silicon index was held at 3.48 at every wavelength, and the effect of its slope was not tested. Cause open.

## Gaps
- Paper-specific code `light-hook.ts` (edit, extract angle_602, extract angle_615, extract angle_630, extract angle_636, extract angle_649): The command cannot search for the wavelength at which a condition between two modes is met (root search over solves).
- Not yet in ENGINE-FEEDBACK.md: passed to the coordinator with the batch report.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 23.4 | 576 | 2026-12-26T14:57:14-08:00 |
| converge | 2 | 29 | 576 | 2026-12-26T14:57:20-08:00 |
| vary | 5 | 15.3 | 447 | 2026-12-26T14:57:40-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/kittlaus2020/light.yaml run` with the inputs in `light-attempt-1/inputs`.
