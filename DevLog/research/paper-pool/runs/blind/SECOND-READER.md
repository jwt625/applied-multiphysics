WARNING: this file may contain answers (measured values, authors' results). Do not read it before a blind run is finished and frozen.

# Second reading of seven blind input files, 2026-12-26

Sources read: full text of each local paper, plus page images of the figures that hold dimensions or target data. Tian 2020 includes its supplement in the same PDF. Supplement not held: Xu 2020. Hand estimates below are formulas only; no simulation was run. "By eye" marks values read from a page image.

## Summary

| Paper | Ready | One-line formula passes the suggested limit? | Main doubt about a target |
|---|---|---|---|
| cai2019 | yes | no | difference between wafers contains more than leakage |
| im2020 | yes | yes, all four targets | peak position sits at the edge of the scan |
| soltani2007 | only for the spacing of labelled radial orders | nearly (2 % off, limit 1.5 %) | record joins two different resonances |
| tian2020 | yes, eigenfrequencies only | partly (range of local spacing yes, envelope period no) | model thicknesses probably adjusted to the data |
| xu2020 | yes, with buried oxide assumed | no (25 % low without the overlap factor) | stated 7.5 mm voltage is about 4 % below its own curve |
| colgan2023 | needs a predicted heat transfer coefficient first | yes at 32 L/min once the authors' coefficient is given | coefficient comes from the same data |
| huang2019 | yes, oxide values assumed | mostly (paper formula within 17 to 30 %) | 88 and 99 GHz rings above 1 MHz approach the noise floor |

## Leaks found and removed

- tian2020: 17.515 MHz in a target title and definition; 3.0145 GHz (a measured mode) in the definition; the study line gave mode numbers 57 to 285 for 1 to 5 GHz, from which the mean spacing follows.
- soltani2007: 1520.19 nm in a target title and 1520.188 nm in the note on fitted labels. Also a remark on how far a constant-index model would be off, together with the tolerance.
- colgan2023: conditions of the model target gave the mean and hot-spot difference between model and measurement; conditions of the pressure target gave the simulated 45 kPa at 34 L/min; the apparent heat transfer coefficient (96000 / 98000 / 104000 W/m2/K) was an input although the authors derive it from the measured means.
- im2020, cai2019, xu2020, huang2019: no target value found.
- Evaluation points (frequencies, velocities, flow rates, arm lengths) were missing where make_blind.py met `points` or a text value. They are inputs and were added.

Check after the edits: a script listed every number of each key file, of any length, that also appears in the blind file; all free text was then read by eye. Remaining matches are inputs or evaluation points: oxide and rib widths (cai2019), arm lengths (xu2020), frequencies (huang2019, tian2020), velocities and flow rates (colgan2023), or chance matches (sensor coordinates 14.8 and 15.3 mm, heater edge 26.5 mm, coupling 5.5 %, figure and date numbers).
Judgement calls left in: tian2020 still says "over one oscillation below 3.5 GHz", which tells the reader that the spacing oscillates; soltani2007 gives the scan range 1518 to 1545 nm and the authors' label (radial 2, azimuthal 218), needed to define the target; colgan2023 keeps 6.2 C coolant rise, an energy balance by the authors that equals one measured sensor mean by coincidence (inlet-side W).

## cai2019

Added to the blind file: crystal axes and index assignment, absorbing layers on all four sides (stated by the paper, was "assumed"), LN substrate as geometry, rib width reference, straight lengths, loss extraction method, wavelength, lossless model.
Add to the topic record: all of the above.
Targets:
- The measured loss includes sidewall scattering. The 1.5 um minus 2 um differences are 0.17 and 0.22 dB/cm (Table 1), while Fig. 2(c) puts the calculated leakage at 1.5 um at a few hundredths of dB/cm or less (by eye). So the three wafers differ by about 0.2 dB/cm for reasons other than leakage. This is small against the 1 um minus 2 um difference (2.23 and 1.48) but is a bias the table errors do not show.
- At 1 um width the 1 um oxide value has an error of 0.5 on 3 dB/cm. The limit "factor 2.5" is loose.
- Fig. 2(c), 1 um width at 1 um oxide: reading between the 5 and 1 dB/cm contours gives about 3 dB/cm (by eye), the upper end of the 2 to 3 in the key.
Formula: exponential decay in the oxide gives the trend but not the prefactor, so no one-line pass. The solver is tested.
Open: sidewall angle, index values.

## im2020

Added: antenna width 2.0 um read from Fig. 3(c) (the file had "not given"), role of the indices 1.97 and 1.94, groove side and filling, 32 channels, guide loss, angle equation, measurement definitions, authors' 2D time-domain model.
Add to the topic record: the same; remove "width not given" from the missing list.
Targets:
- Angle: comes from beam displacement 0, 4.5, 8.9 mm at 8, 10, 12 cm (Fig. 4c), slope 12.5 deg. Chip tilt against the translation axis is not discussed. The steering range is free of tilt and is the better target.
- Peak-to-dip distance and peak position come from a smooth curve through 11 points. Device A scatters by 1 to 2 dB about its curve (Fig. 6, by eye), and its maximum lies 5 to 10 nm from the end of the scan. The peak is 1540 nm in Fig. 6 and 1535 nm after the authors' loss removal. The latter depends on spectra of other parts (converter, splitter).
- The power includes the fibre coupling and converter, which are other devices in the path.
Formula: all four pass. Quarter-wave rule for core plus buried oxide: peak-to-dip 70 and 27 nm against 65 and 28 (limit 7); peak 1540 nm against 1535 (limit 20). Slab mode (index 1.94, mean core thickness) plus grating equation: 13.1 deg against 12.5 and range 6.55 deg against 7.4 (limits 1.0). With index 1.97 the angle is 14.7 deg and fails. This case tests inputs more than the solver. A stricter test would be the dip depth or the curve shape.

## soltani2007

Added: starting silicon 250 nm, full etch, bus waveguide 550 nm at 220 nm gap, absorbing layer in the authors' model, scan range, missing radius reference.
Add to the topic record: the same, and correct the target below.
Targets:
- The record treats the dip near 1520.2 nm in Fig. 3a as the mode at 1520.188 nm in Fig. 3b. Fig. 3b shows a dip of only about 12 % (0.6 dB), which would be hidden in the 4 dB noise band of Fig. 3a. The dip seen in Fig. 3a is about 18 dB deep. An undersampled scan makes a dip shallower, not deeper. So the family 1520.2, 1525.2, 1530.3, 1535.3, 1540.5 nm is probably another radial order. The paper says that higher radial orders reach critical coupling and the first few do not (p.8), which points the same way.
- The same holds for 1533.642 nm (Fig. 4, dip about 35 %) against the dip of about 14 dB near 1533.6 nm in Fig. 3a. The proposed anchor for the second family is therefore weak.
- The 5.08 nm spacing is still a valid measurement, but its radial order is unknown. The blind file now asks for orders 1 to 5. Compare as "is there an order that fits", which is a weak test, or drop to context.
- Fringes in the baseline of Fig. 3a do not move the dips by an amount that matters here.
Formula: slab group index 3.74 with a 20 um radius gives 4.98 nm, 2 % below 5.08 (limit 1.5 %). Not a pass, but close: the value of the solver here is the radial order dependence.

## tian2020

Added: nominal thicknesses as lead values (AlN 1.0, SiO2 5.4, Si 230 um), Table 1 set kept as a labelled second run, waveguide and actuator dimensions, grounded electrode, 50 ohm reference, dip-based mode frequencies, authors' 1D model.
Add to the topic record: the same.
Targets:
- Table 1 (0.92, 5.44, 231.5 um) is probably adjusted: the calculated curve follows the measured accumulated deviation to about 1 MHz over more than 200 modes (Fig. 3d), much finer than thickness tolerances allow. The paper does not say so; this is our inference. The Table 1 numbers were left in the blind file because fitting is not established. If the coordinator prefers, remove them (five locators, the first `missing` entry).
- Measured modes are reflection dips, the model uses parallel resonances. Near 4 GHz, where coupling is strongest, the two can differ.
- S11 has a baseline near -3.5 dB where the model is near 0 (Fig. 3a-b), so the instrument path or probe is in the data. The authors name calibration and parasitic capacitance. Level and dip depth must not be compared; frequencies are little affected.
- Single points of the local spacing scatter by up to 0.3 MHz near 2.6 and 4 GHz (by eye), larger than the 0.1 MHz in the key.
Formula: effective-length expressions of the paper with Table 1 give spacings of 16.9 and 17.7 MHz. The peak-to-peak value is then 0.75 against 0.7 MHz (limit 0.15), a pass. Oxide half-wave spacing v/2d is 518 MHz against 490 (limit 5 %), a narrow fail. The positions of the maxima and the accumulated deviation need the full stack, but a 1D transfer matrix is enough.

## xu2020

Added: 1.5 um from rib to electrode, shared middle ground, X-cut, guide loss, sweep and bias definition, possible resist residue.
Add to the topic record: the same.
Targets:
- Fig. 3b shows minima near -3.15 and +3.3 V, so the half-wave voltage from both is about 3.2 V, not 3.1 (by eye). VpiL is then 2.4 V cm and agrees with the 13 mm device. The 6 % scatter between lengths is probably reading, not device spread.
- Fig. 3c shows extremes near -1.05 and +1.0 V, about 2.05 V, for a device that is not named. If it is the 13 mm one, repeats differ by about 8 %.
- Curves are offset from 0 V, and bias drift is reported (Fig. 2b); a 100 kHz sweep between extremes avoids both.
- Bandwidths are lower bounds set by the analyser (67 GHz). Not a test.
Formula: wavelength x gap / (2 n^3 r33) gives 1.8 V cm with full overlap, about 25 % below the measurement (limit 10 %). The overlap factor needs the solver.
Open: buried oxide thickness. Request: supplement of 10.1038/s41467-020-17806-0.

## colgan2023

Added: heater and sensor coordinates from Fig. 7b, stack order, insulated face corrected from back to front of the test wafer, flow layout, fin direction, velocity, regime, inlet temperature, authors' model domain, evaluation points.
Withheld: apparent heat transfer coefficient 96000 / 98000 / 104000 W/m2/K at 32 / 34 / 38 L/min. Suggested order: first run predicts it from the fin geometry; second run uses the released values and is judged only on sensor differences.
Add to the topic record: coordinates, stack order, insulated face, 6.6 C local coolant rise, exclusion rule.
Targets:
- Coolant rise: 6.2 C matches 13.8 kW over the whole wafer flow, but 74 x 199 W is 14.7 kW, so some sites were off. A powered chip sees about 6.6 C if the flow is shared evenly.
- From 32 to 34 L/min the outlet-side W and NW values fall by 1.2 and 1.7 C although the power rises, while C and HS rise. It is another cooler. Differences between coolers are thus as large as the 2 C limit; do not read the three flow rates as one series.
- At equal power the centre and hot-spot readings also depend on flow maldistribution and etch depth, which one-site models leave out.
- Pressure includes the external manifold. No separation is possible.
Formula: coolant rise + flux x (15.6 + 1/h) with the authors' h gives, at 32 L/min, outlet 12.3, inlet 5.7, C 9.0, HS 14.5 C, all within the limits. At 34 and 38 L/min only the outlet NW sensor fails, by 0.1 to 0.2 C. With h released, this case tests the inputs, not the solver. Only the prediction of h is a real test, and that needs a flow model.

## huang2019

Added: stated radii 23 and 1200 um, core taper, conversion to frequency noise, evaluation frequencies, authors' corrections to the spectrum, note that Table I covers the nitride only.
Add to the topic record: the same, and the measured 20 GHz ring, which the record leaves out although its radius is stated (1200 um). It is a better second case than the 88 and 99 GHz rings below 1 MHz.
Targets:
- The spectrum was divided by the cavity linewidth and the bias-tee response, so high-frequency points carry instrument corrections.
- 1 THz ring: well above the floor of 3 to 4 Hz/sqrt(Hz) at all four frequencies. In Fig. 3 the level rises from 0.91 to 1.09 between 1 and 120 uW, mostly upward with power, so a small probe-induced part is possible. Fig. 3 at 10 MHz lies near 12 to 19 Hz/sqrt(Hz) against 12 in Fig. 4 (by eye). The 10 MHz point deserves a wider error than 7 %.
- 99 GHz ring: above the authors' own model below 200 kHz and flattening above 3 MHz (excess noise and floor). 88 GHz: usable at 0.1 and 1 MHz.
- Spikes at 50, 100 and 150 kHz are the calibration tone and technical noise. The 0.1 MHz point must be read beside the spike.
Formula: the paper's closed expression (dashed curve, by eye) lies about 16 % above the 1 THz data at 0.1 MHz, 20 to 25 % at 1 MHz, about 30 % at 3 MHz and 15 % at 10 MHz. The limit is 30 %, so the formula passes or sits at the edge. A limit of 15 % would separate the solver from the formula, but the oxide values are assumed, so it cannot be claimed today.

## Not checked

- Papers and data cited by these papers, and the Xu 2020 supplement.
- Published journal versions of cai2019, tian2020, xu2020 and huang2019 (arXiv versions read).
- Whether the engine accepts each input; readiness labels were left as they were.
- Values already in the key files were compared with the figures only where noted above.
- Tian 2020 pages on optical tuning were read quickly, as they do not feed the targets.
