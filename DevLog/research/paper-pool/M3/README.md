# M3: seven case papers and four material papers of the literature pilot

Date: 2026-12-26. Brief: `../BRIEF-pilot.md`. Records are the YAML files here; material rows are in `observations/`.

## Result: cases

Minutes were not logged per paper. All eleven papers together took about 13 minutes by the clock (13:16 to 13:29 PST), 1.2 on average.

| Paper | Record | Grade | Engine | Main missing input | Does a one-line formula already pass? |
|---|---|---|---|---|---|
| guo1990-piezo-discs | guo1990-pzt5a-disc-radial-modes | B | now | constants of the batch | modes 1 to 4 yes (1.2 percent); modes 6 to 12 no; needs a rule for mode identification |
| guo1990-piezo-discs | guo1990-pzt5a-rod-modes | B | now | constants of the batch | mode 1 yes (2 percent); others no |
| xie2013-space-coiling | xie2013-labyrinth-cell-index | B | now | printed wall size, air temperature | mostly yes: path length of about 126 mm scaled from the drawing passes all graded values but one |
| baker2009-thermal-microactuators | phinney2009-thermal-actuator-pressure | B | now, constant conductivity | conductivity of the polysilicon (calibrated on the vacuum case) | yes: a one-dimensional fin gives a power ratio of 4.7 to 7.4 against 5.97, depending on the assumed gas conductivity |
| baker2009-thermal-microactuators | phinney2009-actuator-resonance | C | gap | residual stress, modulus | within 9 percent on assumed inputs |
| kielb1985-twisted-plates | kielb1985-twisted-cantilever-plates | B | gap | Poisson ratio (weak) | untwisted bending only |
| compumag-team23-magnet-force | team23-coil-magnet-force | C | now, by a workaround | remanence of the magnets, winding diameter | as good as the data allow |
| milyutin2011-aln-shear-baw | milyutin2011-shear-resonator-pitch | C | gap | reflector thicknesses, film c55 | yes, within 4.3 percent |
| kirincic2025-plate-fin | kirincic2025-plate-fin-natural-convection | C | gap | heat loss of the water vessel | yes, within 3.3 to 6.4 percent |

Five of nine records reach B, none A. Four of the B records can run now.

Count of the record files after the corrections of 2026-12-26: 9 records; grade B 5, C 4; readiness now 5, gap 4. Each changed record ends with a dated line under `changes`.

The first author of the paper in `baker2009-thermal-microactuators` is L. M. Phinney; the records use that name.

## Result: material data

| Paper | Usable | Rows | Note |
|---|---|---|---|
| beliaev2022-sin-films | yes | 34 | density, stress and optical gap of six kinds of silicon nitride film at two thicknesses. Density of the mixed-frequency PECVD film left out: Table 1 and Table C.1 give the two sublayers with opposite labels. The Si/N ratio printed for that film (1.14) does not follow from its own atomic percentages (0.88) |
| tsubouchi1985-aln-saw | yes | 19 | full stiffness, piezoelectric and permittivity set, with temperature coefficients; fitted to surface-wave data, not measured one by one. Table II repeats the C33 value under the label C11 |
| veldhuijzen2018-pcb-layers | partly | 13 | six measured rows (expansion, modulus, glass transition of a bare stack); six layer rows are calculated and one copper row is derived |
| altermatt2003-intrinsic-density | yes | 1 | see below |
| guo1990 (Table A.1) | as handbook data | 50 | manufacturer sets for PZT-4, PZT-5A and PZT-5H, read second hand, and two measured sound speeds |
| milyutin2011 | yes | 2 | effective d33 of AlN films of good and poor texture |

Total 119 rows in 15 tables. The repository checker gives 0 errors on them; its 30 warnings are new names of materials and properties. Two ids need a decision on merging: `silicon--n_i--008` replaces the row of that id, and `copper-plated--E--901` is a provisional number.

## Intrinsic density of silicon

The choice in `../../materials-atlas/AUDIT-silicon.md` does not change: 1.00e10 cm-3 (Sproul and Green, no narrowing model) as default, 9.65e9 cm-3 only together with the Schenk 1998 narrowing. The full paper sharpens the alternative:

- one-sigma uncertainty is 3 percent or more (p.1603), although the introduction prints 9.65(3)e9; the difference between the two values, 3.5 percent, is therefore about one sigma;
- it also needs Fermi-Dirac statistics and a lattice electron mobility of 1520 instead of 1414 cm2/(V s), stated for float-zone wafers;
- it holds at 300 K only; the paper gives no temperature law.

The existing row was read from the abstract and has no uncertainty; the row here can replace it.

## Experiments not made into records

- Guo: PZT-5A disc 19.96 x 2.01 mm (Table 4.2; its measured sound speed is 4 percent below the handbook, and thickness modes miss by 5 to 7 percent), PZT-5H disc 50 x 10 mm (Table 4.4; measured and computed mode order differ), PZT-4 discs (dimensions not found on the pages read).
- Phinney: displacement against current (needs geometric nonlinearity, expansion, modulus and stress), force, transient response.
- Xie: prism of 55 cells (field maps only).
- TEAM 23: side force (3D magnetostatics; distance not stated for that table).
- Milyutin: electrode-modulated resonator near 2.03 GHz.

## Engine additions by records unlocked

| Addition | Effect |
|---|---|
| Twist option on extrude, or a coordinate map on mesh nodes | unlocks the Kielb record; the only grade B that cannot run |
| Axisymmetric piezoelectric eigenmodes | two Guo records become cheap and free of unwanted modes |
| Temperature-dependent conductivity | better Phinney thermal record |
| Driven piezoelectric admittance with loss and absorbing layer | Guo impedance curves; Milyutin stays C without its thicknesses |
| Remanence source and force output | TEAM 23 direct; stays C |

## Not checked

- No record was run in the engine. "Now" rests on reading the physics and geometry packages.
- Own checks were closed formulas, a ring-current sum (TEAM 23) and a small finite-difference solution (Xie). The scripts were scratch work and are not kept.
- Milyutin PDF pages 45 to 66 have no text layer and were only looked at as small images; chapter 5 was skimmed. Kirincic pages 20 to 24 and the theoretical rows of the Kielb tables were not read in full. Guo: only the chapters named in the records.
- Values marked `figure_read` were read once by one reader. Xie wall coordinates were read from the drawing, not from a table.
- Companion reports cited for missing inputs were not searched for (no network).
- Licences of the Guo thesis, TEAM 23, Milyutin, Tsubouchi and Altermatt copies are not stated on the pages read.
