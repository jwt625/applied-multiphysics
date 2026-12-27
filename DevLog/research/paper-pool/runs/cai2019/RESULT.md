# Cai 2019, lithium niobate rib leakage through the buried oxide: blind result (2026-12-26)

**Pass on all four targets; the limit on the measured ones (factor 2.5) is loose.** Nothing was changed after the key was opened. No measured value was seen or remembered before.

## 1. Anisotropic index with absorbing layers: works
Leaky slab (film 500 nm, oxide, substrate, air) against its exact complex index: isotropic, lithium niobate, and a strong case (1.9 / 2.5), optic axis along z, x or y, both polarisations, layers stacked along y and along x (28 cases, 0.028 to 322 dB/cm). **Loss within 0.008 % in every case.** The slab does not test a corner where two layers overlap; the rib does, through the tunnelling estimate below (0.6 % or better).

Smallest loss resolved: with no substrate (true loss 0) the rib gives 4 to 6e-7 dB/cm; allow 1e-6 dB/cm.

Trap: with the top layer 0.7 um above the film and 0.5 um thick, every loss was too high by 1.7e-3 (TE) or 2.3e-3 dB/cm (TM), at all three meshes and without a warning. At 1.0 um distance and 1 um thickness it is gone. Found on the slab before the rib setup was fixed.

## 2. Paper comparison

| Target (dB/cm) | Width | Reference | Simulated | Error | Limit | Result | Uniform-film formula |
|---|---|---|---|---|---|---|---|
| Measured loss, 1 um minus 2 um oxide | 1 um | 2.23 +/- 0.5 | 2.711 | +22 % | factor 2.5 | pass | 0.798, miss |
| same | 2 um | 1.48 +/- 0.4 | 1.020 | -31 % | factor 2.5 | pass | 0.798, pass |
| Authors' calculation, 1 um oxide | 1 um | 2 to 3 (2.5 used) | 2.711 | +8 % | 30 % | pass | 0.798, miss |
| same | 2 um | about 1 | 1.020 | +2 % | 30 % | pass | 0.798, pass |

Leakage at 1 / 1.5 / 2 um oxide: 2.71 / 0.0197 / 1.46e-4 dB/cm (1 um wide), 1.02 / 0.00475 / 2.2e-5 dB/cm (2 um wide). All are below the measured totals (3 / 0.94 / 0.77 and 1.85 / 0.59 / 0.37).

Not explained by leakage: the measured 1.5 minus 2 um differences are 0.17 and 0.22 dB/cm, simulated 0.02 and 0.005. The 1 um to 2 um width ratio of the measured differences is 1.5, simulated 2.7 (about 1.6 standard errors apart).

## 3. Setup
Y-cut film and substrate, light along crystal Z: E_x and E_y see n_o, E_z sees n_e, no off-diagonal term. Indices from `materials/` at 1550 nm. Half section with a mirror; absorbing layers on the four outer sides. Mode rule fixed before the run (`assumptions.yaml`): start from the quasi-TE fundamental without substrate, then take the leaky mode within 0.02 in index with the largest energy in the rib. The other modes found had almost no energy there.

**Convergence** (1 and 2 um oxide, both widths): last mesh step 0.001 % at 1 um and 0.2 % at 2 um. Window, layer thickness (1 to 2.5 um) and strength (1.5 to 5): at most 0.08 % at 1 um oxide and 3 % at 2 um.

**Tunnelling estimate** (bound mode without substrate, split into plane waves, each matched exactly to the anisotropic substrate; no absorbing layer, but the bound mode is from the same engine): 2.712 / 0.0197 / 1.457e-4 and 1.020 / 0.00475 / 2.23e-5 dB/cm.

**Input sensitivity** (loss at 1 um oxide, ratio to base)

| Input | 1 um wide | 2 um wide |
|---|---|---|
| oxide -50 / +50 nm | 1.64 / 0.61 | 1.71 / 0.58 |
| wall 60 deg, width kept at the top / at the bottom | 0.68 / 1.51 | 0.95 / 1.06 |
| film -20 / +20 nm (etch depth kept) | 1.26 / 0.81 | 1.24 / 0.81 |
| etch depth -20 / +20 nm | 0.96 / 1.04 | 1.00 / 1.00 |
| n_o +0.01 / oxide index +0.01 (our step) | 0.89 / 1.09 | 0.89 / 1.09 |
| n_e +0.01 / isotropic n_o | 0.99 / 0.91 | 1.00 / 0.97 |

The anisotropy moves the paper result by 3 to 9 % only, so the slab, not this paper, tests it.

## 4. Problems
Record: (1) the measured difference holds about 0.2 dB/cm that is not leakage; (2) factor 2.5 lets a uniform film pass at 2 um width; (3) the calculated target is a contour reading, "2 to 3"; (4) wall angle and indices are not given, and the wall angle matters at 1 um width.
Engine (nothing blocking): (1) no warning when an absorbing layer is too close or too thin for a weakly leaking mode; (2) leaky modes need a separate bound solve and a selection rule, since the nearest modes are mostly layer modes; (3) memory: about 0.2 million unknowns reached 1.8 GB over six solves in one process, and solves slowed from 22 to 125 s near the heap limit.

Not checked: 100 um bend, scattering loss, 45 degree propagation, wavelength dependence, an independent two-dimensional solver.

## 5. Repeat
From the repo root: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/cai2019/run.ts <stage>`; stages `slab` (18 s), `base` (338 s, 1.8 GB), `tunnelling` (5 s), `convergence <width> <oxide>` (70 to 208 s, 1.8 GB), `sensitivity <width>` (144 to 175 s, 1.1 GB); then `compare.ts`.
Inputs were hashed in `frozen.json` before the first rib run; first result: `first-result.json`. `run-frozen.ts.txt` is the hashed script. Afterwards `run.ts` changed only in the mesh level and splitting of the later stages, to stay under 2 GB. `tunnelling.ts` and `setup-slab.yaml` were not hashed.

Later finding, not blind (2026-12-26; the result above is unchanged): a second reading of the contour plot gives about 3 dB/cm for the calculated leakage at 1 um oxide and 1 um width, instead of 2.5; the pass holds. See `../PAIR-RECORD-DIFFERENCES.md`.
