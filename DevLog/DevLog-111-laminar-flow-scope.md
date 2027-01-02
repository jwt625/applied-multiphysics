# DevLog-111: laminar flow and liquid cooling, scope

| Field | Value |
|---|---|
| Date | 2027-01-01 |
| Status | Scope, examples and lists done and audited. No solver work before release 1.0.0 |
| Branch | `fluids-scope` |
| Before this | DevLog-068 D1 (flow left out of chunk 4, "its own chunk"); DevLog-074 (heat carried by a given velocity) |
| Collected examples | `DevLog/research/fluids/` |

## 1. Request
Owner, 2027-01-01: "start after 1.0.0. What i want you to do now is to scope it in more details, start collecting examples from analytic solutions (unlikely?), textbook examples, examples from photonics atlas and advanced packaging atlas, and any good examples you need me to help run (i have comsol) or fetch."

## 2. Scope
| Step | Physics | Cases already in the repo |
|---|---|---|
| 1 | Incompressible laminar flow, 2D and axisymmetric, steady and in time | FL-01, 02, 03, 04, 41, 43, 61 |
| 2 | Flow with heat and buoyancy; electro-osmosis | CP-01, CP-05 |
| 3 | 3D steady flow with heat in the solid | FL-44; measured coolers feng2024, colgan2023 |

Outside: turbulence, rotating parts, compressible flow, moving meshes, free surfaces.
FL-63 and FL-64 (stored data up to Ra 1e10 and Re 5e5) and FL-42 (marked untestable) are no targets. CP-07 and CP-41 need a moving mesh.

Not a target: Gao et al., Phys. Fluids 38, 125168 (2026), doi 10.1063/5.0358707, drone propeller in reverse inflow. It needs a sliding mesh, a transition turbulence model and 5.56 million cells (Table I); the blade sections are not given; at the thrust minimum its transient RANS misses the measured torque by 47 % (Table IV).

## 3. Examples, in the order of use
Numbers, conditions and sources: the four files in `DevLog/research/fluids/`. FC and FB ids: `closed-forms-and-textbook.md`. Gates: `engine-scope.md` section 5.

| Step | Checks the solver | Shown to visitors first | Measured partner |
|---|---|---|---|
| 1, flow | FL-01, FC-01 annulus, FC-03 turning cylinders, FC-08 wedge, FC-09 sphere in sphere, FL-03 cylinder; in time FC-05, FC-06, FL-43 | Cylinder in a channel, lid-driven cavity, pipe expansion | Air through a hole in a thick plate (Brooke 2020, sample of 30 mm) |
| 2, with heat | FC-13 pipe entry, FC-16 tall slot, FC-17 onset of convection, FC-19 channel over a conducting wall, CP-01, CP-05 | Gas lens: flow, heat and optics in one small model; convection cells | Gas lens (Berreman 1965, seven points, error 11 to 50 %) |
| 3, 3D | FC-02 rectangular ducts, FC-20 exact 3D flow, FL-44 (drag should fit, lift in 32 bits only); FB-01 cavity only with the optional iterative solver | Half channel of the GH200 cooler, periodic fin cell | colgan2023: apparent heat transfer coefficient 96,000 to 104,000 W/(m2 K), derived by its authors, limit about 10 % proposed; then its trend with velocity |

Findings that shape the scope
- Whole coolers with every fin do not fit in a browser tab by any route. A strip or a periodic cell does; its heat transfer feeds the conduction model that exists.
- Industrial pin-fin coolers are not laminar at rated flow. They are outside.
- Photonics offers few flow examples. Transport of a dissolved species to a sensor and binding there are in scope since 2027-01-02 as work package 11 (owner: yes if there is validation data; there is for transport and, by calculation only, for binding; not yet for a photonic read-out: `research/fluids/sensor-transport.md`). Gas damping in gaps of 100 to 300 nm is not continuum flow.
- No flow name has to be settled before 1.0.0, provided the agreed format steps ship.

Defaults taken by the coordinator, open to the owner's veto
- D1 Swirl on a fixed axisymmetric mesh is optional in step 1.
- D2 Step 2 includes time dependence.
- D3 Step 3 uses a direct factor. The iterative 3D solver is an option with a decision of its own.

## 4. For the owner
Run in COMSOL (`measured-and-comsol.md` part 2; results stay local). Order: V3 water cavity, V6 pipe expansion, V5 bend, V2 channel, V1 staggered fins, V4 manifold slice. None is urgent: they are needed when the step they test is built.

Fetch (`measured-and-comsol.md` section 1.3, 15 papers), first five: Leong 1999, Humphrey 1977, Ramsak 2015, Qu and Mudawar 2002, Tuckerman and Pease 1981.

Not audited, to be read again before use: FB-02, 04, 05, 06; PK-5 to PK-8; PH-4 to PH-12; M4, M5 and most of section 1.2 of the measured cases.

## 5. Tasks
- [x] Closed forms and textbook flows, with a script that computes the reference values
- [x] Examples from the advanced packaging atlas
- [x] Examples from the photonics atlases and the local paper cache
- [x] Measured flows from the open literature; set-ups for the owner to run in COMSOL
- [x] Engine scope: discretisation, linear solver, names in the model format, work packages
- [x] One ranked list of examples per step, with gates
- [x] List for the owner: what to run, what to fetch, what to decide
- [x] Independent audit of numbers and sources

Papers into validation examples
- [x] All 15 papers read: 10 records (`research/paper-pool/F1/`), 3 evaluation cases (CP-45, CP-46, CP-47), Cova 2023 without a record
- [x] Second reading by someone else
- [x] Lists and set-ups corrected where the papers contradict them
- [x] Amyx 2024 (the paper, record at grade C) and Tric 2000 (now the reference of CP-46) read twice
- [x] Validation data for transport to a sensor searched and audited
- [ ] From the owner: Lynn 2019 with its supplement, then Compton 1993 and Amatore 2007 (`research/fluids/sensor-transport.md` section 6)
- [ ] Blind files, once the flow solver is being built

## 6. Progress
- 2027-01-01 23:03 PST Scope and task list written; the five collections started side by side.
- 2027-01-01 23:10 PST Packaging atlas read (`research/fluids/examples-packaging-atlas.md`, not audited yet): no new measured case with all inputs; feng2024 and colgan2023 stay the best for step 3. Industrial pin-fin coolers are not laminar at rated flow, so they are outside the scope.
- 2027-01-01 23:12 PST Closed forms and textbook flows collected (`research/fluids/closed-forms-and-textbook.md`, `validation/fluids/`, not audited yet): 21 problems with computed values, 6 usable published benchmarks. Formulas written from memory and confirmed by a second route, largest disagreement 7.2e-8 (builder's figure); six share the reduced equation between both routes. No open benchmark table for conjugate heat found. Open: swirl on a fixed axisymmetric mesh, step 2 also in time.
- 2027-01-01 23:14 PST Photonics atlases and paper cache searched (`research/fluids/examples-photonics-atlas.md`, not audited yet): few flow examples. Best: gas lens (Berreman 1965), air through a hole in a thick plate (Brooke 2020), jet cooler at 100 mL/min (Wei thesis). Gas damping in gaps of 100 to 300 nm is not continuum flow and stays outside.
- 2027-01-01 23:16 PST Engine scope written (`research/fluids/engine-scope.md`, not audited yet): Taylor-Hood P2/P1; 2D with the present direct solver; 3D needs an iterative solver (direct limit estimated at 97,000 unknowns in 4 GB). No flow name has to be settled before 1.0.0. Unknowns of a real cooler slice still to be counted.
- 2027-01-01 23:22 PST Measured flows and COMSOL set-ups written (`research/fluids/measured-and-comsol.md`, not audited yet): 23 measured cases, none complete; 6 set-ups, none run.
- 2027-01-01 23:23 PST Cooler slices counted (engine-scope.md section 3.5, not audited yet): strips and periodic cells fit in 4 GB, whole coolers with every fin do not (estimated 91 million unknowns for a quarter of feng2024). Step 3 would give the heat transfer of a strip, which feeds the present conduction model. Two audits of the examples and set-ups running, a third on the engine scope started.
- 2027-01-01 23:28 PST Audit of closed forms and atlas examples (`audits/2027-01-01-fluids-examples.md`): closed forms reproduced independently, one value off in the last digit (rotating disk inflow); six corrections and 13 missing definitions, being applied by the authors.
- 2027-01-01 23:29 PST Closed forms corrected after the audit; check run again, all pass. Four of the published benchmarks (FB-02, 04, 05, 06) are not audited: re-read before they become cases.
- 2027-01-01 23:29 PST Photonics examples corrected after the audit. Gas lens: closed form 1.0 to 1.4 times the measured values, the CO2 point at 12 K left out. Entries PH-4 to PH-12 not audited.
- 2027-01-01 23:30 PST Packaging examples corrected after the audit. GH200 channels: geometry for a comparison of two solvers only, the measured points at low flow contradict the heat balance. Entries PK-5 to PK-8 not audited.
- 2027-01-01 23:32 PST Audit of measured cases and COMSOL set-ups (`audits/2027-01-01-fluids-measured-and-comsol.md`): water cavity and pipe expansion usable, bend needs one mesh count, the three set-ups with heat in silicon not ready (heat drains through the inlet edge; uniform inlet speed clashes with the walls). Being repaired.
- 2027-01-01 23:39 PST Audit of the engine scope (`audits/2027-01-01-fluids-engine-scope.md`). Coordinator's decisions: 3D flow and heat with a direct factor becomes a package of its own; the iterative 3D solver moves to the end as an option, because the strips that fit do not need it and whole coolers fit neither way; periodic flow conditions added; gates that a wrong solver could pass are replaced.
- 2027-01-01 23:43 PST COMSOL set-ups repaired: inlet speeds are formulas that vanish on the walls, silicon starts behind the inlet, heat balance of the 2D stand-in closes to 7e-6 (author's figure). The auditor rechecks the changed parts.
- 2027-01-01 23:44 PST Recheck by the auditor: all six set-ups can be built; five wording corrections applied by the coordinator. Nothing has been run in COMSOL.
- 2027-01-01 23:46 PST Engine scope corrected after the audit: nine packages for steps 1 to 3, the iterative 3D solver and five other items as options. Open: no staggered strip and no FL-44 solved in 3D; remedy for the heat balance not chosen.
- 2027-01-02 00:36 PST Owner fetched the first six papers; COMSOL runs wait ("I'll come back to comsol later. Focus on papers"). One reader per paper started: Leong, Humphrey, Qu and Jung become pool records (folder F1), Ramsak and Wakashima evaluation cases (CP-45, CP-46). A second reader checks each.
- 2027-01-02 00:41 PST All 15 papers in the cache (12 from the owner, 3 open ones fetched). Read: Leong (A), Humphrey (B), Ramsak (CP-45), Wakashima (CP-46). Found: FB-02 held second-hand numbers that the original does not confirm; FB-07 is settled by CP-45; no work package covers air properties that follow the local temperature in the flow (needed for Leong).
- 2027-01-02 00:52 PST All records and cases read twice. Grades: 1 A, 5 B, 4 C. Largest corrections by the second readers: Humphrey graded only at 60 and 90 degrees, because the paper's own plots disagree; Qu inlet 16.8 C in place of 15 C at Re 226; Cassada B to C, lost power not stated; reference values for the gas lens recomputed. Package 10 (properties that follow the computed temperature) added to the engine scope. No simulation was run.
- 2027-01-02 01:18 PST Tric 2000 and Amyx 2024 obtained from the owner, read and read a second time. CP-46 rests on Tric (stated error 0.03 to 0.05 %); Wakashima's Nusselt numbers lie 0.4 to 0.8 % above it. Limits of CP-46 are provisional until the 2D mesh study of package 8. Amyx: grade C, report only, layer under the heater not described. Sensor transport: package 11 added. The auditor ran the present heat solver on an absorbing strip: within 0.13 %. Quick tests 2,315 run, 0 failed, 306 slow ones left out.
