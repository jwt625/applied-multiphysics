# Stack of plastic pipes, fall of the transmitted microwave power with every row

J. M. Hickmann, D. Solli, C. F. McCormick, R. Plambeck, R. Y. Chiao, Microwave measurements of the photonic bandgap in a two-dimensional photonic crystal slab, arXiv physics/0209059 (2002), doi 10.1063/1.1518162

**0 of 2 graded targets are within the limit.** Frozen 2026-12-26T23:45:36-08:00; key opened 2026-12-26T23:56:25-08:00.

Both polarisations show a stop band where the pipe crystal should have one, and its centre and width are close to the report, but those two were known to the runner beforehand and do not count. The power falls about twice as fast with every row as reported: 2.93 against 5.2 rows and 3.99 against 8.1 rows for a fall to 1/e.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Logarithm of the mean transmitted power, 6 rows, field across the pipes | 1 |  |  | -1.3381 |  |  | reported |  |  |
| Logarithm of the mean transmitted power, 9 rows, field across the pipes | 1 |  |  | -2.4055 |  |  | reported |  |  |
| Logarithm of the mean transmitted power, 12 rows, field across the pipes | 1 |  |  | -3.4433 |  |  | reported |  |  |
| Logarithm of the mean transmitted power, 15 rows, field across the pipes | 1 |  |  | -4.4034 |  |  | reported |  |  |
| Rows for a fall of the power to 1/e, field across the pipes | 1 | 5.2 | measured | 2.9315 | -43.62 | 25 % | miss |  |  |
| Logarithm of the mean transmitted power, 6 rows, field along the pipes | 1 |  |  | -0.73655 |  |  | reported |  |  |
| Logarithm of the mean transmitted power, 9 rows, field along the pipes | 1 |  |  | -1.4339 |  |  | reported |  |  |
| Logarithm of the mean transmitted power, 12 rows, field along the pipes | 1 |  |  | -2.201 |  |  | reported |  |  |
| Logarithm of the mean transmitted power, 15 rows, field along the pipes | 1 |  |  | -2.9887 |  |  | reported |  |  |
| Rows for a fall of the power to 1/e, field along the pipes | 1 | 8.1 | measured | 3.9874 | -50.77 | 25 % | miss |  |  |
| Smallest transmitted power from 7 to 16 GHz, 6 rows, field across the pipes | 1 |  |  | 0.17983 |  |  | reported |  |  |
| Smallest transmitted power from 7 to 16 GHz, 9 rows, field across the pipes | 1 |  |  | 0.047308 |  |  | reported |  |  |
| Smallest transmitted power from 7 to 16 GHz, 12 rows, field across the pipes | 1 |  |  | 0.011582 |  |  | reported |  |  |
| Centre of the range where the power falls with every added row, field across the pipes | GHz | 11 | measured | 11.275 | +2.50 | 25 % | reported |  |  |
| Width of the range where the power falls with every added row, field across the pipes | GHz | 1.5 | measured | 1.85 | +23.33 | 25 % | reported |  |  |
| Smallest transmitted power from 7 to 16 GHz, 6 rows, field along the pipes | 1 |  |  | 0.39126 |  |  | reported |  |  |
| Smallest transmitted power from 7 to 16 GHz, 9 rows, field along the pipes | 1 |  |  | 0.17864 |  |  | reported |  |  |
| Smallest transmitted power from 7 to 16 GHz, 12 rows, field along the pipes | 1 |  |  | 0.074198 |  |  | reported |  |  |
| Centre of the range where the power falls with every added row, field along the pipes | GHz | 10.5 | measured | 10.675 | +1.67 | 25 % | reported |  |  |
| Width of the range where the power falls with every added row, field along the pipes | GHz | 1 | measured | 1.25 | +25.00 | 25 % | reported |  |  |

Simple formula: The blind file asks for none and none was made.


Uncertainty of the reference: Centre of the range where the power falls with every added row, field along the pipes: not stated; Width of the range where the power falls with every added row, field along the pipes: about 0.25.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| lnT_along plain plate of the plastic, 20 mm thick, at 11 GHz (Airy) | 1 | -0.1831277 | -0.1830824 | -0.0247 | 0.001 |
| lnT_across plain plate of the plastic, 20 mm thick, at 11 GHz (Airy) | 1 | -0.1831277 | -0.1830777 | -0.0273 | 0.001 |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| decay_across | 1 | 2.93332, 2.931506, 2.931039 | -0.0159 % | 1 % | 2 | 2.930876 |
| decay_along | 1 | 3.988596, 3.987418, 3.987223 | -4.9e-3 % | 1 % | 2.6 | 3.987184 |

## What the result depends on
| Change | decay_across, % | decay_along, % |
|---|---|---|
| d_out = 12.5 | +25.59 | +18.63 |
| d_out = 12.65 | -8.12 | -6.05 |
| wave along the rows of touching pipes (a layer is then one row across the beam, 6.35 mm apart) | -168516.48 | +206998.11 |
| absorbing layers 40 mm away and 40 mm thick | +4.6e-5 | +2.5e-3 |

## Assumed
- Direction of the wave, pipe diameter on the grid, permittivity without loss and the four stacks as fixed in the blind file; mean of the power over the band at steps of 0.05 GHz for each stack, then a straight line through the logarithms at 6, 9, 12 and 15 rows.
- Centre and width of the stop band are reported only; their limit in the table has no meaning for the result.
- No sourced loss tangent of the plastic was at hand, so loss was not varied.
- No published value of this paper was remembered; the averaging bands in the blind file show roughly where the band lies.

## To note
- Nothing was flagged.
Both graded values miss: 2.93 against 5.2 rows (-43.6 %) and 3.99 against 8.1 rows (-50.8 %). The cause is open. The mesh (below 0.02 %), the absorbing layers (below 0.01 %) and the pipe diameter within its range (-8 to +26 %) do not explain it. Seen only after the key was open: twice the simulated values, 5.86 and 7.97 rows, are 13 % above and 1.6 % below the reported ones. A length for the field amplitude would fit these numbers, but the wording of the paper contradicts it: a second reader found "1/e power decay length", given in layers (arXiv copy, p. 4). It is not a cause. Also not modelled: beam of finite width and pipes of finite length, whose stray power would make the measured fall slower.

### Not blind: other ways to average and to fit
Computed 2026-12-27, after the key was open, from the stored powers of the 7 to 16 GHz sweep (`details/`, element size 1); no new solve. The first line gives back the graded values. The paper does not state whether the band mean is of the power or of its value in dB, how the fit is weighted, or which numbers of rows were used (second reader). Rows for a fall to 1/e, in brackets the difference from the reported 5.2 and 8.1:

| Rows in the fit | Across, mean power | Across, mean in dB | Along, mean power | Along, mean in dB |
|---|---|---|---|---|
| 6, 9, 12, 15 (graded choice) | 2.93 (-44 %) | 2.50 (-52 %) | 3.99 (-51 %) | 3.83 (-53 %) |
| 6, 9, 12 | 2.85 (-45 %) | 2.53 (-51 %) | 4.10 (-49 %) | 3.97 (-51 %) |
| 9, 12, 15 | 3.00 (-42 %) | 2.46 (-53 %) | 3.86 (-52 %) | 3.68 (-55 %) |
| 6, 9 | 2.81 (-46 %) | 2.58 (-50 %) | 4.30 (-47 %) | 4.21 (-48 %) |
| 12, 15 | 3.12 (-40 %) | 2.45 (-53 %) | 3.81 (-53 %) | 3.60 (-56 %) |
| 0 (full power), 6, 9, 12, 15 | 3.36 (-35 %) | 2.99 (-43 %) | 4.98 (-39 %) | 4.83 (-40 %) |
| 0 (full power), 6 | 4.48 (-14 %) | 4.37 (-16 %) | 8.15 (+0.6 %) | 8.08 (-0.2 %) |

The mean in dB makes both lengths shorter, so it does not explain the miss. Every set of stacks between 6 and 15 rows stays 40 to 56 % too short. Only the fall from full power to 6 rows comes near the reported values; nothing in the paper is known to support that reading. The cause stays open.

## Gaps
- Paper-specific code `hook.ts` (extract lnT_across_6, extract lnT_across_9, extract lnT_across_12, extract lnT_across_15, extract lnT_along_6, extract lnT_along_9, extract lnT_along_12, extract lnT_along_15, extract sweep_across_6, extract sweep_across_9, extract sweep_across_12, extract centre_across, extract width_across, extract sweep_along_6, extract sweep_along_9, extract sweep_along_12, extract centre_along, extract width_along): No transmitted power for a periodic cell under a plane wave (reflection and transmission coefficients), no mean over a frequency sweep, and no quantity that compares several solves frequency by frequency.
No transmitted and reflected power of a periodic cell under a plane wave, no mean over a frequency sweep, no quantity that compares several solves frequency by frequency.
- Engine note: materials: library values evaluated at lambda = c0 / f for each of the 21 frequencies
- Engine note: periodic cell: Bloch wave vector (1.34750e-14, -220.064) 1/m at the first frequency (from the plane wave); reduced system solved by an envelope LU
- Engine note: scattering width: not computed in a periodic cell
- Engine note: materials: library values evaluated at lambda = c0 / f for each of the 11 frequencies
- Engine note: periodic cell: Bloch wave vector (1.31542e-14, -214.824) 1/m at the first frequency (from the plane wave); reduced system solved by an envelope LU
- Engine note: materials: library values evaluated at lambda = c0 / f for each of the 181 frequencies
- Engine note: periodic cell: Bloch wave vector (8.98334e-15, -146.709) 1/m at the first frequency (from the plane wave); reduced system solved by an envelope LU
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 16 | 261.1 | 1007 | 2026-12-26T23:50:02-08:00 |
| converge | 24 | 249.4 | 1257 | 2026-12-26T23:53:41-08:00 |
| vary | 40 | 171 | 766 | 2026-12-26T23:56:06-08:00 |

Engine @amp/physics 0.0.1, commit 5b59c0b, source 2110abd9f0e2, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/hickmann2002/setup.yaml run` with the inputs in `attempt-1/inputs`.

## Later note, 2026-12-27 11:18 PST (not blind; everything above is unchanged, 0 of 2)
The figures of the journal version (J. Appl. Phys. 92, 6918, 2002) were read by two readers independently. The insets of Fig. 2 (p. 6919), to which the authors fitted their lengths, show the field amplitude and not the power: they equal 10^(dB/20) of the curves of the same figure. The printed 5.2 and 8.1 rows are therefore amplitude lengths, although the text calls them power lengths; as power lengths they are 2.6 and 4.05, against 2.93 (+13 %) and 3.99 (-2 %) here. This explains the factor of two. It replaces "The cause is open" and "It is not a cause" above.

A smaller difference remains, cause open: at 12 rows the mean power here is 0.032 (across) and 0.111 (along), the curves of Fig. 2 give 0.012 and 0.066 (+-0.5 dB). The direction of the wave is still an assumption; the sketch in Fig. 1 (p. 6918) shows it along the rows of touching pipes, where the model has no clear fall. Details: `GEOMETRY-RECHECK.md`, section 8.
