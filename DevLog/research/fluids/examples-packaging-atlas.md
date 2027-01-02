# Flow and cooling examples from advanced-packaging-atlas

Date: 2027-01-01. Source: the local repo advanced-packaging-atlas, read only, no network. Facts and numbers only; no figures or passages copied.

Terms: LPM = litre per minute. TIM = thermal interface material. HBM = high bandwidth memory. TDP = heat removed at the stated temperature limit. DI = deionised. Re = Reynolds number. "Figure-read" = read by eye from a plotted point, error about one tenth of a grid step or more.

## 1. Result

- No new entry reaches grade A. Every new cooling paper in the atlas lacks at least one dimension that sets the flow.
- The two best measured cases for step 3 are the ones already in the paper pool: feng2024 (fins, two flow rates) and colgan2023 (wafer-scale cooler). They stay first. Nothing in the atlas replaces them.
- Best new one: PK-1, straight channels 75 x 350 um, pitch 150 um, in a GH200 processor. The channel flow is laminar at every tested flow rate (Re about 40 to 520) and a half-channel slice can stand for it. Use the geometry as a code comparison; the measured resistance is a trend at 1 to 2 LPM only; the points at 0.3 and 0.5 LPM break the heat balance.
- Second: PK-2, the plain silicon back side without pillars. Up to about 2.5 LPM it is a laminar slot flow with heat. One missing number, the gap height, decides whether it is usable.
- Two open-access papers not held here look better than anything new in the atlas: section 6, rows 1 and 2.
- Scope warning: the industrial pin-fin coolers (PK-3, PK-4, PK-5) are not laminar at their rated flow. The measured pressure drop of PK-3 rises with the square of the flow and its authors used a turbulence model. Step 3 as scoped covers channels and low flow, not these coolers at full load.

## 2. Counts per search stage

Distinct papers with at least one match. Counts are word matches, not checked cases. `data/_staging` and the merged `data/*.csv` give the same numbers except where two are shown (staging second).

| Term | Full text | metrics | test_vehicles | components | process_steps | papers | evidence |
|---|---|---|---|---|---|---|---|
| microchannel | 18 | 4 | 6 | 7 | 6 | 4 | 3 |
| cold plate | 14 | 9 | 7 | 9 | 2 / 3 | 3 | 6 |
| jet impingement | 4 | 1 | 1 | 1 | 0 | 1 | 2 |
| pin fin | 4 | 1 | 1 | 1 | 2 | 2 | 2 |
| manifold | 11 | 2 | 7 | 8 | 7 | 6 | 8 |
| pressure drop | 8 | 6 | 2 | 0 | 0 | 0 | 5 |
| flow rate | 25 | 8 | 2 | 0 | 5 | 2 | 10 |
| Reynolds | 6 | 1 | 0 | 0 | 0 | 0 | 0 |
| Nusselt | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| laminar | 5 | 1 | 0 | 0 | 1 | 0 | 0 |
| coolant | 12 | 5 | 2 | 7 | 2 | 0 | 4 |
| immersion | 21 | 3 | 1 | 0 | 7 | 1 | 4 |
| two-phase | 8 | 2 | 1 | 1 | 0 | 1 | 1 |
| heat sink | 33 | 6 | 5 | 7 | 3 / 4 | 1 | 2 |
| natural convection | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| capillary underfill | 25 | 14 | 16 | 27 | 25 | 11 | 15 |
| mold flow | 5 | 1 | 0 | 0 | 2 | 0 | 0 |
| reflow oven | 7 | 0 | 0 | 0 | 9 | 0 | 1 |

Full text counts one folder per paper; all talk slides together count as one. Most immersion matches are wet processing or lithography, most flow rate matches are gas or plating.

| Stage | Left |
|---|---|
| Papers in the atlas table / full texts held | 300 / 311 |
| Any cooling-flow term in the full text | 33 |
| Opened at the source and judged | 18 (9 in section 3, 9 in section 5), plus 2 mold-flow papers by keyword |
| Devices with a computed Reynolds number | 9 (section 3, with the two pool records) |
| New, single-phase, laminar over at least part of the data | 4 (PK-1, PK-2, PK-4 at low flow, PK-6) |
| New, grade A | 0 |

Other places:

| Place | Found |
|---|---|
| `app/static/data/atlas.json` | the same papers as the tables |
| `app/static/data/sim_targets.json` | cold plate only, as a thermal boundary condition |
| `app/static/data/talks.json` | one useful talk (PK-1); others give failure modes or interface materials |
| `sims/`, `validation/` | cold plates as fixed temperature or heat transfer coefficient; no flow |
| `DevLog/lanes/L1-engine-thermal.md`, sim research notes | no flow solver. The notes already call PK-1 and PK-4 out of reach without a coupled flow solution |

## 3. Candidates, best first

An earlier screening (`DevLog/research/paper-pool/K1/SCREENING.md`) had already rejected PK-1 to PK-6 and PK-8 as measured cases, for the same missing inputs. New here: the Reynolds numbers, the pressure checks, the plain sample PK-2 as a case of its own, and the faults in the sources.

Water properties from `materials/water.yaml`. Kinematic viscosity used: 1.006e-6 (20 C), 0.895e-6 (25 C), 0.818e-6 (29.1 C), 0.725e-6 (35 C), 0.659e-6 m2/s (40 C).

| Id | Device | DOI | Re at stated flow | Laminar? | Slice possible | Grade | Step | Effort |
|---|---|---|---|---|---|---|---|---|
| pool | feng2024, staggered fins in an 18 x 20 mm chip | 10.1109/itherm55375.2024.10709474 | 57 and 113 | yes in the fins | one 3.8 mm period, with the bypass outside the heater | B (pool) | 3 | L |
| pool | colgan2023, 300 mm wafer cooler | 10.1109/tcpmt.2023.3266666 | 235 | yes in the channels | two half chip sites | B (pool) | 3 | L |
| PK-1 | GH200, channels etched in the die | 10.1109/ectc51846.2026.00156 | 40 to 520 | yes in the channels | half channel, half fin, one pass | C measured; B as code comparison | 3 | M |
| PK-2 | Plain silicon back side, nine zones | 10.1109/ectc51529.2024.00164 | 150 to 2400 | yes to about 2.5 LPM | one zone, by symmetry half of it | C; B once the gap is known | 3 | M |
| PK-3 | Egg-shaped pillars, nine zones | 10.1109/ectc51529.2024.00164 | 280 to 2900 | no at rated flow | one zone; pillar cell not periodic in temperature | C | outside above about 0.5 LPM | L |
| PK-4 | Four plain dies on one package | 10.1109/ectc51687.2025.00131 | 490 to 9000 (flow along the short side), 970 to 17900 (long side) | up to 4 LPM (short side) or 2 LPM (long side) | one die, not a smaller part | C | 3 at low flow | L |
| PK-5 | Pillars, four dies on one package | 10.1109/ectc51846.2026.00092 | 980 to 7800 (flow along the short side), 1950 to 15600 (long side) | no at rated flow | no geometry given | C | outside | N/A |
| PK-6 | Five-layer silicon stack, two heater layers | 10.1109/itherm55368.2023.10177502 | 18 to 130 | yes in the channels | quarter module (authors) | C | 3 | L |
| PK-7 | Impinging cold plate on a package | 10.1109/ectc51687.2025.00085 | N/A | not known | not known | C | 3 or outside | N/A |
| PK-8 | Two stacked chips, pin fins | 10.1109/ectc51846.2026.00096 | 330 to 980 | no, and boiling | no | C | outside | N/A |

Rights for all: IEEE copyright, no open licence seen; cite numbers only. The papers are held in the atlas `references/` folder.

### PK-1 Straight channels in a GH200 processor

Dogruoz et al., Direct to Silicon Microfluidic Cooling for Datacenters, ECTC 2026. Read: full text, 4 pages. Tests: channel flow with heat in the solid, series of parallel passes, resistance against flow. 3D, steady.

| Item | Value | Locator |
|---|---|---|
| Channel | 75 um wide, 350 um deep, pitch 150 um, straight, laser etched | p.2, III.A |
| Feed | gasket with 3 inlet and 2 outlet slits across the channels | p.2, III.A, Fig. 1b |
| Path | inlet, two HBM cold plates, die channels, outlet, then the CPU cold plate in series | p.2, III.A |
| Flow | 0.3 to 2.0 LPM, reference 1.0 | p.2, III.B |
| Inlet temperature | 35 to 45 C, reference 35 | p.2, III.B |
| Fluid | N/A, "coolant" only | |
| Heat in the GPU | not printed. 737 W, derived: rise 14.44 C (talk) divided by 0.0196 C/W (figure-read, Fig. 5) | |

Targets, measured, workload 1:

| Flow (LPM) | 0.3 | 0.5 | 1.0 | 1.5 | 2.0 |
|---|---|---|---|---|---|
| GPU junction to inlet (C/W), figure-read, Fig. 7 | 0.0337 | 0.026 | 0.0165 | 0.0137 | 0.0115 |
| Pressure drop (kPa), Fig. 7 | 9 | 14 | 37 (text) | 66 (text) | 91 |
| Outlet rise alone (C/W), derived for water at 35 C: 1 / (density x heat capacity x flow) | 0.0481 | 0.0289 | 0.0144 | 0.0096 | 0.0072 |

Definition: hottest GPU temperature minus coolant temperature at the server inlet, divided by the GPU heat (p.2 to 3, eq. 1). The coolant enters the die channels warmer than the stated inlet, by the HBM heat; that heat is not given.

Heat balance: the points at 0.3 and 0.5 LPM lie below the outlet rise alone, which cannot be if all the stated heat enters the metered flow. Either part of it does not, or flow, heat or temperature is misstated. Do not use these two points, not even as a trend. At 1 LPM the outlet rise is 88 percent of the measured value, so that point says little about the channels; at 1.5 and 2 LPM it is 70 and 63 percent.

Reynolds number, hydraulic diameter Dh = 2 x 75 x 350 / 425 = 123.5 um. Three inlets and two outlets in alternation make four parallel passes per channel, so the flow per channel is Q / (4 N). N, the number of channels, is not given. For N = 200 (assumed: 30 mm / 0.15 mm), water, 35 C, 1 LPM:
v = 1.667e-5 / (4 x 200 x 2.625e-8) = 0.79 m/s; Re = 0.79 x 123.5e-6 / 0.725e-6 = 135. For N = 104 (one layout of the talk's test die): 260. Over the full range: 41 (N = 200, 0.3 LPM) to 520 (N = 104, 2 LPM). A glycol mixture has a higher viscosity and a lower Re. Laminar in the channels in every case. Slits, HBM plates, manifold: dimensions missing, not known.

Pressure check: fully developed laminar flow over a 5.5 mm pass (assumed) gives 8 kPa (N = 200) to 15 kPa (N = 104) at 1 LPM, against 37 measured. A least-squares fit to the five points gives about 28.5 Q + 8.9 Q^2 (kPa, Q in LPM); weighted by 1/value it gives 24.9 Q + 11.1 Q^2. The linear part is about two to four times the channel estimate, so most of the drop, linear and square, comes from slits, plates, manifold and fittings. The pressure drop is therefore no test of the channel model.

Slice: half a channel and half a fin (75 um wide), one pass from inlet slit to outlet slit, full die thickness. This is small enough for a first 3D case. It holds only for uniform heat; the real power map is not uniform and the resistance uses the hottest point.

Faults in the source: 0.017 C/W (text and Fig. 7) against 0.0196 C/W (Fig. 5) for the same workload and 1 LPM, 15 percent apart. The pressure sensor is described as covering the server loop (p.2), the figure caption calls it the microfluidic cold plate (p.3).

Companion talk: Chivukula, IEEE REPP 2026, talk 1-7, https://attend.ieee.org/repp/wp-content/uploads/sites/244/1-7-Chivukula.pdf . Rights not stated. Slide text and atlas rows read, slides not viewed. It adds: a test die of about 16 x 22 mm (another device, not the GH200) with the same channels, 144 or 104 channels in two orientations; 900 W GPU TDP; 0.5 to 2 LPM; inlet 25 to 45 C; PG25 as the fluid of the separate clogging test.

Die thickness about 0.77 mm (derived from p.4: cracks of about 385 um are about half of the silicon thickness; test parts, not the GH200 itself).

Missing: fluid, die size, channel count, slit width and position, HBM heat, power map. Suggested use: a uniform-heat unit cell with these channel dimensions and stated assumptions, compared code to code.

### PK-2 Plain silicon back side, nine cooling zones

Lien et al., An Energy-efficient Si-integrated Micro-cooler, ECTC 2024. Read: full text, 5 pages. This entry uses the reference sample without pillars. Tests: wide slot with heat through a silicon base.

| Item | Value | Locator |
|---|---|---|
| Die | 25.2 x 32.2 mm | p.2, II.A |
| Zones | 3 x 3, one inlet and one outlet each, "about 92 mm2" each | p.2, II.B |
| Zone opening | about 9.3 x 7.3 mm, figure-read, flow along the long side (Fig. 1a, Fig. 4) | |
| Heated area | 648 mm2, derived: 1490 W / 2.3 W/mm2 | p.3, IV.C |
| Fluid, inlet | water, 40 C | p.3, III.A |
| Limit | power recorded when the hottest sensor is 60 C above the inlet | p.3, III.A |
| Gap between silicon and lid | N/A | |

Target, measured, figure-read from Fig. 8:

| Flow, all zones (LPM) | 0.2 | 0.5 | 1.05 | 1.55 | 2.0 | 2.5 | 3.15 |
|---|---|---|---|---|---|---|---|
| Power at 60 C rise (kW) | 0.25 | 0.38 | 0.57 | 0.68 | 0.78 | 0.84 | 0.94 |

Reynolds number for a wide slot with Dh = 2 x gap: Re = 2 Q / (W nu), so the gap cancels. At 2 LPM: Q per zone = 3.70e-6 m3/s; Re = 2 x 3.70e-6 / (7.3e-3 x 0.659e-6) = 1540. At 0.2 LPM 154, at 2.5 LPM 1925, at 3.15 LPM 2425. Laminar to about 2.5 LPM in the slot, if the flow fills the width. The jet from the inlet opening is not described.

Slice: one zone, or half of it. Ribs between zones carry no flow and hold the hottest point, so half a rib must be in the model, with adiabatic planes. The outer zones differ from the centre one.

Missing: gap height (decisive), inlet and outlet openings in the lid, silicon thickness of the plain sample, sensor positions, pressure drop of the plain sample.

### PK-3 Egg-shaped pillars, same device

Same paper. Staggered pillars 340 x 220 um, 150 um high, on 625 um of silicon (p.2). Pitch and the gap above the pillars are not given. The pitch could be estimated from Fig. 1b with the pillar length as scale; the view is tilted, so that gives an estimate only.

| Flow (LPM) | 2.0 | 3.0 | 3.65 | 4.5 | 5.1 |
|---|---|---|---|---|---|
| Power at 60 C rise (kW), Fig. 5, figure-read | 1.22 | 1.39 | 1.49 | 1.60 | 1.66 |
| Pumping power (W), Fig. 5 | 0.3 | 1.0 | 1.9 | 3.5 (text) | 5.0 (text) |
| Pressure drop (kPa), derived: pumping power / flow | 9 | 20 | 31 | 47 | 59 |

Reynolds number with the pillar width 220 um and the approach velocity in an empty 7.3 x 0.15 mm section: at 3.6 LPM v = 6.67e-6 / 1.095e-6 = 6.1 m/s, Re = 6.1 x 220e-6 / 0.659e-6 = 2030. At 0.5 LPM 280, at 5.1 LPM 2900. Any gap above the pillars lowers these; the narrow passages raise them. The pressure drop grows as flow to the power 2.0 from 2 to 5.1 LPM. The authors used a turbulence model and name it as the likely cause of their errors below 2 LPM (p.4). Steady laminar flow is not a fair model at rated flow. Only the 0.5 LPM point (0.61 kW) may be.

Hot spots at 3.6 LPM, printed in Fig. 7: 14.66, 16.55, 19.32, 21.64 W/mm2 (1 mm2, centre) with 1.5, 1.2, 0.8, 0.5 kW background. The values come from superposition.

Faults: nine zones of 92 mm2 are 828 mm2, more than the 811 mm2 die, so 92 mm2 must include ribs or be rounded. Not clear: the text gives 1.35 W "additional" pumping power for a scaled 858 mm2 die; its relation to the 1.9 W of the figure is not explained.

### PK-4 Plain dies on a 3.3-reticle package

Lien et al., Direct-to-Silicon Liquid Cooling Integrated on CoWoS Platform, ECTC 2025. Read: full text, 5 pages. Four dies of 13.0 x 25.9 mm, water, inlet 40 C, limit 60 C rise, five sensors per die (p.3). Measured, plain surface: 1.7 kW at 5.6 LPM, 2.5 kW at 11.5 LPM (text); about 0.72 kW at 1 LPM, 0.93 at 2, 1.3 at 3.7, 1.37 at 4 (Fig. 5, figure-read). The pillar curve (3.4 kW at 10 LPM) is a simulation, not a measurement.

Reynolds number, slot formula, per die Q / 4: at 5.6 LPM 2 x 2.33e-5 / (25.9e-3 x 0.659e-6) = 2730 for flow along the short side, 5450 along the long side. At 1 LPM 490 or 970. Points up to 4 LPM (1, 2, 3.7, 4) can be laminar if the flow runs along the short side, only 1 and 2 LPM if along the long side. The flow direction is not given, and a split flow would halve Re.

Missing: gap. It also varies by 160 to 190 um over the package because of warpage (p.3 to 4), so a flat model is wrong by design. No pressure values printed. Weaker than PK-2.

### PK-5 Pillars on the same package type

Jiang et al., ECTC 2026. Read: full text, pages 1 to 6. DI water, 40 C, 60 C rise. No pillar size, gap or pressure drop. Slot Re per die at 2 to 16 LPM: 980 to 7800 (flow along the short side) or 1950 to 15600 (long side).

Measured, figure-read from Fig. 10 (LPM: kW): 2: 1.95, 4: 3.2, 6: 4.0, 8: 4.6, 10: 5.05, 12: 5.35, 14: 5.65, 16: 5.9.

Fault in the source: the text gives 4 kW at 4 LPM and 5.3 kW at 8 LPM (p.5), the abstract over 5 kW at 6 LPM. The plotted curve gives 3.2, 4.6 and 4.0. Do not use before the authors clear this up.

### PK-6 Five-layer silicon stack with two heater layers

Zhao et al., ITherm 2023. Read: full text, pages 1 to 8. DI water.

| Item | Value | Locator |
|---|---|---|
| Heaters | 16 + 16 chips on two layers, 40 and 160 W/cm2. Chip 3 x 3 mm, taken from the cavity size | p.2, p.5 |
| Channels, lower / upper layer | 50 um wide, 100 / 350 um high, 3 mm long (text) or 3.5 mm (Table I) | p.2, p.6 |
| Feed holes | 3 x 1 mm, 16 supply and 16 return | p.2 |
| Flow | 200 mL/min, total (p.4) or per inlet with four inlets (p.8) | |
| Pressure drop | 340 kPa, listed as experimental | Table I, p.6 |
| Temperature difference, lower / upper / between layers | 2.6 / 3.1 / 4.8 C | p.8 |
| Inlet temperature | N/A | |

Reynolds number: 30 channels per chip site (assumed: 3 mm / 100 um pitch), 16 sites, flow split by laminar conductance (82 percent to the upper layer, derived), 25 C assumed. Upper channels: 0.33 m/s, Dh 87.5 um, Re 32 at 200 mL/min total; 1.31 m/s and 128 at 800. Lower channels: 18 and 73. Feed holes: about 120 to 470. Laminar in the channels and holes; the ceramic base with the distribution channels is not described.

Faults: the heat transfer coefficient appears as 25 kW/m2K (abstract), 25.6 kW/cm2K (Table I) and about 25 W/cm2K (Fig. 10), which differ by factors of 10 and 10,000. The channels explain only about 5 kPa (200 mL/min) to 18 kPa (800) of the 340 kPa. The total flow is uncertain by a factor of four. The authors used a k-epsilon model at these low Re. Not usable as a measured case.

### PK-7 Impinging cold plate

Wu et al., ECTC 2025. Read: cooling section and figures, p.4 to 5. Channel width 0.15 mm, no height, count or nozzle size. Fluid not named. Pressure drop and power are model results: 2.0, 6.0, 11.4, 23 kPa at 1, 2, 3, 4.5 LPM (Fig. 11, figure-read), growing as flow to the power 1.6. Measured, with another cold plate: 1866 W. Re cannot be computed.

### PK-8 Two stacked chips with pin fins

Zhang et al., ECTC 2026. Read: full text, pages 1 to 6. Each chip: channel 8 x 8 x 0.25 mm, round pins 100 um, staggered pitch 150 um (p.1). DI water, 699 mL/min over two chips in parallel. Measured: 157 and 187 W (p.6). The test stops at the onset of boiling.

Reynolds number on the pin diameter, 25 C assumed: approach velocity 5.83e-6 / (8e-3 x 250e-6) = 2.9 m/s, Re 330; between pins (one third open) 8.7 m/s, Re 980. Hotter water raises both. Outside: boiling.

Missing: inlet temperature, pressure, chip temperature limit. Fault: Fig. 16 shows about 1.7 and 2.05 W/mm2, the text 1.57 and 1.87.

### Check of the two pool records

| Record | Calculation | Result |
|---|---|---|
| feng2024 | 24 mm / 0.2 mm = 120 channels, 22.8 / 3.8 = 6 passes, channel 100 x 400 um, Dh 160 um, 1 LPM, 29.1 C: v = 0.58 m/s | Re 113; 57 at 0.5 LPM. Fins explain about 2 of 13.5 kPa. Agrees with the record |
| colgan2023 | channel 150 x 300 um, Dh 200 um, 1.18 m/s at 32 LPM, 20 C | Re 235. The paper says below 100 for its model; the record already notes the conflict. Both laminar |

The colgan2023 authors used over 60 million elements for two half chip sites with every fin resolved (p.6). A browser run must use a fin-level cell plus a simplified plate model.

## 4. Missing inputs and who could get them

| Input | For | Can the owner get it? |
|---|---|---|
| Gap between silicon and lid, lid openings, pillar pitch | PK-2, PK-3 | Ask the corresponding author (TSMC). Chance unknown. The most valuable single question: gap height of the plain sample |
| Fluid, die size, slit layout, HBM heat | PK-1 | Companion paper, section 6 row 3, may hold part of it. Otherwise ask the authors. The power map is unlikely to be released |
| Total or per-inlet flow, units of h, inlet temperature | PK-6 | Ask the corresponding author. Low value |
| Corrected power against flow | PK-5 | Ask the authors. Low value without pillar dimensions |
| A reference solution for the PK-1 unit cell | PK-1 as code comparison | Yes, with COMSOL: laminar flow with heat in the solid, 75 um wide slice, water at 35 C, uniform heat, 0.3, 1 and 2 LPM. Per project rule the values stay a local benchmark and are not published |

## 5. Looked at and left out

| Paper or group | Reason |
|---|---|
| Lau 2023, pin fins on heater chips, 10.1109/eptc59621.2023.10457612 | fabrication only; no flow or heat data |
| Ku 2025, cool stacking, 10.1109/ectc51687.2025.00055 | cold plate at 4 LPM and 40 C in a model; no plate geometry |
| Pulsating heat pipe 2025, 10.1109/eptc67330.2025.11392132 | two-phase oscillating flow |
| AlN encapsulation 2026, 10.1109/ectc51846.2026.00065 | natural convection only as a remark, neglected |
| Optical module 2026, 10.1109/ectc51846.2026.00176 | flow given as 1.8 LPM per kW only |
| Through-hole plating 2024, 10.1109/eptc62800.2024.10909809 | hole 80 x 200 um; flow rate given only as low or high |
| Electroless bonding in a microchannel 2022, 10.1109/ectc51906.2022.00038 | gap 28 um, pitch 30 um, 50 C, inlet pressure above 3 psi; no velocity. Laminar with surface reaction; oscillating flow |
| Underfill for large packages 2026, 10.1109/ectc51846.2026.00365 | free surface; flow distance 22.5 to 43.8 mm, no viscosity values |
| Underfill fillet 2023, 10.1109/tcpmt.2023.3312037 | free surface, capillary balance |
| Mold flow and die shift 2023, 10.1109/eptc59621.2023.10457652 and 10.1109/icept59018.2023.10492317 | curing melt with a moving front, commercial mold code; keyword passages only |
| Reflow ovens | temperature profiles only, no air flow data |

Underfill is the one topic with many papers and no place in the scope. A single-phase flow through a bump array at given pressure would be inside; the moving front is not.

## 6. Not held, worth fetching

Named in the atlas candidate list (`outputs/candidates.csv`) or cited by a paper above. Not opened: the reason rests on title and list note only. DOIs are as listed there, not resolved.

Cassada, Amyx and Cova were read on 2027-01-02: outcome in `DevLog/research/paper-pool/F1/README.md`.

| # | Paper | Link | Access per list | Why |
|---|---|---|---|---|
| 1 | Cassada 2023, SiC microchannel heat sinks, 1 kW/cm2 | https://doi.org/10.1109/tcpmt.2023.3281772 | open, https://www.osti.gov/servlets/purl/2008197 | small heater (0.25 cm2), stated resistance 0.024 cm2 C/W. Already on the source-scouting list as reserve |
| 2 | Amyx 2024, CuW microchannels with FC3283 | https://doi.org/10.1109/itherm55375.2024.10709546 | open, https://www.osti.gov/servlets/purl/2370171 | channels 365 x 100 um, 0.61 to 0.99 K/W, up to 600 W/cm2. Check that the flow is single phase |
| 3 | Chivukula 2026, reliability of in-silicon cooling | https://doi.org/10.1109/irps61424.2026.11499169 | subscription | companion of PK-1, cited there for details |
| 4 | Cova 2023, finned liquid cold plates | https://doi.org/10.1109/tcpmt.2023.3288888 | open | measured temperature maps and pressure drop against a finite element model. Regime to be checked |
| 5 | Lee 2024, analytical manifold microchannel model | https://doi.org/10.1109/itherm55375.2024.10709371 | subscription | one-dimensional model checked against 3D flow; a cheap cross-check for step 3 |
| 6 | Bognar 2023, channels in an interposer | https://doi.org/10.1109/tcpmt.2023.3298378 | open | analytical and computed values for the same channels |
| 7 | Smay 2022, laminar forced convection in a tubed cold plate | https://doi.org/10.1109/itherm54085.2022.9899568 | subscription | laminar by title, simple geometry |
| 8 | Du 2024, dual-layer manifold cold plate | https://doi.org/10.1109/ectc51529.2024.00266 | subscription | fabricated, above 500 W/cm2, below 0.25 K cm2/W |
| 9 | Oligee 2025, offset strip fin minichannel plate | https://doi.org/10.1109/itherm55376.2025.11235579 | subscription | measured pressure and heat data. Regime to be checked |
| 10 | Lin 2026, memory-on-logic with embedded cooling | https://doi.org/10.1109/ectc51846.2026.00216 | subscription | package-level coupled flow and heat simulation, pin fins; computed only |
| 11 | Chen 2021, lid-integral microchannel module | https://doi.org/10.1016/j.applthermaleng.2021.117457 | N/A | the slit design that feng2024 reuses; may supply its missing slit dimensions |
| 12 | Tuckerman 1981, silicon heat sink | https://doi.org/10.1109/EDL.1981.25367 | N/A | the original: 50 um channels, 790 W/cm2 at 71 C rise (as quoted by feng2024). Classic target for a channel cell |

Order: rows 1, 2 and 4 cost nothing. Then 3, 11 and 12 through the library.

## 7. Limits of this search

- The word search finds papers that use the terms. A flow case described otherwise is missed.
- Re values depend on assumed channel counts (PK-1, PK-6) and on a figure-read zone width (PK-2, PK-3). The assumptions are stated with each.
- Figure-read values were read once, by eye, from page images. Read them a second time before they become targets.
- Section 5 entries were checked at the flow-related passages, not read in full, except Lau 2023 and the plating paper.
