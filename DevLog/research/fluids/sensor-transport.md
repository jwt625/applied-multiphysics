# Dissolved species carried to a sensor surface: is there enough to validate it

Date: 2027-01-02. Audited 2027-01-02 01:18 PST by a second reader: corrections are worked in, see section 8. Question from `DevLog-111`: may transport of molecules by laminar flow to a binding sensor surface come into scope? Condition of the owner: only if validation data or examples exist.

Terms. H channel height, W width, L sensor length along the flow, U mean speed, D diffusion constant, c0 inlet concentration. Re = U x hydraulic diameter / nu. Pe_H = U H/D. Pe_s = G L^2/D with G the shear rate at the wall, 6U/H between plates. F = capture rate per width / (D c0), the Sherwood number on L. k_m = F D/L. Da = k_on b_m/k_m, Damkohler number: binding against transport, b_m = density of binding sites.
Labels: READ = full text or page text read; EXTRACT = only text returned by a search; COMPUTED = computed here; MEMORY = not checked. Page texts came through a fetch tool that summarises: check every number against the paper before it enters a case. Water: nu = 1e-6 m2/s assumed.

## 1. Verdict

**Enough for part of it.**

| Part | Enough? | Why |
|---|---|---|
| Diffusion and flow to an absorbing wall | **Yes** | Closed forms with known limits. The strip formula agrees to 0.4 % or better with a spectral solution made in the audit, for Pe_s from 10 to 10,000. The present heat solver already gives the same numbers within 0.13 % |
| Binding with a finite rate and saturation | **Yes, calculated only** | Exact well-mixed limit; a reduced integral equation gives a second route in between. No open table good enough was found |
| Measurement without binding | **Yes, one open case, for shape and not for absolute flux** | Abadie et al. 2019: a pulse of a dissolved species made at one electrode and detected at another downstream, channel, electrodes, flow rate and D all stated, no fit to the curves reported. The flow speed was calibrated in the channel, and the state of the first electrode after the pulse is not stated. The absolute test, steady current at a microband, is in two papers that could not be opened |
| Measurement with a photonic read-out | **Not yet** | No open paper states everything. By its abstract, one closed paper may fit: Lynn et al., Lab Chip 2019, plasmonic sensors, measured transport coefficient compared with a model. It decides this part |

Recommendation: take transport and binding into scope as one package after 1.0.0. It needs **no flow solver** for straight channels, since the velocity profile is known. Do not call it a validated photonic sensor until Lynn 2019 has been read and reproduced.

## 2. A: exact and asymptotic solutions

| Id | Problem | Formula | Limits | Source, what was read |
|---|---|---|---|---|
| A1 | Layer over an absorbing wall, linear shear (Leveque) | Local flux = 0.538366 D c0 (G/(D x))^(1/3), the factor is 1/(9^(1/3) Gamma(4/3)) | Layer much thinner than H; no diffusion along the flow; x from the leading edge | Formula MEMORY, number COMPUTED. Agrees with the Levich form in Chemosensors 13, 401 (2025), https://doi.org/10.3390/chemosensors13110401, READ: 1.468 there, 1.467 here |
| A2 | Strip of finite length, with its edges (Newman) | F = 0.8075 Pe_s^(1/3) + 0.71 Pe_s^(-1/6) - 0.2 Pe_s^(-1/3) | Pe_s large; strip across the full width; layer much thinner than H | Beijersbergen and Charmet, arXiv 2512.21997, READ. Coefficients rounded there (0.81); the paper swaps the two references for A2 and A3. COMPUTED check below |
| A3 | The same strip at small Pe | Sh = pi/(ln(2/Pe^(1/2)) + 1.0559 + beta); beta from the reaction, 0 for an absorbing strip | Pe much below 1, unbounded shear flow; Pe here on half the strip length, inferred because A2's source writes 4/Pe_s^(1/2) | Cambridge page of the Eur. J. Appl. Math. paper on a finite strip at small Pe, abstract page READ. beta = 0 and the factor of length confirmed in the audit: with Pe_s on the full length, pi/(ln(4/Pe_s^(1/2)) + 1.0559) gives 0.4458 and 0.6621 at Pe_s = 1e-4 and 0.01, the spectral solution 0.4458 and 0.6621 (0.8742 against 0.8732 at 0.1) |
| A4 | Duct with absorbing wall, far down | Same as FC-13 with temperature replaced by concentration | As FC-13 | In the repo |
| A5 | Spreading of a cloud (Taylor-Aris) | Plates: 1 + 2 Pe^2/105 with Pe on the half gap, which is 1 + Pe_H^2/210; pipe: 1 + Pe^2/48 with Pe on the radius | Long times; mean speed | In the repo, FC-15 |
| A6 | Well-mixed binding (Langmuir) | b/b_m = c0/(c0 + K_D) x (1 - exp(-(k_on c0 + k_off) t)), K_D = k_off/k_on | Da much below 1 | Rate law READ in several papers below; solution elementary |
| A7 | Two-compartment model | c_s = (k_m c0 + k_off b)/(k_m + k_on (b_m - b)), then the rate law | An approximation: layer steady, flux averaged over the sensor | Form READ in PMC7836060 and arXiv 2512.21997. **No gate**: it is not exact |
| A8 | Binding with a depleted layer, as an integral equation for b(x, t) | One equation on the surface in place of the 2D problem; the simpler corrected rate constant has an error of order Da^2 | Layer thin and steady; no diffusion along the flow | Edwards and Jackson, Appl. Math. Lett. 15, 547 (2002), abstract READ; Edwards, Goldstein, Cohen, J. Math. Biol. 39, 533 (1999), abstract and Table 1 READ. Free copies on a co-author's pages |
| A9 | Two streams side by side (T-sensor) | Averaged over the height: profile (1 - erf(Y/(2w)))/2 with w = sqrt(3 X D/(2 U_max)); near the top and bottom walls the width grows as X^(1/3), in the middle as X^(1/2) | Pe large; side walls far away. Error of the averaged form below 5 % for x = X/(H Pe) above 0.03, Pe on the centre speed | Salmon and Ajdari, arXiv cond-mat/0702023, READ |

**Check of A2 (COMPUTED).** Finite volumes in 2D on a graded grid, linear shear, absorbing strip, diffusion in both directions. The two grids have about 5,000 and 25,000 cells; the script is not in the repo.

| Pe_s | F, two grids | A2, three terms | A1 averaged, one term |
|---|---|---|---|
| 10 | 2.115, 2.119 | 2.131 | 1.740 |
| 100 | 4.028, 4.036 | 4.035 | 3.748 |
| 1,000 | 8.265, 8.281 | 8.280 | 8.075 |
| 10,000 | 17.50, 17.54 | 17.54 | 17.40 |

**Second check, in the audit (COMPUTED).** Spectral solution: the wall response in Airy functions, the flux in Chebyshev functions with the edge singularity built in; 10 and 16 terms agree to 2e-4 in the last row and better above. Last column: the repo's present heat solver with rho cp = 1, k = D, quadratic triangles.

| Pe_s | Spectral | A2 | Present heat solver (nodes) |
|---|---|---|---|
| 1 | 1.269 | 1.315 (too small for A2) | not run |
| 10 | 2.1206 | 2.1286 | 2.1210 (9,177) |
| 100 | 4.0389 | 4.0332 | 4.0399 (7,395) |
| 1,000 | 8.2867 | 8.2788 | 8.2890 (6,525) |
| 10,000 | 17.547 | 17.541 | 17.553 (5,945); 17.569 (3,255) |

A2 is computed here with the coefficients 0.7058 and 0.1984 (MEMORY). The grid values above lie 0.1 to 0.3 % low.

Diffusion along the flow matters for small sensors: 18 % at Pe_s = 10, 7 % at 100, 2.5 % at 1,000.

## 3. B: published calculations

| Id | Source, access | Geometry and numbers | Target | Missing or wrong | Grade guess |
|---|---|---|---|---|---|
| B1 | Band electrodes in a channel, Sensors 18, 3196 (2018), https://doi.org/10.3390/s18103196, open, READ | Electrode length 1, channel height A = 1 to 5, length 10, Re 1, Pe 10 to 100 | **Table** of fits: current = m Pe^n + c for 15 cases. Flat electrode, A = 1: m 1.1677, n -0.6386, c -0.0042 | Velocity scale not stated; centre speed inferred from the ratio of its collection and current tables. **3.2 to 4.6 % below the values computed here**, by two methods, in nine points (A = 1, 2, 5; Pe 10, 50, 100). The likely cause is its mesh: the paper states a change of about 1 % from cells of 0.02 to 0.01; for the square-root singularity at the electrode edges that leaves about 3.4 % at 0.02 (ESTIMATED). If its Pe were on the mean speed, the gap would be 16 to 17 % at A = 1 | C. **Not a benchmark**: our own values are the more exact ones |
| B2 | Suspended waveguide sensor, Sensors 12, 14327 (2012), https://doi.org/10.3390/s121114327 (DOI built from the journal address), open, READ | H 50 um, strip 25 um, U 5e-5 to 0.4 m/s, D 1e-10 m2/s, k_on 9e6 /(M s), k_off 6e-5 /s, b_m 1.66e-9 to 1.66e-8 mol/m2. Re 0.005 to 40, Pe_H 25 to 2e5; Da 14 down to 0.7 for a flat strip at the largest b_m (COMPUTED) | Detection and saturation times, in figures. Photonic sensor, all inputs stated | No table, no measurement | B, demonstration |
| B3 | Obstacle over a sensor, Sci. Rep. 7, 5721 (2017), https://doi.org/10.1038/s41598-017-06204-0, open, READ | Strip 20 um, obstacle 20 x 20 um, U 1e-4 m/s, D 2.175e-11 m2/s, k_on 1e7 /(M s), k_off 2.6e-2 /s, b_m 1.8e-8 mol/m2, c0 6.4 nM | Time to 95 %: 440 s, with obstacle 242 s. Needs a computed flow | **Channel height not found in the text** (may be in a figure); Re, Pe, Da N/A for that reason | C until the height is known |
| B4 | Sample volume in biosensors, arXiv 2512.21997, open, READ | General; finite element runs against a two-compartment model | Times within 7.3 % on average, model code said to be open | Agreement of an approximation, not a reference value | C |
| B5 | Ring resonators with a concentration ramp, Anal. Chem. 84, 5556 (2012), https://doi.org/10.1021/ac300478f, free at PMC3428216, READ | H 175 um, W 500 um, path 5 mm, 10 uL/min, D 1e-6 cm2/s, six tables | k_on, k_off, k_m recovered from simulated curves | **We could not reproduce k_m.** Tables: 0.13 to 0.20 cm/s (first reading; the audit could not open the paper again). From the stated inputs: 3.4e-4 cm/s local in mid path, 4.1e-4 averaged over 5 mm, 2.3e-3 averaged over one ring of 30 um, if the layer starts at that ring. So the ratio is about 60 to 580, depending on the definition. Its definition is in a supplement not read; a different definition or unit is possible | Not used until the definition is known |

Not benchmarks: Zumbrum and Edwards 2015 (flow in the plane of the sensor, small Da; READ), PMC7836060 (single molecules; READ), PMC5487956 (DNA wells; flow in mL/min and velocities in um/s, D and site density not stated; READ).

## 4. C: measurements

### 4.1 With binding

| Id | Source, access | Geometry, flow | Constants | Target | Missing input | Grade guess |
|---|---|---|---|---|---|---|
| C1 | **Lynn et al., Lab Chip 19, 4117 (2019)**, https://doi.org/10.1039/c9lc00699k, abstract READ, paper not open to us | Plasmonic wires, disks and rods. Supplement, EXTRACT: 0.3333 mm3/s, L/H = 32, Pe 1871 to 2531, k_m = 0.0119 mm/s for wires | k_on, k_off and k_m taken from the same curves; Da near 1 by choice of DNA strands | Measured k_m against a model, "very well" in the abstract | H, W, D, c0, b_m and the tables: N/A until read | **A or B, the deciding paper** |
| C2 | Choi et al., Anal. Biochem. 405, 1 (2010), https://doi.org/10.1016/j.ab.2010.06.009, copy on the group's page, READ | **Photonic crystal** in a channel 30 um deep, centre speed 45 mm/s, antibody strip 500 um long or the whole channel. Re 1.8 | k_on 0.00727 mL/(ug s), k_off 0.0176 +- 0.0066 /s, measured on the same device and then used | Binding curves at 0.04 to 2 ug/mL, measured and computed, figures | D not stated. Speed simulated, not measured. One flow rate. k_on comes from initial rates without a transport correction although Da is about 4 to 9 (COMPUTED with D = 1e-10 m2/s **assumed**). Site density 22.5 ng/mm2 with 9 pg/mm2 per nm would mean a shift of 2,500 nm: a unit is wrong | C |
| C3 | Ring resonators, the paper of B5, READ | **Silicon rings**, 30 um, 175 x 500 um channel; 11.3 and 18.4 uL/min. Re 0.6 and 0.9 | PSA on antibody: k_on 7.4e5 to 1.0e6 /(M s), k_off 1.0e-3 to 1.2e-3 /s | Slower flow shows a transport effect, faster does not; fitted k_m with very wide or open limits | D and site density of the experiment not stated; Da about 0.2 to 0.3 if those of the simulation hold and D = 1e-10 m2/s (COMPUTED): weak test. Ring in a wide channel is 3D | C |
| C4 | Day et al., Protein Sci. 11, 1017 (2002), https://doi.org/10.1110/ps.4330102, free at PMC2373566, READ | Surface plasmon resonance, 100 uL/min | **Constants confirmed independently**: k_on 3.9e5 on the surface, 3.8e5 /(M s) in solution; k_off 0.13 and 0.16 /s | Transport coefficient measured 2.65 +- 0.6 e7, predicted 2.16e7 RU/(M s): 23 % apart, inside the error | Flow cell size and D not in the paper. One flow rate, error 23 % | C; B if the cell size is sourced |
| C5 | DNA in a channel, Sens. Actuators B 113, 281 (2005), https://doi.org/10.1016/j.snb.2005.03.034, free at PMC7125766, READ | 500 um wide, 8, 18, 50 um high, 15 mm long; 1 to 10 uL/min; D 9.943e-7 cm2/s. At 50 um: Re 0.06 to 0.6, Pe_H 335 to 3,350 | Not given | Fluorescence against height and flow rate, six repeats, figures, relative units | k_on, k_off, site density; no calibration to molecules. Da N/A | C, trend only |
| C6 | Benn et al., Anal. Biochem. 348, 284 (2006), https://doi.org/10.1016/j.ab.2005.10.033, copy on a co-author's page, partly READ | DNA on lines 40 um wide in channels | D and k_on are **fitted** to the same data | Signal against a predicted transfer coefficient | Independent constants | C |
| C7 | Quartz crystal case in arXiv 2512.21997, READ | Chamber 50 uL, 0.55 mm high, 20 and 100 uL/min | k_on 4.5e4 /(M s), k_off 7.03e-4 /s, b_m 5.46e-8 mol/m2, D 9.378e-10 m2/s | Three curves, model off by 6 to 22 % | Constants fitted to two of the same curves; D looks about ten times too large for a protein of 35 kDa (estimate); not photonic | C |

Looked at and dropped: PMC3189252 (microsphere, three flow rates, no cell size), PMC2997171 and PMC3165060 (rings, no flow study), PMC6691735 (imaging, no constants), PH-4 Janz 2013 (no transport result).

### 4.2 Without binding

| Id | Source, access | Geometry, flow | Target | Missing input | Grade guess |
|---|---|---|---|---|---|
| C13 | **Abadie et al., Front. Chem. 7, 704 (2019)**, https://doi.org/10.3389/fchem.2019.00704, open, READ | Channel 24 um high, 790 um wide; generator 200 um, detector 30 um, 2600 um apart; 1.40, 2.12, 3.27 uL/min; pulses 0.1 to 1 s. Two more set-ups with 20 um. D 7.6e-6 cm2/s. Re 0.06 to 0.13, Pe_H 39 to 91 (COMPUTED). Checked against the paper in the audit | Current at the detector against time; delay, width and height of the peak against pulse length and flow rate. Measured and computed (2D) in figures | Values only in figures, single runs, no error bars. Figure 7 gives absolute currents, figure 8 ratios. Agreement claimed without a number. D from another paper of the group; concentration 0.5 mM in the methods, 0.33 to 0.63 in the captions. **Mean speed calibrated in the channel** by a method of the group that couples parallel electrodes, so the peak time is not an independent result. **State of the first electrode after the pulse not stated**: for 0.1 s the relative height is 0.36 if it turns the species back and 0.49 if it does nothing (COMPUTED, 2D, 1 ms steps, not fully converged); figure 7 shows about 0.38 (read by eye). Computed peak times 1.63 to 1.65 s and 1.47 to 1.49 s, figure about 1.64 and 1.49 s. Measured tails are longer than the paper's own curves | **B**; not A |
| C8 | **Ismagilov et al., Appl. Phys. Lett. 76, 2376 (2000)**, https://doi.org/10.1063/1.126351, copy on an author's page, READ | H 105 um at 8 cm/s, Re 8.4; H 55 um, 0.23 to 46 cm/s at 500 um from the junction, Re 0.13 to 26. Pe_H 130 to 25,000 with D = 1e-9 m2/s | Width of the mixed zone against distance and speed: exponent 0.33 +- 0.02 at the wall, 0.50 +- 0.02 in the middle; widths in a figure | D of the dye: the authors say they do not know it. Fast reaction of two species, channel width not found. 3D | B for the exponents, C for the widths |
| C9 | **Compton et al., J. Phys. Chem. 97, 10410 (1993)**, https://doi.org/10.1021/j100142a024, abstract READ | Gold microbands in a rectangular channel, laminar | Limiting current against flow rate and band length; "excellent agreement" with theory | All numbers, until read | A or B, if the sizes are tabulated |
| C10 | Amatore et al., Anal. Chem. 79, 8502 (2007), https://doi.org/10.1021/ac070971y, abstract EXTRACT | One microband in a microchannel, ferrocene methanol (D 7.6e-6 cm2/s in a later paper of the group, READ) | Steady current in three regimes, from thin layer to strip | All sizes and flow rates, until read. The open archive refused our request; a person can open https://hal.science/hal-00192623 | A or B |
| C11 | Molina et al., J. Electrochem. Soc. (2019), https://doi.org/10.1149/2.0891902jes, free at PMC6656400, READ | Channel 150 x 20 um; platinum disk, radius 49.7 um; 1 to 6 uL/min, Re 0.2 to 1.2; D 6.6e-6 cm2/s, 5 mM | Limiting current against flow rate, repeat 0.4 % | **Computed values 41 % above the measured ones for the ideal shape, 10 % with a recess of 10 um that was assumed**. Recess not measured. 3D | C |
| C12 | Kamholz, Schilling, Yager, Biophys. J. 80, 1967 (2001), https://doi.org/10.1016/S0006-3495(01)76166-8, abstract READ; scan free at PMC1301385, not opened | T-sensor 10 um high (from A9's source), 2405 um wide, Re below 1; streptavidin D 6.2e-11 m2/s, up to 1000 nL/s | D of four molecules, 2.4 % average from accepted values | Flow rates and profiles | B: a test of the averaged profile with a known D |

Local cache `references/multiphysics`: word search for biosensor, Levich and Damkohler gave no transport case. In `eo-modulator-atlas` the same search over text and markdown files gave nothing; the wider search is in `examples-photonics-atlas.md`.

## 5. What the engine needs

| Need | State today | Work |
|---|---|---|
| Dissolved species: dc/dt + u . grad c = div(D grad c) | **Works today, in heat names**: rho cp = 1, k = D, T = c (`physics/src/heat/general.ts:3-7`). 2D, axisymmetric and 3D; steady, or in time with BDF1 and BDF2; not in a frequency study, not with Crank-Nicolson (`heat/index.ts:473`, `heat/harmonic.ts:88`). `sims/dispersion-reactor.yaml` is such a model in the library. Moisture wraps heat in names of its own but takes no flow | New names and units, no new equation |
| Velocity | One formula in x, y, z or r per component, **constant in time** (`heat/spec.ts:73-74`, `:205`), entered in the workbench as the conditions `flow` and `inlet`. It must conserve mass. A parabola is enough for a straight channel | Nothing for straight channels. Flow rate that changes in time: small. Curved channels, obstacles: packages 1 and 4 of `engine-scope.md`; species reuses the hand-over of package 4 |
| Size | Direct solver only, stops above 1 GiB (`heat/lu.ts:13`) | 2D: nothing. 3D: package 5 |
| Absorbing wall; slow first-order reaction | Fixed value; exchange with a film coefficient | Names. A film coefficient that changes in time is refused, so a wall cannot switch between absorbing and sealed |
| Flux into the wall | Total per fixed-value condition from the residual of the equations, which is accurate (`P_fixed`, `heat/index.ts:589-590`), but **only for the last time step** | **Missing**: flux against time. Needed for C13 |
| Binding: db/dt = k_on c (b_m - b) - k_off b, flux into the wall = db/dt | **Missing**, confirmed by a search of `physics/src` and `spec/src`: no unknown that lives on a surface with its own time, and no rate law there. The free equation (`physics/src/equation/`) has neither flow nor time | Eliminate b in each step at the surface points: b_new = (b_old + dt k_on c b_m)/(1 + dt (k_on c + k_off)) for the first-order step; the flux enters the Newton matrix of c on the same points. Store b per point, write average and map |
| Coupling | Flow to species one way: dilute solution, no change of viscosity or density. Species and surface both ways, inside one solve | Nothing in the coupling graph |
| Mesh at the wall | Size field and local refinement; no layers | Layer of 1 to 15 um in the cases above, 0.5 um at the fastest case of B2, and thinner at the leading edge. 3,000 to 9,000 nodes of graded quadratic triangles gave 0.13 % or better with the present solver (structured mesh, made by a script; the workbench mesher was not tried) |
| False diffusion | Streamline-upwind term acts along the flow, only in cells with a Peclet number above 1, with the full residual (`heat/general.ts:5-7`); it can be switched off | Strip at Pe_s = 10, where diffusion along the flow carries 18 %, passes. Still to do: FC-15, in time |
| 3D | Ring or disk narrower than the channel | Needs a formula for the velocity in the duct, or package 6, and package 5 for the size. In 2D only sensors that span the channel, or the middle of a wide strip |
| Read-out | Bound mass to index or thickness of a film, then the optical mode | Separate step; the conversion factor needs a source. Not part of the gate |

### Proposed work package (number to be given): species and binding at a wall

Size M: the surface unknown, flux against time, a wall that switches, names and menus. Needs 1.0.0 only; order: any time after 1.0.0, it holds up no package of the flow solver and waits for none; the variant with obstacles needs package 4. Tolerances are PROPOSED.

| Step | Gate | What it catches |
|---|---|---|
| 1 Transport, steady | A2 at Pe_s 100, 1,000, 10,000 within 1 %; the value at Pe_s 10 within 1 % of 2.1206; local flux A1 in the middle of the strip within 1 % at Pe_s 10,000, edges left out; FC-13 and FC-15 in species names, same numbers as heat. The strip values pass today in heat names | Wrong shear, missing diffusion along the flow, false diffusion |
| 2 Balance | Inflow minus outflow = bound + stored, 0.1 % at every step | Flux at the wall taken from a coarse gradient |
| 3 Binding, well mixed | A6 within 1e-4 at Da = 1e-5, binding and release | Rate law, time stepping, units of M against mol/m3 |
| 4 Binding with depletion | Da = 0.1, 1 and 10, c0/K_D = 1: 2D solution against the integral equation A8, written separately, 1 % in b(t) at Pe_s 100,000. Not at 10,000: there A8 itself lacks 0.8 % of the flux, the diffusion along the flow. Half the time step and half the mesh: 0.3 % | Coupling of surface and liquid, saturation |
| 5 Measured, no binding | C13 now: width of the peak and its height relative to a long pulse within 10 %, at three flow rates, nothing fitted, pulses of 0.4 s and longer. For shorter pulses the height depends on what the first electrode does afterwards: report both cases. Time of the peak within 5 % as a check of the set-up only, because the speed was calibrated in the channel; a 2D model alone is about 2 % off in the middle of this channel (side walls, ESTIMATED). C9 or C10 once read: limiting current against flow rate within 5 % | C13: spreading and capture in time. C9, C10: absolute flux |
| 6 Measured, photonic | C1: k_m within 10 % or the paper's error, whichever is larger; then one binding curve that was not used to find the paper's constants, nothing fitted | The claim "photonic biosensor" |

Steps 1 to 5 (with C13) decide whether the feature ships, as transport and binding at a wall. Step 6 alone decides whether the site may call it a validated photonic sensor.

## 6. Papers worth a download by hand, in this order

| Order | Paper | Why | Read so far |
|---|---|---|---|
| 1 | Lynn et al. 2019, https://doi.org/10.1039/c9lc00699k, **with its supplement** | The only measured transport coefficient on photonic sensors with binding constants from the same work | Abstract; extract of the supplement |
| 2 | Compton et al. 1993, https://doi.org/10.1021/j100142a024 | Absolute test at steady state: current in place of binding, no unknown rate | Abstract |
| 3 | Amatore et al. 2007, https://doi.org/10.1021/ac070971y | The same at microfluidic size, with known D | Abstract in extract |
| 4 | Hansen et al. 2012, https://doi.org/10.1021/la3000763 | Computed error of the quasi-steady approximation in a sensor cell: a second reference for step 4 | Abstract in extract |
| 5 | Spackova et al. 2018, https://doi.org/10.1021/acsphotonics.7b01319 | The lead from PH-4: model for the lowest detectable concentration, gold rods, compared with a flat sensor. Less direct than row 1 | Abstract |
| 6, optional | Squires, Messinger, Manalis 2008, https://doi.org/10.1038/nbt1388 | Usual source of A2 and A3, both now confirmed by calculation; still useful for the computed map F(Pe_H, L/H) | Opening text in extract |

Title, authors, journal, year and pages of all six match Crossref (audit). No open copy of Lynn 2019 was found; its supplement is free at the publisher. The other five were not searched for open copies.

Free, only to be opened by a person: C12 at https://pmc.ncbi.nlm.nih.gov/articles/PMC1301385.

## 7. Not checked

- No closed paper was opened. What Lynn 2019, Compton 1993 and Amatore 2007 contain beyond the abstracts is a guess.
- A8 was not derived or solved.
- Figures of the open papers were not digitised; figures 7 and 8 of C13 were looked at in the audit; channel height of B3 and sizes in figures may be there.
- C6, C7 and the supplement tables of B4 were read in part. Times and widths in section 4 are as the papers state them.
- Sites that refused and were left alone: NCBI and PMC (2027-01-02, too many requests), RSC, HAL, CORE, MIT DSpace, DTU Orbit, bioRxiv, Europe PMC, Princeton. One thesis at Caltech (Popescu 2017, ring sensor with a patterned channel) did not answer and may hold measured flow-rate data.
- With the repo's engine only the strip (A2) and the cases of B1 were run, steady, by script in the audit; nothing in time and nothing through the workbench.

## 8. Audit
- 2027-01-02 01:18 PST: independent audit. Checked by own calculation: A1, A2, A3, the numbers of B1, B5 and C13. Read again: C13 in full, B1 through a tool that summarises, the abstract and source lines behind A8 and A9. Engine statements checked in the code. Not opened again: B5 and all other papers of sections 3 and 4. Main changes: B5 from an error of the paper to "could not reproduce"; B1 from B to C; C13 no longer a candidate for A, its peak time no longer evidence; flux against time added as missing; step 4 moved to Pe_s 100,000.
