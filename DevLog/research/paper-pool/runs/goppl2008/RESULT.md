# Goppl 2008, coplanar resonators and finger capacitors: blind result (2026-12-26)

**Frequency: pass, all three lengths with a key value. Loaded Q: miss for 8 and 4 pairs, pass for 6 and 2 pairs.** Nothing was changed after the keys were opened. All four Q values are 20 to 33 % too high, so the coupling capacitance is systematically low.

| Target | Measured | Simulated | Error | Limit | Result | Usual formula |
|---|---|---|---|---|---|---|
| f, 28.449 mm | 2.343 GHz | 2.3713 | +1.21 % | 3 % | pass | 2.1731, -7.3 %, miss |
| f, 14.22 mm | 4.6846 GHz | 4.7442 | +1.27 % | 3 % | pass | 4.3476, -7.2 %, miss |
| f, 8.13 mm | 8.1778 GHz | 8.2979 | +1.47 % | 3 % | pass | 7.6043, -7.0 %, miss |
| fitted permittivity (not independent) | 5.05 | 4.937 | -2.2 % | 6 % | pass | 5.879, +16.4 %, miss |
| Q, 8 pairs | 370 | 494 | +33.4 % | 25 % | **miss** | 204, -45 %, miss |
| Q, 6 pairs | 750 | 900 | +20.0 % | 25 % | pass | 360, -52 %, miss |
| Q, 4 pairs | 1700 | 2190 | +28.9 % | 25 % | **miss** | 820, -52 %, miss |
| Q, 2 pairs | 9800 | 11752 | +19.9 % | 25 % | pass | 3662, -63 %, miss |

Also predicted, no value in the key: 3.5563, 5.9281, 7.1163 GHz for 18.97, 11.38, 9.48 mm.
Against the authors' simulations (report only): permittivity 4.94 against 5.22; coupling capacitance 52.3 against 56.4 fF (8 pairs, -7.3 %) and 24.2 against 26.4 fF (4 pairs, -8.4 %). Ours: 38.2 fF for 6 pairs, 10.1 fF for 2.

**Blindness.** Not strict: the agent model remembered some published values, listed in `RULES.md` before the runs. Rules were fixed without using them.

**Usual formulas.** Line: conformal mapping with parallel partial capacitances for silicon and oxide; it is unsuited to a thin low-permittivity layer under the metal. Fingers: interdigital formula on a silicon half space, without oxide, metal thickness or ground. Forms written from memory, not checked against a source.

**Circuit.** Near its half-wave resonance the open line is a parallel resonator: C = C'l/2, L = 2L'l/pi^2, w0 = 1/sqrt(LC), internal conductance w0 C/Q_int. A series capacitor Cc into R = 50 ohm has admittance 1/(R + 1/(jwCc)) = G* + jwC*, with x = (wCcR)^2, G* = w^2 Cc^2 R/(1+x), C* = Cc/(1+x). Two equal ends: w = 1/sqrt(L(C + 2C*)), Q = w(C + 2C*)/(w0 C/Q_int + 2G*), iterated in w. Line constants: C' = 130.2 pF/m, L' = 421.9 nH/m, 56.9 ohm. The full distributed line gives Q 0.5 to 2.5 % lower (481, 883, 2164, 11690); with the pad capacitance to ground, 1.1 to 1.9 % higher than the accepted values.

**Known answers.** Sheet line on a half space against the exact map: +0.054 %, refined +0.025 %. Infinite comb on a half space, brick grid levels 0 to 4: +4.8, +2.6, +1.6, +0.49, +0.14 %. This is why the 3D value is multiplied by the ratio of the converged to the same-grid 2D section (0.980 at level 1).

**Convergence.** Line: two refinements change f by +0.004 %; doubling the window by 0.0004 %. Fingers: accepted Cc for 2 pairs 10.143, 10.102, 10.089 fF at levels 0, 1, 2 (last step -0.13 %); for 8 pairs 52.48, 52.28 fF at levels 0, 1 (-0.39 %). Level 2 for 8 pairs was not run: it would exceed 2 GB. Doubled box: -0.4 %. The numerical error is far below the misses.

**Inputs, one at a time**

| Change | f | Q, 2 pairs | Q, 8 pairs |
|---|---|---|---|
| oxide -50 / +50 nm | -0.72 / +0.69 % | -5.5 / +5.4 % | -5.2 / +5.1 % |
| line w -0.1 / +0.1 um | +0.04 / -0.04 % | - | - |
| line s -0.1 / +0.1 um | +0.07 / -0.07 % | - | - |
| finger -0.1 / +0.1 um, gap opposite | - | +4.8 / -4.6 % | +4.3 / -4.1 % |
| silicon 11.45 / 11.7 | +0.43 / -0.29 % | +0.8 / -0.5 % | +0.9 / -0.6 % |
| ground distance -30 / +30 % | - | +5.0 / -3.4 % | +0.4 / -0.2 % |
| end gap 2 / 5 um | - | -3.5 / +3.8 % | -2.7 / +2.9 % |
| pad depth 20 um instead of 10 um | - | -2.3 % | -4.6 % |
| 1 nm metal instead of 200 nm | -1.1 % | - | - |

No single listed input removes the Q offset. Measured Q would need Cc about 9 to 16 % higher. The cause was not found.
Penetration depth 43 nm (all faces moved in): L' +1.9 %, f -0.93 % (estimate, not in the main run); it would bring 28.449 mm to about +0.3 %.

**Assumed:** permittivities 11.6 and 3.78 at 20 mK; oxide unetched; no taper; pad bar 10 um deep; ground restarting 6.6 um behind the pad; line snapped to 9.9 um in 3D; coupler loading left out of the frequency.

**Run log.** The first freeze (`frozen-attempt1.json`) failed on a duplicate id before any result; the id was fixed and the inputs hashed again. By mistake a second copy of the sensitivity run was started beside the convergence run, so two heavy processes overlapped for part of the time.

**Record problems.** Pad depth, taper shape and ground behind the pad are not listed as missing in the finger file, yet pad depth moves Q by up to 4.6 %. "Width of the finger block" is not defined.
**Engine problems.** The spec path meshes 3D boxes only with one uniform in-plane size and no edge refinement, so the grid was built by script and passed to the electrostatics kernel; brick cells are first order. The kernel takes `amg-pcg` but returns no iteration count or residual on this path. `t` is a reserved parameter name.

Repeat from the repo root: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/goppl2008/run.ts <stage>`; stages `known` 3 s, `line` 1 s, `fingers` 319 s (1.2 GB), `convergence` 433 s (peak 2.09 GB, 1996 MiB), `sensitivity` 252 s (1.2 GB), `formulas`; then `compare.ts` writes `comparison.csv`.
