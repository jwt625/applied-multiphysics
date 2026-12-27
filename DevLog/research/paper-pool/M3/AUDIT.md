# Audit of the M3 records graded A or B

Date: 2026-12-26. Second reading of five records against the page images; every graded table value was checked. No record changed. "Engine" = auditor's minimal run; "estimate" = auditor's hand calculation. See also `../M1/AUDIT.md`.

| Record | Grade now | Proposed | Verdict |
|---|---|---|---|
| guo1990-pzt5a-rod-modes | B, now | B, now | runs in 4 s; four modes without a formula |
| guo1990-pzt5a-disc-radial-modes | B, now | B, now, with a mode filter | the 4 % limit means nothing without mode identification |
| xie2013-labyrinth-cell-index | B, now | B, now | drawing transcribed correctly; a path-length formula passes most of it |
| phinney2009-thermal-actuator-pressure | B, now | B, at the limit | the answer is among the inputs; a one-dimensional fin passes |
| kielb1985-twisted-cantilever-plates | B, gap | B, gap | all values right; the solver itself is ready |

No blocker, 4 major, 6 minor.

## Errors

| Record | Field | Stored | Correct | Page | Severity |
|---|---|---|---|---|---|
| phinney2009 | boundary_conditions, total heat | 8.245 and 49.23 to 49.26 mW | the second value over the first is the target 5.97. Input: 8.245 mW and equal mean leg temperature | Table 3, p.22 | major |
| phinney2009 | formula_check | no formula, 40 mW | a 1D fin with a microstrip fringe width and nitrogen k of 0.030 to 0.036 W/(m K) gives a ratio of 4.7 to 7.4 (5.9 at mid-values), peak 220 to 225 C, position 193 to 202 um (estimate). The last two always pass; the ratio mostly tests the assumed k | Table 3, p.22 | major |
| guo1990 disc | risks, mode choice | sort by symmetry | the quarter model has about 30 modes in 426 to 491 kHz, one axisymmetric (engine), so the nearest mode always passes. Require the axisymmetric share of the surface motion or a net electrode charge | Table 4.1, p.126 | major |
| xie2013 | formula_check | no independent path length | the centre line of the drawing is about 126 mm (estimate): zero at 2722 Hz (3.3 % low, passes 5 %), index -1.75 and -1.44 at 2000 and 2100 Hz (pass), -1.15 at 2200 Hz (fails 0.35) | Fig. 1a, p.2 | major |
| guo1990 rod | conditions, mode 2 | 353.5 kHz | that is the author's model. Engine, converged: 133.4, 387.5, 404.2, 476.3, 543.5, 593.7 kHz; the measured five lie within 0.7 %. The author's modes 2 and 3 (353.5, 389.3) differ by up to 10 %, cause unknown | Table 4.3, p.127 | minor |
| guo1990 rod | risks | not listed | shunt capacitance spoiled the impedance curve; the author says resonances were not affected | p.118 | minor |
| guo1990 disc | targets | modes 1 to 11 | mode 12 (639.2 kHz) is also measured | p.126 | minor |
| phinney2009 | geometry, locators | p.11, p.11-12 | layers, shuttle and number of legs are on p.10 | p.10 | minor |
| phinney2009 | missing, leg distance | about 60 um | about 80 um, scaled on the 300 um legs | Fig. 2, p.11 | minor |
| xie2013 | conditions | N/A | pulses of about 5 periods in 50 Hz steps; microphones 25 in before and 9 in after the cell | p.2 | minor |

## Independence

- **Guo**: fair. The constants are the maker's, not fitted to these parts. The sound speed of 4303 m/s was measured on this same disc: hide it, and do not use it for the 951.1 kHz mode.
- **Phinney**: conductivity is calibrated on the vacuum run, so nothing at 0.05 Torr is a target. The power ratio stays fair if gas data come from elsewhere.
- **Xie**: fair; the simulated curve is from COMSOL and must not be used. **Kielb**: fair; the modulus was measured separately, ratios do not need it.

## Readiness

Guo and Xie ran as specified. Xie gives -1.89, -1.58, -1.29 at 2000 to 2200 Hz and a zero near 2800 Hz; it misses 2300 and 2400 Hz by 0.5, as the record says. Kielb: no twist in the geometry package, confirmed. Turning the mesh nodes of a box in a script gives torsion ratios within 2.1 % of all eight measured values, so a twist option is the only thing missing.

## Ranking: cases that run now, by how much they test the solver

1. spinner1960-bar-flexure: round bars; formula misses up to 1.15 %, engine 0.12 %.
2. tefft1961-square-bar-torsion: A12 modes 4 to 7 and the cube; engine within 0.1 %.
3. guo1990-pzt5a-rod-modes: modes 3 to 6.
4. guo1990-pzt5a-disc-radial-modes: modes 6 to 11, with the filter.
5. spinner1960-cylinder-longitudinal: II-1r mode 3 only (formula 0.52 %, engine 0.03 %).
6. xie2013: mostly path length. 7. ryu2012: engine 71 against 70 MPa, area formula 56 passes narrowly. 8. phinney2009: gas data decide. 9. heldenfels1952: formula and solver give the same score.

Kielb would be third once twist exists.

## Blind copies

| Case | Hold | Hide |
|---|---|---|
| Spinner, bending | length, section and density per bar; E 208.4 and 211.3 GPa; G 82.09 and 82.21 GPa; nu 0.285; free surface; bending direction | f(flex), T, k/l fits, Pickett comparison, E from bending, the round against square finding |
| Tefft | edge 3.4950 cm, t/l, density, G/rho, nu 0.27 to 0.29; free; mode family and order | all square-bar frequencies, R/R0, eq. 6 and its constants, Fig. 1, the size of the formula error |
| Guo rod | 5.00 x 10.07 mm, Table A.1 set for PZT-5A, poling axis, both ends at zero volts; report axisymmetric modes below 650 kHz | measured and predicted columns of Table 4.3, which mode was not seen, 137 kHz estimate |
| Guo disc | 40.10 x 2.03 mm, same constants, both faces at zero volts; report axisymmetric extensional modes 1 to 11 | Table 4.1, 4303 m/s, 962 and 964.9 kHz, formula errors per mode |

## Not checked

The C records and the 15 material tables, except PZT-5A constants. Phinney was not run in 3D. The strongest thickness mode of the disc was not identified, and disc modes 4, 6, 8 and 10 were not computed. Sister reports are not held.
