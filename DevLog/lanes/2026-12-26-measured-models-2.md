# Lane log: measured examples as shared models, second batch (DevLog-082)

## Plan (work started 2026-12-26 14:45 PST; this section was saved only at 15:00 PST because the first write failed)
- [x] Two parametric models for Guo (PZT-5A rod and disc) from the frozen run; mesh chosen by memory and time, then compared with the frozen numbers
- [x] Cases MEAS-017 to 021, targets, limits and reference values copied by a script from the setup, comparison and key files
- [x] Records by script from CLI runs, per-target comparison with the frozen runs
- [x] Loader, eval and model tests
- Mueller 2019 is left out: its miss is being diagnosed.

## Log

- 2026-12-26 15:00 PST: five cases written, run and recorded. Every verdict equals the frozen run.

| Case | Paper | Models | Pass / miss / reported | Largest relative difference from the frozen run |
|---|---|---|---|---|
| MEAS-017 | Guo 1989 | pzt5a-disc-resonances, pzt5a-rod-resonances | 17 / 0 / 0 | 6.4e-4 (rod resonance 6) |
| MEAS-018 | Curtis 1938 | single-layer-solenoid | 2 / 0 / 2 | 0 |
| MEAS-019 | Kukkadapu 2026 | lvdt-voice-coil | 4 / 0 / 2 | 0 |
| MEAS-020 | Heldenfels 1952 | heated-plate-thermal-stress | 35 / 1 / 0 | 0 |
| MEAS-021 | Yang 2022 | bonded-beams-opening-shear | 2 / 0 / 0 | 9e-10 (intermediate value) |

- Guo: the frozen run built its own structured mesh; the models use the workbench mesh, hence the difference. Disc: opens with 1 mm (55k unknowns, 1.0 GB, about 7 s), graded with 0.8 mm (83k unknowns, about 12 s per search, 13 searches with the rod in 163 s, 1.66 GiB peak). At 1 mm, resonance 11 differs by 1.5e-3 from the frozen run, same verdict. Rod: 30k unknowns, 1.1 GB, 7 s. A finer rod mesh (R/8, H/32) needs over 2 GB and was stopped.
- Modes were identified by the electrode charge (table in the models), then fixed by position. The missed-mode check of the solver does not run by default at this size; the frozen run had it on.
- Changes to the four existing models: one comment line each at the end, "# eval: [MEAS-0NN]", required by the record test. Everything else equals the frozen inputs (diff checked). Their setup hash changes, so a repeat of the frozen command needs the copy in attempt-1/inputs.
- Not expressible: choice of a mode by charge or coupling; a change of a setting that is not a parameter (plane strain, prescribed displacement). Plane strain is written as plane stress with converted constants, equal to 1e-9. The Yang check with prescribed displacements is left out, and its loads and rotations were never compared, so they are not listed. Units ksi and % do not exist.
- Tests: eval 123 of 123, model check in spec 1 of 1, web measured test 6 of 7: the only failure is the missing catalog entries.

### Change needed in a shared file (not made here)
`apps/web/src/lib/library/catalog-measured.ts`: six entries, otherwise the web test "shipped records" fails. Previews for the six models are also missing.

```ts
	{ id: 'pzt5a-disc-resonances', title: 'Piezoelectric disc, radial and thickness resonances', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: ['MEAS-017'], couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'PZT', 'transducer', 'eigenfrequency'] },
	{ id: 'pzt5a-rod-resonances', title: 'Piezoelectric rod, resonances up to 650 kHz', category: 'multiphysics', physics: ['elastic', 'electrostatics'], dimension: '3D',
		evalCases: ['MEAS-017'], couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'PZT', 'transducer', 'eigenfrequency'] },
	{ id: 'single-layer-solenoid', title: 'Single-layer solenoid, inductance', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym',
		evalCases: ['MEAS-018'], tags: ['inductance', 'coil', 'standard inductor'] },
	{ id: 'lvdt-voice-coil', title: 'Coil position sensor with a magnet core', category: 'em-static', physics: ['magnetostatics'], dimension: 'axisym',
		evalCases: ['MEAS-019'], tags: ['LVDT', 'position sensor', 'mutual inductance', 'linearity'] },
	{ id: 'heated-plate-thermal-stress', title: 'Thermal stress in a heated flat plate', category: 'multiphysics', physics: ['heat', 'elastic'], dimension: '2D',
		evalCases: ['MEAS-020'], couplings: [{ type: 'thermal-expansion', from: 'heat', to: 'elastic' }], tags: ['thermal stress', 'aluminium', 'strain gauge', 'free edges'] },
	{ id: 'bonded-beams-opening-shear', title: 'Cracked epoxy joint between two silicon beams', category: 'structural', physics: ['elastic'], dimension: '2D',
		evalCases: ['MEAS-021'], tags: ['adhesive joint', 'crack', 'stiffness', 'epoxy'] },
```

## Second set: plan (2026-12-26 15:25 PST)
- [x] MEAS-022 phinney2009, 023 simons1993, 024 koyaz2026, 025 xu2008a, 026 zhu2011, 027 sabatier2024, 028 wendel2019, 029 liu2026m, 030 kittlaus2020; targets, limits and reference values copied by script from the frozen files
- [x] Searches of the frozen hooks written as formulas over fixed solves: matching wavelength and ring resonance from the mode index at two wavelengths 1 nm apart around the known answer; hottest point from three points 0.5 um apart; modes by position, checked beforehand by TE share, absorber share, or the stored mode lists
- [x] One extra model file for the optical spacing of liu2026m (three azimuthal orders; the shared model has only one and the order cannot be a parameter)
- [x] Model plots that open on a wave that is not graded: kittlaus2020 (waves), xu2008a (opens on a wave of the absorbing layer)
- [x] CLI run, comparison with the frozen values, records, tests; hints for the dashboard lane

## Second set: result (2026-12-26 15:36 PST)
Every verdict and reference value equals the frozen run. A run that misses a graded value ends with exit code 2; that is normal.

| Case | Paper | Pass / miss / not graded / pending | Largest relative difference from the frozen run | Time, peak memory |
|---|---|---|---|---|
| MEAS-022 | phinney2009 | 3 / 0 / 0 / 0 | 1e-12 | 22 s, 0.95 GB |
| MEAS-023 | simons1993 | 6 / 0 / 5 / 0 (the mean was graded by hand) | 0 | 56 s, 1.67 GB |
| MEAS-024 | koyaz2026 | 17 / 0 / 0 / 0 (2 graded by hand) | 1.7e-4 (signal minus pump) | 53 s, 0.63 GB |
| MEAS-025 | xu2008a | 1 / 0 / 8 / 0 | 1e-4 for the spacing; not graded Q -0.6 to -1.3 % | 57 s, 0.65 GB |
| MEAS-026 | zhu2011 | 8 / 1 / 11 / 0 | 2.7e-4 | 61 s, 0.72 GB |
| MEAS-027 | sabatier2024 | 1 / 1 / 0 / 0 | 0 | 8 s, 0.84 GB |
| MEAS-028 | wendel2019 | 1 / 0 / 2 / 0 | 4.3e-4 (ninth resonance) | 3 s, 0.46 GB |
| MEAS-029 | liu2026m | 6 / 0 / 1 / 3 (2 ratios graded by hand) | 2.2e-5 | 13 s, 0.55 GB |
| MEAS-030 | kittlaus2020 | 15 / 0 / 1 / 0 | 0 | 18 s, 0.57 GB |

- Middle mesh instead of the finest one: 025, 026, 029 (time). This causes the Q difference in 025.
- Model changes: one line "# eval: [...]" in each of the nine models. Results only, graded values identical: aln-on-soi-surface-waves opens on wave 5 (3.036 GHz, graded) instead of the first; si-ring-tight-bend lists and shows the guided mode (fourth in the list) instead of a wave of the absorbing layer. New model: sic-microdisk-optical-modes. The setup hash of a changed model no longer matches; the copies are in attempt-1/inputs.
- Gaps: search over wavelength or temperature needs fixed solves and a formula; azimuthal order cannot be a parameter; coupling of a vibration with light at a chosen mode pair has no output (three values of 029 pending); no percent unit. ln-strip-backward-phase-matching opens on the first mode, which is not the graded one in every case.
- Tests: eval 123 of 123. Web measured test: fails until measured-facts.ts is generated again and the catalog has the models.

## Third set: plan (2026-12-26 15:39 PST)
- [x] MEAS-031 xie2013, 032 krupka2006: no geometry fault, converted as before
- [x] MEAS-033 mueller2019: the 23 blind values are the graded ones (2 of 23). The 23 values of the corrected geometry stand beside them, not graded and marked "not blind"
- [x] MEAS-034 wei2023: blind values graded; the corrected cooling coefficient as extra values, not graded and marked "not blind". A new model file opens with the corrected coefficient; the blind values set the old one
- [x] MEAS-035 loi2018: blind values only. The corrected values of the recheck are not in a stored run file, so they are left out and the text says so
- [x] Optional field later_findings (date, text) in the record builder, with a test; proposed texts for MEAS-004, 009 and 016 below, not entered (those files belong to others). Entered later the same day, see the fourth set
- [x] CLI runs, comparison with the frozen values, records, tests

## Third set: result (2026-12-26 15:45 PST)

| Case | Paper | Pass / miss / not graded | Largest relative difference from the frozen run | Time, peak memory |
|---|---|---|---|---|
| MEAS-031 | xie2013 | 4 / 0 / 5 | 1.9e-4 (index at 2700 Hz, not graded) | 46 s, 0.93 GB |
| MEAS-032 | krupka2006 | 1 / 0 / 3 | 0 | 20 s, 0.94 GB |
| MEAS-033 | mueller2019 | 2 / 21 / 23 (not blind) | 6.4e-4 blind, 1.8e-3 corrected geometry | 68 s, 0.69 GB |
| MEAS-034 | wei2023 | 2 / 1 / 6 (2 of them not blind) | 0 | 18 s, 1.24 GB |
| MEAS-035 | loi2018 | 10 / 5 / 0 | 2.4e-4 | 14 s, 0.74 GB |

Every blind verdict equals the frozen run. The five not graded index values of 031 (2300 to 2700 Hz) had no verdict and no reference in the frozen comparison; the references come from the key file.

### Blind against corrected
| Paper | Entries | Blind | Corrected, not blind, not graded |
|---|---|---|---|
| mueller2019 | all 23 dips (ids end in _layer when corrected) | silicone-well-shrinkage: 2 of 23, mean -7.3 %, -11.2 to -4.5 % | silicone-layer-well-shrinkage: 23 of 23 within 5 %, mean +0.4 %, -4.4 to +2.5 % |
| wei2023 | outer and inner cells of the heater map (ids end in _later) | 3.80 K (+5.7 %, pass), 3.10 K (+15.8 %, miss) | 4.58 K (+27 %), 3.64 K (+36 %) |
| wei2023 | four hot spots and their mean | 2.243 K against 2.043 K (+9.8 %, pass) | not affected |
| loi2018 | all 15 | 10 of 15 | none listed: the corrected values are in no stored run file and rest on assumed thicknesses |

- Mueller: middle mesh, because the finest needs 1.7 GB and about twice the time. That is the 0.18 %, and why the means differ slightly from the frozen -7.4 and +0.2 %. No verdict changes. Expansion and Poisson ratio of each cure are copied from the frozen searches.
- Wei: the recheck stored no run either, but one parameter of a shared model repeats it, so the case computes it.
- Loi: bare silicon is two silicon layers of 0.05 um on a wafer thinner by 0.1 um, because a case cannot remove a layer.
- New model: chip-heater-maps-full-face-cooling, a copy of chip-heater-maps-jet-cooled with 4.28e4 instead of 5.7e4 as default, changed id, comment and source. The blind values set 5.7e4. The old file is unchanged and not used by a case. Both names need no change elsewhere.
- Existing models: one line "# eval: [...]" each, nothing else.
- Loi opens with the blind model: a corrected geometry would need thicknesses that the paper does not give.
- Shared files changed, as asked: packages/eval/scripts/measured-record.ts and its test (field later_findings), DevLog-082 section 2. Existing records are unchanged.

### Later findings, proposed text
Place: `x-measured.later_findings` in the case file; the command copies it into the record. The Measured view would show it on hover next to "Known issue". Entered in the three cases with the fourth set (below). After adding, run measured-record.ts for the case, or the record test fails.

```yaml
# MEAS-016 (goppl2008)
later_findings:
  - {date: 2026-12-26, text: "The drawing of one device (Fig. 2, p.2) shows the metal beside the fingers tapering to the line over about 100 um on the resonator side. The separate run for the quality factors had a short bar and a step instead. A taper raises the coupling and lowers all four quality factors, towards the measured ones. It is seen for four finger pairs only. Not blind; results and verdicts are unchanged."}
# MEAS-009 (xu2020)
later_findings:
  - {date: 2026-12-26, text: "The micrograph (Fig. 1e, p.3) shows an electrode opening of 5.5 to 6.2 um, while the text gives a design gap of 7 um, which the model uses. With the smaller gap this model gives 2.76 to 3.28 V (measured 3.1 V) and 1.59 to 1.89 V (measured 1.9 V). Which device the picture shows is not stated. Not blind; results and verdicts are unchanged."}
# MEAS-004 (laer2015)
later_findings:
  - {date: 2026-12-26, text: "The micrograph (Fig. 1c, p.2) shows a pillar that is 15 nm wide only at the top and widens downwards, and wire walls that lean by about 5 degrees. The model has a straight pillar and vertical walls. A check with the drawn shape changed no verdict."}
```
- Numbers left out because no stored run file repeats them: quality factors and coupling with the taper (coarsest mesh, applied as a ratio) and the frequency shifts of the pillar shape. They stand in GEOMETRY-RECHECK.md only.
- The voltages of xu2020 were repeated here with the shared model: g = 5.5, 6.2, 7 um gives 0.02069, 0.02457, 0.02903 V m.

## Hints for the dashboard (sets two and three)
First run `node scripts/measured-models.ts` in apps/web, then add these lines to `catalog-measured.ts`. "Preview" is the plot to show.

```ts
	'microactuator-legs-in-gas': { category: 'heat', title: 'Microactuator legs in gas, heat loss', tags: ['MEMS', 'gas conduction', 'polysilicon', 'Raman thermometry'] },
	'silicon-slotline': { category: 'rf', title: 'Slot line on silicon, effective permittivity', tags: ['slot line', 'effective permittivity', 'silicon', 'microwave'] },
	'ln-strip-backward-phase-matching': { category: 'optics', title: 'LiNbO3 strip, backward phase matching', tags: ['lithium niobate', 'TFLN', 'phase matching', 'nonlinear optics', 'mode solver'] },
	'si-ring-tight-bend': { category: 'optics', title: 'Si ring with a very tight bend', tags: ['microring', 'free spectral range', 'bend mode', 'silicon photonics', 'PML'] },
	'al-si-plasmonic-slot': { category: 'optics', title: 'Si fin between metal walls, plasmonic guide', tags: ['plasmonics', 'propagation loss', 'aluminium', 'copper', 'mode solver'] },
	'octagon-spiral-rings': { category: 'em-static', title: 'Spiral coil, low-frequency inductance', tags: ['inductance', 'spiral inductor', 'coil'] },
	'rutile-cpw-quarter-wave': { category: 'rf', title: 'Superconducting quarter-wave line on rutile', tags: ['coplanar waveguide', 'resonator', 'superconducting', 'anisotropic', 'microwave'] },
	'sic-microdisk-breathing': { category: 'structural', title: 'SiC microdisk, breathing vibration', tags: ['silicon carbide', 'optomechanics', 'microdisk', 'eigenfrequency'] },
	'sic-microdisk-optical-modes': { category: 'optics', title: 'SiC microdisk, optical resonances', tags: ['silicon carbide', 'optomechanics', 'microdisk', 'free spectral range', '1550 nm'] },
	'aln-on-soi-surface-waves': { category: 'multiphysics', title: 'AlN on SOI, surface acoustic waves', tags: ['piezoelectric', 'aluminium nitride', 'surface acoustic wave', 'eigenfrequency', 'SOI'] },
	'folded-channel-acoustic-cell': { category: 'acoustics', title: 'Folded-channel acoustic cell, refractive index', tags: ['metamaterial', 'negative index', 'S-parameters', 'duct'] },
	'dielectric-disk-cavity': { category: 'rf', title: 'Si disk in a metal cavity', tags: ['dielectric resonator', 'cavity', 'permittivity', 'microwave'] },
	'silicone-layer-well-shrinkage': { category: 'multiphysics', title: 'Silicone layer over a metal well, cooling dip', tags: ['PDMS', 'thermal expansion', 'Poisson ratio', 'nearly incompressible'] },
	'silicone-well-shrinkage': { category: 'multiphysics', title: 'Silicone in a metal well, first reading without the layer', tags: ['PDMS', 'thermal expansion', 'Poisson ratio', 'nearly incompressible'] },
	'chip-hot-spots-jet-cooled': { category: 'heat', title: 'Chip with 16 hot spots, jet cooled', tags: ['hot spot', 'jet cooling', 'silicon', 'electronics cooling'] },
	'chip-heater-maps-full-face-cooling': { category: 'heat', title: 'Chip with heater maps, jet cooled', tags: ['hot spot', 'jet cooling', 'silicon', 'electronics cooling'] },
	'laser-coupon-on-substrate': { category: 'heat', title: 'InP laser printed on a substrate, thermal impedance', tags: ['laser', 'thermal impedance', 'transfer printing', 'BCB', 'silicon photonics'] },
```
- Preview: temperature of a leg (microactuator); field map of the graded mode (si-ring-tight-bend step 3, others first mode); wave 5 (aln-on-soi, already the default); p_field (folded channel; the spectrum needs 41 solves); E_order1 (disk in cavity); height_map (both silicone models); rise_map1 (heater maps); rise_map (laser).
- Link the visitor to silicone-layer-well-shrinkage. silicone-well-shrinkage needs an entry only because the blind values run on it; put it after the other one or hide it from the cards.
- The view should show known_issue without a click for 033 and 034: it says which numbers are blind.

## Fourth set: MEAS-036 to 050, and corrections (result 2026-12-26 16:24 PST)
- [x] 15 cases, records, lines in the models; every verdict equals the frozen run
- [x] Later findings of the geometry recheck, dated, not blind; blind values, limits and verdicts unchanged
- [x] Side items 1 to 4 of the brief (below)

| Case | Paper | Pass / miss / not graded | Largest relative difference from the frozen run | Time, peak memory |
|---|---|---|---|---|
| MEAS-036 | sun2016 | 1 / 0 / 2 | 0 | 7 s, 0.63 GB |
| MEAS-037 | ryu2012 | 2 / 0 / 0 | 0 | 32 s, 1.78 GB |
| MEAS-038 | stanfield2019 | 1 / 0 / 2 | 0 | 3 s, 0.63 GB |
| MEAS-039 | densmore2009 | 16 / 0 / 4 | 3.2e-4 | 45 s, 1.19 GB |
| MEAS-040 | lin2022 | 1 / 2 / 3 | 0 | 12 s, 1.04 GB |
| MEAS-041 | seo2025 | 5 / 4 / 0 | 0 | 11 s, 1.04 GB |
| MEAS-042 | zhu2019 | 3 / 1 / 2 | 0 | 26 s, 1.23 GB |
| MEAS-043 | kim2020 | 9 / 0 / 7 | 2.6e-3 (amplitude at 2000 Hz) | 36 s, 0.46 GB |
| MEAS-044 | malik2014 | 1 / 1 / 6 | 3e-9 | 86 s, 1.22 GB |
| MEAS-045 | schall2016 | 0 / 3 / 7 | 1e-4 | 7 s, 0.53 GB |
| MEAS-046 | sun2025 | 2 / 1 / 7 | 9e-4 | 8 s, 0.54 GB |
| MEAS-047 | besse1994 | 16 / 3 / 27 | 1.4e-3 (one loss, 0.0002 dB) | 39 s, 0.54 GB |
| MEAS-048 | baghban2017 | 2 / 15 / 27 | 2.4e-3 (a difference of centres, 0.02 nm) | 24 s, 0.42 GB |
| MEAS-049 | renaud2023 | 10 / 4 / 20 | 0 | 162 s, 1.27 GB |
| MEAS-050 | nelan2022 | 3 / 2 / 1 | 0 | 11 s, 0.77 GB |

- Above 1e-3: 043 runs the sinusoidal power directly instead of combining a step response; 047 has its own overlap integrals and finer mesh; 048 uses coupled-mode formulas instead of a transfer matrix. The notes of the cases say so.
- 049: by the rule of the run (both sets of constants must pass) 4 of 7 points pass. The case counts each set separately (10 of 14).
- Not blind and marked so: calibrated values (043), second attempts of 045, 048, the heater width of 042 (17.478 mW, +16 %, repeated here with the shared model). 045: blind 0 of 3; the second attempt has rise 2.96 us and the fall within the limit only with an assumed first-order detector filter, without it the rise is 4.58 us and misses.
- 044 and 048: the recheck contradicts our reading of the drawing, no corrected number published. Other numbers of the recheck are in no stored run file and are left out.
- Replaced hooks: 039 sink moved by a very high wafer conductivity (1e7), straight heater as its own plane model; 044 two line averages; 045, 046 heat and mode models combined, own step models; 049, 050 second file for the unclamped crystal.

### Models
- New: straight-heater-step, polymer-heater-sinusoidal, graphene-heater-ring-step, sic-ring-heater-step, visible-ln-mzm-oxide-gap-unclamped, nitride-loaded-ln-mzm-unclamped, inp-multimode-coupler-overlap.
- Evaluation added, graded values identical: folded-spiral-heater-step (line wires, T_wires), germanium-heater-length (rise_mean, rise_square). All other models: only the line "# eval: [...]".
- Solver note: the group index of the mode solver (ng_k, ng_0) has no material dispersion unless settings.dispersion is set (LN guide 2.156 against 2.197 from two wavelengths). With it the bands of 048 were 2 % high and one verdict changed; the case uses two wavelengths.

### Corrections elsewhere
- Later findings entered in MEAS-004, 009, 016; MEAS-017 says why the thesis table has more resonances than the 17 graded; MEAS-020 quotes what the run says about the missed point; records written again, verdicts unchanged.
- MEAS-021 checked against the figure and table of the paper: dimensions agree. Entered as later finding: tape in the grips and no epoxy drawn along most of the crack.
- WO-72: the 12 targets from an eigenmode expansion are now solver_ref instead of closed_form, also in validation/c/cases_ext/driven.py. Values and limits unchanged; build comparison 66 of 66 equal; the case passes.
- inp-multimode-coupler-lateral: already valid and equal to the stored input, no change needed.
- phinney2009, wei2023: no case quotes an extrapolated value, no change needed.
- Tests: eval 124 of 124. spec and materials each fail in one test, because of inp-ridge-metal-clad (both) and silicon-strip-titania-coating (spec); both belong to batches not finished when this was written.

### Hints for the dashboard (set four)
```ts
	'molded-silicon-strip-heating': { category: 'packaging', title: 'Molding compound on silicon, bending on heating', tags: ['warpage', 'CTE mismatch', 'molding compound', 'thermal expansion'] },
	'copper-via-array-surface-stress': { category: 'packaging', title: 'Cu via array, stress below the surface', tags: ['TSV', 'thermal stress', 'Raman', '3D integration'] },
	'undercut-ring-modulator-disk-vibration': { category: 'structural', title: 'Undercut modulator disk, first vibration', tags: ['microring', 'eigenfrequency', 'silicon photonics', 'undercut'] },
	'folded-spiral-heater-switch': { category: 'multiphysics', title: 'Folded heater over a spiral of Si wires', tags: ['thermo-optic', 'switching power', 'silicon photonics', '1550 nm'] },
	'folded-spiral-heater-step': { category: 'heat', title: 'Folded heater, switched on at time zero', tags: ['transient', 'rise time', 'silicon photonics'] },
	'straight-heater-step': { category: 'heat', title: 'Straight heater, switched on at time zero', tags: ['transient', 'rise time', 'silicon photonics'] },
	'silicon-spiral-heater-switch': { category: 'multiphysics', title: 'Three Si guides under one heater', tags: ['thermo-optic', 'switching power', 'silicon photonics', '1550 nm'] },
	'thick-silicon-rib-heater': { category: 'multiphysics', title: 'Heater over a rib in 500 nm Si', tags: ['thermo-optic', 'phase shifter', 'switching power', 'silicon photonics'] },
	'aln-block-heater': { category: 'multiphysics', title: 'Heater with AlN block and air trenches', tags: ['thermo-optic', 'aluminium nitride', 'switching power', 'silicon photonics'] },
	'polymer-heater-sinusoidal': { category: 'heat', title: 'Heater on a polymer film, sinusoidal power', tags: ['polymer', 'transient', 'frequency response', 'thermal diffusivity'] },
	'germanium-heater-length': { category: 'multiphysics', title: 'Ge guide with a side heater, heater length', tags: ['germanium', 'thermo-optic', 'mid-infrared', 'phase shifter'] },
	'graphene-heater-ring': { category: 'heat', title: 'Si ring with a graphene heater', tags: ['graphene', 'thermo-optic', 'microring', 'silicon photonics'] },
	'graphene-heater-ring-step': { category: 'heat', title: 'Si ring with a graphene heater, switched on', tags: ['graphene', 'transient', 'rise time', 'microring'] },
	'graphene-heater-ring-mode': { category: 'optics', title: 'Si rib at 1350 nm, index vs temperature', tags: ['thermo-optic', 'mode solver', 'silicon photonics'] },
	'sic-ring-heater': { category: 'heat', title: 'SiC ring with a heater', tags: ['silicon carbide', 'thermo-optic', 'microring'] },
	'sic-ring-heater-step': { category: 'heat', title: 'SiC ring with a heater, switched on', tags: ['silicon carbide', 'transient', 'time constant', 'microring'] },
	'sic-ring-heater-mode': { category: 'optics', title: 'SiC rib at 1550 nm, index vs temperature', tags: ['silicon carbide', 'thermo-optic', 'mode solver', '1550 nm'] },
	'inp-multimode-coupler-overlap': { category: 'optics', title: 'InP multimode coupler, loss', tags: ['InP', 'MMI coupler', 'insertion loss', 'mode solver'] },
	'tfln-etched-grating-guide': { category: 'optics', title: 'LiNbO3 side-wall Bragg grating', tags: ['lithium niobate', 'TFLN', 'Bragg grating', 'stop band', 'mode solver'] },
	'visible-ln-mzm-oxide-gap': { category: 'multiphysics', title: 'LiNbO3 modulator for visible light', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'TFLN', 'visible'] },
	'visible-ln-mzm-oxide-gap-unclamped': { category: 'multiphysics', title: 'LiNbO3 modulator for visible light, unclamped constants', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'TFLN', 'visible'] },
	'nitride-loaded-ln-mzm': { category: 'multiphysics', title: 'SiN-loaded LiNbO3 modulator and its line', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'silicon nitride', 'modulator'] },
	'nitride-loaded-ln-mzm-unclamped': { category: 'multiphysics', title: 'SiN-loaded LiNbO3 modulator, unclamped constants', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'silicon nitride', 'modulator'] },
```
- Preview: uy_curve (molded strip); sum_curve (copper vias, the only plot); uz_surf (disk); T_surf (heaters); T_along (germanium); E_map_surf (coupler, grating); E_surf (modulators).
- Put after the main model or hide from the cards: all "-step", "-mode" and "-unclamped" models (helpers of the same case).
- Show known_issue without a click for 045 to 049: it says what is blind and by which rule a point counts.
- WO-72 now has the form solver_ref; example-types.ts already lists mmi-1x2-splitter as solver, no change needed.
- pzt5a-disc-resonances: its default f_near (400 to 50 kHz) and shown step (5 to 1) were changed at 15:53, not by this lane. MEAS-017 sets f_near in every target, so its values do not depend on it.

## Fifth set: MEAS-051 to 053, for the second release (2026-12-26 16:34 PST)
- [x] Three cases, records, model lines; every graded verdict equals the frozen run

| Case | Paper | Pass / miss / not graded | Largest relative difference from the frozen run | Time, peak memory |
|---|---|---|---|---|
| MEAS-051 | arreolalucas2016 | 7 / 2 / 17 | 7.6e-5 (mode 95, not graded) | 44 s, 0.75 GB |
| MEAS-052 | spinner1958 | 23 / 0 / 1 | 3.0e-4 (second resonance, ratio 2.827) | 72 s, 0.81 GB |
| MEAS-053 | liu2020 | 2 / 0 / 7 | 5.8e-4 (third frequency, not graded); ratios 2.2e-4 or less | 14 s, 0.69 GB |

- 051: new model aluminium-plate-in-plane-modes, a copy of free-plate-in-plane-modes with the fitted pair (71.9 GPa, 0.41) as defaults, so it opens with the published numbers. The old file is unchanged and used by no case; it needs no card.
- 051: ten rows with Poisson ratio 0.33 and its own fitted E (70.82 GPa) are solved by the case and equal the stored variation. Not graded. All nine graded modes are within 1.5 % there. The published result stays 7 of 9. Later finding: the likely cause of the two misses is the isotropic metal, not the Poisson ratio itself (below).
- 052: middle mesh, to save time. The square bar used for the fit is shown and not graded.
- 053: coarsest mesh. The finer levels of the frozen run add elements through the thickness with a script, which a case cannot do. Four rows show the ratios for a plate of 80 and 100 um, not graded: -0.5 to +1.3 %.
- Model files: steel-bar-rectangular and layered-cantilever-bending changed only in the line "# eval: [...]".
- Tests: eval 124 of 124. spec and materials still fail in one test each, because of inp-ridge-metal-clad and silicon-strip-titania-coating.

### Hints for the dashboard (set five)
```ts
	'aluminium-plate-in-plane-modes': { category: 'structural', title: 'Free aluminium plate, in-plane resonances', tags: ['eigenfrequency', 'plane stress', 'aluminium', 'fitted constants'] },
	'layered-cantilever-bending': { category: 'structural', title: 'Layered Si cantilever, bending resonances', tags: ['MEMS', 'cantilever', 'eigenfrequency', 'aluminium nitride'] },
```
- steel-bar-rectangular has its entry; its facts need MEAS-052 (run `node scripts/measured-models.ts`).
- Preview: u_mode7 (plate), u_mode2 (cantilever), u_twist_odd (bars).
- Show known_issue without a click for 051 (fitted constants, variation) and 053 (input check, partly luck).

## Later findings of the last recheck (2026-12-26 16:41 PST)
- Records written again from the saved runs, text only: MEAS-051 (isotropic metal is the likely cause of both misses; trial outside the engine, not blind) and MEAS-053 (overhang at the clamp explains about 1.4 to 2.3 of 4.3 %, rest open).
- Case text only, records unchanged: MEAS-022, 034, 037 (only the last mesh step refined through the thickness) and MEAS-035 (the 3D side run never did; its end effect stays).
- ENGINE-FEEDBACK.md: rows 19 and 35.

## Visible wording (2026-12-26 16:56 PST)
- Read: titles, labels, notes, known issues, simple formulas and later findings of MEAS-001 to 053. Six records written again, text only: 009, 016 (known issue in line with the later finding), 020, 021, 029, 045 (internal words replaced). Values, verdicts and run dates unchanged.
- 009, 016, 020, 021 had no saved run file of the present records; their evaluation logs of 15:48 were used instead.

## Disclosures (2026-12-26 17:36 PST)
- All runs checked by script: setup fixed later than the first opening of the measured values (baghban2017, zhu2011, schall2016, mueller2019), and remembered values missing from the known issue (malik2014, schall2016, mueller2019).
- Known issue extended in MEAS-026, 033, 044, 045, 048; records written again from the saved runs, no value or verdict changed. schall2016 and mueller2019 already stated their later, not blind solves.
- Later the same day, one sentence each in MEAS-017, 019, 031, 035: hints known before the run (wave speed of the disc, size of the limits, sign of the index).

## 2026-12-26 17:54 Plan: MEAS-054 (sanchezdehesa2010) and MEAS-055 (romerogarcia2011)
- [x] 054: reflected power from the pressures at both front microphones, 13 frequencies of the existing study `band` (50 Hz steps; the run used 25 Hz). Lower band pending with the stored values.
- [x] 055: extra peaks from three frequencies around each stored maximum (same parabola as the run); straight channel as a second model file, because a case cannot remove a domain.
- [x] Added to the run's two model files: point readings only, no change of physics, mesh or parameters.
- [x] Records, comparison with the runs, tests, both models opened in a local build.

## 2026-12-26 18:21 Result: MEAS-054 to 059
| Case | Run | Pass / miss / not graded / pending | Against the run |
|---|---|---|---|
| 054 | sanchezdehesa2010 | 4 / 0 / 2 / 4 | 50 Hz steps instead of 25: up to 0.22 %; the run's own values taken every 50 Hz give the same numbers |
| 055 | romerogarcia2011 | 7 / 1 / 5 / 0 | within 5e-5 |
| 056 | guha2013 (attempt 4) | 1 / 4 / 4 / 0 | identical |
| 057 | soldano1994 | 1 / 1 / 1 / 0 | within 2e-4 (middle mesh) |
| 058 | boes2019 (attempt 2) | 0 / 2 / 0 / 0 | within 1e-8 |
| 059 | kitoh1995 | 0 / 0 / 0 / 16 (8 graded) | junction loss pending; radiation of the arcs identical |
- Later findings of section 7 of the recheck are in 055 to 059, marked as made with the measured values known.
- Added to the run's model files, results section only: sound-barrier-cylinder-rows (front microphones), cylinder-array-channel-pocket (one end pressure), silicon-strip-titania-coating and inp-ridge-metal-clad (plots and index labels now show the guided mode, not the last or first of the list).
- New model: cylinder-array-straight-channel (channel without the pocket, same mesh).
- 058: mode numbers and start values come from repeating the search of the run; the slab index is a constant from the exact layer equations.
- 059: second reading of the 15 mm loss without offset (0.435 dB) left out, same quantity as 0.44 dB.
- Engine gap: overlap of the modes of two solves at a sideways shift. With it 059 can be graded.

### Hints for the dashboard (set six)
```ts
	'sound-barrier-cylinder-rows': { category: 'acoustics', title: 'Sound barrier of hard cylinders', tags: ['pressure acoustics', 'sonic crystal', 'plane wave', 'PML'] },
	'cylinder-array-channel-pocket': { category: 'acoustics', title: 'Channel with side pocket in a cylinder array', tags: ['pressure acoustics', 'sonic crystal', 'line source', 'PML'] },
	'cylinder-array-straight-channel': { category: 'acoustics', title: 'Straight channel in a cylinder array', tags: ['pressure acoustics', 'sonic crystal', 'line source', 'PML'] },
	'silicon-strip-titania-coating': { category: 'optics', title: 'Si strip with titanium oxide coating', tags: ['mode', 'thermal drift', 'silicon photonics'] },
	'inp-ridge-metal-clad': { category: 'optics', title: 'InP ridge with gold-clad top', tags: ['mode', 'loss', 'InP', 'polarisation splitter'] },
	'nitride-loaded-ln-leakage': { category: 'optics', title: 'Nitride ridge on LiNbO3, sideways leakage', tags: ['mode', 'leakage loss', 'lithium niobate', 'PML'] },
	'silica-offset-bend': { category: 'optics', title: 'Silica waveguide in a wide bend', tags: ['mode', 'bend loss', 'silica', 'PML'] },
```
- Check the category names against the restyled catalog. Preview: p_field for the three sound models (study s, not the default study band), E_te for coating and InP, E_tm for the bend.
- nitride-loaded-ln-leakage: with the default start value 1.9 the ten modes found all lie in the absorbing layer, so the plot shows no guided mode and the solve takes about 58 s. A start value of 2.02177 finds the ridge mode (number 3 on this mesh). Parameter left unchanged, needs a decision before a preview is made.
- Memory in the browser: about 1.8 GB (barrier) and 1.9 GB (channel) for the default study; one after another in the same browser they pass the 2 GB limit of the smoke test.

## 2026-12-26 18:55 PST Result: MEAS-060 to 062 (three grating papers)
| Case | Run | Pass / miss / pending | Against the run |
|---|---|---|---|
| 060 | im2020 (attempt 2) | 4 / 2 / 0 | within 3e-4 |
| 061 | sacher2014 | 3 / 0 / 0 | wavelength 4e-4; peak 0.002 dB (0.05 % in power); width 0.22 % |
| 062 | xu2021 | 2 / 1 / 0 | within 8e-4 |
- Only the wavelengths next to each maximum, minimum or band edge are solved again; they and the fibre places come from the scans of the runs.
- 061: the difference is the reading formula of the model (beam waist on the reading line) against the plane-wave overlap of the run. Checked on the same mesh: 0.6202 against 0.6158 at 1490 nm, 0.7906 against 0.7902 at 1530 nm; the plane-wave reading repeats the run (-1.023 dB).
- Closed-box power balance of the runs is not solved again; it is quoted in the notes.
- Model files changed. nitride-on-silicon-dual-grating: x_fib from 7 to 3.82 um behind the grating start, Fs_re and Fs_im for one wavelength. silicon-blazed-vertical-grating: x_fib from 5 to 3.38 um (period 588 nm), same two readings. nitride-grating-antenna: evaluation ev_far (six readings) with parameters s_far and ds_far. Graded values of the runs do not use x_fib. Copies in the run folders untouched.
- Browser, released style (dev server): all three solve without errors at 1440 px (default study sweep, 21 to 38 s) and at 390 px (study s, 5 to 7 s). Memory of the sweep 3.2 to 4.5 GB, above the 2 GB limit of the smoke test; study s stays at 1.1 to 1.4 GB.
- Engine gaps: coupling as a product of two line integrals cannot be plotted against wavelength, so the spectrum shows real and imaginary part; search of maxima and band edges; asin is missing in expressions.

### Hints for the dashboard (set seven)
```ts
	'nitride-grating-antenna': { category: 'optics', title: 'SiN grating antenna, light sent upward', tags: ['grating', 'beam steering', 'silicon nitride', 'PML'] },
	'nitride-on-silicon-dual-grating': { category: 'optics', title: 'Two-layer grating coupler, SiN above Si', tags: ['grating', 'fibre coupling', 'silicon nitride', 'PML'] },
	'silicon-blazed-vertical-grating': { category: 'optics', title: 'Si grating coupler for a vertical fibre', tags: ['grating', 'fibre coupling', 'silicon photonics', 'PML'] },
```
- Preview: Ez_field with study s.

## 2026-12-26 19:17 PST Dashboard set six and seven
- Default study: one wavelength or frequency (s) for the three grating and the three sound models (field plot listed first); the full list is the second study, with its memory need in the study label and in the catalog text. No study, mesh or value was removed; 058 and 061 solved again, same values.
- nitride-loaded-ln-leakage: start value 2.02177, plot on mode 3, reason in the model.
- 059: the losses now come with their verdict from the finished run (x-measured.paper_run, measured-record.ts); known issue says that they were computed on the command line. 7 of 8.
- ENGINE-FEEDBACK.md: rows 54 (plot of a combined value) and 55 (search against wavelength, far-field angle).
- Catalog: 10 entries, facts generated, 30 previews. Web tests 205 of 205, eval 129 of 129, spec 65 of 65, smoke 10 of 10 under 2 GB (1046 to 1759 MB).
- Totals: 62 cases, 60 papers, 357 within limits, 91 outside, 4 graded values pending; 140 cards.
- No card, because their case solves another model: polymer-heater-frequency (043), inp-multimode-coupler-lateral (047). No case yet: chip-heater-maps-jet-cooled, free-plate-in-plane-modes, rigid-disk-in-stretched-sheet, steel-brass-joint-cooling.
