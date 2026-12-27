# Xu 2020, half-wave voltage of a thin-film lithium niobate modulator (2026-12-26)

**Main run: miss at both lengths, simulated voltage too high (+24.8 % and +17.5 %, limit 10 %).** Nothing was tuned; no input changed after the key was opened. The agent recalled about 3.1 V and 1.9 V from general knowledge before the run, so the test was not strictly blind (`ASSUMPTIONS.md`, hashed before the run).

| Run | r33 pm/V, permittivity | VpiL (V cm) | 7.5 mm, measured 3.1 V | 13 mm, measured 1.9 V |
|---|---|---|---|---|
| **main**, free crystal, 1550 nm | 28.4, 85.2/28.7 | 2.903 | 3.870, +24.8 %, **miss** | 2.233, +17.5 %, **miss** |
| a, clamped, 1550 nm | 28.0, 44.3/27.9 | 2.993 | 3.990, +28.7 %, miss | 2.302, +21.2 %, miss |
| b, library default, free (633 nm values) | 32.2, 85.2/28.7 | 2.560 | 3.413, +10.09 %, miss | 1.969, +3.6 %, pass |
| c, library default, clamped (633 nm values) | 30.8, 44.3/27.9 | 2.720 | 3.626, +17.0 %, miss | 2.092, +10.1 %, miss |
| d, main with r33 27 | 27, 85.2/28.7 | 3.053 | 4.070, +31.3 %, miss | 2.348, +23.6 %, miss |
| d, main with r33 29 | 29, 85.2/28.7 | 2.843 | 3.790, +22.3 %, miss | 2.187, +15.1 %, miss |

Run b comes closest, but its r33 is a 633 nm value; the audit gives 27 to 29 at 1550 nm. This is not evidence for 32.2.

**Convention.** VpiL = lambda / (2 |dn_A - dn_B|), signal-to-ground voltage, length of one arm, no extra factor of 2. Field along +x in arm A, -x in arm B; one crystal axis for both, so the index changes are opposite. The engine integrates the full tensor over the vector mode (n_e^4/n_eff in bulk, not n_e^3).

**Known answer.** Uniform field across bulk plates, mode between metal walls: VpiL within 0.0002 % of lambda n_eff d / (2 n_e^4 r33). The n_e^3 form would be 7.3 % off here. Arms equal and opposite to rounding. It does not test the fringing field.

**Hand estimate**, lambda g / (2 n_e^3 r33) with overlap 1: 2.608 V (-15.9 %) and 1.504 V (-20.8 %) for the main values. Misses in every variant. It needs an overlap from the simulation (0.674 main, 0.663 clamped) and then only repeats the simulated miss.

**Convergence** (VpiL). Remeshed coarser -0.19 %, one refinement +0.12 %; optical window up to 18 x 9 um at most 0.03 %; static domain half or double at most 0.01 %. First-order result and direct re-solve agree within 0.01 % at the graded mesh.

**One change at a time** (VpiL)

| Input | Change |
|---|---|
| r33 alone 30.8 / 28 pm/V | -7.8 / +1.4 % |
| 0.8 um oxide in the gaps instead of air | -4.9 % |
| gap 6.8 / 7.2 um | -3.8 / +3.9 % |
| buried oxide 2 / 3 um | +3.3 / +1.4 % |
| wavelength 1530 / 1570 nm | -1.5 / +1.5 % |
| substrate permittivity 3.9 (stands for quartz) | -1.5 % |
| etch 290 / 310 nm | -1.2 / +1.3 % |
| film 610 / 590 nm, same etch depth | -0.7 / +0.8 % |
| both ribs shifted 0.3 um the same way | -0.4 % |
| metal as ideal conductor in the mode | below 0.01 % |

**What could explain the difference.** The simulation is too high, and no single listed input closes the gap. Together, gap 6.8 um, oxide in the gaps, film 610 nm, etch 290 nm and r33 30.8 give 2.415 V cm (3.22 V, 1.86 V; +3.9 % and -2.2 %). This was run after the key was opened, is not graded, and is a bound, not a prediction: it needs every input at its favourable end, and r33 above the audited range. If the silicon conducts at 100 kHz (resistivity not given), as a floating conductor it raises VpiL by 2.4 %, the wrong way (also run after the key).

**Record problems**
1. The 7.5 mm voltage should probably be 3.2 V (second reader's reading of Fig. 3b). The main run would still miss (+21 %).
2. The key's VpiL for 13 mm is 2.4, but 1.9 V x 1.3 cm is 2.47. Voltages were graded.
3. The 10 % limit is said to cover the Pockels set, but the sets here range from 2.56 to 3.05 V cm.
4. `missing` lacks the silicon resistivity, and its r33 values are for 633 nm.
5. Supplement needed for buried oxide, cover and substrate.

**Engine problems** (none blocking): the mirrored arm cannot represent a sideways mask shift in one run; two runs were combined. The electro-optic bandwidth is not available and was not graded.

**Not checked:** a second solver; sloped electrode walls; electrode level other than on the slab; film-specific tensor; conduction in film or oxide; the neighbouring modulator.

Repeat, from the repo root: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/xu2020/run.ts <stage>`, stages `known`, `hand`, `convergence`, `sensitivity` (1, 1, 82, 100 s); `base` (33 s) refuses to overwrite the first result; then `compare.ts`. Highest memory 1.4 GB (`convergence`).

Later finding, not blind (2026-12-26; the result above is unchanged): the micrograph shows a narrower electrode opening than the design gap used here. See `../GEOMETRY-RECHECK.md`, section 2.
