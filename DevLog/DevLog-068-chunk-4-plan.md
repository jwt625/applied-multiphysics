# DevLog-068: chunk 4 plan (semiconductors, eddy currents, open resonances, 3D solids)

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | planned; no lane launched, no code changed |
| Lane | coordinator (lane briefs, integration, audits, git) |
| Owns | this file; shared files as in DevLog-037 s.4.1 |
| Request | Wentao, 2026-12-26: write the chunk 4 plan; an orchestrator agent continues from it in this repo |
| Inputs | DevLog-037 (chunks 1-3), open items of DevLogs 058-067, all eval case files, eval logs of 2026-11-18 20:53-21:12 PST |

Conventions: F = fact read from files or logs; D = decision taken here as a default; O = open item.

## 1. State

- F: main at adfc765 (2026-11-18), clean, equal to origin/main. No commit since.
- F: last eval: 55 cases pass (a 16, b 2, c 37), 2 fail (WO-41, RF-62: the strict finest-level rule, kept on purpose), 57 pending, WO-65 skipped for memory. 79 sims, 877 tests, every case under 2 GB (largest WO-74, 1.91 GB).
- F: nothing was rerun for this plan. Step 0 re-establishes the baseline.

The 57 pending cases, by what blocks them:

| Group | n | Cases | Chunk 4 |
|---|---|---|---|
| Reachable with bounded work | 9 | SC-01, SC-02, EM-05, EM-61, WO-05, SM-05, SM-22, TR-01, TR-61 | target |
| Reachable, second priority | 2 | AC-03, SM-03 | stretch |
| Incompressible flow, incl. Boussinesq and electro-osmosis | 12 | CP-01, CP-05, FL-01, -02, -03, -04, -41, -43, -44, -61, -63, -64 | no (D1) |
| Turbulence | 3 | FL-05, FL-07, FL-62 | no |
| Fluid-structure, large deformation | 3 | CP-07, CP-41, SM-41 | no |
| 3D driven EM | 4 | RF-04, RF-61, WO-03, WO-66 | no (chunk 5 candidate) |
| Dataset or time-dependent PDE cases | 7 | AC-61, AC-62, FL-06, TR-02, TR-03, TR-62, TR-63 | no |
| Contact, plate, plasticity, beam elements | 4 | SM-04, SM-06, SM-07, SM-61 | no |
| Paper inputs missing | 3 | CP-44, RF-41, SM-42 | no |
| Marked untestable | 4 | CP-04, CP-08, CP-42, FL-42 | cannot pass |
| No gated target | 5 | RF-01, WO-62, WO-63, WO-64, WO-89 | cannot pass as written |
| Memory | 1 | WO-02 (2.5-5.5 GB) | no |

SM-61 looks easy but is not: its reference is a Timoshenko beam at 1e-4, and the engine has 3D solids only.

## 2. Goal

1. Add carrier transport, so the library covers a silicon PN modulator from doping to VpiL and loss.
2. Add conductor physics (eddy currents, London films) needed for RF line loss later.
3. Add open (radiating) resonances with a complex eigenfrequency, giving Q directly.
4. Close the silent-failure and correctness items left by chunk 3.

Target: the 9 cases above pass, taking the count from 55 to 64, plus new cases for the new sims. This is a target, not a gate: a case that misses stays failed or pending with its reason. No tolerance or reference is changed to make a case pass.

## 3. Decisions taken as defaults

- D1: no Navier-Stokes in chunk 4. It is the largest pending block (12 cases), but the stated priority is photonics and packaging. It would be its own chunk.
- D2: port the drift-diffusion solver from eo-modulator-atlas (`engine/src/semi/`, last changed at 5ce99b3; its DevLog-039) instead of writing one. DevLog-001 Q1 makes this repo the canonical engine. The sibling repo stays read only.
- D3: matched tet quadrature stays an option, as in DevLog-060. The default is Wentao's call.
- D4: TiN and underfill k stay N/A by default (DevLog-037 s.7).
- D5: LN thermo-optic plus electro-optic phase shifter (WO-87) stays out until dn/dT and k have primary sources (DevLog-062 R1).

## 4. Step 0: coordinator, before any lane

- [ ] Check `git status`, other sessions, running processes, free disk (21 GiB on 2026-12-26 11:00 PST).
- [ ] `pnpm check`, `pnpm test`, eval class a. They must match s.1; otherwise find out why first.
- [ ] Pre-wire so lanes share no files: empty `catalog-semi.ts` and `catalog-c4.ts` imported by `catalog.ts`; a "Semiconductor" category; registration of the new physics type.
- [ ] Agree the `semiconductor` spec block (s.6) and write it into CONTRACTS-v0 before J1 and J8 start.

## 5. Lanes

Stage 1: J1-J8 run together. Stage 2: J9 and J10 start when their dependencies pass their gates. Never more than 10 subagents at once, audits included.

| Lane | DevLog | Scope | Owns (exclusive) | Gates |
|---|---|---|---|---|
| J1 drift-diffusion | 069 | Port Poisson + electron and hole continuity (Scharfetter-Gummel, coupled Newton, bias ramp, SRH, doping and field mobility, ohmic contacts, insulators) as physics type `semiconductor`. Outputs: psi, n, p, quasi-Fermi levels, contact I and Q, C(V). Primary source for Si eps_r (SC-01 lists 11.7 as unsourced). The models block already exists in `@amp/materials`; J1 does not add it. J1 enters the audited silicon sets in `materials/silicon.yaml`, including the plasma-dispersion rows for J9 | new `packages/physics/src/semi/**`; `materials/**`, `packages/materials/**`; SC-01 / SC-02 `spec:` entries in their builders | SC-01, SC-02 pass; the atlas gates G1-G8 rerun on this engine; current and charge conservation at the atlas limits (1e-6) |
| J2 eddy currents and London films | 070 | Complex A_z with sigma (2D, frequency domain); London term A / lambda^2 as the same mass-type operator in the axisymmetric or planar form EM-61 needs; loss per length, R', L' | `packages/physics/src/magnetostatics/**`; EM-05 / EM-61 `spec:` entries | EM-05 against the exact Bessel solution; EM-61 L_total and L_kin; round-wire R(f) against Bessel functions |
| J3 open resonances | 071 | Complex eigenfrequency of the 2D scalar problem with PML: f, Q, field; filter for PML modes. Fix other per-cell closures in hot loops in this module (DevLog-054 s.7). Pick the guided port mode when a port crosses a PML (DevLog-062 R3). Stretch: axisymmetric driven acoustics for AC-03 | `packages/physics/src/wave2d/**`; WO-05 (AC-03) `spec:` entries | WO-05 f within 1e-4 and Q within 1e-2 for m = 3, 4, 5; result unchanged when PML thickness and distance change; existing wave2d results bitwise |
| J4 3D solids | 072 | Edge entities on layer stacks (DevLog-065 O1), required by the constraints of both target cases; displacement BC as a space expression (DevLog-063 R2); sims for SM-05 and SM-22. Stretch: linear buckling for SM-03 | `packages/geom/**`, `packages/mesh/**`, `packages/physics/src/elastic/**`; the two `spec:` entries | SM-05 within 5e-3; SM-22 within 1e-2; all existing meshes identical (hash, tagHash) |
| J5 scalar transport | 073 | Advection, linear reaction and a space-expression source in the scalar conduction kernel; Danckwerts inlet | `packages/physics/src/heat/**`; TR-01 / TR-61 `spec:` entries | TR-01 at Pe 1, 10, 100; TR-61 L2 rate >= 1.9; existing heat results bitwise |
| J6 couplings and expressions | 074 | Sample a 3D temperature on a 2D mode cut, with optional average along the propagation axis (DevLog-063 R1); solution scalars inside integrands (DevLog-062 R4) | `packages/physics/src/couplings/**`, `packages/post/**` | linear T field sampled to round-off; one-study heater result equals the two-study result; existing post results bitwise |
| J7 no silent gaps | 075 | A note whenever the eigen completeness check is skipped (DevLog-066 O3); find the test file behind the 3.12 GB test process and bring it under 2 GB; per-level values for range rules (DevLog-063 R3); per-case peak RSS in the eval record; one e2e check with the sweep pool on | `packages/physics/src/{common,acoustics,em-axisym,optomech,em3d,coupled}/**`, `packages/eval/**`, `apps/web/scripts/e2e*` | a test per note path; eval values bitwise; peak RSS shown in the summary |
| J8 semiconductor UI | 076 | Doping and contact editors; log-scale carrier maps; band diagram along a cut; I-V and C-V plots from a bias sweep; complex-eigenmode table with Q | `apps/web/src/lib/{gfx,results,workbench}/**`; tests `apps/web/test/j8-*` | web check and tests; screenshots reviewed in the real browser; built on a fixture until J1 lands |
| J9 silicon PN phase shifter (stage 2; after J1, J6, J8) | 077 | Carrier density to complex index (Nedeljkovic 2011) to mode perturbation: dn_eff(V), loss, C(V), VpiL. Sims: 1D diode, lateral PN rib. Reads the rows through `getModel('silicon', 'plasma_dispersion')`; does not edit `materials/**` | `packages/physics/src/couplings/**` (handed over by J6); new sims; `catalog-semi.ts`; `validation/semi/**`; case ids SC-10..SC-19 | against the atlas DEVSIM references (`validation/reference/s8-K10..K12.json`), with provenance and definitions checked first; at least 2 mesh levels |
| J10 other new sims (stage 2; after J2, J3, J4, J6) | 078 | Heater over a waveguide in one study; open ring resonator with Q; skin effect in a rectangular RF conductor; one packaging sim using the displacement expression | new sims; `catalog-c4.ts`; `validation/c4/**`; `validation/c/cases_ext/c4.py`; case ids WO-100..109, RF-80..84, PK-12..19 | analytic or published reference per sim, or informative with the reason |

Case entries: each lane edits only the entries of its named cases. Where two lanes need the same builder file (`validation/a/build_cases.py`: J1, J4, J5; `validation/c/build_cases.py`: J1, J2, J3, J5), they send exact lines and the coordinator applies them.

If only part of this fits, the order of value is J1, J9, J7, J2, J3, J4, J6, J8, J10, J5. J9 needs J1 and J6 at minimum; J8 can follow it.

## 6. Interface to fix first: `semiconductor`

Proposal for the coordinator to check against the schema:

- Doping per domain: donor and acceptor density, constant or a space expression, quantity in 1/m^3.
- Contacts: BC type `ohmic` on named boundaries, with a bias that accepts a parameter, so the existing sweep drives I-V and C-V.
- Models chosen in physics settings: mobility, recombination lifetimes (no default lifetime), intrinsic density or its override (SC-01 and SC-02 state their own values). Settings name a kind and an alternative id.
- The engine takes no physical constant from code: model coefficients live in `materials/` with their sources (C1).
- Result scalars: `I_<contact>`, `Q_<contact>`, `C_<contact>`; fields: `psi, n, p, phi_n, phi_p, N_net`.

Known limits to state in the UI: Boltzmann statistics; no Auger, no bandgap narrowing, no incomplete ionisation.

## 7. Risks

- The ported solver uses the atlas mesh, sparse and electrostatics modules. Map them to `@amp/mesh` and `@amp/core`; do not copy a second set. Check element quality: the Scharfetter-Gummel weights need non-negative cotangent sums, and the atlas code clamps and counts negative ones. Report that count.
- Atlas DevLog-039 still has its fresh-context audit box open, although later sections cite audit files of 2026-10-16. Read those audits and their fixes before porting.
- Low-bias diode currents are small differences of large fluxes: SC-02 notes that only extended precision restores exact continuity. If 0.1 V misses, report it; do not loosen it.
- Complex eigenproblems with PML return many non-physical modes. The filter needs a test with a known mode count.
- J4 and J3 touch kernels used by many sims: bitwise checks on existing results come before new features are used.

## 8. Rules for every lane

DevLog-037 s.4.1 applies in full. The points that caused trouble before:

- Plan in the lane DevLog before code; run `date` before writing a timestamp.
- Edit only owned paths; everything else is a request with exact lines.
- No git, no new dependencies, no COMSOL values, no invented numbers.
- RSS under 2 GB per process, one heavy process per lane, `nice -n 10`. Run heavy eval cases one per process.
- Never sleep-wait on a long run: do other work or hand back.
- No lane codes, DevLog numbers or bare case ids in anything a user sees, including sim YAML text.
- Set tolerances before the level runs. If that was not possible, say so in the case.
- Ports 41761-41770 for J1-J10; check first, stop only your own servers.

## 9. Integration and done

1. Relay requests; `pnpm check`; `pnpm test`; `test_build_matches`.
2. Eval: classes a and b whole, class c one case per process with peak RSS.
3. e2e, then previews of new sims, each one looked at.
4. Two fresh-context audits (engine and validation; web and data), then fixes, then rerun what the fixes touch.
5. Commit and push per chunk as in chunks 1-3, then CI green.

Done means: s.2 target reached or each miss explained; no existing gated value changed without a written reason; no case over 2 GB; both audits closed; results and open items recorded here.

For scale (F): chunk 3 took 3 h 11 min from launch to final summary with 8 lanes. Chunk 4 has a second stage.

## 10. Questions for Wentao (not blocking)

1. Navier-Stokes as chunk 5, or 3D driven EM first? Recommendation: 3D driven EM, because it serves photonics and RF packaging directly.
2. Make matched tet quadrature the default? Measured in DevLog-060: largest change 7.6e-10, no pass or fail change, CP-06 8.3 to 6.0 s. Recommendation: yes, as a separate commit with a full eval.

## 11. TODO

- [ ] Step 0 (s.4)
- [ ] Stage 1: J1-J8 briefs, launch, hand-offs
- [ ] Stage 2: J9, J10
- [ ] Integration, two audits, fixes
- [ ] Commit, push, CI
- [ ] Summary and open list for chunk 5

## 12. Progress log

- 2026-12-26 11:02 PST: Plan written from files and logs only. No tests, evals or lanes were run.
- 2026-12-26 13:03 PST: Three lines on the existing material models block added to J1, J9 and s.6 by the materials session, approved by Wentao (reason in DevLog-080).
