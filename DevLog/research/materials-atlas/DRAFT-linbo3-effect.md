# Lithium niobate draft: effect on the simulations (2026-12-26)

Draft: `drafts/linbo3-congruent.yaml` (validates; not active). Script: `draft_linbo3_effect.py` (same folder), which runs copies in a scratch folder. `materials/linbo3-congruent.yaml` is unchanged.

**Result: no evaluation verdict changes. One of five simulations moves: the piezoelectric plate, thickness resonances about 0.9 % lower, from C11. Its printed outputs also change, because they pick modes by number.**

## 1. Before and after

Five files in `sims/` use the material; four are evaluation cases. Every run stayed below 5 minutes and 2 GB.

| Simulation (case) | Output | Present | Draft | Change |
|---|---|---|---|---|
| tfln-rib-air (WO-82) | effective index; group index | 1.894167; 2.290845 | same | 0 |
| tfln-rib-oxide (WO-83) | effective index; group index | 1.912375; 2.265025 | same | 0 |
| tfln-mzm-pushpull (WO-86) | voltage-length product, V cm | 2.2748 | same | 0 |
| tfln-mzm-eo (CP-43) | voltage-length product, V cm; group index | 4.2208; 2.27943 | same | 0 |
| ln-fbar-2d (no case) | mode 18 frequency, GHz | 6.6385 | 6.6409 | +0.04 %, a different mode |
| ln-fbar-2d | mode 18 terminal voltage (relative) | 2.66e12 | 1.21e13 | x 4.5, a different mode |
| ln-fbar-2d | mode 6 frequency, GHz | 6.6135 | 6.6196 | +0.09 %, a different mode |

| Case | Present | Draft |
|---|---|---|
| WO-82, WO-83, WO-86, CP-43 | pass | pass |
| CP-44 | not run: it has no simulation | not run |

**Why four do not move:** each file writes its own values over the library. All four set the index; both modulators also set permittivity and Pockels coefficients. Only the slope of the index with wavelength (group index) comes from the library, and the draft does not change it. `tfln-mzm-eo` therefore still uses r33 = 30.8 pm/V, the 633 nm value, at 1957 nm.

## 2. The piezoelectric plate

The search frequency (6.6229 GHz) and the mode numbers 18 and 6 are fixed in the file, so after a change of C they point to other modes. Like with like:

| Quantity | Present | Draft | Change | Cause |
|---|---|---|---|---|
| Thickness-extension resonance, closed form, GHz | 6.6229 | 6.5656 | -0.87 % | C11 203 to 199.5 GPa |
| Mode 18 with the search moved to the closed form, GHz | 6.6385 | 6.5802 | -0.88 % | C11 |
| Mode with the largest terminal voltage found, GHz | 6.6948 | 6.6319 | -0.94 % | C11 |
| Thickness-shear resonance, closed form, GHz (not an output) | 4.4327 | 4.3277 | -2.4 % | C66 75 to 72.1 GPa and e22 2.5 to 2.39 |

- The mode with the largest terminal voltage is not in the present list of 20 modes: it appears only with the search at 6.689 GHz. The file's label "electrically active" for mode 18 deserves a check, with either material file.
- If the draft is activated: update the search frequency, mode numbers and source text of this file, `validation/mp/references.py`, and the Pockels checks in `packages/materials/test/library.test.ts`.

## 3. Clamped r51 at 633 nm: 28 or 18.2 pm/V

Unclamped = clamped + photoelastic x piezoelectric: `r51(T) - r51(S) = p44 d15 - 2 p41 d22` (Weis and Gaylord eq. 13). With Andrushchak's values: 0.121 x 66.6 + 2 x 0.109 x 20.1 = 12.4, so 31.1 - 12.4 = 18.7 pm/V.

- **Signs.** Everything depends on p41 being negative when d22 is positive. (a) C14 and e22 of one sign reproduce the measured d15 and d22 (67 and 21 pC/N); opposite signs give 58 and 13. (b) The measured r22 difference is +2.6 to +3.4 pm/V. Negative p14 gives +1.8, positive gives -5.1, so p14 is negative. (c) All four signed sources give p41 the same sign as p14. Step (c) is the only one that is not tested by a separate measurement here.
- **Size.** Three photoelastic sets, four piezoelectric sets and three unclamped values (31.1, 32, 33.2) give 13.4 to 20.8. Propagating Andrushchak's stated errors gives 18.6 +- 2.3.
- A clamped 28 would need an unclamped value of at least 40; measured are 31 to 33.
- A first-principles calculation gives a similar difference: 28.6 - 14.9 = 13.7 (rows r_eo--081, 077).
- **Against:** Turner 1966 gives 28 and Kaminow and Johnston 1967 give 28.2 +- 0.5. With p41 positive the relation gives 27.4.

**Confidence (judgement):** high, about 95 %, that 28 is wrong; moderate that the value is within 2 pm/V of 18.2. Kaminow 1980 was not read and would settle it.

## 4. Pockels values at 1550 nm

They are derived: clamped 633 nm value times the measured constant-stress ratio. If the wavelength change is subtracted instead, r51 is 15.0 rather than 16.4 and r22 2.0 rather than 2.7. No clamped bulk measurement at 1550 nm was found. r33 = 28.0 +- 1.5 is the audit's judgement; its inputs give 26.6 to 29.0.
