# K1 audit: package thermal and cooling

Date: 2026-12-26 11:42 PST. Fresh-context audit of the six K1 records and of the rejected papers in SCREENING.md. Each record was checked against the paper text and rendered page images. No simulations were run and no existing file was changed. Hand estimates are labelled "audit estimate".

## Verdicts

| Record | Grade in record | Verdict |
|---|---|---|
| colgan2023-wafer-scale-microchannel | B, now | Correct with changes; B stays for the conduction version with given h |
| feng2024-staggered-fin-embedded-cooling | B, gap | Correct with changes; B for temperature only, pressure drop is C |
| gupta2025-glass-interposer-tgv-pitch | C, now | Correct with changes; C stays |
| wu2025-cowos-r-indium-tim | C, now | Correct with changes; C stays |
| hsu2020-info-os-theta-jc | C, now | Reject as a validation case; keep as a documented miss |
| zhao2026-backside-power-self-heating | C, now | Downgrade to a lead until the stack data (paper refs 6 and 15) are obtained |

All six DOIs and citations match the papers. All six YAML files parse. Unless listed below, target values, units, conditions and locators are right and are measured where the record says so.

Engine check: `packages/physics/src/heat/index.ts` has one scalar conductivity per cell, evaluated at a set material temperature; boundary conditions are temperature, heat flux, convection, surface radiation, insulation and heat source; steady or transient. There is no contact resistance, no orthotropic k, no k(T) iteration and no flow. DevLog-068 plans scalar advection with a prescribed velocity, not a flow solver. The records' readiness claims are right, except that Wu and Gupta should also list orthotropic k as missing.

## colgan2023

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | boundary_conditions, hot-spot heaters | 0.43 / 0.44 / 0.47 W/mm2 is the total local flux: the background heater also runs under the hot spots (p.5). Site power confirms it: 717 x 0.22 + 192 x 0.21 = 198 W against 199 W stated; using 0.43 as an extra flux gives 240 W | "total flux in the hot-spot area, background included; hot-spot heater increment about 0.21 / 0.19 / 0.19 W/mm2 at 32 / 34 / 38 L/min" |
| major | geometry | Unpowered regions are not listed: 4.2 x 4.2 mm near the chip centre, next to sensor C, and 1 x 1 mm at the corners (p.4, Fig 7b) | Add both. They control the C and corner readings |
| major | missing[0] | The slits are at the left and right chip edges, so NW and W sit at the slits and C is near mid-chip. The authors' largest residuals are outlet NW -1.5 and W -1.3 (Fig 9) and hot spot -1.6 to -1.8, C -0.5 to -1.3 (Fig 10) | "mainly the NW and W sensors at the slits; authors' flow model is up to 1.5 C low there and up to 1.8 C low at the hot spot" |
| major | targets, suggested_tolerance | 1.5 C per sensor would fail the authors' own flow model at the hot spot in Fig 10. The Fig 10 simulated values are not recorded | 2.0 C per sensor, 1.0 C on the site average (authors' averages are 0.4 to 0.6 C low). Add paper_sim at 34/38 L/min: outlet NW 11.6/12.2, W 12.2/12.7, C 9.1/9.7, HS 13.2/13.7; inlet NW 6.8/7.3, W 6.9/7.4, C 10.9/11.4, HS 13.0/13.5 |
| minor | geometry, site size | 25.1 x 30.6 mm is the site pitch and includes the 0.6 mm gap between chips | "site pitch, gap included"; do not add the gap |
| minor | geometry, 2.5 um gap | This is the fin-to-fin gap between neighbouring chip sites, not a channel gap | Rename |
| minor | conditions | Coolant rise is stated only at 32 L/min; the 34 and 38 L/min data come from a different cooler | State both; an energy balance gives about 6.6 and 6.5 C (derived) |
| minor | missing | Fin tips are pointed and rows staggered by half a pitch, tip shape undimensioned (Fig 1b). The authors quote Re below 100, while their stated velocity gives about 250 (audit estimate) | Add for the flow version |

## feng2024

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | geometry, sanity_check, missing | The finned area is 22.8 x 24 mm but the heater is 18 x 20 mm, so about two thirds of the flow area lies under the heater. A one-period model with all coolant under the heater understates the caloric rise: half of it goes from 2.6 to about 3.9 mm2 K/W at 1 L/min, and from 5.2 to about 7.9 at 0.5 L/min (audit estimate before lateral spreading), 12 to 17 % of the target | Add missing: "coolant bypass outside the heater footprint; up to +12 % at 1 L/min and +17 % at 0.5 L/min". Use the full footprint, or state the flow per period |
| major | missing, slit widths; sanity_check | The record says slit widths are not bounded. The paper gives a unit inlet velocity of 0.29 m/s at 1 L/min, that is about 57 mm2 of inlet area and a slit width near 0.6 to 0.8 mm. Dynamic pressure there is only about 0.04 kPa | "slit width 0.6 to 0.8 mm (derived)". Replace "slits and manifold carry most" with "the source of most of the pressure drop is not identified; likely manifold, ports and fixture" |
| major | grade of the pressure target | The fins explain about 2.3 of 13.5 kPa. The rest is in parts that are not described | Mark the pressure targets C; not usable as a pass or fail test |
| minor | boundary_conditions | The 29.1 C inlet is stated only for 1 L/min | State it |
| minor | targets | The thermogram has strong banding (scale 27.5 to 90 C), so only the mean is comparable. Fig 9 holds about 5 to 6 measured points per flow rate that are not recorded. The 15 % tolerance is just above the authors' own +14 % miss | Add the Fig 9 points; keep 15 % and say why |

## gupta2025

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | geometry, materials, missing | Three polyimide layers with microvias sit between chip pads, through-glass vias and balls (Fig 2a). Thickness and microvia count are not in the main text | Add missing: "polyimide thickness and microvia matrix; paper supplement, Table I" |
| major | missing[3], underfill | The record calls it second order. The chip is attached only by 50 balls along two edges; a 50 um gap over 25 mm2 at 0.2 W/m/K (assumed) is about 10 K/W, or 5 C at 0.5 W, larger than the whole pitch trend (5.8 K/W) | "first order: about 10 K/W with underfill, much higher with air" |
| minor | locators | 200, 300 and 400 um values are in Fig 5; the sweep is Fig 7b; the model is Figs 7a and 9 | Correct |
| minor | targets, heat sink case | About 22.5 to 25 C in Fig 9; the text says about 15 C lower, the figure shows about 19 | Widen the range and note the conflict |

## wu2025

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| major | missing, engine | Interposer and substrate use orthotropic k derived from copper density, with values undisclosed. The second interface material and the socket and board path are not listed | Add all three; add orthotropic k to engine.missing |
| minor | missing, contact resistance | It can be recovered from the normalised data: 0.296 x 0.0108 C/W x 1331 mm2 = about 4.3 mm2 K/W. This is the authors' fitted value, so it cannot validate the absolute resistance | Add as derived; the target stays the sensor pattern |
| minor | missing, die placement | Fig 2 bounds it: top view with known areas and all 20 sensor sites | "bounded by Fig 2" |
| minor | targets, sensor names; method | Centre, edge and corner mean package-centre junction, mid-edge and outer corners. The lid-top thermocouple is not described here; the paper cites its ref 5 | Correct |
| minor | sanity_check | A 0.775 mm die is about 6.5 mm2 K/W, not 7.0 | Correct |

## hsu2020

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| blocker | targets, power-split ratio | The record treats the ratio (about 2.05) as nearly independent of the cooling side, at 5 % tolerance. The paper's own Table 8 with a vapour-chamber heat sink gives (88.5 - 72.0)/200 = 0.0825 against (84.5 - 76.2)/250 = 0.0332, a ratio near 2.5. It moves about 20 % with the undisclosed cooling boundary | Remove as a predictive target, or tolerance 25 % |
| major | grade | More than one controlling input is missing: contact resistance, lid thickness and material, cold-plate film, die thickness. The stated inputs miss by 27 to 46 %, as the sibling atlas already recorded | "reject; documented miss only" |
| major | suggested_tolerance | The authors' own model misses films C and D by about 19 % (0.025 against 0.021), above the proposed 15 % | At least 20 % if kept |
| minor | materials | Film C is 30 W/m/K in Table 2 but 25 in Tables 4 and 5, where D is 30. The text gives bond lines of 30 to 120 um, while 140 um is tested | Record both conflicts |
| minor | missing | The paper names interface resistance between film and lid as a contributor. Table 8 is not recorded as paper_sim | Add |

## zhao2026

| Severity | Field | Paper | Proposed text |
|---|---|---|---|
| blocker | summary, targets.definition | The reported rate is self-heating from the heater's own resistance (p.5). The neighbouring sensor's coupling was unstable and was dropped | "temperature rise of the heater itself per unit heater power, from its own resistance" |
| major | geometry, dielectric via height | The two values are swapped (p.4, Fig 2b, 2c) | "about 240 without rail and silicon, about 200 with buried rail" |
| major | geometry, heater width; sanity_check | The width is not N/A. The Fig 4a layout is to scale and reads about 0.19 um (+/- 0.02). The estimate with 0.1 um is about a factor of 2 too narrow. With 0.19 um it gives about 62 / 75 / 92 K/mW for 0.3 / 0.5 / 1 um of oxide, all below the measured 101 | "figure_read, 190 nm"; replace the estimate |
| major | grade | Three controlling inputs are missing: stack down to the carrier, thin-film k, heater height. Their joint effect is larger than the error bars (96 to 110 and 50 to 70) | "lead, not a case" |
| minor | missing | Dummy buried-rail lines are present and add spreading | Add |

## Part 2: rejected papers read again

SCREENING.md does not say which shortlisted papers were read only in excerpts, so all 26 rejected papers were covered. **None is accepted; no new record was written.**

| Paper (DOI) | Decision | Reason |
|---|---|---|
| Lien 2024 (10.1109/ectc51529.2024.00164) | reject | Closest candidate. Pillar pitch can be read roughly from the tilted micrograph in Fig 1b, but coolant gap, slots, test-die thickness and sensor sites are not given. The hot-spot data also conflict with conduction: 21 W/mm2 over 1 mm2 at 0.5 kW background needs at least about 62 C of spreading rise at the heater centre, even with a cold plane 625 um away (k 130, audit estimate), while about 40 C is available. The reading is therefore not the heater peak, or the power density is defined differently |
| Lien 2025 (10.1109/ectc51687.2025.00131) | reject | Coolant gap unknown and changed by 160 to 190 um of warpage |
| Jiang 2026, liquid cooling (10.1109/ectc51846.2026.00092) | reject | Measured lidded against lidless curves, but pillar size, interface layer and cold plate undisclosed |
| Dogruoz 2026 (10.1109/ectc51846.2026.00156) | reject | Channel size known; power map and die thickness are not |
| Zhang X. 2026 (10.1109/ectc51846.2026.00096) | reject | Pin fins dimensioned, but Fig 16 gives only power at boiling onset for 5 flow rates; no chip or inlet temperature |
| Lee S.D. 2025 (10.1109/eptc67330.2025.11392132) | reject | Two-phase; channel layout and cold-side contact undimensioned |
| Zhao X. 2023 (10.1109/itherm55368.2023.10177502) | reject | Average h was taken from the simulation; channel counts missing; the units of h differ between Table I and the text |
| Suzuki 2026 (10.1109/ectc51846.2026.00119) | reject | Reported 41 C against about 8 C by a one-dimensional estimate |
| Ku 2025 (10.1109/ectc51687.2025.00055) | reject | Real specimen statistics; layer thickness and copper pattern missing |
| Ren 2023 (10.1109/iedm45741.2023.10413759) | reject | Only measured heating transient in the set (Fig 14b: 6 power levels, 800 s, 12 C water). Contact, base and film are unknown. The time constant of about 200 s and 0.21 K/W imply near 1 kJ/K, over 100 times a 4-inch wafer, so the fixture sets the curve. Resistance also rises from 0.17 to 0.21 K/W with power |
| Zhang Z. 2025 (10.1109/iedm50572.2025.11353487) | reject | Heater power, contact and nanotube k missing |
| Leech 2026 (10.1109/ectc51846.2026.00034) | reject | Pyrometer 450 C against thermocouple 175 to 190 C; absorbed power unknown |
| Lee S.Y. 2023 (10.1109/ectc51909.2023.00151) | reject | Only a relative 14 C; power and bump count missing |
| Kim K. 2023 (10.1109/ectc51909.2023.00179) | reject | Relative values only, not stated as measured |
| Lin P.-Y. 2025 (10.1109/ectc51687.2025.00187) | reject | Thermal results simulated; the test vehicle measurement is left to future work |
| Ahmed 2026 (10.1109/ectc51846.2026.00176) | reject | One approximate peak (100 C at 170 W per quadrant); lid, interface and cold plate undisclosed |
| Rip 2024 (10.1109/ectc51529.2024.00311) | reject | Probe temperatures during bonding, 100 to 140 C; bond head and stage undescribed |
| Choi 2024 (10.1109/ectc51529.2024.00153) | reject | Area-averaged pyrometer trace, 700 W for 5 s to 260 C; absorbed power and spot size missing |
| Jiang 2026, reliability (10.1109/ectc51846.2026.00274) | reject | Only end temperatures at two dwell times; module heat capacity and air film missing |
| Victor 2026 (10.1109/ectc51846.2026.00065) | reject | Temperatures simulated; the measured film conductivities are preliminary |
| Li 2026 (10.1109/ectc51846.2026.00117) | reject | The conclusion says experimental, but Fig 11 shows simulated maps; no layout dimensions |
| Misawa 2024 (10.1109/estc60143.2024.10712002) | reject | Thermal resistance computed; the measured data are electrical |
| Victor 2023 (10.1109/ectc51909.2023.00302) | reject | Simulated only; thermal test is future work |
| Yang 2026 (10.1109/ectc51846.2026.00243) | reject | Film growth only, no thermal measurement |
| Yang 2026 (10.1109/ectc51846.2026.00115) | reject | Via filling only; conductivity is a model value |
| Lau 2023 (10.1109/eptc59621.2023.10457612) | reject | Fabrication; only the sensor resistance against temperature is measured |

SCREENING.md corrections:

- minor: name the papers that were read only in excerpts.
- minor: Zhang X. 2026: the reason should be that no temperatures are reported.
- minor: Li 2026: note the conflict between the "experimental" wording and the figure.

Topics still without a usable paper: transient thermal impedance, jet impingement, interface-material test with a disclosed stack, absolute hybrid-bond against microbump resistance, absolute HBM temperatures, lidded against lidless with geometry.

## Not checked

- Supplements and cited references (Gupta supplement, Zhao refs 6 and 15): not held in the folders used.
- Part 2 figure pages: images were viewed only for Lien 2024 (pp.2 to 4), Ren (p.4), Li (p.4) and Zhang X. (p.6). The other 22 were judged from extracted text and captions; Zhao X. pp.8 and 9 only in part.
- Papers outside the 32-paper shortlist.
- No model was run; the estimates above are one-dimensional or half-space formulas.
