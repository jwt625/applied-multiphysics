# Audit of the measured flow cases and the six COMSOL set-ups (2027-01-01)

Independent audit of `DevLog/research/fluids/measured-and-comsol.md`, 23:22 to 23:32 PST. Nothing in that file was changed.

**Verdict.** V3, V5 and V6 can be built after small text changes. V1 and V2 must not be built as written: the inlet drains heat out of the silicon. V1, V2 and V4 also have an inlet speed that clashes with the walls. All links lead to the named papers.

How it was checked: all hand numbers recomputed by script; the inlet corner tested with a small 2D model of our own (flat silicon slab under a water layer, no fins, equal linear elements); papers through Crossref and OpenAlex; full text or publisher page where stated. No set-up was run in COMSOL or in 3D.

## 1. COMSOL set-ups

### Must change before building

| # | Claim | Verdict | Evidence | Needed correction, exact text |
|---|---|---|---|---|
| 1 | V1 and V2: water inlet at fixed temperature in the same plane as the end of the silicon | Wrong | The edge shared by inlet and silicon is held at the inlet temperature. Silicon conducts about 250 times better than water, so heat drains through that edge. It is missing from heat_err and hardly changes with the mesh. 2D model, V1 sizes: 32, 33, 32 and 31 % of the heat lost at elements of 25, 12.5, 6.3 and 3.1 um. V2 sizes, first 6 mm only: 14 %. With the silicon starting 300 um behind the inlet: 0 %. The shares in the real 3D cases will differ | V1: "Solid base: x 0 to 1800, y 0 to 75, z -100 to 0. The face x = 0 of the base is insulated." V2: see row 2 |
| 2 | V1, V2: uniform inlet speed next to no-slip walls | Wrong for a comparison of two programs | At the shared edges two speeds are prescribed. If the wall wins, the flow entering is too small: V1 by 3.3, 2.2 and 1.7 % on L1, L2, L3; V2 by 2.2, 1.5 and 1.1 %. Which one wins depends on the program. The target is 0.1 % | V1: "For x -300 to 0 the faces z = 0 and z = 200 are Symmetry (flow) and insulated (heat). No slip starts at x = 0." V2: "Add water, x -600 to 0, y 0 to 150, z 0 to 300. Its faces y = 0, y = 150, z = 0, z = 300 are Symmetry (flow) and insulated (heat). Inlet at x = -600: u = 0.97 m/s, T = 298.15 K. Silicon and no slip start at x = 0. Mesh L1 there: 8 elements along x, ratio 10, fine at x = 0. Line `axis` from x = -600." |
| 3 | V4: uniform inlet, w = -0.5 m/s | Wrong, same reason | Wall at x = 100: flow too small by 2.1, 1.4 and 1.0 % | "z = 600, x 0 to 100: w = -0.75 m/s (1 - (x / 100 um)^2), u = v = 0 (mean 0.5 m/s)" |
| 4 | V1, dp_mid: planes x = 400 and x = 800, fluid part | Wrong | Both planes lie on the end faces of fins. The fluid section differs on the two sides and the pressure has peaks at the fin edges | "dp_mid: planes x = 300 and x = 700, fluid part (middle of fins 2 and 4, one full period apart)" |
| 5 | V2m: viscosity table of V3 "extended to the water temperatures reached" | Incomplete, and too hot | The printed table ends at 320 K, the repo table at 370 K. Estimate for 1e6 W/m2 with a Nusselt number near 3.6 to 4: wall about 60 to 70 K above the water near the outlet, so about 380 to 390 K, above boiling | V2: "Inward flux 5e5 W/m2". Hand check then: "heat 2.16 W, water warms by 11.88 K". V2m: "mu: V3 table plus 325 K 5.29967e-4, 330 K 4.89148e-4, 335 K 4.53296e-4, 340 K 4.21634e-4, 345 K 3.93530e-4, 350 K 3.68470e-4, 355 K 3.46029e-4, 360 K 3.25856e-4 Pa s, linear between points; rho, cp, k as in V2; flow and heat solved together" |
| 6 | "Ready-made Nonisothermal Flow and Conjugate Heat Transfer couplings belong to the CFD or Heat Transfer Module" | Wrong for laminar flow | COMSOL's CFD guide 5.5 names "the laminar version available with the standard COMSOL Multiphysics package". In 6.4 the coupling is described in the help of the base program | "The laminar versions of these couplings are in the base package according to COMSOL's documentation (5.5 and 6.4; no 6.2 page read). Do not use them here: they add terms, such as pressure work, that the set-ups leave out." |

Unknowns after rows 1 and 2, flow / heat, computed from the element counts:

| Case | L1 | L2 | L3 |
|---|---|---|---|
| V1 | flow unchanged / 96,000 | unchanged / 315,000 | unchanged / 737,000 |
| V2 | 199,000 / 137,000 | 649,000 / 453,000 | 1,511,000 / 1,062,000 |

### Smaller changes

| # | Claim | Verdict | Evidence | Needed correction, exact text |
|---|---|---|---|---|
| 7 | Outlet: p = 0, "normal flow" off | Correct, but not enough for a second solver | With this setting the full viscous stress is zero at the outlet, which bends a developed flow slightly. A solver with the short form of the stress gives another outlet | Add: "Outlet condition: (-p I + mu (grad u + grad u^T)) n = 0. The second solver must use the same form." |
| 8 | V5, L2: 7 elements times 1.5, "rounded to the nearest" | Ambiguous | 10.5 can go to 10 or 11. The listed 478,000 unknowns belong to 10 | "V5, L2: 10 elements in z" |
| 9 | V4 mesh: "4 in the base, 12 in the channel, 12 in the slots, ratio 3, fine at z = 200" | Ambiguous | It is not clear which parts are graded | "z: 4 in the base, equal; 12 in the channel, ratio 3, fine at z = 200; 12 in the slots, ratio 3, fine at z = 200" |
| 10 | V4: outlet 400 um above the channel is long enough | Not verifiable | The jet may leave a return flow in the slot; nobody has run it | Add: "If w is negative anywhere on the outlet face, raise both slots to z = 1000 with 24 elements and name the files `V4long`." |
| 11 | "Distribution, predefined, geometric" | Correct, name may differ | COMSOL 6.4 calls the choice "Exponential". With "Symmetric distribution" the ratio is middle to last element, which fits the text | Add: "or Exponential, depending on the version" |
| 12 | Modules: Laminar Flow, Heat Transfer in Fluids in the base package | Correct for heat (5.5 page: "all belong to the COMSOL Multiphysics base package"); for 6.2 not verifiable | The ticks of the public specification chart are pictures and could not be read | Keep "not confirmed for 6.2" |
| 13 | Periodic flow condition | Not needed | No set-up uses one. Its page is in the help of the base program (6.4); licence not verifiable | None |

### Recomputed and correct

| Case | Result |
|---|---|
| V1 | Re 93.4 and 35.0; 0.09 W; 3.60 K. Fins do not touch; symmetry planes legitimate for flow without shedding. All points lie in the stated material |
| V2 | Re 339.7; 4.32 W and 23.75 K (old flux). Entrance length about 5 mm of 14.4 mm. Sensor positions correct |
| V3 | Ra 8.08e5; Pr 5.19; expansion 3.1411e-4 1/K; table equals `materials/water.yaml`; reference density stated and used the same way everywhere. Wall element 0.12 mm on L1. Steady and laminar is likely. The file says linear interpolation, the repo material uses log-log for viscosity: the second solver must follow the file |
| V4 | Re 46.7; 0.05 W; 4.80 K; symmetry planes are the middle of slots, channel and fin |
| V5 | Speed 0.0169197 m/s; Dean number 368.3; profile mean 0.99999, centre 2.0963, zero on the walls |
| V6 | Speed 0.414299 m/s; Re 500 and 166.7. Wide pipe 600 mm with the rule for a longer one is adequate |
| Unknowns | Flow and heat counts of V2 L1, V3, V5 and V6 reproduced; V4 L1 flow 95,000 against 97,000 |
| Silicon | 156 W/(m K) at 300 K agrees with `materials/silicon.yaml` |

A second solver is possible for all six: boxes only, one circular bend (V5), one axisymmetric step (V6).

**Order.** V3 and V6 first, as the file says. V5 next. V1, V2 and V4 after the changes.

## 2. Measured cases

| Case | Claim | Verdict | Evidence | Needed correction, exact text |
|---|---|---|---|---|
| M1 | Cone angle or length: N/A | Wrong, it is openly available | arXiv 1811.06752: throat 4 mm, pipes three times that, throat length ten times the throat diameter, cone angle 20 degrees, flow 5.21e-6 m3/s at Re 500 | "Cone: full angle 20 degrees, so 22.69 mm long (computed from 12 and 4 mm). Source: arXiv 1811.06752" |
| M1 | rho, mu, Re definition; flow 5.206e-6 m3/s | Correct | Full text PMC5464577; arXiv as above | None |
| M1 | Data files in `Nozzle/Data` | Correct | Both file names seen; sizes not shown | None |
| M1 | Repository states public domain | Not verifiable | The readme of the data folder has no such line; the main readme was not opened | "Public domain statement: in the main readme, not in the data folder" only after a look |
| M1 | About 10 % between laboratories | Not verifiable | The abstract seen was cut before the number | None |
| M2 | All twelve Le/Dh values, fit, 6.8 %, 7.2 %, 2266.28 Pa, 4.3 %, 3.6 %, 20 mm length, 2 mm reservoirs, CC BY | Correct | Full text PMC6563028 | None |
| M3 | Layers, array, heaters, five pressure and resistance pairs, Nu 8.54 and 11.70 at Re 814.4, 190.08 mm2, 0.5, 4.5, 5.7, 5.0 % | Correct | Publisher page. Re 79.2 to 882.3 in the abstract | None |
| M3 | 1.18 kPa allows at most Re 106; 0.825 K/W needs Nu about 6 | Correct | Recomputed: 106 and 6.3 | None |
| M3 | Inline pins shed vortices above Re 550 | Partly | The paper calls Re 550 a transition point of the heat transfer, where stability decreases | "Inline pins: transition at Re 550 (section 3)" |
| M6 | NASA report may replace the 1977 paper | Wrong as a replacement | CR-3367 is titled "... with thin inlet boundary layers". The 1977 paper has 1.8 m of straight duct, close to developed flow | "Different inlet: thin boundary layers. It does not check V5, which has a developed inlet. For V5 the 1977 paper is needed." |

## 3. Downloads, all checked

Open or closed as listed by OpenAlex on 2027-01-01, unless another source is named. "Reason" tells whether the abstract supports the reason to fetch.

| Id | Paper | Link | Access | Reason |
|---|---|---|---|---|
| D1 | Leong, Hollands, Brunger, Experimental Nusselt numbers for a cubical-cavity benchmark problem in natural convection, Int. J. Heat Mass Transfer 42, 1979 (1999) | https://doi.org/10.1016/S0017-9310(98)00299-3 | Closed | Title fits; no abstract listed |
| D2 | Taylor, Whitelaw, Yianneskis, Measurements of laminar and turbulent flow in a curved duct with thin inlet boundary layers, NASA CR-3367 (1981) | https://ntrs.nasa.gov/citations/19810007898 | Open (search result; server did not answer) | Only for a case with a thin inlet layer |
| D2b | Humphrey, Taylor, Whitelaw, Laminar flow in a square duct of strong curvature, J. Fluid Mech. 83, 509 (1977) | https://doi.org/10.1017/S0022112077001311 | Closed | Yes; should take the place of D2 |
| D3 | Qu, Mudawar, Experimental and numerical study of pressure drop and heat transfer in a single-phase micro-channel heat sink, same journal 45, 2549 (2002) | https://doi.org/10.1016/S0017-9310(01)00337-4 | Closed | Title fits; no abstract listed |
| D4 | Stewart and others, Assessment of CFD performance in simulations of an idealized medical device, Cardiovasc. Eng. Technol. 3, 139 (2012) | https://doi.org/10.1007/s13239-012-0087-5 | Closed | No longer needed for the shape, see M1 |
| D5 | Armaly, Durst, Pereira, Schoenung, Experimental and theoretical investigation of backward-facing step flow, J. Fluid Mech. 127, 473 (1983) | https://doi.org/10.1017/S0022112083002839 | Closed | Yes |
| D6 | Tuckerman, Pease, High-performance heat sinking for VLSI, IEEE Electron Device Lett. 2, 126 (1981) | https://doi.org/10.1109/EDL.1981.25367 | Closed | Yes |
| D7 | Kuehn, Goldstein, An experimental and theoretical study of natural convection in the annulus between horizontal concentric cylinders, J. Fluid Mech. 74, 695 (1976) | https://doi.org/10.1017/S0022112076002012 | Closed | Yes |
| D8 | Jung and others, Embedded cooling with 3D manifold for vehicle power electronics application, Int. J. Heat Mass Transfer 130, 1108 (2019) | https://doi.org/10.1016/j.ijheatmasstransfer.2018.10.108 | Closed at the publisher; a PDF is listed on a university site (not opened) | Yes: 25 channels, 0.03 to 0.1 L/min, below 3 kPa (search extract) |
| D9 | Hoffmann, Schlueter, Raebiger, Experimental investigation of liquid-liquid mixing in T-shaped micro-mixers, Chem. Eng. Sci. 61, 2968 (2006) | https://doi.org/10.1016/j.ces.2005.11.029 | Closed | Title fits; no abstract listed |
| D10 | Hu, Heat transfer and pressure drop of liquid cooled offset fin heat exchangers, thesis, Univ. of Maryland (1993) | https://drum.lib.umd.edu/handle/1903/20237 | Open, 9 MB | Yes: water and PAO, Re 10 to 2000 |
| M7 | Leong, Hollands, Brunger, On a physically-realizable benchmark problem in internal natural convection, Int. J. Heat Mass Transfer 41, 3817 (1998) | https://doi.org/10.1016/S0017-9310(98)00095-7 | Closed | No abstract listed |
| M7 | Mamun, Leong, Hollands, Johnson, Cubical-cavity natural-convection benchmark experiments: an extension, same journal 46, 3655 (2003) | https://doi.org/10.1016/S0017-9310(03)00155-8 | Closed | No abstract listed. The file names the authors of the other two: correct to Mamun and others |
| Packaging 1 | Cassada and others, SiC microchannel heat sinks for high heat flux dissipation of 1 kW/cm2, IEEE Trans. Compon. Packag. Manuf. Technol. 13, 655 (2023) | https://doi.org/10.1109/tcpmt.2023.3281772 | Open, https://www.osti.gov/biblio/2008197 | Yes: 0.25 cm2, 0.024 cm2 C/W |
| Packaging 2 | Amyx and others, High heat flux thermal management using CuW microchannel heat sinks and FC3283, ITherm 2024 | https://doi.org/10.1109/itherm55375.2024.10709546 | Open, https://www.osti.gov/biblio/2370171 | Yes: single phase, 365 um deep, 100 um wide, inlet 10 C |
| Packaging 4 | Cova and others, FEM thermo-fluid dynamic analysis of advanced metal finned liquid cold plates, IEEE Trans. Compon. Packag. Manuf. Technol. 13, 1113 (2023) | https://doi.org/10.1109/tcpmt.2023.3288888 | Open | Yes; flow regime not in the abstract |
| Photonics 1 | Spackova and others, A route to superior performance of a nanoplasmonic biosensor, ACS Photonics 5, 1019 (2018) | https://doi.org/10.1021/acsphotonics.7b01319 | Open | Yes: theory and experiment for mass transport |
| Photonics 2 | Marcuse, Miller, Analysis of a tubular gas lens, Bell Syst. Tech. J. 43, 1759 (1964) | https://doi.org/10.1002/j.1538-7305.1964.tb04107.x | Not looked up | Theory by its title |
| Photonics 2 | Beck, Thermal gas lens measurements, same volume, 1818 (1964) | https://doi.org/10.1002/j.1538-7305.1964.tb04111.x | Not looked up | This one holds the measurements by its title; 3 pages |
| Textbook | Ramsak, Conjugate heat transfer of backward-facing step flow: a benchmark problem revisited, Int. J. Heat Mass Transfer 84, 791 (2015) | https://doi.org/10.1016/j.ijheatmasstransfer.2015.01.067 | Not looked up | Title fits |
| Textbook | Wakashima, Saitoh, Benchmark solutions for natural convection in a cubic cavity using the high-order time-space method, same journal 47, 853 (2004) | https://doi.org/10.1016/j.ijheatmasstransfer.2003.08.008 | Not looked up | Title fits |
| Textbook | Tric, Labrosse, Betrouni, A first incursion into the 3D structure of natural convection of air in a differentially heated cubic cavity, same journal 43, 4043 (2000) | https://doi.org/10.1016/s0017-9310(00)00037-5 | Not looked up | Title fits |

Order of value for the owner: D1, D2b, Ramsak, D3, D6.

## 4. Not checked

- No set-up was run; steady state, outlet length in V4 and mesh convergence in 3D are judged, not shown.
- Licences of a 6.2 installation. The quickest check is the list in its Model Wizard.
- M4 and M5 against their papers; the cases in section 1.2 except the records of M10 and M11.
- Access for the last five papers in the table.
- Requests: 47 record look-ups at Crossref and OpenAlex and about 25 searches and pages, so the limit of 30 holds only without the record look-ups.

# Recheck, 2027-01-01, 23:43 to 23:44 PST

Read again: sections 1.3 and 2.1 to 2.7 as changed after the audit. This section replaces the verdict above. Still nothing run in COMSOL or 3D.

**Verdict.** All six can be built. The corrections below are for clarity; none changes a shape or a condition.

| Set-up | Verdict |
|---|---|
| V3, V5 | Build it |
| V6 | Build it; fix the column meaning (row 1) |
| V1, V2, V4 | Build it, after V3, V6 and V5; V4 with row 2 |

## Departures from the audit

| Departure | Verdict | Reason |
|---|---|---|
| No slip in the inlet stretch of V1 and V2, profile zero on the walls | Right | No edge has two speeds, and the silicon starts 300 um behind the inlet. Price: V2 shows less entrance flow than with a uniform inlet; the text says so |
| "Normal flow" on | Right for V1, V2, V4, V5, V6 | Zero speed along the face suits a developed outflow. Stated well enough for a second program: tangential speed 0, normal stress 0. In V5 a weak cross flow may be left after 400 mm and is then stopped at the outlet; the last export plane is 100 mm before it. V3 has no outlet |
| V4 mesh 20 along the middle; V5 mesh 16 and 8 | Right | Every count stays whole on L2, symmetric ones even |
| V4 rule for return flow | Right, one gap | Row 2 |

## Corrections

| # | Place | Exact text |
|---|---|---|
| 1 | 2.1, Files | "V6: x = r, z = z, u = radial speed, w = axial speed; leave out y and v." |
| 2 | 2.5, return-flow rule | After "(36, 48)" add: ", ratio 3, fine at z = 200". At the end add: "If w is still negative there, stop and report it." |
| 3 | 2.1, outlet and inlet rows | "V3 has neither inlet nor outlet." |
| 4 | 2.1, Tmix | "In the slots of V4 u means the speed along z." |
| 5 | 1.3, rank 3 | Instead of "the only published benchmark with heat in the solid": "the only usable benchmark found with heat in the solid (the older one of 2006 is doubtful)" |

## Recomputed

| Item | Result |
|---|---|
| Inlet means, own quadrature | V1 0.4000, V2 0.9700, V4 0.5000 m/s; V5 0.99999 and V6 1.0000 of the stated mean |
| Inflow on the mesh, L1 to L3 | V2 low by 1.3e-5, 2.5e-6, 8e-7; V5 by less than 1e-5; V1, V4, V6 exact (parabolas) |
| Unknowns | V1, V2, V4, V5 on L1 reproduced to the last digit; V2 flow on L2 too |
| Re and heat | Unchanged for V1 and V4; V2 2.16 W and 11.88 K |
| Planes and points | All in the stated material, none on a wall, also after the shift of the inlets |
| V2m | Table equals `materials/water.yaml`; 344 K is a fair estimate |

## Download list

- Links equal the ones checked in the audit; access is stated as found. Ranks 3, 6, 10 and 11 remain "not looked up".
- Each paper names the case it serves, and the cases exist. Rank 15 serves one only if its flow is laminar. Ranks 12 and 14 belong to cases of grade C.
- Dropping the NASA report, the FDA paper and the two papers on dissolved species is right.
