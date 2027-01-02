# F1: laminar flow and cooling by flow

Read 2027-01-02 under `BRIEF.md`, for the flow solver planned in `DevLog/DevLog-111-laminar-flow-scope.md`. This file and the records hold measured values. Runners do not read them.

No record can be run today: the solver has no flow. "Package" is the work package in `DevLog/research/fluids/engine-scope.md`, section 5.1, that must be finished first.

| Record | What is compared | Grade | Package | A simple formula passes | Main missing input |
|---|---|---|---|---|---|
| armaly1983-backward-step | length of the eddy behind a step at Re 100, 150, 300; velocity profiles at Re 100 and 389 | B | 1, 2 | no formula | inlet profile between the parabola and the measured one |
| kuehn1976-annulus-convection | natural convection between two cylinders, air and water: mean and local heat transfer, temperatures | B | 8 | yes for most air means, no for the local values | air pressure; size of the corrections the authors made |
| leong1999-heated-cube | natural convection in a cube of air, flat and tilted: mean heat transfer | A | 6, 8, 10 | no | none that matters |
| humphrey1977-square-duct-bend | velocity profiles in a square bend at Re 790 | B | 6 | no | none; the paper's own plots disagree by 0.06 to 0.17 of the mean speed |
| hu1993-offset-fin | friction factor of staggered fins, water and oil | B, heat transfer C | 3 in 3D, 6 | not decided | burrs; whether the fin height includes the sheet (11 to 12 % in friction). Not a pass or fail test on its own |
| qu2002-microchannel-heat-sink | temperatures in a copper block with water channels | B | 6, 10 | no | plenum sizes, so the pressure drop is for information only |
| cassada2023-sic-microchannels | thermal resistance of silicon carbide channels | C | 6, 10 | for one of two channel layouts | power lost in pads and pins, estimated to move the result by up to 16 % |
| tuckerman1981-vlsi-heat-sink | thermal resistance of three silicon heat sinks | C | 6, 10 | yes, within 9 % | channel count and length |
| jung2019-manifold-cooler | pressure drop and mean temperature of a manifold cooler | C | 6, 10 | yes for the temperature | channel width: table and micrograph disagree |
| amyx2024-cuw-microchannels | heater temperature and pressure drop of copper-tungsten channels with a fluorocarbon coolant | C | 6, 10 | within 14 % for the temperature, not for its change with flow | layer between heater and metal (the coolant data come from the maker's sheet) |
| beck1964-gas-lens | gas heated in a tube that acts as a lens: heat taken up, lens strength | C | 4, 8, 10 | not for the lens strength | wall condition of the outlet tube |

Calculated benchmarks from the same reading are evaluation cases, kept apart from measurements:

| Case | Paper | What is compared |
|---|---|---|
| CP-45 | Ramsak 2015 | step with heat in a solid slab below it |
| CP-46 | Tric, Labrosse, Betrouni 2000; compared with Wakashima, Saitoh 2004 | natural convection in a cube, Ra 1e3 to 1e6 |
| CP-47 | Kuehn, Goldstein 1976, calculated part | natural convection between two cylinders |

Read, no record:

| Paper | Reason |
|---|---|
| Cova 2023, finned cold plates, https://doi.org/10.1109/tcpmt.2023.3288888 | channel length and count, connector bore and funnel not stated; flow in the connectors probably turbulent where the pressure drop was measured (ESTIMATED) |
| Marcuse, Miller 1964, tubular gas lens, https://doi.org/10.1002/j.1538-7305.1964.tb04107.x | theory; used in the record beck1964-gas-lens, the exact solution of the same problem is the better reference |

Every record was read a second time, from the page images, by a reader who did not write it; what changed stands in the record. Blind files were not made. Limits were set before any simulation.
