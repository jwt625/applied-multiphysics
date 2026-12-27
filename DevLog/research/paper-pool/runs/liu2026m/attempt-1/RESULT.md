# Silicon carbide microdisk, breathing vibration and spacing of its optical resonances

Y. Liu, W. Sun, H. Abiri, P. X.-L. Feng, Q. Li, Ultracompact 4H-silicon carbide optomechanical resonator with fm Qm exceeding 10^13 Hz, CLEO 2026; read as arXiv 2505.07206v1 (2025), doi 10.1364/cleo_si.2026.sm4b.2

**4 of 4 targets graded by the command are within the limit, and both ratios graded by hand.** The simple formula is within it for 3 of 4 and for both ratios. Frozen 2026-12-26T14:36:42-08:00; key opened 2026-12-26T15:09:56-08:00.

The three breathing frequencies are 1.1 to 1.5 % high, the optical spacing is 1.5 % low, and both frequency ratios are within their limit of 0.7 % (table below), so all 6 graded values pass. The textbook formula for a thin free disk passes the five mechanical ones as well, slightly closer than the solver: they check the inputs (radius, stiffness, density) more than the solver. Only the optical spacing separates the two (solver -1.5 %, film formula -6.4 %).

| Graded ratio (judged by hand, see Assumed) | Measured | Simulated | Error, % | Limit | Result | 1/R rule, error % |
|---|---|---|---|---|---|---|
| f(4.5 um) / f(4.3 um) | 0.95358 | 0.95636 | +0.29 | 0.7 % | pass | +0.21 |
| f(4.7 um) / f(4.3 um) | 0.91254 | 0.91649 | +0.43 | 0.7 % | pass | +0.26 |

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Breathing frequency, disk radius 4.3 um | MHz | 950.1 | measured | 960.17 | +1.06 | 5 % | pass | 958.97 | +0.93 |
| Breathing frequency, disk radius 4.5 um | MHz | 906 | measured | 918.26 | +1.35 | 5 % | pass | 916.35 | +1.14 |
| Breathing frequency, disk radius 4.7 um | MHz | 867 | measured | 879.98 | +1.50 | 5 % | pass | 877.35 | +1.19 |
| Breathing frequency at 4.5 um over that at 4.3 um | 1 |  |  | 0.95636 |  |  | reported | 0.95556 |  |
| Breathing frequency at 4.7 um over that at 4.3 um | 1 |  |  | 0.91649 |  |  | reported | 0.91489 |  |
| Breathing frequency at 4.3 um, model of the authors | MHz | 945.93 | paper's simulation | 960.17 | +1.50 | 0.5 % | reported | 958.97 | +1.38 |
| Spacing of the TE00 optical resonances, 1520 to 1600 nm, disk radius 4.5 um | THz | 4.2 | measured | 4.1376 | -1.49 | 3 % | pass | 3.9303 | -6.42 |
| Optical frequency pull per displacement, disk radius 4 um, model of the authors | GHz/nm | 44 | paper's simulation | 41.894 | -4.79 | 10 % | reported | 48.354 | +9.89 |
| Effective mass, disk radius 4 um, model of the authors | pg | 71 | paper's simulation | 70.607 | -0.55 | 10 % | reported |  |  |
| Vacuum coupling rate, disk radius 4 um, model of the authors | kHz | 15 | paper's simulation | 14.223 | -5.18 | 10 % | reported |  |  |

Simple formula: Vibration: thin free disk, f = x/(2 pi R) sqrt(E/(rho (1 - nu^2))) with x J0(x) = (1 - nu) J1(x). Ratios: inverse ratio of the radii. Light: spacing c/(2 pi R n_g) with the group index of a 600 nm film in air at 1560 nm. Pull: optical frequency over radius.


Uncertainty of the reference: Breathing frequency, disk radius 4.7 um: first point from text; others +/- 2 MHz (figure_read); radius error not stated; Breathing frequency at 4.3 um, model of the authors: N/A; Spacing of the TE00 optical resonances, 1520 to 1600 nm, disk radius 4.5 um: +/- 0.05 (last digit); Vacuum coupling rate, disk radius 4 um, model of the authors: N/A; the 71 pg mass is quoted for a 4 um disk (p.3) and for a 4.3 um disk (p.6).

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| strain-free disk between two smooth plates, breathing | MHz | 997.5592 | 997.5592 | +4.0e-10 | 0.01 % |
| cavity of the same outer size filled with vacuum, azimuthal order 38 | THz | 279.5895 | 279.5895 | +1.1e-6 | 0.01 % |

## Mesh
| Target | Unit | Values at element size 1, 0.5, 0.25 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| f_43 | MHz | 960.1978, 960.1744, 960.1657 | -9.1e-4 % | 0.1 % | 1.4 | 960.1605 |
| f_45 | MHz | 918.2957, 918.2705, 918.2608 | -1.1e-3 % | 0.1 % | 1.4 | 918.2548 |
| f_47 | MHz | 880.0377, 879.9988, 879.9838 | -1.7e-3 % | 0.1 % | 1.4 | 879.9745 |
| fsr | THz | 4.138794, 4.137695, 4.137604 | -2.2e-3 % | 0.1 % | 3.6 | 4.137596 |

## What the result depends on
Mesh level 0.5. The step `vary` stopped at the side wall of 75 degrees, so it wrote no file. The first six rows come from its finished solves. The rows marked * were solved after the key was open, outside the command; the side-wall row uses a copy of the hook with a looser sign rule (see To note).

| Change | f_43, % | f_45, % | f_47, % | fsr, % |
|---|---|---|---|---|
| undercut 3.2 um | +0.10 | +0.12 | +0.12 | -0.00 |
| undercut 3.6 um | -0.07 | -0.09 | -0.11 | +0.00 |
| E 508.25 GPa (-5 %) | -2.52 | -2.52 | -2.51 | 0 |
| E 561.75 GPa (+5 %) | +2.46 | +2.46 | +2.45 | 0 |
| thickness 550 nm | +0.01 | +0.01 | +0.01 | -0.16 |
| thickness 650 nm | -0.01 | -0.01 | -0.01 | +0.17 |
| side wall at 75 degrees * | +1.92 | +1.85 | +1.78 | +1.76 |
| walls for the light 0.5 um further out * | - | +0.00 | - | -0.0001 |
| walls for the light 0.5 um further in * | - | +0.00 | - | +0.0002 |

## Assumed
- Remembered before any solve: the abstract of the preprint gives a mechanical frequency of about 0.95 GHz for the 4.3 um disk (measured). It was not used; every input is from the blind file. The absolute value at 4.3 um is therefore not strictly blind. No value for 4.5 or 4.7 um, the optical spacing or the coupling is remembered.
- Limits for the two frequency ratios (graded): 0.7 % each. The command cannot form a ratio of measured values, so these two are judged from the measured frequencies after the key is open, with this limit.
- Breathing mode: the lowest of the lowest twelve torsion-free modes whose radial displacement at mid-thickness has no sign change between axis and rim (values below 5 % of the largest are skipped) and that has more than half of its kinetic energy (disk and pedestal) in the radial direction.
- TE00: less than half of the electric energy along the axis, more than half of it in the disk, no sign change of the radial field along the radius at mid-thickness (0.4 R to the rim) or across the thickness at the peak (values below 10 % of the largest are skipped). Exactly one mode must fit, else the run stops.
- Spacing: mean over neighbouring TE00 modes with wavelength between 1520 and 1600 nm; index of 4H-SiC across the axis (library fit) at the wavelength of each mode, found by repetition to 1e-9. The slightly larger index along the axis is not used; the share of the field along the axis is written to details/.
- Pedestal radius = disk radius less 3.4 um at all radii; vertical wall; 600 nm disk; pedestal base fixed; oxide 73 GPa, 0.16, 2200 kg/m3.
- Side wall at 75 degrees: the bottom radius is kept and the top radius is 161 nm smaller.
- Coupling: moving boundary only (no strain-optic part), light mode nearest 1550 nm, displacement measured at its largest value anywhere in the solid, pull and rate as frequencies (not angular). The definitions of the authors are not in the blind file.

## To note
- Step `vary` did not finish: with a 75 degree wall the breathing mode (978.6 MHz at 4.3 um, 99.8 % radial energy) has a weak sign change near the axis, above the 5 % that the frozen rule skips, so no mode passed. The rule is too strict for that shape. The setup was not changed; the row was computed with a cut-off of 20 %. In the graded cases the rule had no such trouble.
- No graded miss. All three frequencies are high by a similar amount; a stiffness 2 to 3 % lower would remove the offset, a slanted wall of the kind tried would add to it. Cause open.
- The model of the authors gives 945.93 MHz at 4.3 um, 1.5 % below this one and outside the 0.5 % set for that comparison (not graded), although the listed inputs are the same. Cause open.
- The frequency at 4.3 um is not strictly blind (0.95 GHz was remembered from the abstract, see Assumed).
- Not attempted: hexagonal elastic constants, mechanical loss, strain-optic part of the coupling.
- The coupling used the light mode at 1532.7 nm (azimuthal order 33), the nearest to 1550 nm at 4 um radius.
- `run` and `converge` ran while others were editing engine files; each solve records its own engine hash.

## Gaps
- Paper-specific code `hook.ts` (extract f_43, extract f_authors, extract f_45, extract fsr, extract f_47, extract pull, extract mass, extract g0): The command has no mode rule that joins a share of the kinetic energy per direction, a sign count along a line and "the lowest that fits"; the axisymmetric light solver cannot take the material index at the wavelength of each mode, search over azimuthal orders, or use a different index along the axis.
- Not yet in ENGINE-FEEDBACK.md: passed to the coordinator with the batch report.
- Engine note: mesh: level 2 = 2 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 4 | 739.4 | 1926 | 2026-12-26T14:49:03-08:00 |
| converge | 9 | 583.8 | 1657 | 2026-12-26T15:00:04-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/liu2026m/setup.yaml run` with the inputs in `attempt-1/inputs`.
