# Laminar flow: measured cases and second-solver set-ups

Collected 2027-01-01 for the laminar flow scope (`DevLog/DevLog-111-laminar-flow-scope.md`). Corrected the same day after the audit `DevLog/audits/2027-01-01-fluids-measured-and-comsol.md`. Scoping only: nothing here is built or added to `eval/`.

Part 1 lists measured flows from outside the two local atlases. Part 2 gives six set-ups the owner can build in COMSOL. COMSOL results stay local; this file holds no COMSOL value from the owner and none should be added.

**Conventions**
- Grade: A ready, B usable with a stated assumption, C weak or not read. Step: 1 = 2D and axisymmetric, 2 = heat and buoyancy, 3 = 3D with heat in the solid. Effort: S, M, L.
- "Check" marks arithmetic done here, not a value from the source. Checks use water at 300 K from `materials/water.yaml`: rho 996.557 kg/m3, mu 8.53742e-4 Pa s, k 0.6095 W/(m K), cp 4180.64 J/(kg K).
- "Record" = title and abstract in OpenAlex, Crossref or the publisher page. "Search extract" = seen only in a search result, page not opened.
- PDFs were not opened in this round. Full texts were read as XML from Europe PMC. Open papers that exist only as PDF are marked "open, not read".

## Result

- State 2027-01-02: the 15 papers of section 1.3 were read, 13 of them by a second reader as well. Cova 2023 was rejected at the first check; of Amyx 2024 only the slides are open. Records and outcome: `DevLog/research/paper-pool/F1/README.md`. They replace what this file says about the same papers.
- Grade A: M7 only (Leong 1999). In every other paper that was read, the measured values sit mainly in figures or an input is missing.
- Best first case for step 1: M1, the FDA nozzle at throat Re 500. Flow is laminar, the data files are public, three laboratories measured it.
- Best for step 3: M3, silicon microchannel and pin-fin chips. Geometry is complete, but the heater power and the property temperature are missing and matter.
- The six COMSOL set-ups: all ready to build, none run yet. Start with V3, V6, V5.
- Best measured case for buoyancy: M7, Leong 1999. Measured Nusselt numbers with about 1 % uncertainty, a complete and simple set-up.

# Part 1. Measured cases

## 1.1 The eight worked out

### M1. FDA benchmark nozzle, sudden expansion and conical diffuser, throat Re 500

| Field | Entry |
|---|---|
| Tests | Jet from a throat into a larger pipe, separation and recirculation, pressure along the axis |
| Dimension, study | Axisymmetric, steady |
| Geometry | Pipe 12 mm diameter; throat 4 mm diameter, 40 mm long; one end conical, the other a sudden expansion. 12 mm, 4 mm and 40 mm: search extract; 4 mm also read in the full text of PMC5464577 (Methods). Cone: full angle 20 degrees, so 22.69 mm long (computed from 12 and 4 mm). Source: arXiv 1811.06752, read by the audit |
| Fluid | Newtonian blood analogue, rho 1056 kg/m3, mu 0.0035 Pa s (PMC5464577, Methods) |
| Conditions | Parabolic inlet profile; stress-free outlet (as used in PMC5464577). Both flow directions measured |
| Re | 4 rho Q / (pi d mu), d = throat diameter: 500, laminar. Check: mean throat speed 0.4143 m/s, Q 5.206e-6 m3/s (arXiv 1811.06752: 5.21e-6), Re 167 in the 12 mm pipe |
| Target | Axial velocity on the axis and across radial cuts, wall pressure. Values: N/A here, they are in the data files |
| Uncertainty | About 10 % between laboratories at most locations at Re 500 (abstract of Hariharan 2011) |
| Source | Hariharan et al. 2011, https://doi.org/10.1115/1.4003440 . Data: https://github.com/OSEL-DAM/CFD-and-Blood-Damage-Benchmarks , folder `Nozzle/Data`, files `SE_exp_0500.zip` (163 kB) and `CD_Re_500.zip` (113 kB). Data DOI 10.17917/C78G69 |
| Read | Abstract; repository readme files; full text of PMC5464577 (Re 3500 and 6500 only) and PMC3965442 (Re 500; its numbers are images and missing in the XML). Data files not opened |
| Rights | The main readme of the repository (not the one in the data folder) states public domain, work of federal employees. The papers in the same repository keep their own rights |
| Step, effort, grade | 1, S, B |
| Missing | Measured flow rate per laboratory; format of the data files |
| Note | The throat is 40 mm long, but a developed profile needs about 100 mm at Re 500 (0.05 Re d, estimate). Model the cone and the throat; do not start with a parabola in the throat. Use Re 500 only. Re 2000 is transitional and its spread is much larger |

### M2. Entrance flow in square silicon microchannels, Re 0.5 to 50

| Field | Entry |
|---|---|
| Tests | Development of the velocity profile behind a reservoir inlet |
| Dimension, study | 3D, steady; two symmetry planes (channel and reservoir share bottom and top planes) |
| Geometry | Square channels, side 100, 150 and 200 um, length 20 mm; reservoirs 2 mm wide at both ends; inlet corners rounded with radius 20 um; x = 0 at the channel inlet (section 2.1) |
| Fluid | Deionized water at 25 C, constant properties |
| Re | On hydraulic diameter: 0.5 to 50, laminar. Check, 100 um and Re 50: mean speed 0.43 m/s |
| Target | Entrance length Le/Dh, where the centreline speed reaches 99 % of its developed value |
| Basis | Measured by micro-PIV in the mid-depth plane, values printed in the text |

Measured Le/Dh (section 3.2):

| Re | 100 um | 150 um | 200 um |
|---|---|---|---|
| 0.5 | 0.310 | 0.300 | 0.325 |
| 5 | 0.410 | 0.400 | 0.420 |
| 15 | 0.850 | 0.833 | 0.845 |
| 50 | 3.200 | 3.133 | 3.150 |

| Field | Entry |
|---|---|
| Uncertainty | Re 3.6 % at most; velocity 4.3 to 5 % (section 2.3) |
| Fit by the authors | Le/Dh = 0.3/(0.1 Re + 1) + 0.043 Re for Re < 12.5; 0.06 Re for 15 < Re < 50; within 6.8 % (eq. 8) |
| Computed by the authors | CFX, within 7.2 % of the measurement with the reservoir; pressure drop 2266.28 Pa on their finest mesh, 100 um, Re 5 (table 3). Computed, not measured |
| Source | Micromachines 10 (2019) 317, https://doi.org/10.3390/mi10050317 , PMC6563028 |
| Read, rights | Full text; CC BY |
| Step, effort, grade | 3 without heat, M, B |
| Missing | Reservoir length; profiles only as figures 5 to 11 |
| Note | The 99 % point is sensitive: a 1 % velocity error moves it strongly, and the stated velocity error is 4 to 5 %. Compare the centreline curve too. A uniform inlet at x = 0 gives a longer entrance (authors' model 2), so the reservoir must be in the model |

### M3. Silicon chips with straight channels, inline and staggered round pin fins, water

| Field | Entry |
|---|---|
| Tests | Flow with heat in the solid; pressure drop against thermal resistance for three cooler types |
| Dimension, study | 3D, steady. Inline pins: transition at Re 550 (section 3), so stay below that |
| Geometry | Silicon 200 um under the channels, channel layer 300 um, silicon cover 500 um. Array 6.6 mm x 14.4 mm. Channels: 11, width 300 um, wall 300 um. Pins: diameter 300 um, pitch 600 um both ways, 24 rows (section 2.2) |
| Heat | Six Pt heaters 2.9 x 4.6 mm on the outer face of the substrate, "100 W/cm2" each; seven sensors on the centreline, 2.16 mm apart |
| Fluid | Deionized water, inlet 298.15 K |
| Re | rho Q L / (mu Amin), L = 300 um, Amin = 0.99 mm2: 79.2 to 882.3. Channels laminar over the range |
| Target | Thermal resistance theta = (mean heater temperature - inlet) / (heat carried by the water), and pressure drop |
| Source | Sensors 20 (2020) 5533, https://doi.org/10.3390/s20195533 , PMC7583888 |
| Read, rights | Full text; CC BY |
| Step, effort, grade | 3, L, B |

Values printed in the text (section 3, discussion of figure 11):

| Cooler | Pressure drop | theta |
|---|---|---|
| Straight channels | 1.18 kPa | 0.8250 K/W |
| Inline pins | 1.16 kPa | 0.8513 K/W |
| Staggered pins | 1.12 kPa | 0.9613 K/W |
| Inline pins | 27.70 kPa | 0.2166 K/W |
| Staggered pins | 29.49 kPa | 0.2231 K/W |

Nusselt number at a stated Re (section 3, discussion of figure 6): at Re 814.4, straight channels 8.54, inline pins 11.70 (above the transition). Nu = h L / k_f, h from the carried heat, the wetted area (190.08 mm2 for the channels), and mean heater temperature minus mean of inlet and outlet water temperature (eqs. 2 to 5). The channel value is the best single target of this paper: it has its Re and depends less on the heater power.

Uncertainty (table 1): flow 0.5 %, pressure 4.5 %, Nu 5.7 %, theta 5.0 %, heater temperature 0.45 K. Everything else is in figures 6 to 11.

Faults and gaps:
- Re and flow rate of the five printed points are not stated.
- Temperature used for mu and rho: N/A. Heat carried by the water: N/A.
- Check, straight channels, water at 300 K: 1.18 kPa allows at most Re 106. The printed 0.825 K/W would then need Nu about 6, against roughly 4 expected for this length (estimate). Warm water with lower viscosity would explain it. Model it with temperature-dependent viscosity, or the point cannot match.
- The text calls inline pins better than channels at 1.2 kPa, yet prints the higher resistance for them. One of the two is wrong.
- Inlet and outlet are laser-drilled holes in the cover; their size is only in figure 2.

### M4. Aluminium cold plate with round pins of varying height, water

| Field | Entry |
|---|---|
| Tests | Flow over pins with a gap above them, heat in the solid, five height patterns |
| Dimension, study | 3D, steady |
| Geometry | Outer size 124 x 42 x 11 mm; cover 5 mm, base 6 mm; channel 2 mm deep, cut into the base; pins 2 mm diameter, gaps 2 mm, 6 across and 20 along, inline; outer pins 2 mm from the side wall; 16 mm free length at each end (section 2.1). Uniform pattern: pins 1 mm high. Other patterns: table 1 |
| Solid, fluid | Aluminium 6061 in the text, but the model uses k 238 W/(m K) (table 2), a value of purer aluminium. Water 998.2 kg/m3, 1.004e-3 Pa s, 4183 J/(kg K), 0.599 W/(m K) |
| Conditions | 200 W through the bottom face, inlet 20 C, room 25 C, 0.1, 0.2 and 0.3 L/min; heat loss below 5 % |
| Re | Check, on the empty channel 26 x 2 mm: 118, 237, 355. Laminar by assumption of the authors |
| Target | Pressure drop (figure 3) and mean and highest temperature of the top face (figure 6) |
| Printed values | Mean top temperature of pattern DIH below LDH by 8.6, 7.3 and 8.9 % at the three flows, measured (section 4.2; relative to a value in Celsius, so weak). Computed by the authors, uniform pins, 0.3 L/min: 219.10 Pa and mean bottom temperature 33.43 C on the finest mesh (table 3) |
| Uncertainty | Infrared camera 1 C; heat flux below 6 % |
| Source | Materials 19 (2026) 654, https://doi.org/10.3390/ma19040654 , PMC12941754 |
| Read, rights | Full text; CC BY |
| Step, effort, grade | 3, L, B |
| Missing | Measured numbers as text; size of the inlet and outlet tubes (the authors blame them for the pressure error); outside film coefficient |
| Note | The computed 219.10 Pa still moved 1.6 % on the last refinement. Good as a cross-check, not as a reference |

### M5. Staggered herringbone mixer, grooves and ridges

| Field | Entry |
|---|---|
| Tests | 3D Stokes-like flow with transport of a dye |
| Dimension, study | 3D, steady, concentration decoupled from flow |
| Geometry | Channel 200 um wide, 90 um high; grooves (negative) or ridges (positive) about 50 um; width 50 um, 45 degrees; one cycle = 10 + 10 grooves; 10 cycles, 500 um between cycles (Methods) |
| Fluid | Water; 0.36 uL/min at each of two inlets |
| Dye | Fluorescein. Measured diffusivity printed as "0.80 nm2/s" and literature value as "0.64 nm2/s". The unit cannot be right; 0.80e-9 and 0.64e-9 m2/s are assumed here |
| Re | On hydraulic diameter. Printed 0.229 (ridges) and 0.097 (grooves). Check, grooves: 0.097, agrees. Check, ridges with the free height 40 um: 0.117, does not agree |
| Target, measured | Cycles to complete mixing: ridges forward 2, ridges reverse 2, grooves forward 4, grooves reverse 5 |
| Computed by the authors | 2, 2, 5, 5 |
| Source | PLoS One 11 (2016) e0166068, https://doi.org/10.1371/journal.pone.0166068 , PMC5096722 |
| Read, rights | Full text; CC BY |
| Step, effort, grade | 3, L, C |
| Missing | Groove offset and spacing (figure 1); a measured mixing index. "Complete" is a statistical test on brightness, so it is an integer with no fine scale |

### M6. Square duct with a 90 degree bend, Re 790

| Field | Entry |
|---|---|
| Tests | Secondary flow in a bend; the velocity peak moves to the outer wall |
| Dimension, study | 3D, steady, one symmetry plane |
| Geometry | Duct 40 x 40 mm, mean bend radius 92 mm, 1.8 m straight before and 1.2 m after (abstract) |
| Fluid, Re | Water; Re 790 on hydraulic diameter and bulk speed, laminar; Dean number 368. Check: 790 sqrt(20/92) = 368 |
| Target, measured | Longitudinal velocity by laser Doppler. In the 90 degree plane the peak is at about 85 % of the width from the inner wall |
| Computed by the authors | Secondary speed: up to 65 % of the bulk speed in the abstract, without a place; 0.30 of it as the maximum in the 90 degree plane in the text. Coarse grid of 1977, not measured |
| Source | Humphrey, Taylor, Whitelaw, J. Fluid Mech. 83 (1977) 509, https://doi.org/10.1017/S0022112077001311 |
| Read, rights | Full text read 2027-01-02, record paper pool `F1/humphrey1977-square-duct-bend`; closed |
| Limits | The paper's own plots of the same measurement differ by 0.06 to 0.17 of the bulk speed. Graded: 60 and 90 degrees at 0.15, and the place of the peak |
| For V5 | Geometry, Re, Dean number and the developed inlet agree. V5 should also write lines at z = 10 mm, 2.5 diameters before the bend and at 0 degrees |
| Step, effort, grade | 3 without heat, M, B |
| Related report | Taylor, Whitelaw, Yianneskis, NASA CR-3367, https://ntrs.nasa.gov/citations/19810007898 , Re 790 as well. Different inlet: thin boundary layers. It does not check V5, which has a developed inlet. For V5 the 1977 paper is needed |

### M7. Air in a cube with one pair of faces at different temperatures

| Field | Entry |
|---|---|
| Tests | Natural convection in 3D; walls with a linear temperature, which an experiment can really hold |
| Dimension, study | 3D, steady. Cube tilted 0, 45 or 90 degrees |
| Conditions | Two opposite faces isothermal; the other four carry a linear temperature between them. Air |
| Ra | On the cube side: 1e4, 1e5, 1e6, 1e7, 1e8 (1999 paper); 4e4 (1998 paper). Use up to 1e6 first |
| Target | Mean Nusselt number of the cold face |
| Values | In the record, from Table 1 of the 1999 paper. Diamond position (2003 paper, search extract, not confirmed): 1.676 +- 0.026 at 1e4, 3.856 +- 0.043 at 1e5, 8.012 +- 0.092 at 1e6 |
| Uncertainty | 0.8 to 1.2 % at 95 % confidence, per point, in the record |
| Source | Leong, Hollands, Brunger: https://doi.org/10.1016/S0017-9310(98)00095-7 and https://doi.org/10.1016/S0017-9310(98)00299-3 ; diamond: Mamun, Leong, Hollands, Johnson, https://doi.org/10.1016/S0017-9310(03)00155-8 |
| Read, rights | 1999 paper read in full 2027-01-02, record paper pool `F1/leong1999-heated-cube`; closed. The author's page (`people.ryerson.ca/weyleong/benchmark/benchmark1.html`) no longer resolves |
| Step, effort, grade | 2 (but 3D), M, A. Needs work package 10 for the tight limit of 1.5 %; 3 % with constant properties |
| Errata | The author's page named a typing error in table 1 of the 1999 paper (45 degrees, Ra 4e4) and an error in the definition of the diamond position in the 2003 paper |
| Scope remark | This is a 3D case with buoyancy and no solid. The step plan has buoyancy in 2D and 3D only with heat in the solid. Buoyancy should be kept in step 3 |

### M8. Tuckerman and Pease silicon heat sink

| Field | Entry |
|---|---|
| Tests | Classic water-cooled silicon microchannels |
| Dimension, study | 3D, steady |
| What the paper states | 790 W/cm2 with a heater thermocouple near the outlet 71 C above the inlet water; laminar. Resistance of three devices 0.110, 0.113, 0.090 C/W |
| Channel size, flow, pressure | 50 to 56 um wide, 287 to 320 um deep; 4.7 to 8.6 cm3/s; 15 to 31 psi feed pressure, not the drop in the channels. Channel count and length are not stated |
| Source | IEEE Electron Device Letters 2 (1981) 126, https://doi.org/10.1109/EDL.1981.25367 |
| Read, rights | Full text read 2027-01-02, record paper pool `F1/tuckerman1981-vlsi-heat-sink`; closed |
| Step, effort, grade | 3, M, C |
| Note | A textbook formula already gives the three resistances within 9 %: a consistency check, not a test of a solver. Viscosity that follows temperature matters for the pressure (about 21 %), hardly for the resistance (ESTIMATED) |

## 1.2 Other candidates

| Id | Case | What is known | Source | Read | Step | Grade |
|---|---|---|---|---|---|---|
| M9 | Copper block, parallel microchannels, water, Re 139 to 1672 | Thermocouple rises at four places; pressure drop report only, because plenum sizes are missing | Qu, Mudawar 2002, https://doi.org/10.1016/S0017-9310(01)00337-4 | Full text; paper pool `F1/qu2002-microchannel-heat-sink` | 3 | B |
| M10 | Flow development in one channel 222 x 694 um, 12 cm long, Re 196 to 2215, micro-PIV and pressure | Search extract | Qu, Mudawar et al., https://doi.org/10.1115/1.2159002 | Record; as M9 | 3 | C |
| M11 | Copper microchannels, heat transfer against correlations | Title only | Lee, Garimella, Liu 2005, https://doi.org/10.1016/j.ijheatmasstransfer.2004.11.019 | Record; as M9 | 3 | C |
| M12 | Silicon microchannel heat exchanger; measured pressure loss matches developed laminar flow; about 0.1 K cm2/W | Dimensions N/A | Kawano et al. 2001, https://doi.org/10.1299/jsmeb.44.592 | Abstract; full text free at J-STAGE, not read | 3 | C |
| M13 | Silicon microchannels with 3D manifold, water | Table and micrograph disagree on the channel width (150 against about 100 um); measured values only for the whole device | Jung et al. 2019, https://doi.org/10.1016/j.ijheatmasstransfer.2018.10.108 | Full text; paper pool `F1/jung2019-manifold-cooler` | 3 | C |
| M14 | Backward-facing step, air, 70 < Re < 8000, width 180 mm | Two-dimensional below Re 400. Reattachment at Re 100, 150, 300; velocity profiles at Re 100 and 389 | Armaly et al. 1983, https://doi.org/10.1017/S0022112083002839 | Full text; paper pool `F1/armaly1983-backward-step` | 1 | B |
| M15 | 3D step: height 10 mm, duct 9.8 to 20 mm high, 80 mm wide, Re 98.5 to 525, air, velocity by laser Doppler | Geometry complete, values N/A | Armaly, Li, Nie 2003, https://doi.org/10.1016/S0017-9310(03)00153-4 | Repository record; closed | 3, no heat | C |
| M16 | Air or water between horizontal cylinders; gap to inner diameter 0.8; Ra on the gap 2.11e4 to 9.76e5 | Mean heat transfer of 10 runs, local heat transfer and temperatures at Ra 4.7e4. The authors' calculated table is evaluation case CP-47 | Kuehn, Goldstein 1976, https://doi.org/10.1017/S0022112076002012 | Full text; paper pool `F1/kuehn1976-annulus-convection` | 2 | B |
| M17 | Steady wake of a cylinder, 5 < Re < 40, eddy length and position, effect of the tank wall | Values N/A | Coutanceau, Bouard 1977, https://doi.org/10.1017/S0022112077000135 | Abstract; closed | 1 | C |
| M18 | First herringbone mixer, confocal sections | Mixing length grows with the logarithm of the Peclet number | Stroock et al. 2002, https://doi.org/10.1126/science.1066238 | Abstract; author copies open, not read | 3 | C |
| M19 | T-mixer, laser fluorescence and micro-PIV | Title only | Hoffmann et al. 2006, https://doi.org/10.1016/j.ces.2005.11.029 | Record; closed | 3 | C |
| M20 | Cubic lid-driven cavity, PIV, onset of oscillation | Sides 40 and 80 mm (search extract); critical Re N/A | Liberzon et al. 2011, arXiv 1107.0449, https://doi.org/10.1063/1.3625412 | Abstract; preprint open, not read | 3, in time | C |
| M21 | Averaged inferior vena cava, rest and exercise, laminar, PIV in two planes | CAD and data, 239 MB, no licence field | https://doi.org/10.6084/m9.figshare.7198703.v1 ; paper https://doi.org/10.1007/s13239-018-00390-2 | Tool page and data record | 3, no heat | C: shape needs CAD import |
| M22 | Liquid cold plates with offset fins, water and oil | Friction factor of plates 5 and 2, Re 35 to 350, 20 % limit; heat transfer only grade C | Hu 1993, thesis, https://drum.lib.umd.edu/handle/1903/20237 | Full text; paper pool `F1/hu1993-offset-fin` | 3 | B |
| M23 | Micro-PIV in an elliptical glass channel, half axes 55 and 50 um | Peak 4.4 mm/s at 100 uL/h against 6.4 mm/s in theory: an effect of the optics | arXiv 1407.5034 | Full text through a page reader | 1 | C: tests the instrument, not the flow |

Looked at and dropped:

| Case | Reason |
|---|---|
| Cylinder wake data set, https://doi.org/10.1038/s41597-026-07368-z | Re 240 to 2520. The paper itself puts three-dimensional instabilities from about Re 190 and turbulence after that. Outside. Also CC BY-NC-ND |
| https://doi.org/10.3390/mi10020080 (plate fins), https://doi.org/10.3390/ma15144740 (wedge channel), https://doi.org/10.3390/mi13091420 (dual manifold) | Computed or analytic; experiments of others only in figures |
| https://doi.org/10.3390/mi10110786 (split-and-recombine mixer) | Dye brightness in a layered 3D adhesive device; shape hard to rebuild |
| Ampofo and Karayiannis 2003 | Ra 1.58e9, turbulent |

## 1.3 Downloads, the only list

**State 2027-01-02.** All 15 were obtained; rank 8 only as slides. The access column is as found before. Still wanted:

| Paper | Link | For |
|---|---|---|
| Amyx and others 2024, the paper itself | https://doi.org/10.1109/itherm55375.2024.10709546 | The open copy is a slide deck without channel length, channel count, base thickness and fluid values |
| Tric, Labrosse, Betrouni 2000, A first incursion into the 3D structure of natural convection of air in a differentially heated cubic cavity | https://doi.org/10.1016/s0017-9310(00)00037-5 | Second independent solution for CP-46; the mesh study of Wakashima converges slowly at Ra 1e5 |

Covers this file, `closed-forms-and-textbook.md`, `examples-packaging-atlas.md` and `examples-photonics-atlas.md`. Links and access as checked in the audit on 2027-01-01. "Not looked up" = access unknown.

| Rank | Title | Link | Access | Needed from it | Serves |
|---|---|---|---|---|---|
| 1 | Leong, Hollands, Brunger 1999, Experimental Nusselt numbers for a cubical-cavity benchmark problem in natural convection | https://doi.org/10.1016/S0017-9310(98)00299-3 | Closed | Table 1: Nu of the cold face with uncertainty for every Ra and angle; definition of Nu; temperature for the properties | M7, buoyancy in 3D |
| 2 | Humphrey, Taylor, Whitelaw 1977, Laminar flow in a square duct of strong curvature | https://doi.org/10.1017/S0022112077001311 | Closed | Profile figures at each station, inlet profile, water temperature | M6 and V5 |
| 3 | Ramsak 2015, Conjugate heat transfer of backward-facing step flow: a benchmark problem revisited | https://doi.org/10.1016/j.ijheatmasstransfer.2015.01.067 | Not looked up | Tables of wall temperature and Nu; slab thickness, conductivity ratios, Re, Pr | FB-07, the only usable benchmark found with heat in the solid (the older one of 2006 is doubtful) |
| 4 | Qu, Mudawar 2002, Experimental and numerical study of pressure drop and heat transfer in a single-phase micro-channel heat sink | https://doi.org/10.1016/S0017-9310(01)00337-4 | Closed | Table of channel, wall and block dimensions; thermocouple positions; pressure drop and temperatures against Re; inlet temperature and heat flux | M9, step 3 |
| 5 | Tuckerman, Pease 1981, High-performance heat sinking for VLSI | https://doi.org/10.1109/EDL.1981.25367 | Closed | Channel width, wall, depth, length; flow rate; pressure drop; resistance; place of the temperature reading | M8, step 3 |
| 6 | Wakashima, Saitoh 2004, Benchmark solutions for natural convection in a cubic cavity using the high-order time-space method | https://doi.org/10.1016/j.ijheatmasstransfer.2003.08.008 | Not looked up | Tables of Nu and peak speeds at every Ra, all digits | FB-02 |
| 7 | Hu 1993, Heat transfer and pressure drop of liquid cooled offset fin heat exchangers, thesis | https://drum.lib.umd.edu/handle/1903/20237 | Open, 9 MB | Fin thickness, length, height, pitch of each plate; friction and Colburn factor tables, Re 10 to 2000 | M22, measured partner of V1 |
| 8 | Amyx and others 2024, High heat flux thermal management using CuW microchannel heat sinks and FC3283 | https://doi.org/10.1109/itherm55375.2024.10709546 | Open, https://www.osti.gov/biblio/2370171 | Flow rate, pressure drop, resistance, heater size, fluid values, proof of single phase | Step 3, measured cooler |
| 9 | Cassada and others 2023, SiC microchannel heat sinks for high heat flux dissipation of 1 kW/cm2 | https://doi.org/10.1109/tcpmt.2023.3281772 | Open, https://www.osti.gov/biblio/2008197 | Channel size, flow rate, pressure drop, regime | Step 3, measured cooler |
| 10 | Beck 1964, Thermal gas lens measurements | https://doi.org/10.1002/j.1538-7305.1964.tb04111.x | Not looked up | Tube size, flow rate, temperature, measured lens strength | PH-1, step 2 |
| 11 | Marcuse, Miller 1964, Analysis of a tubular gas lens | https://doi.org/10.1002/j.1538-7305.1964.tb04107.x | Not looked up | Theory with forced flow | PH-1, step 2 |
| 12 | Armaly, Durst, Pereira, Schoenung 1983, Experimental and theoretical investigation of backward-facing step flow | https://doi.org/10.1017/S0022112083002839 | Closed | Step and channel height, definition of Re; reattachment length against Re below 400; profiles at the lowest Re | M14, step 1 |
| 13 | Jung and others 2019, Embedded cooling with 3D manifold for vehicle power electronics application | https://doi.org/10.1016/j.ijheatmasstransfer.2018.10.108 | Closed at the publisher; a PDF is listed on a university site | Manifold and channel dimensions, flow, pressure drop, resistance | M13, measured partner of V4 |
| 14 | Kuehn, Goldstein 1976, An experimental and theoretical study of natural convection in the annulus between horizontal concentric cylinders | https://doi.org/10.1017/S0022112076002012 | Closed | Cylinder diameters, temperatures; local and mean equivalent conductivity at the lowest Ra | M16, step 2 |
| 15 | Cova and others 2023, FEM thermo-fluid dynamic analysis of advanced metal finned liquid cold plates | https://doi.org/10.1109/tcpmt.2023.3288888 | Open | Flow regime first; then plate geometry, pressure drop, temperatures | Step 3, only if laminar |

Dropped from the earlier lists:

| Paper | Reason |
|---|---|
| NASA CR-3367 | Thin inlet layer; no planned case has one |
| Stewart and others 2012 (FDA nozzle) | The shape is known from arXiv 1811.06752 |
| Hoffmann and others 2006 (T-mixer); Spackova and others 2018 (biosensor) | Transport of a dissolved species is in no step |
| Leong and others 1998; Mamun and others 2003 | One more Ra, and a tilted position; the 1999 table is enough |
| Tric and others 2000 | Was dropped; wanted again since 2027-01-02, see the top of this section |
| Lee 2024, Bognar 2023, Smay 2022, Oligee 2025 (packaging file) | Not in the audit's checked table; stay as leads in that file |

# Part 2. Six set-ups for COMSOL 6.2

## 2.1 Rules for all six

**Purpose.** Each case is computed twice on the same equations, sizes and constants: here and in COMSOL. It settles doubts about the solver, not about nature.

**Order.** V3, V6, V5, then V1, V2, V4. The first two are 2D and show quickly whether the recipe works. The rank gives the value of the result, not the running order.

| Rank | Id | Case | Why no reference exists | Dimension | Step |
|---|---|---|---|---|---|
| 1 | V1 | Staggered plate fins with heat in silicon | Each shape is its own; literature gives fits | 3D | 3 |
| 2 | V2 | Rectangular channel, entrance flow, heat in silicon | Tables assume ideal walls; here the wall conducts | 3D | 3 |
| 3 | V3 | Water cavity with properties that vary with temperature | Published tables assume constant properties | 2D | 2 |
| 4 | V4 | Slice of a manifold cooler | No table; flow turns twice | 3D | 3 |
| 5 | V5 | 90 degree bend, Re 790 | Measured (M6), but only the longitudinal speed | 3D | 3, no heat |
| 6 | V6 | Sudden expansion 1:3 in a pipe, Re 500 | The nearest measurement (M1) has another inlet and about 10 % spread | Axisymmetric | 1 |

**Modules.** The set-ups use only *Laminar Flow*, *Heat Transfer in Fluids*, *Heat Transfer in Solids and Fluids* and typed-in body forces. Expected to work with the base package alone; not confirmed for 6.2. If the interfaces are missing from the list in the Model Wizard, a CFD, Microfluidics or Heat Transfer Module is needed. The laminar versions of the ready-made *Nonisothermal Flow* and *Conjugate Heat Transfer* couplings are in the base package according to COMSOL's documentation (5.5 and 6.4; no 6.2 page read). Do not use them here: they add terms, such as pressure work, that the set-ups leave out.

**Settings, same in every case**

| Item | Value |
|---|---|
| Flow | Incompressible, constant rho; no turbulence; no gravity except V3 |
| Element order | Velocity quadratic, pressure linear (P2+P1); temperature quadratic; shape functions of Lagrange type |
| Geometry order | Linear; quadratic for the bend in V5 |
| Stabilization | Flow and heat: streamline diffusion on, crosswind diffusion off, isotropic diffusion off |
| Heat | Velocity taken from the flow; no viscous heating, no pressure work, no radiation |
| Outlet, flow | Pressure 0 Pa, "normal flow" **on**, "suppress backflow" off. Meaning: the speed along the outlet face is zero, and the normal part of (-p I + mu (grad u + grad u^T)) n is zero. The second solver must use the same form. V3 has neither inlet nor outlet |
| Inlet, flow | Always a profile that is zero on the walls, typed in as the given formula. Never a uniform speed |
| Outlet, heat | Outflow (no conductive flux) |
| Walls | No slip |
| Solver | Stationary. First flow, then heat (V1, V2, V4); flow and heat together in V3. Relative tolerance 1e-6 or smaller. Direct solver if memory allows, otherwise the default iterative one |
| Mesh | Mapped and swept boxes only, no boundary-layer mesh. L1 as listed; L2 = 1.5 times and L3 = 2 times every count. All counts stay whole, and symmetric ones stay even. Keep the ratios |
| Ratio | "Distribution, predefined, geometric" (or Exponential, depending on the version); ratio = largest to smallest element |

If L3 does not fit in memory, deliver L1 and L2 and say so.

**Constants**

| Name | Value | Source |
|---|---|---|
| rho_w | 996.557 kg/m3 | `materials/water.yaml`, 300 K |
| mu_w | 8.53742e-4 Pa s | same |
| k_w | 0.6095 W/(m K) | same |
| cp_w | 4180.64 J/(kg K) | same |
| k_si | 156 W/(m K) | `materials/silicon.yaml`, 300 K |

All other numbers below are synthetic unless a source is named. Density and heat capacity of silicon do not enter a steady solution; type 2329 kg/m3 and 700 J/(kg K) if the program asks.

**Quantities, same definition in every case**

| Name | Definition |
|---|---|
| dp | Area mean of p on the first plane minus area mean of p on the second, Pa |
| Tmix(x) | Integral of u T over the fluid section divided by the integral of u, u = speed along the channel, K. In the slots of V4 u means the speed along z |
| mass_err | (outflow - inflow) / inflow, volume rates |
| heat_err | (heat leaving with the water above inlet temperature - heat supplied) / heat supplied. Heat leaving = rho cp times the integral of u_n (T - T_in) over the outlet, minus the same integral over the inlet |
| dof | Number of unknowns, as the program reports it, per study step |

**Files.** One folder per case. For each level n = 1, 2, 3: `Vk_Ln_scalars.csv` (columns `name,value,unit`) and `Vk_Ln_points.csv` (columns `x,y,z,u,v,w,p,T`, in m, m/s, Pa, K; 2D cases without the missing columns; V6: x = r, z = z, u = radial speed, w = axial speed, leave out y and v). Lines as `Vk_Ln_line_<name>.csv`, 201 equally spaced points, same columns. Full precision, no units in the cells. Also the model file `Vk.mph`. Keep everything local, outside tracked files.

**Why the inlet and the outlet are written this way.** A first version had uniform inlet speeds, silicon ending in the inlet plane, and "normal flow" off. A small 2D model (flat silicon and water layers with the sizes of V1 and V2, same elements) showed three errors. The first two rows were run without streamline diffusion, the third and the cured runs with it:

| Error | Size in the 2D model | Cure, now in the set-ups |
|---|---|---|
| Uniform speed against a wall: two values on one edge | Inflow too small by 3.3, 2.2, 1.7 % (V1, L1 to L3) | Profile that is zero on the walls |
| Silicon touches the inlet held at fixed temperature | 32 to 34 % of the heat of V1 lost through that edge, hardly better on finer meshes | Silicon starts 300 um behind the inlet |
| "Normal flow" off: the flow bends at the outlet | Heat balance of V2 open by 2.6e-3, 1.9e-3, 1.6e-3 on L1 to L3 | "Normal flow" on |

With all three cures the 2D heat balance closes to better than 1e-9 (V1) and to 7e-6, 1e-6, 4e-7 (V2, L1 to L3); inflow is right to 7e-6 or better. The 3D cases themselves have not been run.

**Places of planes and points.** All export planes and points lie inside the water or the silicon, off every face and edge (checked by script). Exceptions are values that belong to a face: means and peaks over a named face, heat and force through it, wall friction, the reattachment point. Lines may end on a face.

**Comparison.** Compare the values extrapolated from the three levels, then L3. Target 1e-3 for integral values in 3D, 1e-4 in 2D. Highest values next to sharp edges do not converge well: export them, do not judge by them.

**Library models worth opening.** *Heat Sink* (application 8574), *Thermal Modeling of a Microchannel Heat Sink* (Heat Transfer Module), *Buoyancy Flow of Free Fluids* (application 665), *Buoyancy Flow in Water* (application 13683). Their titles were found on the COMSOL site on 2027-01-01; whether all are in the 6.2 installation was not checked. Nothing from them is used here.

**Unknowns** (counted node by node for the meshes below; P2+P1 flow, quadratic temperature, fixed values included)

| Case | L1 flow / heat | L2 flow / heat | L3 flow / heat |
|---|---|---|---|
| V1 | 178,434 / 96,125 | 576,373 / 315,499 | 1,336,128 / 737,401 |
| V2 | 191,862 / 135,257 | 625,675 / 445,885 | 1,457,544 / 1,044,465 |
| V3 | 9,539 / 4,225 | 21,219 / 9,409 | 37,507 / 16,641 |
| V4 | 104,174 / 58,701 | 333,835 / 191,275 | 770,680 / 445,401 |
| V5 | 198,900 / none | 648,700 / none | 1,511,268 / none |
| V6 | 16,543 / none | 36,828 / none | 65,123 / none |

## 2.2 V1. Staggered plate fins with heat in silicon

**Status: ready. Not run in 3D.**

Flow along x, width y, height z. Lengths in um. All sizes synthetic.

| Part | Box |
|---|---|
| Solid base | x 0 to 1800, y 0 to 75, z -100 to 0 |
| Flow space | x -300 to 1800, y 0 to 75, z 0 to 200, without the fins |
| Fins 1, 3, 5 (half fins) | y 0 to 25, z 0 to 200; x 0 to 200, 400 to 600, 800 to 1000 |
| Fins 2, 4, 6 (half fins) | y 50 to 75, z 0 to 200; x 200 to 400, 600 to 800, 1000 to 1200 |

Full fins are 50 um thick and 200 um long, at 150 um pitch, each row shifted by half a pitch.

| Face | Flow | Heat |
|---|---|---|
| x = -300, fluid | u = 2.4 m/s x (z/200 um) x (1 - z/200 um), v = w = 0. Mean 0.4 m/s, zero at both walls | T = 300 K |
| z = 0, x -300 to 0 | No slip | Insulated |
| x = 1800, fluid | p = 0 | Outflow |
| y = 0 and y = 75 | Symmetry | Symmetry |
| z = 200, whole length, fluid and fin tops | No slip | Insulated |
| z = -100, x 0 to 1200 | none | Inward flux 1e6 W/m2 |
| z = -100, rest; base at x = 0 and x = 1800 | none | Insulated |
| Fluid to silicon | No slip | Continuous temperature and flux |

- Re: 93 on the hydraulic diameter of the gap 100 x 200 um (133.3 um) and the gap speed 0.6 m/s; 35 on fin thickness. Steady and laminar; the symmetry planes also exclude shedding.
- Silicon begins 300 um behind the inlet, so it does not touch the inlet at fixed temperature.
- Hand check: heat 0.09 W, water warms by 3.60 K.
- Mesh L1: x 8 elements (-300 to 0, ratio 3, fine at 0), 8 per fin row (six rows, equal), 12 (1200 to 1800, ratio 4, fine at 1200); y 4 in each of 0-25, 25-50, 50-75; z 4 in the base, 10 in the fluid, equal.

| Export | Definition |
|---|---|
| dp_all | Planes x = -200 and x = 1500 |
| dp_mid | Planes x = 300 and x = 700, fluid part (middle of fins 2 and 4, one full period apart) |
| T_heat_mean, T_heat_max | z = -100, x 0 to 1200 |
| T_fin3_tip | Area mean over the top of fin 3 (z = 200) |
| Q_fin3 | Heat from fin 3 into the water, W |
| F3x | Force on half fin 3 along x, pressure and friction parts apart, N |
| Tmix | x = 300, 700, 1100, 1500 |
| mass_err, heat_err, dof | As in 2.1 |
| Points (x, y, z) | (300, 12.5, 100), (500, 50, 100), (700, 12.5, 100), (1300, 37.5, 100), (500, 37.5, 50) in water; (500, 12.5, 100), (600, 37.5, -50), (1100, 37.5, -50) in silicon |
| Line `mid` | (-300, 37.5, 100) to (1800, 37.5, 100) |

## 2.3 V2. Rectangular channel with entrance flow, heat in silicon

Size from M3 (section 2.2 of that paper): channel 300 x 300 um, wall 300 um, length 14.4 mm, silicon 200 um below and 500 um above. The simple inlet is our choice; the real chip is fed through holes. So this case checks the solver. It does not clear the open points of M3.

**Status: ready. Not run in 3D. V2m only after V2 agrees.**

Flow along x. Lengths in um.

| Part | Box |
|---|---|
| Water, half channel | x -300 to 14400, y 0 to 150, z 0 to 300 |
| Silicon | x 0 to 14400, y 0 to 300, z -200 to 800, without the water |

| Face | Flow | Heat |
|---|---|---|
| x = -300, water | u = 1.515625 m/s x (1 - (y/150 um)^4) x (1 - ((z - 150 um)/150 um)^4), v = w = 0. Mean 0.97 m/s, zero on all walls, flatter than the developed profile | T = 298.15 K |
| Walls of the water, x -300 to 0 (y = 150, z = 0, z = 300) | No slip | Insulated |
| x = 14400, water | p = 0 | Outflow |
| y = 0 | Symmetry | Symmetry |
| y = 300 | none | Symmetry |
| z = -200 | none | Inward flux 5e5 W/m2, whole face |
| z = 800; end faces of the silicon | none | Insulated |
| Water to silicon | No slip | Continuous |

- Re 340 on the hydraulic diameter 300 um. Laminar.
- Silicon begins 300 um behind the inlet. The flow still develops in the channel; its centre speed rises from 1.52 towards about 2.03 m/s.
- Hand check: heat 2.16 W for the half pitch, water warms by 11.88 K. Properties stay constant on purpose.
- Mesh L1: x -300 to 0: 6, ratio 3, fine at x = 0; x 0 to 14400: 48, ratio 20, fine at x = 0; y water 8, ratio 3, fine at the wall; y silicon 4 equal; z substrate 4 equal, channel 16, ratio 3, symmetric and fine at both walls, cover 6, ratio 2, fine at the channel.

| Export | Definition |
|---|---|
| dp_a | Planes x = 300 and x = 14100. Leaves out the start of the heated part |
| dp_b | Planes x = 7200 and x = 14100 |
| T_heat_mean, T_heat_max | Face z = -200 |
| Nu(x) | q_w Dh / (k_w (T_w - Tmix)), Dh = 300 um. q_w = normal heat flux into the water, integrated along the wall line of the half section at that x, divided by its length 600 um; T_w = mean temperature along the same line. At x = 300, 1200, 3600, 7200, 10800, 13200 |
| Tmix | Same six x |
| mass_err, heat_err, dof | As in 2.1 |
| Points in the substrate, y = 75, z = -100 | x = 720, 2880, 5040, 7200, 9360, 11520, 13680 (sensor spacing of M3, centred) |
| Points in the water | (300, 37.5, 150), (1200, 37.5, 150), (7200, 37.5, 150), (7200, 75, 75), (14100, 37.5, 150) |
| Line `core` | (-300, 37.5, 150) to (14400, 37.5, 150) |

**V2m**, second run, only after the first agrees: viscosity varies with temperature; rho, cp, k as in V2; same flux, 5e5 W/m2; flow and heat solved together. Files with prefix `V2m`. It shows how much constant viscosity matters for M3.

mu, Pa s, linear between the points, from `materials/water.yaml`. Use this list, not the log-log rule of the repo material.

| T, K | 295 | 300 | 305 | 310 | 315 | 320 | 325 | 330 |
|---|---|---|---|---|---|---|---|---|
| mu | 9.57811e-4 | 8.53742e-4 | 7.66792e-4 | 6.93329e-4 | 6.30656e-4 | 5.76726e-4 | 5.29967e-4 | 4.89148e-4 |

| T, K | 335 | 340 | 345 | 350 | 355 | 360 | 365 | 370 |
|---|---|---|---|---|---|---|---|---|
| mu | 4.53296e-4 | 4.21634e-4 | 3.93530e-4 | 3.68470e-4 | 3.46029e-4 | 3.25856e-4 | 3.07654e-4 | 2.91175e-4 |

Hottest wall: about 344 K (estimate: outlet water 310 K, Nusselt number 3.6, flux spread over the wetted wall). Below the 370 K limit of the table and below boiling. Export T_heat_max; a value above 370 K makes the run invalid.

## 2.4 V3. Water in a square cavity, properties vary with temperature

**Status: ready. Not run.**

Square 10 x 10 mm, x to the right, y up, 2D, unit depth 1 m.

| Side | Flow | Heat |
|---|---|---|
| x = 0 | No slip | T = 320 K |
| x = 10 mm | No slip | T = 290 K |
| y = 0, y = 10 mm | No slip | Insulated |

Pressure level: p = 0 at the corner (0, 0). Report p minus p(5 mm, 5 mm).

Equations, written out because the program's own options differ:
- div(u) = 0
- rho0 (u . grad) u = -grad p + div( mu(T) (grad u + grad u^T) ) + F, with F = (0, -(rho(T) - rho0) g)
- rho0 cp0 u . grad T = div( k(T) grad T )
- g = 9.81 m/s2, rho0 = 995.076 kg/m3, cp0 = 4179.52 J/(kg K) (305 K). Enter F as a volume force; leave the gravity option off.

Table from `materials/water.yaml`. Linear interpolation between the points, for all three; the repo material uses log-log for the viscosity, so the second solver must take this table.

| T, K | rho, kg/m3 | mu, Pa s | k, W/(m K) |
|---|---|---|---|
| 290 | 998.804 | 1.08397e-3 | 0.592298 |
| 295 | 997.807 | 9.57811e-4 | 0.601236 |
| 300 | 996.557 | 8.53742e-4 | 0.609500 |
| 305 | 995.076 | 7.66792e-4 | 0.617160 |
| 310 | 993.384 | 6.93329e-4 | 0.624270 |
| 315 | 991.496 | 6.30656e-4 | 0.630871 |
| 320 | 989.427 | 5.76726e-4 | 0.636996 |

- Check: Ra about 8.1e5 on 10 mm and 30 K, Pr 5.19, both with values at 305 K and the mean expansion over the range. Steady and laminar. Re is an outcome, not an input.
- Start: T = 305 K, u = 0. If it does not converge, step g through 0.0981, 0.981, 9.81.
- Mesh L1: 32 x 32, ratio 5, symmetric, fine at the walls.

| Export | Definition |
|---|---|
| Q_hot, Q_cold | Heat through each side wall per metre of depth, W/m |
| Nu_hot, Nu_cold | Q / (k0 x 30 K), k0 = 0.617160 W/(m K) |
| u_max, its y | Largest u on x = 5 mm |
| v_max and v_min, their x | Largest and smallest v on y = 5 mm. They differ here; with constant properties they would be equal in size |
| T_mean | Area mean |
| heat_err | (Q_hot - Q_cold) / Q_hot |
| Points, mm | (5, 5), (1, 5), (9, 5), (5, 1), (5, 9), (2.5, 7.5) |
| Lines `vertical`, `horizontal` | x = 5 mm; y = 5 mm |

Control run with constant values at 305 K and rho = rho0 (1 - 3.14113e-4 (T - 305 K)): prefix `V3c`. It must give T = 305 K at the centre by symmetry.

## 2.5 V4. Slice of a manifold cooler

**Status: ready. Not run; the return-flow rule below covers the one open risk.**

Water enters through a slot from above, runs between two fins, leaves through the next slot. Lengths in um. All sizes synthetic.

| Part | Box |
|---|---|
| Silicon base | x 0 to 500, y 0 to 50, z -100 to 0 |
| Silicon half fin | x 0 to 500, y 25 to 50, z 0 to 200 |
| Water, half channel | x 0 to 500, y 0 to 25, z 0 to 200 |
| Water, inlet slot | x 0 to 100, y 0 to 50, z 200 to 600 |
| Water, outlet slot | x 350 to 500, y 0 to 50, z 200 to 600 |

The manifold wall between the slots is not part of the model.

| Face | Flow | Heat |
|---|---|---|
| z = 600, x 0 to 100 | w = -0.75 m/s x (1 - (x/100 um)^2), u = v = 0. Mean 0.5 m/s, zero at the wall x = 100 | T = 300 K |
| z = 600, x 350 to 500 | p = 0 | Outflow |
| x = 0, x = 500, y = 0, y = 50 | Symmetry | Symmetry |
| x = 100 and x = 350, z 200 to 600 | No slip | Insulated |
| z = 200, x 100 to 350 (channel and fin top) | No slip | Insulated |
| z = 200, y 25 to 50, inside the slots (fin top) | No slip | Continuous |
| z = -100 | none | Inward flux 2e6 W/m2 |
| Other water to silicon | No slip | Continuous |

- Re 47 on the channel's hydraulic diameter 80 um (50 x 200 um) and mean speed 0.5 m/s. Laminar.
- Hand check: heat 0.05 W, water warms by 4.80 K.
- The silicon does not touch the inlet: it ends at z = 200, 400 um below.
- Mesh L1: x 8, 20, 10 in 0-100, 100-350, 350-500, equal; y 4 in 0-25, 4 in 25-50, equal; z: 4 in the base, equal; 12 in the channel, ratio 3, fine at z = 200; 12 in the slots, ratio 3, fine at z = 200.
- If w is negative anywhere on the outlet face, on any level: raise both slots to z = 1000 with 24 elements on L1 (36, 48), ratio 3, fine at z = 200, move the inlet and outlet faces there, run all three levels again and name the files `V4long`. The export planes stay at z = 500. If w is still negative there, stop and report it.

| Export | Definition |
|---|---|
| dp | Mean p on z = 500 in the inlet slot minus mean p on z = 500 in the outlet slot |
| T_heat_mean, T_heat_max, T_heat_min | Face z = -100 |
| Q_fintop | Heat from the fin top into the water of both slots, W |
| Tmix | Outlet slot at z = 500; channel sections x = 150, 225, 300 |
| mass_err, heat_err, dof | As in 2.1 |
| Points | (50, 12.5, 100), (50, 12.5, 20), (225, 6.25, 100), (225, 12.5, 50), (425, 12.5, 100), (425, 25, 400) in water; (225, 37.5, 100), (20, 25, -50), (225, 25, -50), (480, 25, -50) in silicon |
| Line `channel` | (0, 12.5, 100) to (500, 12.5, 100) |

## 2.6 V5. Square duct with a 90 degree bend

**Status: ready. Not run.**

Duct 40 x 40 mm, mean radius 92 mm, Re 790 from M6. Water at 300 K and the straight lengths are our choice. Centre of the bend at the origin. Lengths in mm.

| Part | Region |
|---|---|
| Inlet duct | x 72 to 112, y -200 to 0, z 0 to 20; flow along +y |
| Bend | radius r 72 to 112, angle 0 to 90 degrees from the x axis, z 0 to 20 |
| Outlet duct | y 72 to 112, x 0 to -400, z 0 to 20; flow along -x |

z = 0 is the symmetry plane; the full duct is z -20 to 20.

| Face | Condition |
|---|---|
| y = -200 | v = Um f(a, b), u = w = 0; Um = 0.0169197 m/s; a = (x - 92)/20, b = z/20 |
| x = -400 | p = 0 |
| z = 0 | Symmetry |
| Rest | No slip |

Developed profile of a square duct (series summed here; mean 1, centre value 2.0963):

f(a, b) = 3.670745 x sum over n = 1, 3, 5, ... 49 of (-1)^((n-1)/2) / n^3 x [1 - cosh(n pi b/2) / cosh(n pi/2)] x cos(n pi a/2)

- Re = rho Um 40 mm / mu = 790; Dean number 368. Laminar.
- Start from a run at a tenth of the speed if the first try fails.
- Mesh L1: along the flow 12 (inlet, ratio 3, fine at the bend), 24 (bend, equal), 20 (outlet, ratio 4, fine at the bend); radial 16, ratio 3, symmetric, fine at the walls; z 8, ratio 3, fine at z = 20. L2 and L3: 24 and 32 radial, 12 and 16 in z.

| Export | Definition |
|---|---|
| dp_bend | Plane y = -10 minus plane x = -10 |
| dp_all | Plane y = -100 minus plane x = -300 |
| Peak position | (r - 72)/40 of the largest longitudinal speed on the line z = 1, at 30, 60 and 89 degrees. 89 stands for the end of the bend, to stay off the joint |
| Sec_max | Largest sqrt(v_r^2 + w^2) / Um in the planes at 30, 60 and 89 degrees |
| Wall shear | Mean friction stress on the inner wall (r = 72) and on the outer wall (r = 112), angle 0 to 90 degrees, Pa |
| mass_err, dof | As in 2.1 |
| Points | r = 77, 82, 92, 102, 107 on z = 1 and z = 10, at 1, 30, 60, 89 degrees: 40 points. Extra columns: longitudinal and radial speed |
| Lines `r30`, `r60`, `r89` | r 72 to 112 on z = 1 |

## 2.7 V6. Sudden expansion in a pipe, Re 500

**Status: ready. Not run.**

Axisymmetric. Diameters 4 and 12 mm, rho 1056 kg/m3 and mu 0.0035 Pa s from M1. Lengths are our choice. This is not the FDA nozzle: the cone is left out, and the throat starts with a developed profile, which the real one does not reach. Do not compare V6 with the measurements of M1. Lengths in mm.

| Part | Region |
|---|---|
| Throat | z -20 to 0, r 0 to 2 |
| Wide pipe | z 0 to 600, r 0 to 6 |

| Edge | Condition |
|---|---|
| z = -20 | w = 2 U (1 - (r / 2 mm)^2), radial speed 0; U = 0.414299 m/s |
| z = 600 | p = 0 |
| r = 0 | Axis |
| z = 0, r 2 to 6; outer walls | No slip |

- Re = rho U 4 mm / mu = 500; 167 in the wide pipe. An axisymmetric steady solution is what both programs compute. Whether the real jet stays symmetric is a question for M1, not for this case.
- Start from Re 50, then 150, then 500.
- Mesh L1: throat z 10, ratio 4, fine at z = 0; r 0-2: 10, ratio 3, fine at r = 2; r 2-6: 14, ratio 3, fine at r = 2; wide pipe z 70, ratio 30, fine at z = 0.

| Export | Definition |
|---|---|
| z_r | Reattachment: z where the friction stress at r = 6 mm changes sign, last change, mm |
| w_axis | Axial speed on r = 0.05 mm at z = -10, 2, 8, 20, 40, 60, 100, 200 mm |
| p_outer | p on r = 5 mm at z = 2, 10, 20, 40, 80, 160, 300 mm, minus p at r = 1 mm, z = -10 mm |
| psi_min | Smallest flow function in the corner eddy relative to the total flow: largest upstream volume rate, integral of 2 pi r w from the wall inward, divided by Q |
| F_step | Axial pressure force on the ring z = 0, r 2 to 6, N, with p = 0 at the outlet |
| mass_err, dof | As in 2.1 |
| Lines `z8`, `z20`, `z40`, `z100` | r 0 to 6 mm at that z |
| Line `axis` | z -20 to 600 on r = 0.05 mm |

If z_r lies beyond 400 mm, double the wide pipe and the element count along it, and name the files `V6long`.

# Open points

- The data files of M1 and the open PDFs (M12, M18, M20) still have to be read.
- Measured values that exist only as figures (M2, M3, M4) need reading off with a stated error.
- None of the six set-ups has been run. Checked: Re, heat balance by hand, unknowns, places of planes and points by script; inlet and outlet treatment of V1 and V2 in a 2D model.
- Memory and run time of the 3D levels: not estimated.
- Licensed modules of the 6.2 installation: not known.
