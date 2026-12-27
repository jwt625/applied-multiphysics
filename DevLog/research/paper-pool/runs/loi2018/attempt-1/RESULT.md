# InP lasers printed on nine attach layers and substrates, thermal impedance

R. Loi et al., Thermal Analysis of InP Lasers Transfer Printed to Silicon Photonics Substrates, J. Lightwave Technol. 36(24), 5935-5941 (2018), doi 10.1109/JLT.2018.2881179

**10 of 15 graded targets are within the limit.** The simple formula is within it for 0 of 15. Frozen 2026-12-26T14:39:37-08:00; key opened 2026-12-26T14:41:11-08:00.

Seven of nine rows and three of six differences to bare silicon are within the limit. All rows are high, from +1.6 % on bare silicon to +21 % on the thick oxide of the SOI wafer; the thick, poorly conducting layers are the worst. The simple formula fails everywhere, so these limits do test the simulation.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| InP wafer, InAlAs release layer 0.5 um | K/W | 57 | measured | 62.028 | +8.82 | 15 % | pass | 87.523 | +53.55 |
| Silicon, no attach layer | K/W | 38 | measured | 38.588 | +1.55 | 15 % | pass | 47.772 | +25.72 |
| Ti and gold 0.16 um on silicon | K/W | 37 | measured | 38.144 | +3.09 | 15 % | pass | 47.935 | +29.55 |
| Oxide 50 nm on silicon | K/W | 43 | measured | 44.452 | +3.38 | 15 % | pass | 59.303 | +37.91 |
| Oxide 1 um on silicon | K/W | 79 | measured | 90.976 | +15.16 | 15 % | miss | 278.39 | +252.39 |
| Silicon 0.22 um on oxide 2 um on silicon | K/W | 94 | measured | 113.47 | +20.72 | 15 % | miss | 512.58 | +445.30 |
| BCB 50 nm on silicon | K/W | 56 | measured | 58.332 | +4.16 | 15 % | pass | 103.44 | +84.71 |
| BCB 1.2 um on silicon | K/W | 206 | measured | 228.66 | +11.00 | 15 % | pass | 1383.8 | +571.73 |
| BCB 60 nm on aluminium nitride | K/W | 52 | measured | 57.145 | +9.89 | 15 % | pass | 107.62 | +106.96 |
| InP wafer, InAlAs release layer 0.5 um, minus bare silicon | K/W | 19 | derived | 23.441 | +23.37 | 10 K/W | pass | 39.75 | +109.21 |
| Ti and gold 0.16 um on silicon, minus bare silicon | K/W |  |  | -0.44355 |  |  | reported | 0.16245 |  |
| Oxide 50 nm on silicon, minus bare silicon | K/W |  |  | 5.8646 |  |  | reported | 11.531 |  |
| Oxide 1 um on silicon, minus bare silicon | K/W | 41 | derived | 52.388 | +27.78 | 10 K/W | miss | 230.62 | +462.48 |
| Silicon 0.22 um on oxide 2 um on silicon, minus bare silicon | K/W | 56 | derived | 74.885 | +33.72 | 10 K/W | miss | 464.81 | +730.02 |
| BCB 50 nm on silicon, minus bare silicon | K/W | 18 | derived | 19.744 | +9.69 | 10 K/W | pass | 55.666 | +209.25 |
| BCB 1.2 um on silicon, minus bare silicon | K/W | 168 | derived | 190.08 | +13.14 | 19 K/W | miss | 1336 | +695.23 |
| BCB 60 nm on aluminium nitride, minus bare silicon | K/W | 14 | derived | 18.557 | +32.55 | 8.5 K/W | pass | 59.848 | +327.49 |
| InP wafer, InAlAs release layer 0.5 um, mean over the active stripe | K/W |  |  | 60.952 |  |  | reported |  |  |
| Silicon, no attach layer, mean over the active stripe | K/W |  |  | 37.616 |  |  | reported |  |  |
| Ti and gold 0.16 um on silicon, mean over the active stripe | K/W |  |  | 37.182 |  |  | reported |  |  |
| Oxide 50 nm on silicon, mean over the active stripe | K/W |  |  | 43.393 |  |  | reported |  |  |
| Oxide 1 um on silicon, mean over the active stripe | K/W |  |  | 89.752 |  |  | reported |  |  |
| Silicon 0.22 um on oxide 2 um on silicon, mean over the active stripe | K/W |  |  | 112.31 |  |  | reported |  |  |
| BCB 50 nm on silicon, mean over the active stripe | K/W |  |  | 57.179 |  |  | reported |  |  |
| BCB 1.2 um on silicon, mean over the active stripe | K/W |  |  | 227.32 |  |  | reported |  |  |
| BCB 60 nm on aluminium nitride, mean over the active stripe | K/W |  |  | 55.984 |  |  | reported |  |  |

Simple formula: Heat spreads at 45 degrees from the 2.5 um stripe; ln((w + 2 t)/w)/(2 k) for the coupon below the stripe and for the substrate, t/(k w) for a film with w = 2.5 um + 2 x 1.615 um; per 0.5 mm length, times 0.925.


Uncertainty of the reference: BCB 60 nm on aluminium nitride: stated per row; BCB 60 nm on aluminium nitride, minus bare silicon: combined stated errors 5, 5, 5, 5, 9.5, 4.2 K/W; whether the paper gives one standard deviation is not stated.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| layers with a cosine heat flux of 60 um period on top, two films on silicon | K | 2.665724 | 2.665722 | -8.9e-5 | 0.2 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| inp | K/W | 61.96897, 62.01454, 62.02824 | +0.0221 | 1.7 | 62.03414 |
| bare | K/W | 38.54712, 38.57729, 38.58753 | +0.0266 | 1.6 | 38.5928 |
| au | K/W | 38.10913, 38.13406, 38.14398 | +0.0260 | 1.3 | 38.15054 |
| ox50 | K/W | 44.40793, 44.4422, 44.45214 | +0.0224 | 1.8 | 44.45619 |
| ox1000 | K/W | 90.81742, 90.90907, 90.97563 | +0.0732 | 0.46 | 91.15235 |
| soi | K/W | 113.3226, 113.4125, 113.4728 | +0.0532 | 0.57 | 113.5965 |
| bcb50 | K/W | 58.26007, 58.31305, 58.33186 | +0.0323 | 1.5 | 58.34221 |
| bcb1200 | K/W | 228.1811, 228.3859, 228.6649 | +0.1222 | 0.45 | 229.4354 |
| aln | K/W | 57.07196, 57.12485, 57.14485 | +0.0350 | 1.4 | 57.15701 |

## What the result depends on
| Change | inp, % | bare, % | au, % | ox50, % | ox1000, % | soi, % | bcb50, % | bcb1200, % | aln, % | d_inp, % | d_ox1000, % | d_soi, % | d_bcb50, % | d_bcb1200, % | d_aln, % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| share_opt = 0 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 | +8.11 |
| share_opt = 0.3 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 | -24.32 |
| W = 500[um] | +6.69 | +12.33 | +12.48 | +10.71 | +5.24 | +8.98 | +8.16 | +2.08 | +10.40 | -2.60 | +0.01 | +7.25 | +0.01 | +1.9e-3 | +6.37 |
| W = 5000[um] | -0.01 | -0.09 | -0.09 | -0.08 | -0.03 | -0.27 | -0.06 | -0.01 | -0.20 | +0.12 | +0.01 | -0.37 | +0.01 | +3.9e-3 | -0.42 |
| h_ridge = 1[um] | +0.01 | +0.02 | +0.02 | +0.02 | +0.02 | +0.01 | +0.02 | +0.01 | +0.02 | +2.2e-3 | +0.01 | +2.9e-3 | +0.01 | +0.01 | +0.01 |
| h_ridge = 2[um] | -9.1e-4 | -8.6e-4 | -2.2e-3 | -2.1e-3 | +3.6e-3 | -8.3e-4 | -1.7e-3 | +2.2e-4 | -1.1e-3 | -1.0e-3 | +0.01 | -8.2e-4 | -3.4e-3 | +4.3e-4 | -1.6e-3 |
| flat coupon, 1.721 um thick outside the ridge | +0.92 | +0.40 | +0.39 | +0.60 | +3.35 | +3.30 | +1.71 | +1.27 | +1.94 | +1.77 | +5.53 | +4.80 | +4.28 | +1.45 | +5.15 |

## Assumed
- 7.5 % of the electrical power leaves as light (middle of 5 to 10 %, an estimate)
- Substrate 2 mm wide, insulated sides and top
- No resistance of heat sink, paste or printed interfaces; the devices sat on a copper heat sink with paste
- Whole coupon InP with 68 W/(m K); ridge 1.5 um high; no metal, no oxide
- Titanium counted as gold (0.16 um in all)
- Attach layers end 30 um beside the coupon; the insulating top beyond them loses no heat
- Cross-section, no heat flow along the laser; the size of this is given by the separate 3D run (setup-3d.yaml)
- No measured value was known to the runner before the run

## To note
- Places in the key given after it was opened (values unchanged): inp, bare, au, ox50, ox1000, soi, bcb50, bcb1200, aln, d_inp, d_ox1000, d_soi, d_bcb50, d_bcb1200, d_aln.
- Misses: 1 um oxide (+15.2 %, limit 15 %), silicon on 2 um oxide (+20.7 %), and the differences for 1 um oxide (+11.4 K/W), silicon on oxide (+18.9 K/W) and 1.2 um BCB (+22.1 K/W, limit 19). Bare silicon is right to 1.6 % and all thick, poorly conducting layers are too high, so the excess is in how heat crosses or spreads above these layers. Thinner layers, a higher layer conductivity or a coupon that spreads heat better (metal is left out) would each lower it. None was tested: cause open.
- End effect (setup-3d.yaml, bare silicon): 35.9 K/W in 3D against 38.6 K/W without heat flow along the laser, -7 %. With it, bare silicon would be about 6 % low instead of 1.6 % high. So the good agreement of that row rests partly on errors that cancel. It was not solved in 3D for the other rows.
- What matters: optical share 0 to 30 % moves every row by +8 to -24 %; a substrate 0.5 mm wide adds 2 to 12 %, 5 mm changes less than 0.3 %; ridge height has no effect; a flat coupon adds 0.4 to 3.3 %.
- Hint in the blind file: the limits of the differences are absolute (10, 19, 8.5 K/W), which hints at the size of the results. This was known before the run and nothing was chosen from it.
- The first comparison read the wrong column of the key (the uncertainty). key-map.yaml gives the right one; no simulated value changed.
- Not checked: how far the attach layers must reach beside the coupon (30 um here), the reading error of the ridge position (+/-2 um).

## Gaps
- No paper-specific code.
- In a key row `[value, uncertainty]` the command takes the last cell, the uncertainty, without a warning (`packages/eval/src/repro/compare.ts:44`).
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 9 | 10.7 | 544 | 2026-12-26T14:39:50-08:00 |
| converge | 27 | 22.2 | 544 | 2026-12-26T14:40:06-08:00 |
| vary | 72 | 42.6 | 298 | 2026-12-26T14:41:06-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/loi2018/setup.yaml run` with the inputs in `attempt-1/inputs`.
