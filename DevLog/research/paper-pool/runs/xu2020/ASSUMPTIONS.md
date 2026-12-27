# Setup and assumptions, written before the first device run

- Voltage: Vpi is the voltage between signal and ground that moves one modulator (I or Q) from a transmission maximum to the next minimum. VpiL = lambda / (2 |dn_A - dn_B|), dn per volt of that same voltage, L = length of one arm. Vpi = VpiL / L for L = 7.5 and 13 mm. No extra factor of 2.
- Fields: signal in the middle, a ground on each side. The static field points from the signal to the ground, so along +x in arm A and -x in arm B. Both arms are one crystal with one c axis, so the index changes are opposite (push-pull). Arm B is the mirror image of arm A and its field is sampled, not assumed.
- Overlap: the engine integrates d(eps) = -eps (r E) eps over the vector mode, with all of r13, r22, r33, r51. For a field along z in bulk this is n_e^4 / n_eff, not n_e^3. The known-answer case tests this.
- Material values: fixed by the coordinator from DevLog/research/materials-atlas/AUDIT-linbo3.md. Main run and variants a to d are in run.ts (SETS). Optical indices are from materials/ at 1550 nm (Zelmon, Malitson).
- Assumed (missing in the paper): 4.7 um buried oxide on silicon (permittivity at 300 K, no loss, no charge); air in the gaps; 1550 nm; design dimensions; rib centred; electrodes on the slab.
- Modelling choices: one modulator alone (the neighbour behind the shared ground is left out); electrodes are ideal conductors for the static field and air for the mode; straight electrode walls; bonded film uses one bulk tensor; static field without conduction in film, oxide or silicon.
- Result used for grading: TE0 of setup.yaml at mesh level 0 (87 460 nodes). Numerical target: last mesh step and window change below 1 %.
- Bandwidth is not simulated and not graded.
- Prior knowledge: the agent recalls published values for this device from general knowledge, about 3.1 V (7.5 mm) and 1.9 V (13 mm), without having opened the key. The test is therefore not blind in the strict sense. All inputs come from the blind file and the coordinator's fixed list; none was chosen by the agent to match.
