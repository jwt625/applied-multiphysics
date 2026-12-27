# Lane log: measured examples as shared models (lane A of DevLog-082)

## Plan (2026-12-26 14:01 PST)
- [x] MEAS-004 end to end: `sims/si-wire-on-pillar.yaml`, targets as `{sim, params, study}`, record written by script
- [x] Record script `packages/eval/scripts/measured-record.ts` + test: runs the CLI for the named cases (or reads a saved `--json` output) and writes `eval/measured/<case>.json` (`amp-measured/0`)
- [x] MEAS-001, 002, 003, 005, 006, 007, 008 to shared models; before/after per target
- [x] New cases: Xu 2020, Didier 2026, Moldover 1988, with frozen limits and verdicts
- [x] Added by the coordinator: steel bars (bending, lengthwise, twisting), final working mesh only, under 2 GB; a subset by default if slow, the rest as a separate case
- [x] eval/README.md section; loader, eval and sims tests; every MEAS case once through the CLI

Method: run every case unchanged first (baseline), then replace each embedded model by a reference to the shared file. Physical inputs, mesh and limits are copied by script, not retyped. Originals are kept in the scratch folder.

## Log

- 2026-12-26 14:08 PST: MEAS-001 to 008 moved to nine shared models (MEAS-003 has two, because the geometry differs: metal heater above a strip, doped strips beside a rib). Records written. Same verdict on all targets. Largest relative change: 3e-6 (MEAS-007), all others at round-off.
- MEAS-007 before: 13 models with 1 to 9 films. Now one model with all nine films meshed and a parameter n_films; films not yet present have 1e-9 of their stiffness.
- MEAS-004: the search frequency is now the thin-plate formula inside the model instead of a typed number per target. MEAS-001: TE and TM are two studies of one model.

### Before and after per target

| Case | Target | Unit | Before | After | Relative change | Verdict before | Verdict after |
|---|---|---|---|---|---|---|---|
| MEAS-001 | ng_TE_1270 | 1 | 4.181308 | 4.181308 | 0.0e+0 | pass | pass |
| MEAS-001 | ng_TE_1485 | 1 | 4.261313 | 4.261313 | 0.0e+0 | fail | fail |
| MEAS-001 | ng_TE_1500 | 1 | 4.269293 | 4.269293 | 0.0e+0 | pass | pass |
| MEAS-001 | ng_TE_1550 | 1 | 4.297592 | 4.297592 | 0.0e+0 | pass | pass |
| MEAS-001 | ng_TE_1620 | 1 | 4.342036 | 4.342036 | 0.0e+0 | pass | pass |
| MEAS-001 | ng_TE_1631 | 1 | 4.349411 | 4.349411 | 0.0e+0 | pass | pass |
| MEAS-001 | ng_TM_1250 | 1 | 5.033426 | 5.033426 | 0.0e+0 | pass | pass |
| MEAS-001 | ng_TM_1300 | 1 | 5.048248 | 5.048248 | 0.0e+0 | pass | pass |
| MEAS-001 | ng_TM_1350 | 1 | 5.007935 | 5.007935 | 0.0e+0 | pass | pass |
| MEAS-001 | ng_TM_1480 | 1 | 4.466042 | 4.466042 | 0.0e+0 | info | info |
| MEAS-001 | ng_TM_1510 | 1 | 4.239729 | 4.239729 | 0.0e+0 | info | info |
| MEAS-002 | R_7um | mohm | 49.64185 | 49.64185 | 0.0e+0 | pass | pass |
| MEAS-002 | R_9um | mohm | 27.35194 | 27.35194 | 0.0e+0 | pass | pass |
| MEAS-002 | R_11um | mohm | 17.2911 | 17.2911 | 0.0e+0 | pass | pass |
| MEAS-002 | R_13um | mohm | 11.91007 | 11.91007 | 0.0e+0 | pass | pass |
| MEAS-002 | C_7um | pF | 0.1031051 | 0.1031051 | 0.0e+0 | pass | pass |
| MEAS-002 | C_9um | pF | 0.135 | 0.135 | 0.0e+0 | info | info |
| MEAS-002 | C_11um | pF | 0.1668756 | 0.1668756 | 0.0e+0 | pass | pass |
| MEAS-002 | C_13um | pF | 0.1987411 | 0.1987411 | 0.0e+0 | fail | fail |
| MEAS-002 | C_ratio_13_7 | 1 | 1.927558 | 1.927558 | 0.0e+0 | fail | fail |
| MEAS-003 | Ppi_tin | mW | 32.30534 | 32.30534 | 0.0e+0 | pass | pass |
| MEAS-003 | Ppi_tin_paper_model | mW | 32.30534 | 32.30534 | 0.0e+0 | pass | pass |
| MEAS-003 | Ppi_npp | mW | 25.38475 | 25.38475 | 0.0e+0 | pass | pass |
| MEAS-003 | Ppi_npp_paper_model | mW | 25.38475 | 25.38475 | 0.0e+0 | pass | pass |
| MEAS-003 | die_Ppi_tin | mW | 30.23433 | 30.23433 | 0.0e+0 | info | info |
| MEAS-003 | die_ratio50_tin | K | 245.6841 | 245.6841 | 0.0e+0 | info | info |
| MEAS-003 | die_ratio200_tin | K | 129.7376 | 129.7376 | 0.0e+0 | info | info |
| MEAS-003 | dn_per_K_tin | 1/K | 0.0001939248 | 0.0001939248 | 0.0e+0 | info | info |
| MEAS-003 | die_Ppi_npp | mW | 24.1542 | 24.1542 | 0.0e+0 | info | info |
| MEAS-003 | die_ratio50_npp | K | 196.0837 | 196.0837 | 0.0e+0 | info | info |
| MEAS-003 | die_ratio200_npp | K | 103.6373 | 103.6373 | 0.0e+0 | info | info |
| MEAS-003 | dn_per_K_npp | 1/K | 0.0001825714 | 0.0001825714 | 0.0e+0 | info | info |
| MEAS-003 | pitch_tin | mW | 0.7322483 | 0.7322483 | 0.0e+0 | fail | fail |
| MEAS-003 | pitch_npp | mW | 0.4309667 | 0.4309667 | 0.0e+0 | pass | pass |
| MEAS-003 | Ppi_die_tin | mW | 31.01463 | 31.01463 | 0.0e+0 | info | info |
| MEAS-003 | Ppi_die_npp | mW | 24.62004 | 24.62004 | 0.0e+0 | info | info |
| MEAS-004 | f_w364 | GHz | 11.26433 | 11.26433 | 2.9e-15 | pass | pass |
| MEAS-004 | f_w412 | GHz | 10.07725 | 10.07725 | 4.4e-16 | pass | pass |
| MEAS-004 | f_w454 | GHz | 9.204434 | 9.204434 | 1.3e-15 | pass | pass |
| MEAS-004 | f_w501 | GHz | 8.38043 | 8.38043 | 2.2e-16 | pass | pass |
| MEAS-004 | f_width_440 | GHz | 9.479698 | 9.479698 | 2.2e-16 | info | info |
| MEAS-004 | f_width_460 | GHz | 9.090928 | 9.090928 | 4.4e-16 | info | info |
| MEAS-004 | f_height_220 | GHz | 9.303312 | 9.303312 | 1.8e-15 | info | info |
| MEAS-004 | f_height_240 | GHz | 9.25755 | 9.25755 | 1.3e-15 | info | info |
| MEAS-004 | slope_width | MHz/nm | 19.4385 | 19.4385 | 4.9e-15 | pass | pass |
| MEAS-004 | slope_height | MHz/nm | 2.288091 | 2.288091 | 4.2e-14 | pass | pass |
| MEAS-005 | noise_1THz_0p1MHz | Hz^0.5 | 131.2883 | 131.2883 | 0.0e+0 | pass | pass |
| MEAS-005 | noise_1THz_1MHz | Hz^0.5 | 42.17912 | 42.17912 | 0.0e+0 | pass | pass |
| MEAS-005 | noise_1THz_3MHz | Hz^0.5 | 23.10782 | 23.10782 | 0.0e+0 | pass | pass |
| MEAS-005 | noise_1THz_10MHz | Hz^0.5 | 13.3573 | 13.3573 | 0.0e+0 | pass | pass |
| MEAS-005 | noise_88GHz_0p1MHz | Hz^0.5 | 38.49711 | 38.49711 | 0.0e+0 | info | info |
| MEAS-005 | noise_88GHz_1MHz | Hz^0.5 | 12.368 | 12.368 | 0.0e+0 | info | info |
| MEAS-005 | noise_99GHz_0p1MHz | Hz^0.5 | 40.85622 | 40.85622 | 0.0e+0 | info | info |
| MEAS-005 | noise_99GHz_1MHz | Hz^0.5 | 13.12592 | 13.12592 | 0.0e+0 | info | info |
| MEAS-006 | loss_difference_w1 | dB/cm | 2.710793 | 2.710793 | 0.0e+0 | pass | pass |
| MEAS-006 | loss_w1_oxide1 | dB/cm | 2.710939 | 2.710939 | 0.0e+0 | pass | pass |
| MEAS-006 | loss_w1_oxide2 | dB/cm | 0.0001461964 | 0.0001461964 | 0.0e+0 | info | info |
| MEAS-006 | loss_difference_w2 | dB/cm | 1.020013 | 1.020013 | 0.0e+0 | pass | pass |
| MEAS-006 | loss_w2_oxide1 | dB/cm | 1.020035 | 1.020035 | 0.0e+0 | pass | pass |
| MEAS-006 | loss_w2_oxide2 | dB/cm | 0.00002276668 | 0.00002276668 | 0.0e+0 | info | info |
| MEAS-007 | warpage_1 | um | 117.0279 | 117.0279 | 4.0e-8 | pass | pass |
| MEAS-007 | warpage_2 | um | 308.9704 | 308.9707 | 1.1e-6 | pass | pass |
| MEAS-007 | warpage_3 | um | 488.7499 | 488.7499 | 3.5e-8 | info | info |
| MEAS-007 | warpage_4 | um | 656.7879 | 656.7891 | 1.8e-6 | pass | pass |
| MEAS-007 | warpage_5 | um | 813.5557 | 813.558 | 2.8e-6 | pass | pass |
| MEAS-007 | step_1films_cool | um | 93.75728 | 93.75728 | 3.9e-8 | info | info |
| MEAS-007 | step_2films_heat | um | -314.4425 | -314.4425 | 1.6e-7 | info | info |
| MEAS-007 | step_3films_cool | um | 403.3961 | 403.3964 | 7.3e-7 | info | info |
| MEAS-007 | step_4films_heat | um | -606.2476 | -606.2478 | 2.7e-7 | info | info |
| MEAS-007 | step_5films_cool | um | 690.5145 | 690.5145 | 1.1e-7 | info | info |
| MEAS-007 | step_6films_heat | um | -876.2407 | -876.2398 | 1.0e-6 | info | info |
| MEAS-007 | step_7films_cool | um | 955.9615 | 955.9617 | 2.4e-7 | info | info |
| MEAS-007 | step_8films_heat | um | -1125.334 | -1125.333 | 1.0e-6 | info | info |
| MEAS-007 | step_1films_room | um | 117.0279 | 117.0279 | 4.0e-8 | info | info |
| MEAS-007 | step_3films_room | um | 529.6556 | 529.656 | 7.3e-7 | info | info |
| MEAS-007 | step_5films_room | um | 912.2866 | 912.2865 | 1.1e-7 | info | info |
| MEAS-007 | step_7films_room | um | 1266.051 | 1266.051 | 2.4e-7 | info | info |
| MEAS-007 | step_9films_room | um | 1592.191 | 1592.191 | 0.0e+0 | info | info |
| MEAS-008 | maxima_worst_error | GHz | 0.1894007 | 0.1894007 | 0.0e+0 | fail | fail |
| MEAS-008 | spacing_peak_to_peak | MHz | 0.5296355 | 0.5296355 | 0.0e+0 | fail | fail |
| MEAS-008 | deviation_1p2GHz | MHz | -6.375694 | -6.375694 | 0.0e+0 | pass | pass |
| MEAS-008 | deviation_4p9GHz | MHz | -4.568183 | -4.568183 | 0.0e+0 | fail | fail |
| MEAS-008 | mean_spacing | MHz | 17.66127 | 17.66127 | 0.0e+0 | info | info |
| MEAS-008 | maximum_1 | GHz | 1.416228 | 1.416228 | 0.0e+0 | info | info |
| MEAS-008 | maximum_2 | GHz | 1.942753 | 1.942753 | 0.0e+0 | info | info |
| MEAS-008 | maximum_3 | GHz | 2.471382 | 2.471382 | 0.0e+0 | info | info |
| MEAS-008 | maximum_4 | GHz | 2.992993 | 2.992993 | 0.0e+0 | info | info |
| MEAS-008 | maximum_5 | GHz | 3.48612 | 3.48612 | 0.0e+0 | info | info |
| MEAS-008 | maximum_6 | GHz | 3.910339 | 3.910339 | 0.0e+0 | info | info |
| MEAS-008 | maximum_7 | GHz | 4.30881 | 4.30881 | 0.0e+0 | info | info |
| MEAS-008 | maximum_8 | GHz | 4.769401 | 4.769401 | 0.0e+0 | info | info |
| MEAS-008 | largest_spacing_3p0GHz | MHz | 17.90899 | 17.90899 | 0.0e+0 | info | info |
| MEAS-008 | largest_spacing_3p5GHz | MHz | 17.87023 | 17.87023 | 0.0e+0 | info | info |
| MEAS-008 | smallest_spacing_3p2GHz | MHz | 17.37936 | 17.37936 | 0.0e+0 | info | info |
| MEAS-008 | f_mode57 | MHz | 1005.563 | 1005.563 | 0.0e+0 | info | info |
| MEAS-008 | f_mode283 | MHz | 4997.01 | 4997.01 | 0.0e+0 | info | info |
| MEAS-008 | f_mode170 | MHz | 3006.387 | 3006.387 | 0.0e+0 | info | info |
| MEAS-008 | f_mode68 | MHz | 1198.575 | 1198.575 | 0.0e+0 | info | info |
| MEAS-008 | f_mode69 | MHz | 1216.08 | 1216.08 | 0.0e+0 | info | info |
| MEAS-008 | f_mode277 | MHz | 4891.547 | 4891.547 | 0.0e+0 | info | info |
| MEAS-008 | f_mode278 | MHz | 4909.266 | 4909.266 | 0.0e+0 | info | info |

- 2026-12-26 14:12 PST: four new cases, all equal to their frozen runs to round-off: MEAS-009 (Xu 2020, 2 misses), MEAS-010 (Didier 2026, 11 pass), MEAS-011 (Moldover 1988 steel shell, 2 pass, 1 miss), MEAS-012 (Moldover argon, 2 ratios graded and pass, 5 frequencies reported only).
- Gaps met: result expressions reject boundary normals (nr, nz), so the volume change uses the sphere's own normal r / |r|; no unit mol; no choice of a mode by share, volume change or shape, so modes are picked by position.

- 2026-12-26 14:21 PST: steel bars and the coplanar resonator added.
  - MEAS-013 bending, 17 graded, 17 pass (`steel-bar-round`, `steel-bar-rectangular`); MEAS-014 lengthwise, 5 graded and pass, 6 reported (`steel-bar-lengthwise`); MEAS-015 twisting, 21 graded, 21 pass (`steel-bar-rectangular`). No subset was needed: about 50, 17 and 42 s.
  - MEAS-016 Goppl 2008, 3 frequencies and the fitted permittivity graded and pass, the authors' simulated permittivity reported, 4 quality factors pending (`sc-cpw-resonator-line`).
  - Largest relative difference to the frozen runs: MEAS-013 2.9e-7, MEAS-014 1.9e-7, MEAS-015 3.6e-7, MEAS-016 2e-16; every verdict equal. The mode positions were found by matching the frozen frequencies.
  - Two models for the bars' cross-sections because the geometry differs (round, rectangular); the lengthwise model is axisymmetric.
- Fixes from the browser: `cu-tsv-rc` read `es.C`, now `es.C_metal_metal` (0.1350 pF at 9 um, equal to the record); `argon-sphere-resonances` has an "Assumed" line; opening plots added or reordered in `aln-stack-overtones`, `sin-ring-thermal-noise`, `cu-tsv-rc`, `argon-sphere-resonances` (results blocks only). Every evaluation and plot of the 17 models returns numbers in a default run.
- Further gaps: a 3D box mesh has one uniform size and no edge refinement (finger capacitor); no pick of a mode by symmetry or mirror overlap (twisting modes are picked by position); no loaded quality factor from a circuit.
- 2026-12-26 14:26 PST: all 16 cases rerun once on the final engine (about 5 min, largest process 1.74 GB) and every record written from that run. All 182 targets, intermediate ones included, are identical to the run before; no verdict changed. Eval tests 111 of 111, sims test 1 of 1, none skipped. README section and script test added. Type check: one error in `packages/eval/src/repro/setup.ts` (another lane), none here.

## After the release audit (2026-12-26 14:49 PST)
- MEAS-003: rise and fall time of the doped-silicon heater restored as graded rows (limit 50 %, both miss: 3.41595 us against 2.2 and 2.0 us; equal to the frozen run). `doped-si-heater-rib` gained a time study `step`. The mode study is unchanged. Leaving them out was my error.
- All 16 cases compared again with the frozen RESULT.md files. Graded there but not here, besides the two above: the five argon frequencies of MEAS-012 (passes; reported only, because the sound speed was derived from them); the second half of the shell-vibration limit in MEAS-011 (more than one resonance between 13.1 and 13.3 kHz: not met, now in the known issue).
- Suggested limits in the paper records that no run ever graded, so no case grades them: mechanical quality and Brillouin coupling (Van Laer), envelope period (Tian), half widths of the argon resonances (Moldover), the authors' own warpage model (Godbole), phase of a neighbouring interferometer (Jacques).
- Not blind or not strictly blind is now in the known issue of MEAS-002, 004, 008, 009, 010, 011, 012, 016. MEAS-008 and 012 were not on the audit list; their RESULT.md files name a remembered value.
- MEAS-013, 014, 015: the elastic constants come from the authors' own resonances of other bars of the same steels; now in the known issue.
- MEAS-009 figure locators corrected. Two landing titles without case ids; `sims/helmholtz-em04.yaml` and `sims/hadley-rib-wo02.yaml` still have the ids in their own titles (not this lane's files).
