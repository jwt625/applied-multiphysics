# DevLog-083: start of chunk 4 (engine fixes, moisture, semiconductors, magnetics, open resonances, solids, heat)

Written: 2026-12-26 16:23 PST. Planning only: no engine, model, material, case or app file was edited, because blind paper runs hash them.
Replaces sections 1, 2, 4, 5, 9 and 10 of `DevLog-068-chunk-4-plan.md`. Its sections 6 (semiconductor interface), 7 (risks) and 8 (lane rules) still hold.
F = fact checked in a file, E = estimate, D = proposed default.

## 0. Start conditions

1. All running blind simulations are finished and compared (F: at 2026-12-26 16:17 PST eight papers were still open).
2. Snapshot of every frozen input taken (s.4.1) **before** the first edit of `packages/`, `sims/` or `materials/`.
3. Step 0 (s.3) merged and the regression set repeated, before lanes start.

## 1. DevLog-068 against the code (state 415ce3b)

| Topic | DevLog-068 says | Code or files today (F) | Consequence |
|---|---|---|---|
| Scale | 79 models, 55 passing cases, 8 + 2 lanes | 50 cases from papers added; reproduction command; 53-row gap list; at most 7 lanes at once | regroup lanes; add a regression set |
| Moisture | absent | no diffusion physics; `elastic` accepts one thermal strain only and stops on a second (`packages/physics/src/elastic/index.ts`) | list of stress-free strains needed first (s.3 C) |
| Silicon carrier models | J1 enters coefficients | laws and the `models` block exist (`packages/materials/src/{laws,models}.ts`); audited silicon draft exists, not active | J1 consumes them; only the additive carrier sets go into `materials/silicon.yaml` |
| Drift-diffusion port | one lane, size not given | source is 1,999 lines plus 386 for the pipeline step; it also imports the sibling's geometry, sparse, FEM, electrostatics, vector-mode and material modules | about 2,400 lines of code to port and re-attach (E); the largest lane |
| SC-01, SC-02, TR-01 | 1D cases | heat accepts 2D, axisymmetric and 3D only | run as thin 2D strips; no 1D mesh |
| SC-02 constants | not mentioned | the case states its own q, k_B, eps0, n_i, mobility and lifetime | constants must be overridable per model |
| Eddy currents | "complex A_z with sigma" | `magnetostatics` is axisymmetric, real, one step; no planar form, no frequency study | new planar form, complex solve and circuit condition; larger than it reads |
| Open resonances | new solve | absorbing layer, periodic bands and complex LU exist in `wave2d`; no complex eigensolver on them | shift-invert Arnoldi on the existing complex LU |
| TR-61 | needs advection, reaction, source expression | heat sources and fluxes already accept x, y, z, t expressions | only reaction, advection and the inlet condition are missing |
| Missed-mode note | to do | done (`common/eigen.ts`, `eigenCheckNote`) | drop from scope; peak memory in the eval record stays |
| Optical permittivity | not mentioned | `permittivity: optical` exists, opt-in, refuses absorbing materials | only the default is open (s.7) |
| Suite time | not given | physics alone: 215 tests, 180 s in the log of 2026-11-18, run one file at a time | the one-minute target is not met today (s.6) |

Contract changes (`contracts/CONTRACTS-v0.md`). The coordinator writes all of them in step 0, so lanes start on fixed interfaces:

| Contract | Change |
|---|---|
| C3 model spec | physics types `semiconductor`, `moisture`; frequency study and planar form for `magnetostatics`; separate vertical cell size for box grids; displacement as an expression; conductivity per direction or as a function of T; study setting for a complex eigenvalue; units ksi, psi, inch, degF |
| C4 physics interface | `elastic` takes a list of stress-free strains (thermal, swelling); a function without a time flag counts as time dependent |
| C5 solution | imaginary parts of mode fields; complex frequency and Q; which angular order a vibration list covers |
| C8 eval case | peak memory in the record; snapshot and regression command (s.4) |
| C11 couplings | `moisture-swelling` (moisture to elastic); `carriers-to-index` (semiconductor to em-modes); 3D temperature sampled on a mode cross-section |
| Material format | moisture diffusivity, saturated concentration, swelling coefficient, each with condition and source |

All additions are optional fields. Existing models must give the same mesh hash and the same numbers.

## 2. Moisture

### 2.1 Equations

- Unknown w = C / S, where S is the solubility or saturated concentration of each material: S dw/dt = div(D S grad w). w is continuous across interfaces; C jumps by the ratio of S.
- Same algebra as heat: rho cp -> S, k -> D S. The lane calls the heat kernel; it does not copy it.
- Swelling strain = beta C (volume mean or local), added to the thermal strain with its own reference state.
- Boundaries: fixed w (relative humidity over the reference humidity), sealed (default), surface transfer. Metals and silicon: sealed domain, excluded from the solve, not given a small number.
- Outputs: C, w, mass uptake against time, strain, stress, warpage.
- D(T) with one uniform temperature per run. If S changes with temperature or humidity during a run, w is no longer enough (a dS/dt term appears): refuse that input in this chunk.
- Two-stage uptake: two independent Fickian fields added. Take it only if it stays within about 80 lines (E), otherwise leave out. Trapping models (Langmuir) are out.

### 2.2 Tests

| Kind | Test | What it proves |
|---|---|---|
| Exact | plate uptake series, 2D and 3D; square bar as product of two series | diffusion, time stepping, side faces |
| Exact | two layers with different S: steady flux and concentration jump in closed form; transient against an independent series | the interface condition. A solver using continuous C fails |
| Exact | free plate during uptake: stress E beta (mean C - C) / (1 - nu), zero force and moment; bilayer curvature (Timoshenko) with swelling mismatch | swelling into stress |
| Equivalence | the same model posed as heat with thermal expansion gives the same numbers | the mapping only; not independent |
| Published benchmark | **N/A so far**. No independent numerical moisture benchmark was identified in the cached papers. fan2009 prints the plate series, which is the exact case again. The published laminate model in peron2020 serves as comparison, not as a benchmark | |
| Measured | below | |

### 2.3 Measured papers: which test is not circular

| Paper (local cache) | Content (F) | Circular? | Use |
|---|---|---|---|
| **peron2020** (found in the cache, not on the first list) | flax / polypropylene laminate, one 0 degree and five 90 degree plies, 70 x 10 x 0.46 mm. Modulus and free swelling measured on single-direction laminates; curvature of the asymmetric laminate measured separately, against time and humidity. 50 % humidity to immersion: 0.0795 1/mm measured, 0.0835 by the authors' model | **No**: the curvature is not an input | main coupled test. Final curvature tests swelling mismatch; curvature against time tests the moisture gradient. Limits: swelling and time curve read from figures; modulus falls strongly with moisture, so stiffness and swelling are set per humidity. A 2D section with one modulus and one swelling value per ply is an approximation until lane 4 adds direction-dependent stiffness |
| **placette2012** (also found) | compound E as a 3 mm disc and as a 1.4 mm thick, 2.4 mm wide square at 85 C / 85 % | **No** for early uptake of the small square from the disc's D and saturation | 3D diffusion through side faces. Limits: the authors fitted both shapes with shared first-stage values, so take D from the disc curve alone; later stage depends on shape |
| he2021 | moulding compound sheet 0.395 mm; weight at 30, 60, 80 C; length change measured separately | **No** for length against time from the weight test; swelling coefficient from 30 C predicts 60 and 80 C about 14 and 13 % low (own arithmetic from printed values) | input check. A free strip is a one-line formula, so it hardly tests the solver. Fickian at 30 C, deviates at 60 C and strongly at 80 C |
| shirangi2008 | discs for D and saturation; package drying measured | disc curves: **yes**, they are the fit. Package drying from disc values: no | blocked: package and lead-frame dimensions are not in the text. The authors also report that packages take up more than the bulk material |
| ardebili2003 | swelling coefficients of four compounds at 85 C | **yes** for its own curves | material values only |

Decision D: the lane passes on the exact cases. peron2020 and placette2012 are run blind afterwards by an agent that did not build the lane, with limits frozen first.

## 3. Step 0: before any new physics

Work packages A to D run in this order. B can use up to three agents on separate files.

### A. Protect the frozen results
1. Input snapshot and regression command (s.4). Baseline on the unchanged engine.

### B. Silent wrong answers first

| # | Fault (row of `research/paper-pool/ENGINE-FEEDBACK.md`) | Where | Fix | Test |
|---|---|---|---|---|
| 1 | time function without flag is treated as constant (34) | `physics/src/common/field.ts` | unflagged function = time dependent | ramped source against the exact mean temperature |
| 2 | refinement does not refine layers with fixed slices or `dz` (35) | `mesh/src/stack.ts`, `physics/src/prepare.ts` | scale slices with the level | order on a layered bar; level 1 meshes identical |
| 3 | lossy mode fields hold only real parts (36) | `physics/src/modes/index.ts` | store imaginary parts | power from fields equals `powerW` |
| 4 | probe points in setups stay put when a thickness varies (37) | `eval/src/repro/setup.ts` | accept expressions | point follows the surface |
| 5 | paper hooks get parameters in written units (38) | `eval/src/repro/model.ts` | hand over SI. Old hooks keep the old behaviour through a version field, otherwise their results change | 1 mm arrives as 1e-3 |
| 6 | mode ranking wrong for split degenerate pairs | `post/src/modes.ts` | apply the tested patch (`<scratch>/engine-feedback/rankmodes-patch/rankmodes.patch`; dry run applies cleanly) and expose `near` in setups | tests in the patch |
| 7 | thermal expansion uses only the last time step of a transient (related: 11, heat to optics) | `physics/src/couplings/core.ts` | at least refuse or warn; step choice as an input | stress at two times |
| 8 | absorbing layer adds loss of 1.7e-3 to 2.3e-3 dB/cm without a word (5) | `physics/src/modes` | warning in step 0; self-check in the optics lane | lossless guide |
| 9 | typed heater power is not compared with the solved heat (41) | `physics/src/modes/coupled.ts` | compare, stop above 1 % unless waived | uniform heater |
| 10 | axisymmetric vibrations: order 0 only, not said (39) | `physics/src/elastic/modal.ts` | say so in the output | disc |
| 11 | line inductance leaves out the field inside metal (49) | `physics/src/electrostatics/index.ts` | say so in the output | coaxial line |
| 12 | a material law held in `models` is ignored without a note | `physics/src/prepare.ts` | name the ignored law | silicon with a mobility law |
| 13 | eigen residual near 1 when 0 Hz modes are present (3) | `physics/src/common/eigen.ts` | show elastic residual as headline, rigid modes apart (decided in DevLog-082, 14:15) | free plate |

### C. Interfaces
List of stress-free strains in `elastic` (plane, axisymmetric, 3D, coupled groups); new schema fields; empty registrations; contract text. Existing stress results bitwise equal.

### D. What affects most papers, and labels

| Item | Papers | Work |
|---|---|---|
| inputs not copied into attempt folders (46) | 19 | copy every hashed file; same code as the snapshot |
| a model names an alternative material value (16) | 6 | `alternative: <id>` in the material entry (decided in DevLog-082, 14:15) |
| derived grading: differences, ratios, one-sided limits (32) | 6 | in the compare step |
| memory estimate before the solve (30) | 5 | estimate and the hint to use the iterative solver |
| repeated direct-check notes (18) | 4 | one note |
| ksi, psi, inch, degF | 1 or more | unit table |
| material labels and citations | none in value | 67 entries (23 database, 33 compilation, 5 calculated, 2 second-hand, 2 abstract, 2 report), licence text of 76 sources, `read` / `via` fields, pzt-4 citation, wording in the refractive-index importer. Lists: `lanes/2026-12-26-materials-rights.md` and the end of `audits/2026-12-26-materials-tab-audit.md`. Check: value, unit and condition fields identical before and after |

Mode names (bending, lengthwise, twisting; 13 papers, row 4) go to the solids lane: medium effort, not a wrong number.

Size of step 0 (E): 900 lines of code, 600 of tests.

## 4. Frozen paper results as a regression set

### 4.1 What stands in the way (F)

- Every step of the reproduction command stops when an input hash changed. The planned label edits in `materials/` alone would lock 13 setups; a model edit locks its paper.
- 22 setups hash files that are not in their `inputs/` folder. 35 have model files that already differ from the freeze; compared as data, all 47 models are the same apart from titles, results and provenance.
- `materials/linbo3-congruent.yaml` changed (wording) after the freeze of koyaz2026. The frozen copy existed only in session scratch; it is saved now.
- The solve cache name does not contain the engine version, and `run` returns at once when `run.json` exists. A plain rerun would show the old numbers and look perfect.
- Frozen runs come from two engine states (29 setups on one, 15 on the other, counted per finished run). So the first rerun, on the unchanged engine, is the baseline.
- The count is settled, see 4.5.

### 4.2 Method

1. `snapshot`: for each finished paper, copy all hashed files with their frozen content and hash into `validation/paper-regression/`; list anything that cannot be recovered. No key is opened.
2. `regress`: solve from the snapshot, no cache, into a new dated folder; compare each stored quantity with the frozen `run.json`. Never writes into an attempt folder.
3. The 15 older folders: copy, point to the current engine, run their own base step, same comparison.
4. Verdicts are recomputed with the frozen limits and listed beside the old ones, with engine version. The frozen files, including misses, are never rewritten.

### 4.3 Allowed difference

| Change | Allowed relative difference |
|---|---|
| lane claims no effect on this physics | 0 (same bits); 1e-12 where summation order changed |
| direct solver, same mesh | 1e-6 |
| iterative solver or eigenvalue | 1e-6, or ten times the stated solver tolerance if larger |
| mesh changed on purpose | below the paper's own frozen mesh change, and below 1e-3 |
| known bug fix | any size, with the reason written and the case listed |
| pass or miss changes | always stop; written reason and Wentao informed |

Values near zero use the graded quantity's limit as scale. A mode swap counts as a failure until the fields are compared.

### 4.4 Cost

Logged solve times, measured while several runs shared the machine (F), so an unloaded machine should be faster:

| Set | Serial | 4 at once (E) | When |
|---|---|---|---|
| paper cases in the eval set (49 of 50 timed) | 533 s = 9 min | 3 to 4 min | every merge |
| base step of the 41 setups (193 solves) | 2,580 s = 43 min | 13 to 16 min; not below 12.3 min, the longest paper (739 s) | end of step 0, end of each stage |
| base step of 15 older folders | 1,643 s for the 11 that were timed | to be timed in the baseline | same |
| mesh and variation steps | 2,594 + 3,646 s = 104 min; about 84 min without repeated solves | 25 to 30 min | only papers whose values moved |

Expected full pass, with the 46 setups and 15 older folders of the snapshot: 3,294 s + 1,643 s stored (11 of the 15 timed) = 82 min in series, 25 to 30 min with 4 processes (E). Three passes: baseline, after step 0, final; a fourth after stage 1.
Limits: 12 cores, 24 GB. Peak memory per solve process up to 1.93 GB; four processes keep it under 8 GB. The four largest (1.7 to 1.9 GB) must not start together. Never while blind runs or another session's heavy jobs are active. Free disk was 14 GB on 2026-12-26: store scalars and hashes, not fields.

### 4.5 Built on 2026-12-26

Snapshot: `validation/paper-regression/` (manifest, inputs, frozen results, engine versions, base materials). Command: `packages/eval/src/regress/`, a separate tool; the reproduction command was not edited.

| Snapshot, 2026-12-26 16:43 PST | Number |
|---|---|
| papers | 63: 56 compared, 7 still open (boes2019, guha2013, im2020, romerogarcia2011, sacher2014, sanchezdehesa2010, xu2021) |
| compared papers | 40 in setups, 16 in older script folders |
| runs (attempts) | 81: 61 compared; 74 of the 81 blind |
| input files | 425: 347 taken from the repository, 66 from copies inside the attempts, 12 found only in earlier working copies |
| inputs changed since the freeze | 78 |
| not recovered | 6 |
| engine versions | 3, each stored |
| size | 12 MB, no paper files, no answer keys |

The step is repeatable: it adds what is new and leaves stored files alone. Repeat it when the seven open papers are compared.

**Why the pool log says 51.** 35 papers in setups that were reported by then, plus 16 papers in 15 older script folders (steel-bars holds two). More setups were already compared on disk but not yet reported. The manifest is the reference from now on.

**Not recovered:** six files, all first versions in older folders that were replaced before publication; no published result needs them: dulkeith2006 `setup.yaml` and `setup-leakage.yaml`, goppl2008 `setup-line.yaml`, laer2015 `setup.yaml`, moldover1988 `cases.yaml` and `run.ts`.

**Command** (from the repository root, only when no paper run is active; it refuses otherwise):

```
node packages/eval/src/regress/cli.ts snapshot --search <folder with earlier working copies>
nice -n 10 node packages/eval/src/regress/cli.ts stage --jobs 4 --memory 8000
```

| Step | Solves | When |
|---|---|---|
| `merge` | measured cases of the eval set, present inputs, against their records | every merge |
| `stage` | graded values of every finished paper, inputs from the snapshot | baseline, end of each stage |
| `moved --from <report.json>` | the papers that moved, with all mesh levels and variations | after a stage run with changes |

- Each paper is solved in a new folder with the engine under test, the frozen inputs and no stored result, so an old number cannot come back.
- Report: largest relative difference per paper and where, changed verdicts, other mode numbers. Exit 0 nothing moved, 2 moved, 1 failed or an input was altered.
- `--engine <version>` solves with an engine version of the snapshot, to separate an engine change from an input change.
- `--allow` is one number for the run (1e-6). The finer limits of 4.3 are applied by the reader of the report.
- Four older folders have no grading script (dulkeith2006, godbole2026, ingerly2019, jacques2019): numbers are compared, verdicts are not repeated.
- `merge` uses the inputs of the working tree, not the snapshot, because these cases are meant to follow the repository.

**Tests, 2026-12-26 16:31 to 16:45 PST, one or two at a time beside the running blind solves:**

| Test | Result |
|---|---|
| graded values: koyaz2026, schall2016 (two attempts), curtis1938, heldenfels1952, tian2020, ingerly2019, xu2020 | all the same bits as frozen |
| all mesh levels and variations: heldenfels1952, schall2016 | same bits |
| measured cases MEAS-004, MEAS-009 | same as the records |
| older engine version of the snapshot: curtis1938, koyaz2026 | same bits |
| altered input, normal call | refused, exit 1 |
| coil diameter +0.01 % in a copy (curtis1938) | noticed: 1.9e-4, two ungraded rows change verdict |
| thermal expansion +25 % in a copy (heldenfels1952) | noticed: 25 %, five graded verdicts change |
| index fit in the copied lithium niobate file (koyaz2026) | noticed: value `te_1260` moves by 17 % |
| silicon conductivity in the copied material file (schall2016) | values the same, rightly: the model writes its own conductivity; the altered file is named in the report |

The trials found three faults of the tool, all fixed: the evaluation schema was missing in the solve folder; a changed warning text counted as a changed result; third-party modules were copied into each solve folder (200 MB, now 4 MB, so a full run writes about 0.3 GB (E)). Three papers repeated after the last fix: same bits. Unit tests: `packages/eval/test/regress.test.ts` (4, under 1 s).

## 5. Lanes

Shared files belong to the coordinator: `physics/src/{registrations,driver,prepare}.ts`, `physics/src/couplings/{index,core}.ts`, `packages/spec/**`, `packages/materials/**`, `materials/**`, `contracts/`, case builders, `catalog.ts`. Lanes send exact lines. Each lane creates its own `catalog-*.ts`, sims, `validation/<lane>/` folder and tests. Numbers of DevLogs: 069 to 078, already reserved.

### 5.1 Stage 1: seven lanes at once

| Lane (DevLog) | Scope | Files owned | Must pass | Measured paper | Dashboard example | Lines, code + tests (E) |
|---|---|---|---|---|---|---|
| 1 Semiconductors (069) | port drift-diffusion: Poisson, electrons, holes, bias ramp, recombination, mobility, contacts, C(V) | `physics/src/semi/**` | SC-01; SC-02 (1.2058e-7 A/cm2 at 0.1 V, 1e-3); the sibling's DEVSIM references for diode and rib | in stage 2 | silicon diode: current and capacitance against bias | 2,400 + 900 |
| 2 Magnetics (070) | planar and axisymmetric eddy currents, turns with prescribed net current, R and L per length; London term | `physics/src/magnetostatics/**` | EM-05; EM-61; round wire R(f), L(f) against Bessel functions; static results bitwise | **hickman1922**: AC resistance of 160-turn copper coils, four diameters, 1 to 3 kHz (R/R_dc 1.69, 2.50, 3.05 for 8.24 cm). Next: tolpygo2021 niobium lines | coil: current crowding against frequency | 900 + 450 |
| 3 Open optics (071) | complex eigenfrequency with absorbing layer, Q, filter for false modes; absorbing-layer self-check in the mode solver; bent and leaky loss | `physics/src/wave2d/**`, `physics/src/modes/**`, `couplings/photonic.ts` | WO-05 (f 1e-4, Q 1e-2); lossless guide falls to the solver floor; existing results bitwise | cai2019 again, as a known-answer check, not blind. New measured Q paper: N/A, to be chosen from the pool | open ring: resonance and Q | 900 + 400 |
| 4 Solids (072) | edges on layer stacks, displacement expressions, vertical cell size and edge grading in boxes, anisotropic elasticity, rollers along a normal, mode names, reaction forces | `packages/geom/**`, `packages/mesh/**`, `physics/src/{elastic,coupled}/**` | SM-05 (5e-3), SM-22 (1e-2); plate waves in cubic silicon, two orientations; existing mesh hashes unchanged | goppl2008 finger capacitance from a model file; laer2015 with anisotropic silicon. Both already seen, so not blind | anisotropic silicon plate or pressure-loaded thick plate | 1,200 + 600 |
| 5 Moisture (073) | s.2 | `physics/src/moisture/**`, `couplings/moisture.ts` | exact cases of s.2.2 | peron2020, placette2012, blind | package cross-section: uptake and warpage; dimensions labelled as example | 500 + 400 |
| 6 Heat (074) | conductivity per direction and against T, growing time steps, time to reach a level, reaction, advection, inlet condition | `physics/src/heat/**` | TR-01, TR-61; slab with k(T) (Kirchhoff); directional slab; step response 10 to 90 %; existing results bitwise | malik2014 and phinney2009 parts left out for lack of k(T) | heater with k(T) against constant k | 800 + 450 |
| 7 Reproduction and evaluation (075) | regression command in daily use, joined two-arm runs, sampling a 3D temperature on a cross-section, mode overlap helper, peak memory, test-suite speed | `packages/eval/**`, `packages/post/**` | snapshot rerun reproduces itself; linear 3D temperature sampled to round-off; overlap of two shifted Gaussian modes | xu2020 and renaud2023 two-arm results without hand work | none | 800 + 400 |

Sum of stage 1: about 7,500 lines of code, 3,600 of tests (E; basis: line counts of today's modules and the sibling sources).

Two dependencies inside stage 1: lane 5 calls the heat kernel, so lane 6 keeps the present function signatures and adds optional fields only; lane 5 needs the strain list from step 0 C. Reproduced papers marked "not blind" show that a hand workaround is gone; they are no new evidence.

### 5.2 Stage 2: after stage 1 is merged

| Lane (DevLog) | Needs | Scope | Must pass | Measured paper | Lines (E) |
|---|---|---|---|---|---|
| 8 Silicon phase shifter (076) | 1, 3 | carriers to index and loss to mode; C(V), phase and loss against bias. Files: `couplings/carriers.ts`, new sims | uniform carrier change against the law times confinement; sibling rib results | yoo2022 (C, phase, resistance, loss at four biases) first; then thomson2011, feng2010. Doping is nominal, so state its range | 500 + 300 |
| 9 Semiconductor and magnetics display (077) | 1, 2, 3 | doping and contact editors, log carrier maps, band diagram, bias curves, Q table. Files: `apps/web/src/lib/{gfx,results,workbench}/**` | web check, tests, viewed in the browser | none | 1,200 + 300 |
| 10 Examples and couplings (078) | 2, 4, 6, 7 | heater above a guide in one 3D to 2D run; conductor loss of an RF line; one packaging model | exact or published reference per model | yong2021 suspended nitride heater; zhang2022 line loss up to 300 GHz | 600 + 300 |
| Blind paper runs | their lane | up to 4 agents, none of them builders | limits frozen first | hickman1922, peron2020, placette2012, yoo2022, tolpygo2021 | none |

At most 7 agents at once, audits included.

### 5.3 Order if time runs short

Step 0, then lanes 1 + 8, 6, 5, 2, 4, 7, 3, 9, 10. Reason (F from the pool): carriers block 28 pool entries, driven 3D waves 11, moisture 1 in the pool and 11 cached, eddy currents 15 cached, k(T) 9 and k per direction 6.

### 5.4 Left out

| Left out | Why |
|---|---|
| 3D driven electromagnetic waves with ports and open boundary | the largest remaining block (11 pool + 2 cached), a chunk of its own |
| flow and conjugate heat transfer | same; 068 decision kept |
| viscoelasticity, plasticity, creep, cure | 10 papers, but the only Prony set at hand contradicts its source |
| vibration under built-in stress | 3 pool + 3 cached; first spare item for lane 4 |
| driven 3D acoustics, driven piezoelectric response | next after this chunk; the strongest measured set is davis1954 |
| 3D magnetostatics and 3D eddy currents | needs a gauged 3D solver |
| Langmuir trapping, moisture with varying solubility, vapour pressure, delamination | no non-circular measurement at hand |
| impact ionisation, heterojunctions, optical generation, small-signal carriers | 9 pool papers, but each needs two or more of them; after the basic solver is trusted |
| thermo-optic lithium niobate, buckling (SM-03), driven axisymmetric acoustics (AC-03) | missing data, or stretch goals of 068 |

## 6. Gates

**Tests.** Measure the suite once on an idle machine, first. Target one minute for the everyday command: packages in parallel, 3 to 4 processes, heaviest numerics sampled. The complete numerical tests run at each stage end and in CI. No test is deleted to meet the time.

**Each lane.** Plan in its DevLog before code; tolerances written before the first run; type check and own tests; named exact cases at two mesh levels; unchanged results shown by hash or number; under 2 GB per process; no edits outside owned files.

**Each stage.**
1. Type check, complete tests, case builders match.
2. Eval classes a and b whole, c one case per process, peak memory recorded.
3. Regression set (s.4). Differences explained one by one.
4. Two audits by agents that did not build: (a) equations, signs, units and references, with one independent calculation per new physics; (b) web, data rights, wording, previews. A third audit reads the regression table after step 0.
5. Fixes, then rerun of what they touch.

**Release.** Serve locally and look at each new model at desktop and phone width; no internal codes in visible text; list of files taken from a clean tree; private and blind-key files excluded; commit on `main`, push, CI green, live site opened and one model of each new physics solved. Step 0 is a release of its own, so a wrong-answer fix does not wait for new physics.

**Time (E).** Chunk 3 took 3 h 11 min with 8 lanes (F). Step 0: 2 h. Stage 1: 3 h, set by lane 1. Stage 2: 2 h. Integration, audits, release: 2 h. Total about 9 h of agent time on the clock.

**Done** means: SC-01, SC-02, EM-05, EM-61, WO-05, SM-05, SM-22, TR-01 and TR-61 pass or each miss is explained; the moisture exact cases pass; the regression set has no unexplained change; both audits closed.

## 7. Questions for Wentao

1. **Should optical solvers use the refractive index by default?** Recommended: yes, above about 3 THz, with a note in the output and `permittivity: static` to go back.
   Depends on it: the full-wave solvers for cavities (`emw`, `emw-axisym`). The mode solver already uses the index, and the 2D wave solver does when a wavelength is given. Three shipped models solve there at optical frequency (`gaas-microdisk-om`, `sic-microdisk-breathing`, `sic-microdisk-optical-modes`); all three set the permittivity by hand, so no change is expected. Microwave models are not affected. Materials with strong absorption stop with an error instead of a wrong answer.
2. **Should the audited silicon, silicon dioxide and lithium niobate values become defaults now, with regenerated references?** Recommended: yes for all three, without the film index of the oxide, as separate commits after step 0. Plated copper and the underfill come in as new entries.
   Depends on it (from DevLog-080): PK-01, PK-06, PK-08 and PK-09 fail until their references are regenerated; seven tests need a temperature for the silicon index. Paper results are safe because they use snapshots. Lane 1 needs only the added carrier sets, not this switch. Lithium niobate: section 7.1.
3. **Which large solver comes after this chunk: 3D driven electromagnetic waves or flow?** Recommended: 3D driven waves. It decides nothing in this chunk except that lane 4 keeps edge-graded box grids usable for it.

Taken as defaults unless he objects: matched integration rule for tetrahedra (largest change 7.6e-10 in DevLog-060) as its own commit in step 0; moisture before the display work; package drying of shirangi2008 waits until dimensions are found.

### 7.1 Lithium niobate, judged on the sources alone

Corrected on 2026-12-26: the first version kept the present values because new ones raise the simulated voltage. That is not a reason. Basis: `research/materials-atlas/AUDIT-linbo3.md`, `DRAFT-linbo3-effect.md`, `drafts/linbo3-congruent.yaml`.

| Property | Present default | Evidence | Favoured |
|---|---|---|---|
| r33 near 1550 nm | 30.8 pm/V | measured at 633 nm (Turner 1966). The same crystal type measured at both wavelengths falls to 0.925 (Takizawa 2010, constant stress, read from figures). Three clamped starting values give 26.6, 28.5 and 29.0. Film values 26.1 to 27.3 point the same way but rest on simulated field overlap, so they carry little weight | **28.0 +- 1.5**, derived. 30.8 stays for 633 nm |
| r13, r22 near 1550 nm | 8.6, 3.4 pm/V (633 nm) | same measurement, ratios 0.86 and 0.78 | 7.4 and 2.7, derived |
| r51 | 28 pm/V | unclamped 31 to 33 minus the photoelastic and piezoelectric part gives 13 to 21; Kaminow 1980 as quoted 18.2; a first-principles calculation gives a similar difference. Against: Turner 28, Kaminow and Johnston 28.2 | **18.2** at 633 nm, 16.4 near 1550 nm (derived) |
| Stiffness and piezoelectric set | Warner 1967 | hydrostatic coefficient, measured separately as 6.31 pC/N: Warner gives 4.00, Ogi 6.09 (both recalculated here) | **Ogi 2002**, both tables together |
| Permittivity | 44.3 / 27.9 clamped | supported at GHz by two other groups | keep, correct the attribution |
| Loss tangent | none | two quotations of one unread source differ by a factor of two | none |

**Answer: the evidence favours the draft over the present file.** Strongest for the elastic set and r51, good for r33 near 1550 nm. Weak points: no clamped bulk crystal measured at 1550 nm was found; the clamped value is assumed to change with wavelength like the constant-stress one; Kaminow 1980 and Turner 1966 were read only as quoted.

What it does to our results, for information and not as an argument:
- Simulated voltage rises by about 10 % where 30.8 pm/V was used near 1550 nm (6 to 16 % over the range), so the median excess over measurement grows from +8 % to about +18 %. The excess is then an open question about devices or models, not something to tune away.
- `tfln-mzm-eo` writes the 633 nm set into its own file and uses it at 1957 nm. Solved with the 1550 nm set: 4.22 becomes 4.68 V cm, against 4.06 +- 10 %. **CP-43 would change from pass to miss.** The default alone does not touch it; the same evidence says the file should change too. Its reference is the authors' simulation with coefficients they do not state.
- WO-86 compares two programs on given inputs, so it keeps them.
- The plate resonator falls by 0.9 % and needs new mode numbers and search frequency (`ln-fbar-2d`).
- The frozen modulator papers write their coefficients into their own files and do not move. The visible-light and nitride-loaded models (renaud2023, nelan2022) used 30.8 to 32.2 pm/V; that suits the visible model. The nitride-loaded one is at 1550 nm, where it is 10 to 13 % high.

### 7.2 Loss tangent rules after the release audit (2026-12-26)

Plan, before code. Condition: no prepared value of a tracked model changes (all studies of all tracked models, old against new, exact).
1. emw eigen study without a search frequency and with `permittivity: low-frequency`: the library loss tangent stays, as the library permittivity does. Test: ptfe, Q = 1 / tan_delta.
2. emw-axisym reads no library loss tangent at any frequency (it is not in its property list); the contract said it did. Contract corrected, solver unchanged.
3. emw-axisym always needs a search frequency. Its stop text offers that only.
4. A library loss tangent that cannot be read as one number (sapphire, by direction) gives a warning in emw as in emw-2d.
5. A loss tangent set that the model names (`alternative`) counts as stated by the model: it is kept from 3 THz on, with a warning outside its stated range.

Result (2026-12-26): all five done, tests in `packages/physics/test/silicon-index.test.ts` and `engine-feedback.test.ts`. 426 tracked model files, 787 pairs of study and physics prepared with the old and the new engine: materials, stops and notes identical, so no shipped number can move. Consequence of point 1: when one material of such a run has a library loss and another has none, the solver stops and asks for a loss on every domain, as it already does below 3 THz.

Lithium niobate, table row r33 = 28.6 pm/V at 1550 nm (quoted by Li 2022, Table 2): the note said that the value contains the length change of the crystal. Li 2022 prints only the number and its reference (Yonekura 2008). The title of that paper says "effective" coefficients, which may have led to the note; the later report of the same laboratory (Takizawa 2010, p.3) says that its values exclude the length change. The row now states the conflict; the old guess is corrected in the draft and in AUDIT-linbo3 too. The value is unchanged; Yonekura 2008 itself was not read.

## 8. TODO

- [x] Snapshot and regression command built and tested
- [ ] Blind runs finished; snapshot repeated for the open papers; baseline
- [ ] Step 0 B, C, D; regression; audit; release
- [ ] Briefs for lanes 1 to 7; launch
- [ ] Stage 1 merge, regression
- [ ] Lanes 8 to 10 and blind paper runs
- [ ] Two audits, fixes, final regression, release
- [ ] Results and open list recorded here

## 9. Progress log

- 2026-12-26 16:23 PST: Plan written from the code, the gap list, the pool, the frozen run folders and the cached papers. Only checks were run: hashes, logged times, a dry run of the mode-ranking patch. Nothing was solved or changed.
- 2026-12-26 16:45 PST: Snapshot and regression command built and tested (4.5). Lithium niobate rewritten on the sources (7.1). Full baseline not run: blind solves are active.
- 2026-12-26 19:25 PST: Snapshot repeated: 63 of 63 papers compared, 68 compared runs, all files as recorded. Full baseline with the unchanged engine, 18:26 to 19:24, 3 jobs, 58 min: 66 of 68 runs give the same bits (7,756 values, 698 graded), 2 stopped at the tool's memory limit of 3,200 MB (laer2015 at 3,227 MB, jacques2019 at 3,391 MB) and are being repeated with a higher limit. Engine source hash of the baseline 1c852cb7eab9; the runs were frozen on 1c852cb7eab9 (37), 817f1b882542 (16, also the same bits) and 5e3569d1aba7 (13, also the same bits). Report: `logs/regression/stage-20261226T182637/`.
- 2026-12-26 19:25 PST: Step 0 is built as 30 patches in an isolated copy, in four groups in commit order (silent-error fixes and labels; optical index; silicon and silicon dioxide; lithium niobate). They apply in order to the present tree. Nothing is landed. Regression per group is running.

## Coordinator log
- 2026-12-26 16:24 PST: Plan received. Snapshot of all frozen run inputs and a regression command (new files only) start now; no engine edits until the running blind batches are done. Lithium niobate point to be rewritten: material values are chosen by source quality, not by the fit of our results. Questions 1 to 3 put to Wentao.
- 2026-12-26 16:26 PST: For step 0: the mode solver's group index leaves out material dispersion unless settings.dispersion is set (lithium niobate guide 2.156, against 2.197 from two wavelengths; reported while writing MEAS-048). Add a warning.
- 2026-12-26 16:30 PST: For step 0 or the reproduction tools lane: (1) mesh levels do not scale extrusion slices unless the level is a power of 1/2 (packages/physics/src/prepare.ts, scaleSpecMesh), so a mesh check of an extruded model can look converged through the thickness when it was not refined there; finished papers are being checked for this. (2) no calibration step in the repro command. (3) no "n-th mode above 0 Hz" rule. (4) the missed-mode check is skipped on larger 3D meshes.

## Open for Wentao
Kept up to date by the coordinator; repeated at the end of every message to him.
1. Fourth site release (interface changes, plots with zoom, nine measured cases, sweep memory) on the local build: OK to release after audit and full smoke? Recommended yes. (Added 2026-12-26 19:38 PST.)

Answered 2026-12-26: logo 4x4; style changes 1-4, 7-13, 17, 18 yes (UI must be consistent and logical); refractive index as default for the full-wave optical solvers above about 3 THz yes; audited silicon and silicon dioxide values as engine defaults yes (separate commit after step 0); after chunk 4 comes driven 3D electromagnetics; audited lithium niobate values as engine defaults yes (own commit after the silicon one; the example that then misses stays a miss).
- 2026-12-26 16:39 PST: README update and distilling of repeated work into .claude/skills started, both by new agents, at Wentao's request.
- 2026-12-26 16:40 PST: Extrusion refinement fault confirmed in code; no finished paper changes verdict. Fix stays in step 0 (item 2). Add in the solids lane: direction-dependent stiffness also in plane stress; graded second attempt of arreolalucas2016 (not blind) as its test.
- 2026-12-26 16:44 PST: README current state rewritten for the live site; replacement numbers for releases 1 and 2 in the README agent's report (cases 150/168, measured 35/53, papers 33/51, within 237/341, miss 42/80).
- 2026-12-26 16:51 PST: Seven skills written in .claude/skills (run-agents, scout-papers, prepare-blind, run-blind, publish-measured, collect-material, release-site), reviewed by the coordinator: no private details found. They point to files not yet committed (repro command, tools/literature, paper-pool notes, DevLogs 080 to 082), so they go out together with those after a rights and privacy audit, once the blind runs have ended. A skill for the regression command follows after its first full run.
- 2026-12-26 17:02 PST: Three lines on skills and blind runs added to CLAUDE.md at Wentao's word; goes out with the skills.
- 2026-12-26 17:28 PST: Wentao: commit and push as the work progresses. Raw output of single solves (about 3,000 files) is now ignored; first batch pushed (3e5333a): skills, repro and regression commands, tools, DevLogs. Next batches: paper pool, materials research, regression snapshot, after a rights and privacy check.
- 2026-12-26 17:32 PST: Batch A of the research files pushed (8010997, 244 files) after a rights and privacy check.
- 2026-12-26 17:37 PST: Second release live (624f15d). Paper pool (446 files), finished runs (1305) and regression snapshot (1119) pushed as 3df1e87, c790a6b, bf7ad8c. Left untracked: five papers still in work, their models, and six notes held for Wentao.
- 2026-12-26 17:40 PST: Style changes built in an isolated copy and looked at by the coordinator; before/after page shown to Wentao. Two fixes under way: Compute opens a hidden panel, progress rows end in a true state.
- 2026-12-26 17:51 PST: Sound batch finished: sanchezdehesa2010 4 of 4 graded values within limits (the simple estimate too), romerogarcia2011 7 of 8 (corrected; first written as 8 of 9, which counted a reported-only value) (miss: pressure peak 5 / peak 2, +19.3 % against 15 %, cause open). Commit runs/shared-sound/scan.ts with them. Gratings: sacher2014 3 of 3 (runner remembered the abstract values), xu2021 2 of 3 (miss: slope 1.76 against 2.0; the simple formula has all 3). im2020: attempt 2 in its input variations, key closed. Cases for the two sound papers started; the sound miss added to the recheck.
- 2026-12-26 17:51 PST: Style changes: both fixes done in the isolated copy (hidden panel opens on Compute; true end state per step). Waiting for Wentao. Not run: smoke over every model; a failure inside a solve is covered by a unit test only.
- 2026-12-26 17:51 PST: For step 0: a stationary heat problem with a source and no way out is reported as solved (joule-wire with insulation: 7.65e16 K, no warning). Sent to the step 0 agent as a separate patch.
- 2026-12-26 17:56 PST: CI for f4e4a5e: check, tests and eval passed. Browser smoke: 130 checks, 0 fail, but the job was cancelled at its 15 min limit while closing. Being split into 3 parallel parts in the style copy; goes out with that release. The style agent also runs the smoke over every model, 3D included.
- 2026-12-26 18:03 PST: Recheck of guha2013, boes2019, soldano1994, kitoh1995 and romerogarcia2011 done (GEOMETRY-RECHECK.md section 7): no geometry fault, no verdict change. Still unexplained: guha2013 drift, kitoh1995 TE/TM difference, romerogarcia2011 high measured peak 2. boes2019 and soldano1994 can be matched with small changes of unstated sizes, chosen after the key was open, so not a pass. Proposals 8 to 11 there: records stay as they are for now. Cases for all six papers (two sound, four optical) with the cases agent.
- 2026-12-26 18:10 PST: Wentao: merge and release the style changes once the checks pass; seven further UI fixes yes; reword and publish the six notes yes; the realtime fluid view runs in a real browser. Started: audit of the style changes, the UI fixes in a copy on top of the style copy, rewording of the notes.
- 2026-12-26 18:14 PST: Five of the six held notes reworded and pushed; originals kept locally. P2/AUDIT.md follows once im2020 is graded: it holds that paper's measured answers.
- 2026-12-26 18:25 PST: Style release pushed (061c8cd, 84 files) after the audit (go, no blocking findings) and the smoke over all 144 models (0 fail). Five small findings went to the UI fixes. Live check and CI running.
- 2026-12-26 18:25 PST: im2020 graded: 4 of 6 (second attempt; misses: distance maximum to minimum and wavelength of the maximum, device A; cause open). All blind runs are finished. Started: snapshot of the last papers and full baseline, commit clearance of the last run folders, cases for the three grating papers.
- 2026-12-26 18:26 PST: Style release live and checked (061c8cd): landing 130 cards at 1440 and 390 px, two models solve, Materials, a realtime view and a direct model address answer. Old preview servers stopped.
- 2026-12-26 18:36 PST: CI of 061c8cd: check, tests, eval and browser smoke parts 2 and 3 passed; part 1 failed on one check, browser memory 2110 MB over the 2048 MB test limit for si-grating-coupler-2d (1992 MB in the run before; being measured). The job does not fail the run, so read each job. (Corrected: this line first said that all had passed.) Last five paper runs, the geometry recheck and the sixth held note pushed.
- 2026-12-26 18:47 PST: CI of 5b9b7e0: all four jobs passed; si-grating-coupler-2d at 2046 MB of 2048, being measured. UI fixes built in a separate copy and looked at by the coordinator; two follow-ups (search text typed early, sweep wording), then smoke over every model.
- 2026-12-26 18:48 PST: Wentao: section titles on the examples page are too close in size to other text (example: gdsjam); add a left panel that navigates the examples by scroll position only and folds when an example is opened. With the UI agent, in the copy with the UI fixes.
- 2026-12-26 18:49 PST: Wentao: a second click on a group in the materials menu must fold it. Cause: the name always sets the group open, only the small +/- folds (MaterialTree.svelte). With the UI agent, same build; same rule for the new examples tree.
- 2026-12-26 18:52 PST: Wentao: material plots need zoom (x, y, box, double click resets) and a short tooltip (x, y, conditions; descriptions stay in the row details at the right). New agent, own copy; files do not overlap with the UI agent's. Folding by a second click applies to every level of the materials menu.
- 2026-12-26 18:58 PST: Cases MEAS-054 to 062 done for nine papers (two sound, four optical, three gratings); graded verdicts equal the frozen runs. MEAS-059 (kitoh1995) is all pending in the app: it cannot overlap modes of two solves at a sideways shift. Decided: grating models open on one wavelength, the sweep (3.2 to 4.5 GB in the browser) is a second study; start value 2.02177 for nitride-loaded-ln-leakage. Catalog entries and previews being made in a copy.
- 2026-12-26 19:01 PST: Section titles (18 px), Examples panel and folding materials menu seen on the local build by the coordinator and shown to Wentao; two visual fixes sent back (opaque filter bar, names in one column).
- 2026-12-26 19:07 PST: Material plots done in a copy: box, x, y and wheel zoom, double click resets, tooltip of at most 5 short lines (tested over 208 plots); shown to Wentao on a local build. The UI agent merges it with the other interface changes for one release. Known: three temperature curves (fused silica n and dn/dT, silicon dioxide film dn/dT) open the row of their wavelength curve, which does not state the temperature range.
- 2026-12-26 19:16 PST: Wentao: sections of the examples page must fold by a click. With the UI agent, same release.
- 2026-12-26 19:17 PST: Wentao: the Examples panel must stay open when expanded, not close after one use. With the UI agent, same release.
- 2026-12-26 19:18 PST: Nine new measured cases have cards in a copy: 140 cards, 62 measured cases, 60 papers, 357 graded values within limits, 91 outside, 4 pending. MEAS-059 shows its frozen 7 of 8, computed on the command line. UI agent merges them into the release build.
- 2026-12-26 19:23 PST: Browser memory of si-grating-coupler-2d measured (10 and 5 runs): the new style is not the cause (1809 against 1780 MB, spread about 100); solver memory of earlier sweep points is released late. Accepted: a fresh worker per sweep point where the browser reports 2 GB or less, mean peak 1614 MB; in the same release. Next closest to the 2048 MB test limit: germanium-heater-length (1945 to 1983 MB, single solve, open).
- 2026-12-26 19:25 PST: Baseline with the unchanged engine (source hash 1c852cb7eab9): 66 of 68 runs repeat bit by bit (7,756 values); laer2015 and jacques2019 were stopped by the tool's memory limit and run again. Step 0 patches ready in four groups; with all of them 55 measured cases: 44 unchanged or within 1e-6, 10 moved, 1 new miss (MEAS-049, 0.6179 V against 0.55 V, from lithium niobate r51); CP-43 is a second new miss. Independent audit started.
- 2026-12-26 19:37 PST: Four details of the private data sheet were in two public drafts (fused silica, thermal oxide) since 8010997; replaced by limits from the public table. Wentao: push the correction, leave the history as it is. Rule: before a push, compare numbers with the private table, not only the name. Group 3 of the engine patches waits until its ranges are corrected too.
- 2026-12-26 19:38 PST: Correction of the drafts pushed (7108276). Combined build for the fourth site release ready and looked at by the coordinator: 140 cards, two new models solve. Smoke over every model and independent audit running.
- 2026-12-26 19:39 PST: One more line with a private limit found by the auditor in DRAFT-sio2-effect.md and corrected. The auditor compared all 29 private rows with every line of all pushed commits: nothing else, apart from the four places already corrected; very long lines and unusual units could escape.
