# Setup and assumptions, written before the first device run

**What is compared, stated in advance**
1. Each voltage-length product (VpiL, V cm): film 1.5 um at gaps 10, 10.5, 11, 12 um and 4.0 um wavelength; at gap 10.5 um also 3.95, 4.3, 4.5 um; film 0.9 um at gaps 13.2 and 15.6 um.
2. Main question: slope (V cm per um) and intercept (V cm) of the straight line through VpiL against gap at 4.0 um, least squares over the same gaps, for each film. The 0.9 um film has two gaps, so its line has no residual. A simulated line that differs by one factor in slope and intercept means a wrong scale (Pockels value, overlap). The same slope with a shifted line means a wrong gap offset.
3. The mode area is not compared: the authors' definition is not given.

**Voltage convention.** Signal-to-ground voltage between adjacent transmission extremes; VpiL = lambda / (2 |dn_A - dn_B|), dn per volt of that voltage, L = length of one arm. No extra factor of 2. Signal in the middle, a ground on each side: the field points along +x in arm A and -x in arm B, one crystal axis for both. Arm B is sampled from the mirrored side, not assumed.

**Mode rule.** Highest index among modes with TE fraction above 0.5. It must be above the TE0 index of the etched slab beside the rib (three-layer formula) and above the sapphire index; otherwise the run stops. Reported for each run: energy share in sapphire, beyond the electrode edges, inside the electrode volume and within 1 um of the window walls. Window 22 x 15 um (10 um into the sapphire) between metal walls; electrodes are air in the mode, with a check as ideal conductors.

**Material values**
- Pockels and static permittivity: the coordinator's main set and variants a, b (`SETS` in run.ts).
- Lithium niobate index: library (Zelmon 1997), range 0.4 to 5.0 um; 4.5 um is 0.5 um from the end.
- Sapphire index: Malitson, range 0.2 to 5.0 um; 4.5 um is 0.5 um from the end.
- Sapphire static permittivity: 9.3 across and 11.5 along the c axis (materials/sapphire.yaml; a model input of the AWS Palace example, no measurement named there). c-plane in the main case, r-plane as a variant with its in-plane direction at two ends.

**Assumed, missing in the blind file**
- Signal 20 um, grounds 100 um; ribs centred; etch 0.92 um for the thick film.
- Electrodes stand on the etched slab. The blind file does not say where they stand. Variant: on the sapphire, film removed under them.
- Straight electrode walls; ideal conductors for the static field; no conduction in film or sapphire; sapphire 500 um thick, no metal below; no optical loss.

**Grading result:** setup.yaml at mesh level 0. Numerical target: last mesh step and window change below 1 %.

**Prior knowledge.** The agent has an uncertain memory of about 22 V cm in connection with this work, not checked, from general knowledge. No key, review or paper was opened. No input was chosen by the agent to match it: all come from the blind file, the coordinator's list or the choices above.
