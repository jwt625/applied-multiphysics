# Didier 2026, lithium niobate on sapphire modulators near 4 um (2026-12-26)

**Main run: all 11 values pass, with almost no margin on three.** Ten of eleven simulated voltages are too low, by 2 to 13 %; limits are 12 % (1.5 um film) and 15 % (0.9 um film). Nothing was tuned; no input changed after the key was opened. Not strictly blind: the agent had an unchecked memory of about 22 V cm (`ASSUMPTIONS.md`, hashed before the run).

| Film, gap, wavelength (um) | Measured V cm | Main | Error | a, clamped 3390 nm | b, library free |
|---|---|---|---|---|---|
| 1.5, 10.5, 4.0 (text) | 22.4 | 19.91 | -11.1 % | -10.0 % | -23.9 % |
| 1.5, 10, 4.0 | 18.5 | 18.80 | +1.6 % | +3.0 % | -13.0 % |
| 1.5, 10.5, 4.0 (Fig. 3c) | 20.5 | 19.91 | -2.9 % | -1.7 % | -16.8 % |
| 1.5, 11, 4.0 | 21.5 | 21.02 | -2.2 % | -1.1 % | -16.2 % |
| 1.5, 12, 4.0 | 24 | 23.26 | -3.1 % | -2.1 % | -17.0 % |
| 0.9, 13.2, 4.0 | 31.4 | 27.30 | -13.1 % | -12.7 % | -25.5 % |
| 0.9, 15.6, 4.0 | 36 | 33.15 | -7.9 % | -7.7 % | -21.1 % |
| 1.5, 10.5, 3.95 | 21 | 19.49 | -7.2 % | -6.0 % | -20.5 % |
| 1.5, 10.5, 4.0 (Fig. 3d) | 22.5 | 19.91 | -11.5 % | -10.4 % | -24.2 % |
| 1.5, 10.5, 4.3 | 25 | 22.63 | -9.5 % | -8.4 % | -22.5 % |
| 1.5, 10.5, 4.5 | 28 | 24.73 | -11.7 % | -10.6 % | -24.3 % |
| **Result** | | | **11 pass** | 11 pass | 11 miss |

The record's own rule gives a verdict only if the clamped 3390 nm set and the library free set agree. They do not. The main verdict rests on the coordinator's r33 of 27.6 pm/V.

**Line of VpiL against gap, 4.0 um** (error: one standard deviation for +-0.5 V cm per point; for 31.4 V cm this error is assumed)

| Film | | Slope, V cm per um | Intercept, V cm |
|---|---|---|---|
| 1.5 um, 4 gaps | measured | 2.66 +- 0.34 | -7.8 +- 3.7 |
| | main / a / b | 2.23 / 2.22 / 1.91 | -3.5 / -3.2 / -3.0 |
| 0.9 um, 2 gaps | measured | 1.92 +- 0.29 | +6.1 +- 4.3 |
| | main / a / b | 2.44 / 2.42 / 2.09 | -4.9 / -4.5 / -4.2 |

- **1.5 um film: no clear error of scale or offset.** Slope and intercept agree within 1.3 standard deviations. A scale factor of 1.02 or a gap 0.17 +- 0.11 um wider than designed fit equally well, so these four gaps cannot separate the two. Against set b the data need a factor of 1.19; a gap 1.75 um too wide would be the alternative and fits worse.
- **0.9 um film: the intercept disagrees** by 2.6 standard deviations, the slope by 1.8. One factor (1.11) leaves residuals of 1 V cm, twice the reading error. A gap offset alone would have to be 1.4 um, against an expected +-0.2 um. Neither is a credible single cause, and two points cannot test a third.
- A wrong Pockels value would change both films by the same factor. They need 1.02 and 1.11, so r33 alone does not explain both.
- **The measured values limit the test.** The same device (10.5 um, 4.0 um) is 20.5 in one figure and 22.4 to 22.5 in the text and another figure, 9 % apart and more than the reading error. With 22.4 the 1.5 um line would change too.
- From 3.95 to 4.5 um the measured value rises by 33 %, the simulated by 27 %; the reading error of the ratio is about 6 %.

**Guided mode.** TE0 index 1.816 (1.5 um) and 1.741 (0.9 um); etched slab beside the rib 1.692 and 1.678; sapphire 1.675. So the mode is neither cut off nor leaking, but the thin slab itself is close to cut-off. Energy in the sapphire 18 and 38 %. Less than 0.03 % lies beyond the electrode edges; electrodes as ideal conductors in the mode change VpiL by 0.01 %.

**Known answer.** Uniform field across bulk plates at 4 um: VpiL within 0.0002 % of the closed form. It does not test the fringing field.

**Hand estimate**, lambda g / (2 n_e^3 r33): 8.8 V cm at 10.5 um, 55 to 65 % too low everywhere. With the closed-form field of flat coplanar strips (0.63 V/g): 14.0, still 28 to 44 % too low. It needs the overlap from the simulation (0.44 and 0.40), because the high-permittivity rib pushes the field out and part of the light is in the sapphire.

**Convergence** (VpiL): one mesh refinement +0.10 and +0.08 %; larger optical window 0.00 %; static domain half or double 0.00 %.

**One change at a time** (VpiL, 1.5 um film at 10.5 um / 0.9 um film at 13.2 um)

| Input | Change |
|---|---|
| etch 0.96 / 1.0 um instead of 0.92 (1.5 um film) | +3.8 / +7.9 % |
| electrodes on the sapphire instead of on the slab | -3.5 / -2.4 % |
| r33 +1 pm/V | -3.4 / -3.5 % |
| gap +0.2 um | +2.2 / +1.7 % |
| film 10 nm thinner, same etch depth | +0.8 / +1.7 % |
| etch 10 nm deeper | +0.9 / +0.9 % |
| both ribs shifted 0.3 / 1 um the same way | -0.2, -1.9 / -0.1, -1.4 % |
| signal width 10 / 60 um | +1.0, -0.6 / +1.5, -0.9 % |
| ground width 10 um | +0.4 / +0.6 % |
| r-plane sapphire, two in-plane directions | 0.0, -0.3 / -0.2, -1.1 % |

Etch depth matters most: the paper gives both 0.92 and about 1 um. An etch of 1.0 um would give 21.5 V cm at 10.5 um, between the two measured values.

**Record problems**
1. The key holds 20.5, 22.4 and 22.5 V cm for the same device; two should not count as extra passes.
2. Reading error of 31.4 V cm is not stated.
3. The blind file does not say where the electrodes stand; the widths need the supplement.
4. The 12 % limit is narrower than the spread between Pockels sets (b is 14 % below the main run).

**Engine problems** (none blocking): the mirrored arm cannot represent a sideways mask shift in one run (two runs combined), and does not accept a tilted optical axis in the substrate (a scalar index was used for one r-plane case). The library has no sapphire index, and its sapphire permittivity is a model input without a named measurement.

**Not checked:** a second solver; the paper itself; its mode area (definition not given); optical loss of sapphire and gold; sloped electrode walls; film-specific constants; conduction at 100 kHz. r51 of 29.0 pm/V is a 1550 nm value. Index fits end at 5.0 um, 0.5 um above the longest wavelength.

Repeat, from the repo root: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/didier2026/run.ts <stage>`, stages `known`, `hand`, `convergence`, `sensitivity`; `base` refuses to overwrite the first result; then `compare.ts`. About 1.5 min per long stage; highest memory 1.8 GB (`convergence`).
