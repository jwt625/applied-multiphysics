# Contracts v0 (cross-lane interfaces)

| Field | Value |
|---|---|
| Date | 2026-11-06 |
| Owner | coordinator (changes only via the coordinator; lanes propose changes in their DevLog under "Contract requests") |
| Plan | DevLog-001 |

Each contract is a minimum. A lane may add optional fields without asking. Renames, removals and semantic changes go through the coordinator. All shared types live in `packages/spec/src/types/` (owned by L2); until L2 publishes them, lanes copy the shapes below into a local `contract-shim.ts` and delete it once L2's types exist.

## C1 Package conventions

- Package names: `@amp/core`, `@amp/geom`, `@amp/mesh`, `@amp/spec`, `@amp/physics`, `@amp/post`, `@amp/rt`, `@amp/eval`, `@amp/agent`; app: `apps/web`.
- ES modules. New code is TypeScript with erasable syntax only (`erasableSyntaxOnly`), run directly by Node >= 23.6 and bundled by Vite. Ported atlas code stays `.mjs` with `.d.mts` declarations.
- Port header on every ported file, first lines:
  `// Ported from <repo>/<path> at <commit short sha> (GPL-3.0-or-later). Changes: <summary or "none">.`
  Palace-derived files keep their existing Apache-2.0 attribution header and are listed in that package's `NOTICE`.
- SPDX line `// SPDX-License-Identifier: GPL-3.0-or-later` on every new file.
- Runtime dependencies: none, except `yaml` in `@amp/spec`, `robust-predicates` in `@amp/geom`/`@amp/mesh`, and lazily loaded WASM meshers (L3 spike). Every other runtime dependency needs the coordinator's approval.
- Tests: `node --test`. Each package's `package.json` has `test` and `check` (`tsc -p . --noEmit`) scripts.
- Units inside the engine: SI base units, `Float64Array` for data. Display units live in `@amp/core/units`.
- No numeric literal for a physical property in engine code; materials come from the spec or `materials/`.

## C2 Mesh (in memory, transferable)

```ts
type CellType = 'line2' | 'line3' | 'tri3' | 'tri6' | 'quad4' | 'tet4' | 'tet10' | 'hex8' | 'prism6';
interface Mesh {
  dim: 1 | 2 | 3;
  axisym?: boolean;                 // 2D meridional (r, z) mesh
  nodes: Float64Array;              // dim * nNodes, SI metres
  cells: { type: CellType; conn: Int32Array; domain: Int32Array };   // domain = geometry entity index
  facets: { type: CellType; conn: Int32Array; boundary: Int32Array }; // boundary facets + internal interfaces
  entities: EntityTable;            // index -> persistent id, kind, label
  hash: string;                     // sha-256 of nodes + conn (hex), used by run records
}
interface EntityTable { domains: EntityRef[]; boundaries: EntityRef[]; edges?: EntityRef[]; points?: EntityRef[] }
interface EntityRef { id: string; label?: string; parent?: string[] }   // id e.g. "dom:rect1", "bnd:rect1.top"
```

Persistent IDs come from the construction history (`<feature id>.<sub-entity>`). Splitting under a boolean operation gives `<id>#<k>`, ordered deterministically, and `parent` records the origin. Selections in the spec are lists of these IDs.

## C3 Model spec (`amp-spec/0`, YAML canonical)

Top-level keys (L2 owns the full schema; these are fixed now):

```yaml
schema: amp-spec/0
id: kirsch-plate
title: Plate with a hole
params:   { a: {value: 5, unit: mm, range: [1, 20]} }          # expressions allowed: "2*a"
geometry: { dim: 2, axisym: false, features: [ ... ] }       # ordered feature list, each with id
materials: [ { id: steel, ref: "materials/steel-aisi-1020", override: {...}, select: [dom:plate] } ]
physics:  [ { id: solid1, type: elastic, select: [dom:plate], settings: {...},
              bcs: [ { id: fix1, type: fixed, select: [bnd:plate.left] }, ... ] } ]
couplings: [ { id: th2sm, type: thermal-expansion, from: heat1, to: solid1 } ]
mesh:     { size: {...}, refine: [ {select: [...], h: "a/10"} ] }
studies:  [ { id: std1, type: stationary | eigen | time | frequency | parametric, settings: {...} } ]
results:  { datasets: [...], evaluations: [...], tables: [...], plots: [...] }   # grouped object, C10 (was a flat list until 2026-11-06)
provenance: { values: { "materials.0.override.E": {basis: textbook, source: "...", date: 2026-11-06} } }
assumptions: [ ... ]
missing: [ ... ]
```

Rules: strict keys (unknown keys are an error), no hidden physical defaults, units on every dimensional value, and explicit selections only (no "later wins" overlap order).
- Added 2026-12-26 (DevLog-083, step 0). Material entry: `alternative: <id>` or `{<property>: <id>}` takes the named values of the library file in place of its defaults, with a note that names the source; an unknown id stops the run. Library `r_eo` in an electro-optic run is used only within its stated wavelength (`valid.lambda`, 1 nm allowed): outside it the run stops and names the sets of the file; nothing is interpolated. A set the model names itself is used at any wavelength, with a note. Units psi, ksi, inch (spelled out, not `in`); degF next to degC.
- Material properties `D_moisture` (m^2/s), `C_sat` (kg/m^3), `beta_moisture` (m^3/kg, linear strain per concentration).
- Physics `moisture` (2D, axisymmetric, 3D; stationary and time): unknown w = C / `C_sat`, `C_sat` dw/dt = div(`D_moisture` `C_sat` grad w), solved by the heat kernel. Settings `w0` (needed in a time study) and `values` (list of {material, D_moisture, C_sat}: replaces the material values in this physics, for a second uptake stage as a second moisture physics). Conditions `saturation` {w}, `sealed`, `surface-transfer` {h, w_ext}. Fields `w` and `C` (one value per side of an interface), scalars `mass`, `mass_full`, `w_max`, `w_min` at the last time. `C_sat` must be constant and above 0; a material without uptake is left out of the selection, which seals its surfaces. One temperature per run: a heat physics in the same study must be uniform and constant. Notes say, with the error measured on a plate, when the mesh does not resolve a front at the first stored time after a step of a surface value, and when too few time steps passed at the first listed output time after it (without a list: at the last time); also when w leaves the range of its start and boundary values by more than 1 % of it. Not checked: a step that reaches a slow layer through a fast one (up to 58 % error of the uptake of the slow layer), a surface value that ramps in steps below 5 % of the range of w on a coarse mesh (49 %) and a jump inside `w0` (amount passed across it 15 to 73 % too low).
- Permittivity of the emw and emw-axisym eigen solvers: from 3 THz on n^2 of the material at the wavelength of the search frequency. `permittivity: low-frequency` in the physics settings, or an `eps_r` override, keeps eps_r; `optical` asks for the index at any frequency.
- em-modes setting `pmlCheck: true` (optional, DevLog-071): sides of the window that carry no wave away get a real stretch, and the absorbing layer is changed twice; the loss of the corrected layer is reported, with `lossErrorDbPerM_<k>`.
- em-modes setting `guided` (optional, 2026-12-27): `true` or `{cutoff?, keep?}`. The run returns only modes held by the guide: mode index above the cutoff (default the largest principal index at the outer walls of the solved cells; `cutoff` states the slab index where a film runs into the walls), and the field found again above the cutoff when electric and magnetic walls are exchanged, in the span of the modes near its index (`keep` names mirror planes and other walls that stay). `neffWallError_<k>` is the distance in index within which that span holds half of the power. Without a guided mode, or where it cannot be decided, the run stops and says why. Refused, by readiness as well: `neffShift`, `pml`, `bend`, `cutoff` N/A, thermo-optic and electro-optic couplings; by the run: an absorbing medium at the walls.
- Library loss tangent in the wave solvers (2026-12-26): from 3 THz on, and where the study states no frequency, emw and emw-2d use `tan_delta` only when the model states it, as an `override` or by naming a set of the library file with `alternative`; a note names a library value left out. Below 3 THz, and in an emw eigen study without `shift` whose physics sets `permittivity: low-frequency`, the library value is used. A library value that is no single number (by direction, for example) gives a warning. emw-axisym takes `tan_delta` from an `override` only, at any frequency, and always needs a `shift`. The library value comes with a warning when the run frequency lies outside the range stated for the library `eps_r` or `tan_delta`. An emw eigen study without `shift` stops for a library material without an `eps_r` override, unless the physics sets `permittivity: low-frequency`. A library `kappa` that cannot be read at the wavelength gives a warning, and so does an em-modes study without `loss` in which a library material has k > 0.01 n.
- Library index in optical solvers (2026-12-26): an em-modes or emw-2d run at a wavelength up to 100 um stops when the library index of a material cannot be given there (no temperature, out of range, N/A, or no index entry) and the model states neither `n` nor `eps_r`; a library permittivity never takes its place. An emw-2d eigen study reads the library at the wavelength of its `shift`; an eigen study without `shift` and a bands study need `n` or `eps_r` stated in the model for each library material. A thermo-optic model reads index and dispersion at `Tref` where the library index depends on temperature, and at `Tref` also where the material gives no `T`.
- Heat (2026-12-26, DevLog-074), all optional. Physics settings: `conductivityOfT: true` (library k at the local temperature, inside its stated range only), `conductivity: [{select, k | along (+ rotation | axes) | axis}]` (values or expressions in the local temperature `T`), `balance`, `response: [{id, select, take, fractions + final: last | steady, T}]`, `order: 1 | 2` (1 only where heat is the one physics). Conditions: `heat-exchange` {h, T_ext} per volume, `flow` {u, stabilization: auto | off} on domains, `inlet` {T} on boundaries. Scalars: `P_source, P_flux, P_convection, P_radiation, P_exchange, P_flow, P_fixed` (into the body, W or W/m; a path without power is left out), `P_fixed_<condition>`, `P_stored`, `P_error`, `E_in`, `E_stored`, `E_error`; `start_<id>, final_<id>, time_<id>_<percent>, time_<id>_T<n>, rise_<id>`. Study `time`: `growth` (above 1, at most 2; `dt` is then the first step) and `dtMax`, read by heat and moisture. With a load or surface value that depends on time, growth needs `dtMax`, shorter than the shortest change of the load. A change shorter than a step is not seen, also with constant steps; the warning about it can miss very short or very small ones.
- Planned entries are valid in a model and stop its runs with one sentence until a solver reads them (`packages/physics/src/planned.ts`; `Registration.planned`, left out of the lists for agents and menus). Settings: eigen study `complex`.
- Magnetic fields (2026-12-26, DevLog-070): `magnetostatics` in 2D is planar (A_z, results per metre) or axisymmetric; a `frequency` study (values in Hz) solves eddy currents, peak phasors exp(+j w t). Bcs: `coil-current` with `netCurrent: true` (or the same setting on the physics) = each connected body is one solid turn with the stated net current, `turns` = number of bodies; `return-conductor` (planar), `external-field` {Bx, By | Bz}, `superconducting-film` {london_depth, thickness, current}. Property `london_depth` (m). A conductor without a condition: planar no net current, axisymmetric a closed ring. A coil domain with `sigma` in a frequency study must state `netCurrent`. Scalars `R_<coil>`, `L_<coil>`, `Rdc_<coil>`, `R_<i>_<j>`, `L_<i>_<j>`, `R_per_m`, `L_per_m`, `Rdc_per_m`, `Lkin_per_m`, `Lfilm_per_m` (planar), `R`, `L`, `Rdc`, `L_kin`, `L_film` (axisymmetric), `P_loss`, `W_m`, `I_<return>_re|_im`, `cellsPerDepth`; several frequencies: suffix `_<s>`. `R`, `L` and `Rdc` of a coil hold the return conductors too. `Lkin` = moving carriers only, in volumes and films; `Lfilm` = everything stored in the films (carriers and field inside, mu0 lambda coth(d / lambda)). Return conductors carry minus the net coil current; where a symmetry plane (straight, `magnetic-insulation` over its full length) cuts them they are at zero voltage and the plane closes the rest, with a warning that states the current. Stops: a planar conductor without a condition on a boundary with a given potential; `return-conductor` in an external field unless such a plane, along the field through the origin, cuts every return conductor. With `external-field`, `R` and `L` of the coils are left out.
- Grids of box geometries (2026-12-26, DevLog-072): `mesh.size.hmaxZ` is the largest cell size along z (default `hmax`). `mesh.refine` takes faces (`bnd:<box>.xmin` to `zmax`: cell size `h` across that face, on both sides) and boxes (`dom:<box>`: `h` along x, y and z inside), growing away from them by `size.grading` per length, neighbouring cells by at most a factor of 1.3 (so values above 0.26 act like 0.26, with a note above 0.3). The grid without `refine` is the upper limit of the cell sizes: a refinement makes no cell larger, and directions it does not act on keep their planes. `size.hmin` bounds the refinement. Refined grids have nested levels (every cell halved). Models without these entries keep their meshes. Other 3D geometries refuse `hmaxZ`.

## C4 Physics module interface (`@amp/physics`)

```ts
interface PhysicsModule {
  type: string;                          // 'heat', 'elastic', 'electrostatics', ...
  dims: Array<'1d' | '2d' | '2d-axisym' | '3d'>;
  readiness(spec: Spec, physicsId: string): { ready: boolean; reasons: string[] };
  run(ctx: RunContext): Promise<Solution>;  // ctx: spec, mesh, materials, study, progress(), signal (AbortSignal)
}
```
- Loads and coefficients given as functions (2026-12-26): a function that takes a second argument is time dependent, with or without the flag `time: true`.
- Stress-free strains (2026-12-26): input kind `stress-free-strain` with data `StressFreeStrain {coef per cell, X nodal, ref}` (`packages/physics/src/elastic/strain.ts`). The strain of a term is `coef (X - ref)`, isotropic; several terms add up, thermal expansion is one of them. Read by plane, axisymmetric and 3D elasticity and by the stationary piezoelectric group.
- Direction-dependent elasticity (2026-12-26, DevLog-072): elastic setting `crystals: [{material, x, y, z, cut, propagation, rotation}]`, two of `x`, `y`, `z` as the crystal direction along that model axis or `cut` (model y) with `propagation` (model z), `rotation` = counter-clockwise turn of the model axes about z. A listed material is solved with its stiffness tensor `C` (library or model). A model that states `C`, or the new property `compliance` (1/Pa, orthotropic S11 to S66), is solved with it also when not listed, tensor axes along the model axes. E and nu are then not needed. Plane strain needs the section to be a mirror plane of the tensor, axisymmetry a tensor that is the same in all directions around the axis; else the run stops. Stress-free strains stay equal in all directions. Library crystals that are not listed stay isotropic, with a note. A piezoelectric run takes `compliance` like `C` (orientation from the coupling); acoustic-structure and optomechanical runs stop at `compliance`.
- Supports (2026-12-26, DevLog-072): `roller` holds the normal of any flat boundary, or `normal: [..]` (needed on a curved side); coupled piezoelectric, acoustic-structure and optomechanical runs take only rollers along x, y or z. `displacement` components may be expressions of the position. Elastic setting `reactions: true` adds the scalars `R<x|y|z>_<condition>` (force of the support on the solid), `R<x|y|z>_total` and `load_<x|y|z>`: N in 3D, N/m in 2D or N with `thickness`, axial force of the full circle in axisymmetry (`z`); where two supports hold a node in the same direction, the force counts for the one listed first. A roller and a non-zero `displacement` along the same axis at the same node stop the run.
- Edges and mode names (2026-12-27, DevLog-072): layer stacks name their edges, `edg:<2D boundary>.<layer>.bottom|top` and `edg:<2D point>.<layer>`; a shorter id takes all edges below it. `fixed` and `displacement` accept them. The nodes follow from the walls and points of the mesh at every level, nothing is stored in the mesh. Edges or points in a support of a 3D solid that carry load, or that hold in an eigenfrequency study, give a note, also beside faces in one condition and in piezoelectric and acoustic-structure runs: the force and the frequencies do not converge. Solutions of solid eigenfrequency studies carry `modeNames` (optional, one plain name per mode, `''` for a mode without a simple one; absent unless the body is one box or one round bar or disc of one material, free or held at its ends or edge only) and a note with the list. In axisymmetric models `uz` of a `displacement` is the axial component (`uy` means the same; both together stop); `uz` in a 2D model and a load with a further non-zero component stop. Before, they were dropped.
- Tetrahedra (2026-12-26): the integration rule matched to the polynomial degree is the default; `setTetQuadrature('collapsed')` or `AMP_TET_QUADRATURE=collapsed` gives the former one.

## C5 Solution and run record

```ts
interface Solution {
  meshHash: string;
  fields: FieldData[];                   // { name: 'T', unit: 'K', space: 'H1P1'|'H1P2'|'NED1'|'NED2'|'DG0', components: 1|2|3, data: Float64Array, step?: number }
  steps?: { kind: 'time'|'eigen'|'freq'|'param'; values: Float64Array; unit: string };
  scalars: Record<string, { value: number; unit: string }>;    // derived values, e.g. 'K_t', 'f_TM010'
  stats: { dof: number; nnz?: number; iterations?: number; residual?: number; solver: string };
  timing: Record<string, number>;        // ms per stage: geometry, mesh, assemble, factor, solve, post
  run: RunRecord;
}
interface RunRecord {
  engine: string;            // '@amp/physics@<version>+<git short sha or "dirty">'
  specHash: string; meshHash: string;
  startedAt: string;         // ISO 8601 with offset
  platform: { runtime: 'node'|'browser'; ua?: string; cores?: number; gpu?: string; crossOriginIsolated?: boolean };
  fidelity: 'rigorous' | 'realtime';
}
```
- Added 2026-12-26. Mode studies with loss store the imaginary parts as fields `ExIm` to `HzIm`. `steps.imag?` (same length as `steps.values`) is reserved for complex eigenvalues, `angularOrders?` for the angular order of each axisymmetric mode. Heat scalar `Q_boundary`: power entering through prescribed fluxes. `stats.residual` of an elastic eigen study is that of the modes with deformation; rigid modes are in a note.
- Open resonances (DevLog-071): an emw-2d `eigen` study with a `pml` condition and `shift` (Hz) returns complex frequencies: `steps.values` = Re f, `steps.imag` = Im f (Hz, positive = decay in time for exp(+j omega t)), scalars `f_<b>`, `fIm_<b>`, `Q_<b>`, `linewidth_<b>`, `QSpread_<b>` (largest relative change of 1/Q when the layer is changed), `pmlFraction_<b>`, `fDispersive_<b>`, `QDispersive_<b>`; the resonances nearest to `shift` are taken and <b> numbers them by frequency. `QDispersive_<b>` contains the change of a library index with frequency (about a factor n_g / n), `Q_<b>` holds the index. Fewer than 3 elements per local wavelength (10 with order 1) stop the run; in a metal only the elements at its surface count, with a third of that limit. In TE the surface wave on an interface where Re eps changes sign counts as well, with the index |sqrt(e1 e2 / (e1 + e2))|; for the warning its decay into the dielectric is added. `wave2d.resonances.layerModes` lists the modes of the absorbing layer that were left out.
- Memory: a run whose estimate exceeds 1 GiB calls `progress('memory', 0, text)` before its direct factor is computed and repeats the text in `notes`.

## C6 Worker protocol (browser)

Messages to the worker: `{type:'run', id, specText, options}` and `{type:'cancel', id}`. Messages from the worker: `{type:'progress', id, stage, frac, msg, ts}`, `{type:'result', id, solution}` (typed arrays transferred) and `{type:'error', id, message, stage}`. Every message carries `ts` as an ISO string.

## C7 Operation record (`@amp/spec`, implements D3 / A4)

```ts
interface Operation {
  seq: number; ts: string;
  actor: 'user' | `agent:${string}`;
  reason?: string;                       // agent operations: required
  patch: JsonPatchOp[];                  // RFC 6902 against the parsed spec
  inverse: JsonPatchOp[];
  before: string; after: string;         // spec hashes
  validation: { ok: boolean; errors: string[] };
  invalidates: Array<'geometry'|'mesh'|'solution'|'plots'>;
  prev: string; hash: string;            // hash chain
}
```

Revert = append the inverse as a new operation. The YAML text is regenerated by comment-preserving splice; the patch is never applied by regenerating the whole file.

## C8 Eval case (`amp-eval/0`)

The schema is the one in `DevLog/research/2026-11-06-R3-eval-set-sources.md` section 2; L8 owns the loader and validator. Files: `eval/cases/<class>/<ID>.yaml`, where class is `a`, `b` or `c` and IDs are as in R3 (e.g. `SM-01`). Expected values that a script computes are written to `eval/expected/<ID>.json`, together with generator path, package versions and ISO timestamp. Each case either embeds an `amp-spec/0` model or references `sims/<id>.yaml`. Until a physics module exists, `spec` may be `pending` with `reason`.

Result record (JSONL, `logs/eval-YYYYMMDDTHHMMSS.jsonl`): `{case, target, value, ref, tol, pass, time_ms, dof, run}`.
- Reproduction setups (`packages/eval/src/repro`): schema `amp-repro/1` since 2026-12-26. Hooks get all model parameters as SI numbers, and a stated heater power that differs from the solved heat stops the run; `amp-repro/0` keeps the former behaviour. Measured values may be derived (`key: {target, expr, of}`), limits one-sided (`limit: {side: below}`). Every solve file holds its peak memory.
- Regression against frozen results: `node packages/eval/src/regress/cli.ts daily | merge | stage | moved | accept | snapshot | verify [paper ...]`, data in `validation/paper-regression/`. `accept` makes the numbers of a run the reference, with a reason; frozen files stay.
- `extract: {kind: join, of, arms, expr, unit?}` in a reproduction setup: one target from several solves (DevLog-075).
- Optional `peak_mb` in each target line, in the case result and in `run` of a measured record: largest memory of the process while the case ran. Per case only when each case has its own process.

## C9 Real-time kernel interface (`@amp/rt`)

```ts
interface RealtimeKernel {
  id: string; fidelity: 'realtime';
  init(device: GPUDevice, params: Record<string, number>, grid: { nx: number; ny: number; nz?: number; dx: number }): Promise<void>;
  step(n: number): void;                  // encodes n steps into the queue
  view(): { texture?: GPUTexture; buffer?: GPUBuffer; unit: string; range: [number, number] };
  readback(name: string): Promise<Float32Array>;   // used by eval gates
  dispose(): void;
}
```

A CPU reference implementation of the same kernel, small grids only and runnable in Node, exists for every kernel so the eval harness can gate it without a GPU.

## C10 Results model (`results` in amp-spec/0)

Authority: `packages/spec/src/results.ts` (zod schema built into the spec schema, cross-reference checks, expression vocabulary, reader helpers); design in DevLog-023 s.3, lane log DevLog-025. This section is a summary.

```yaml
results:
  datasets:    [ {id, type: solution | cutpoint | cutline | edge | cutplane | revolve | mirror | array | join, data (join: a, b), ...} ]
  evaluations: [ {id, data?, steps?, items: [ {id, type: point | global | integral | average | max | min | measure, ...} ]} ]
  tables:      [ {id, from: <evaluation group>, orient?: rows | columns} ]
  plots:       [ {id, type: plot1d | plot2d | plot3d, data?, steps?, items: [...]} ]
```

- Every node: `id` (one namespace with the whole spec, so `@id` patch paths work: `/results/plots/@pg/items/@surf/expr`), `label?`, `enabled?` (false: the node and its readers are not computed). Datasets, plot groups and all items are discriminated by `type`; evaluation groups and tables have no `type`.
- `data` names a dataset everywhere, except on a `solution` dataset, where it names a study. Items without `data` use their group's.
- `steps`: `all | first | last | <index> | [indices] | {values, unit}`; absent = all steps of the source. Indices always count the stored steps of the root study's solution (not the positions inside a dataset's own `steps`); an item's `steps` replaces its group's, a group's replaces its dataset's. `{values, unit}` must be in s for time studies and Hz for frequency studies.
- Exports: not in the schema (no export of any kind, DevLog-023 s.5.1); the key `exports` is reserved and rejected as an unknown key until an export stage adds it.
- Deferred kinds (added later as additive changes): datasets surface, grid, parametric curve / surface, sector; cut-line `parallel`; plot groups polar, smith; attributes filter, transparency; join ops other than `difference`.

Datasets (shape = dimension of the data / number of coordinates):

| type | source | shape | key fields |
|---|---|---|---|
| solution | a study | geometry dim / dim (axisym kept); carries geometry entities | `steps?` |
| cutpoint | domain-like or cutplane | points | `points: [vector m]` (length = coordinates of the source) |
| cutline | 2D / 3D domain-like or cutplane | line | `from`, `to` (vector m), `n?` (absent = element-crossing points) |
| edge | solution or join of solutions (entities) | line | `select`: `bnd` curves in 2D, `edg` in 3D |
| cutplane | 3D domain-like | surface in 3D | `point` (3), `normal` (3, dimensionless), `offsets?` (m) |
| revolve | axisymmetric domain-like | volume in 3D | `start?` (rad, absent = 0), `sweep` (0 < sweep <= 2 pi), `layers` |
| mirror | dim >= 2 | as the source, no entities | `planes: [{point?, normal}]` (1-3), `parity?: {<physics>[.<field>[.<comp>]]: [+-1 per plane]}` (a whole physics: its magnitudes stay even) |
| array | domain-like, not itself an array | as the source, no entities | `copies` (one count per direction), `offsets?` (absent = the periodic pairs), `phase?` |
| join | two datasets of one shape | as `a` | `a`, `b`, `op: difference` |

"Domain-like" = dimension equal to the number of coordinates (solution, and array, revolve, mirror / join of those). A chain is evaluated by mapping its points to the solved mesh (DevLog-087); a dataset on a `join` has no values yet. Dataset chains are acyclic.

Items and the datasets they accept:

| item | dataset |
|---|---|
| evaluation `point` | cutpoint |
| evaluation `global` | any (module scalars of its root study; no coordinates) |
| evaluation `integral`, `average`, `measure` | solution / join with `over` (required, explicit selection), or a line, surface or volume dataset without entities (cutline, edge, cutplane, revolve, mirror) and without `over` |
| evaluation `max`, `min` (`method`: nodal, quad, points or lattice; required) | as integral, and also cutpoint |
| plot1d `linegraph` (`x`: `arc` or an expression) | any line dataset (cutline, edge; a 1D solution) |
| plot1d `pointgraph` | cutpoint |
| plot1d `global` | any |
| plot1d `tablegraph` | a table (`columns?` = its evaluation items) |
| plot2d `surface contour arrow streamline maxmin mesh deformation height` | 2D dataset (solution 2D / axisym, cutplane, mirror / join 2D) |
| plot2d `point` | cutpoint in the group's space |
| plot2d `line` (`select?: bnd`), plot3d `line` (`select?: edg`) | solution / join with entities |
| plot3d `surface slice isosurface volume arrow streamline maxmin mesh deformation` | 3D dataset (solution 3D, revolve, mirror / join 3D) |

A plot2d / plot3d group needs `data` of its dimension; plot1d groups have optional `data`. `deformation` and `height` are attributes of their group. Plot `maxmin` items require `method` too (each max / min states its method).

Expression vocabulary (result expressions, `ResultExpr`):

- Field and module-scalar names `<physics id>.<name>`, with an optional component `.x .y .z` (`.r .phi .z` on axisymmetric models). The physics must be solved by the root study of the dataset. Bare field names are not accepted (the migration prefixed them). A physics id with `-` cannot be named (the expression grammar reads `-` as minus): use ids without `-` for physics that results refer to.
- Params and `pi`; coordinates in m: `x y r` (2D), `r z` (axisymmetric), `x y z r` (3D; `r` = sqrt(x^2 + y^2) on planar models); `t` (s) only on time-study datasets; no coordinates in `global` items.
- Functions: those of `@amp/core/expr` (abs real imag conj sqrt exp log log10 sin cos tan atan2 min max if) and `d(f, v)`, the derivative of f along the coordinate v, evaluated per element (discontinuous across elements; @amp/post rewrites it before compiling).
- Units: an expression without field names is dimension-checked against its `unit`. Field units are not in the registry yet, so expressions that name fields are checked only when a `resultDims` resolver is injected (`ValidateOptions.resultDims`); otherwise the evaluator (@amp/post) checks them. Not unit-checked at all in the spec yet: `integral` (unit = expression x m^k) and `measure` (m^k), whose k depends on the selection kind and the axisymmetric weight, and the vector items `arrow`, `streamline`, `deformation`.

Values and artifacts:

- Values are never stored in the spec. Tables, evaluation values, sampled arrays and plot data live in session memory only (DevLog-023 s.5.1 Q2).
- An artifact is keyed by `artifactKey(nodeHash, runId)`. `resultNodeHash(spec, id)` = sha-256 of the canonical JSON of the node, everything it reads (its group's defaults, its items, the dataset chain, a table's evaluation group) and the params those reference. `runId(run)` = sha-256 of the canonical C5 RunRecord.
- Edits under `results` invalidate stage `plots` only (C7). `changedResultNodes(before, after)` lists the nodes to recompute (dependents follow through the hashes).
- Honesty rules carry over (DevLog-023 s.3.1): a plot is drawn only on its own mesh; stale or coarse results are badged; eigenmodes are drawn normalized; each max / min states its method; range rules are stated; unavailable is never shown as a value.

## C11 Couplings (multiphysics; DevLog-029 s.3.1, 2026-11-07)

Spec (C3, unchanged keys): `couplings: [{id, type, from: <physics id>, to: <physics id>, settings?}]`; the study lists every physics it solves (`studies[].physics`). All physics of a study share one mesh; each physics keeps its own `select`.

Coupling types (registered with `kind: 'coupling'`, `for: [from type, to type]`; owner in brackets):

| type | from -> to | kind | carries |
|---|---|---|---|
| `joule-heating` [MC] | currents -> heat | sequential | per-cell Q = J . E (W/m^3) |
| `thermal-expansion` [MC] | heat -> elastic | sequential | nodal T, `settings.Tref` (quantity, K) |
| `thermo-optic` [MO] | heat -> em-modes | sequential | nodal T, per-material dn/dT (property `dndT`, 1/K), `settings.Tref` |
| `electro-optic` [MO] | electrostatics -> em-modes | sequential | nodal V (E = -grad V at quadrature points); Pockels tensor (material property `r_eo`, m/V); output dneff/dV, VpiL |
| `piezoelectric` [MT] | elastic -> electrostatics | monolithic | coupled u, V (eigen, stationary, frequency) |
| `acoustic-structure` [MT] | elastic -> acoustics | monolithic | coupled u, p (eigen) |
| `optomechanical` [MOM, DevLog-034] | elastic -> emw-axisym | monolithic | both eigen solutions (optical E_rphiz, mechanical u) on one meridional mesh; outputs g0 / gOM per optical x mechanical mode pair (`g0_<i>_<j>`, `g0MB_`, `g0PE_` in Hz as g0 / 2 pi; `gOM_`, `gOMMB_`, `gOMPE_` in Hz/m), `meff_<j>`, `xzpf_<j>` |

```ts
// packages/spec/src/types/physics.ts (MC adds)
interface CoupledInput { coupling: string; from: string; kind: string; data: Record<string, unknown> }  // kind = coupling type
interface RunContext { /* C4 */ inputs?: CoupledInput[] }                 // filled by the driver for downstream physics
interface FieldData { /* C5 */ physics?: string }                          // physics id; set by the driver on merged solutions
// packages/physics/src/couplings/core.ts (MC)
interface CouplingImpl {
  type: string; from: string; to: string;                                  // physics types
  kind: 'sequential' | 'monolithic';
  map?(a: { up: Solution; upId: string; down: RunContext; node: CouplingNode }): CoupledInput;           // sequential
  run?(a: { ctx: Record<string, RunContext>; node: CouplingNode }): Promise<Solution>;                   // monolithic
}
export async function runStudy(prep: RunContext, opts?): Promise<Solution>;  // driver (MC): topological order, merge
```

Rules:
- `runStudy` with one physics and no couplings is exactly the old single-module run (same Solution, no tags required).
- Merged Solution: fields carry `physics`; scalars keyed `<physics id>.<name>` when the study has more than one physics (also kept unprefixed when the name is unique); `stats`/`timing` keyed per physics; `run` is one record.
- Post resolves `<physics id>.<name>` against `FieldData.physics` (untagged fields belong to the study's single physics).
- A coupling node whose implementation is missing is a readiness reason, never a silent skip.
- Each lane registers its coupling types from its own file (`couplings/core.ts`, `couplings/photonic.ts`, `couplings/twoway.ts`); `couplings/index.ts` (MC) concatenates `CORE_COUPLINGS`, `PHOTONIC_COUPLINGS`, `TWOWAY_COUPLINGS`, `OPTOMECH_COUPLINGS` (MOM, `couplings/optomech.ts`) and the matching `*_REGISTRATIONS` (and `CORE_NEEDS`, `PHOTONIC_NEEDS`, `OPTOMECH_NEEDS` into `COUPLING_NEEDS`).
- Added 2026-12-26. `thermal-expansion` and `thermo-optic` take `time` (s): which step of a transient heat solution they read; default the last, named in a note; a time outside the run is an error. `thermo-optic` with `power` compares it with the solved heat and stops above 1 % difference; `checkPower: false` only reports it.
- Physics `semiconductor` (`packages/physics/src/semi`, 2d and 2d-axisym, steady state, first-order triangles; DevLog-069): settings doping [{select, type donor | acceptor, N}] (domains named there are semiconductor, the others insulators), ni, mobility {kind constant | low-field | field, alternative, fieldAlternative, donor, mu_n, mu_p}, recombination [{kind srh, alternative, tau_n, tau_p, Et}] (no default lifetime), constants {q, kB, eps0}; bcs contact {V}, gate {V, workFunctionShift}. Fields psi, n, p, phi_n, phi_p, N_net, rho, E; scalars V_, psi_, I_, Q_, C_ + contact id (per metre depth in 2d, current positive into the device), E_max, n_i, V_t. C_ is Im(Y)/omega at the contact in the limit of low frequency (it can be negative at strong injection), Q_ the stored charge (all carriers of the kind of the contact plus displacement charge); the slope of Q_ is C_ only without injection. Laws come from the `models` block of the material at its temperature T.
- Planned: couplings `carriers-to-index` (semiconductor to em-modes) and `section {point, x, y}` of `thermo-optic` for the plane of the mode cross-section in a 3D heat model.
- `moisture-swelling` (moisture to elastic): free strain `beta_moisture` `C_sat` (w - `w_ref`), added to the thermal one. Settings `w_ref` (required), `time` (s; default the last stored step, named in a note), `concentration`: `local` (default) or `mean` (volume mean of each domain). Not in eigen studies. In a time study the solid is solved once, at `time`; stress against time is a sweep over `time`. Two of these couplings from the same moisture physics into the same solid stop the run; `beta_moisture` in a solid domain that no feeding moisture physics covers gives a note.

## C12 Views (what a picture of the model shows; DevLog-086, 2026-12-27)

Authority: `packages/spec/src/view.ts`, `view-elements.ts` (the parts without zod, for workers). Additive: a model without views is drawn as before. Display only: an operation that touches only views makes no mesh and no solution stale.

```yaml
views:
  geometry: <view>
  mesh:     <view>
results: {plots: [ {type: plot2d | plot3d, ..., view: <view>} ]}
# <view>, every key optional
{camera: {from: iso | top | bottom | front | back | left | right | [x, y, z], at: [fractions of the model box], zoom: 1 = fitted, projection: perspective | parallel},
 base: all | none, hide: [entities], show: [entities], rest: none | outline | faint,
 highlight: [entities], highlightColor: "#rrggbb",
 elements: {where: "fx < 0.5 || z > 1[mm]", of: [dom ids]}, color: quality | domain | plain, grid, axes, undeformed}
```

- Entities: `dom:`, `bnd:`, `pnt:` ids; an edge or point without a name = the faces that meet there, `edg bnd:a ^ bnd:b`, `pnt bnd:a ^ bnd:b ^ bnd:c`, `~k` = k-th piece. A hidden body takes its own faces with it, a face its edges, an edge its points; `show` brings one back on its own.
- `elements.where`: x, y, z (m), fx, fy, fz (0 to 1 over the model box) at the centre of the element, and params; whole elements are kept or left out.
- An id whose geometry feature is gone is a `notice`: the model stays valid. `validateSpec().ok` is false only for issues that are not notices.
- Plot item `farfield` (plot1d, alone in its group): `quantity: directivity | gain | realizedGain | rcs` of `sol.wave3d` (C5) over all directions at the last of the chosen steps, drawn by the same pattern view.
- `tablegraph` takes `as: pattern`: one column over two swept angles (theta from z, 0 to 180 deg; phi from x to y) as a surface in 3D. A far field from elsewhere is drawn with `apps/web/src/lib/results/PatternPlot.svelte` from `{theta, phi (rad), v[i * phi.length + j]}`.

## Changelog

- 2026-12-27 14:15 PST, viewer lane: C12 views added; `as: pattern` of a table graph; notices no longer make a spec invalid (DevLog-086).
- 2026-11-07 08:3x PST, coordinator: C11 couplings added (DevLog-029). Owners: MC = DevLog-031, MO = DevLog-032, MT = DevLog-033.
- 2026-11-07 08:46 PST, from MC (DevLog-031), C11 as implemented (additive; no rename of C11 names):
  - Types: `CoupledInput`, `RunContext.inputs?`, `FieldData.physics?` as in C11; also `Solution.stats.byPhysics?` (per-physics stats of a merged solution, keyed by physics id, `a+b` for a monolithic group).
  - `runStudy(prep, opts?: {studyId?, modules?, couplings?, progress?, signal?})`; also exported: `studyReadiness(spec, studyId?, opts?) -> {ready, reasons, order}` (module readiness + coupling checks; used by the web runner) and `planStudy`. Couplings take part when `to` is solved by the study; `from` not solved = readiness reason.
  - Merged Solution: timing keys `<physics id>.<stage>` plus stage sums, the prepareRun stages once, `<physics id>.couple` for the map time; `stats.solver` = `<pid>: <solver>; ...`; `run` = the first physics' record with the driver's `startedAt`; at most one distinct `steps` among the physics (else an error); `notes` concatenated (de-duplicated, not prefixed); `normalization` merged as `<physics id>: <text>` per solve group (ids joined by `+` for a monolithic group), groups joined by `; ` (as amended in the 2026-11-07 audit-fix entry).
  - Monolithic `run()` results: untagged fields are tagged `node.from`; scalar keys not starting with one of the group's physics ids are prefixed `node.from`.
  - `thermal-expansion` settings key is `Tref` (C11), replacing the provisional seed's `T_ref`. Elastic cells outside the heat domain get alpha 0 (noted). `joule-heating` data: `{Q: Float64Array per cell}`; `thermal-expansion` data: `{alpha per cell, T nodal, Tref, notes}`.
  - New physics `currents` (2d, 2d-axisym, 3d) with BCs `ground`, `potential`, `terminal` (`V` or `I`), `insulation`, scoped to `currents`; `sigma` resolved by prepareRun. prepareRun resolves materials for the union of the physics types of the chosen study and takes an optional `studyId`.
  - `@amp/post`: `fieldOf(sol, name, step?, physics?)`; `sample` takes `physics` or a `<pid>.<name>` field; a bare field name carried by several physics is an error.
- 2026-11-07 09:2x PST, from MC (DevLog-031 s.6; requests of MO DevLog-032 s.4.1, MX DevLog-035 s.6, MT DevLog-033 s.5):
  - Registry: `physicsRegistry()` = wave-1 seed, then `registerMaterialProperties` (@amp/materials; seed bounds kept), then the @amp/physics registrations; a property both register (MT's `C`, `e_piezo`, `eps_r`) is merged (tensor symmetries unioned, scalar allowed when either allows it) and marked settled (not provisional). @amp/materials `C` takes cubic, hexagonal-6mm, tetragonal-4mm, trigonal-3m; new property `e_piezo` (C/m^2; 6mm, 4mm, 3m); `PropertyDef.components` per symmetry; `tensorMatrix(sym, c, prop?)` with the matrix forms of `@amp/physics` `coupled/tensors.ts`.
  - Registrations: elastic dims + `2d-axisym`, `settings.model` + `axisym` (checked against the geometry space); electrostatics dims + `3d`; em-modes `settings.crystals`; currents `settings.outOfPlane {Ez | V + length | I}` (2D section driven along z); `RESULT_NAMES` heat + `Q_total`, elastic + `srr sphi srz f_<k>`, em-modes + the coupled names of MO, currents + out-of-plane scalars, `piezoelectric`, `acoustic-structure`.
  - `CouplingImpl.readiness?(spec, node): string[]`; `studyReadiness` skips the single-module readiness of physics in a monolithic group and calls the coupling's. A study whose solve groups would produce more than one step set (e.g. electrostatics with several terminals + em-modes) is a readiness reason. `COUPLING_NEEDS` = core + `PHOTONIC_NEEDS`.
  - prepareRun: tensor overrides and library tensors flattened to `rec['<prop>.<component>']` (SI); library `n`, `dndT` at the mode-study wavelength, `dndT` at the thermo-optic `Tref`; coupling needs pulled (thermo-optic `dndT`; optional `r_eo`, piezo `C`, `e_piezo`, `rho`: no note when absent); elastic `rho` in eigen studies and acoustic-structure groups.
  - Heat scalar `Q_total` (integral of the volume sources; W/m in 2D planar, W otherwise; only when a volume source exists). `@amp/post` `fieldOf`: a step-less field of one physics in a merged solution holds for every step of the other physics.
- 2026-11-07 08:51 PST, from MO (DevLog-032), C11 photonic couplings as implemented (additive):
  - Property names are the registered `@amp/materials` names `dndT` (1/K, scalar or uniaxial perp / par) and `r_eo` (m/V, trigonal-3m r13 r22 r33 r51); C11's `dn_dT` reads `dndT`.
  - `thermo-optic` (heat -> em-modes) settings: `Tref` (K, required), `power` (W/m, optional: heat input per length of the 2D heat solution; enables Ppi), `crystals` (optional). Data: `{T nodal (Tref outside the heat domain), space, Tref, power?, powerSource?, crystals?, notes}`.
  - `electro-optic` (electrostatics -> em-modes) settings: `armB: none | mirror | ideal` (required: the push-pull convention is stated, never assumed), `mirrorX` (m, for mirror), `terminal` (an electrostatics terminal id: its 1 V solve) or else the `V_applied` solve with `voltage` (V) or V_t = max(V) - min(V), `direct` (boolean, default true), `crystals`. Data: `{V nodal, space, Vt, VtSource, armB, mirrorX?, direct, crystals?}`.
  - `crystals: [{material, cut, propagation, rotation?}]` (lab y = film normal = crystal `cut`, lab z = `propagation`, rotation = CCW rotation of the lab frame about z; eo-modulator-atlas E2 frame). Accepted in either photonic coupling's settings and in em-modes `settings.crystals` (the latter needs MC to add the key to the em-modes registration).
  - em-modes reads `RunContext.materials` flat keys `n` | `n.perp`, `n.par` (uniaxial, needs a crystal) | `eps_r`; `dndT` | `dndT.perp`, `dndT.par`; `r_eo.r13` .. `r_eo.r51` (requested from MC: prepareRun flattens tensor values to `<prop>.<component>`).
  - em-modes result names added by the coupled path (per mode k; unprefixed copies for k = 0): `neff0_<k>`, `dneff_<k>` (direct), `dneffPert_<k>` (first order), `dphidz_<k>` (rad/m), `Ppi_<k>` (W); `dneffdV_<k>` (1/V, first order, arm A), `dneffdVdirect_<k>` (central difference of two re-solves), `dneffdVB_<k>` (arm B), `VpiL_<k>` (V*m, lambda / (2 |dn_A/dV - dn_B/dV|), V = full terminal voltage V_t), `VpiLsingle_<k>` (V*m, lambda / (2 |dn_A/dV|)). Conventions in `packages/physics/src/modes/coupled.ts` header.
  - `photonic.ts` exports `PHOTONIC_NEEDS` (`thermo-optic`: to `dndT`) for `COUPLING_NEEDS`.

- 2026-11-07 09:10 PST, from MT (DevLog-033), C11 two-way couplings and solid modal / axisym elastic as implemented (additive):
  - `elastic`: eigen study -> solid modal analysis (plane stress / strain, 3D, axisym); `settings.model` gains `axisym` (default on an axisymmetric mesh) and the physics dims `2d-axisym` (the registration change is requested from MC, DevLog-033 s.5 R1). Eigen outputs: `u` per step, `steps {kind: eigen, Hz}`, scalars `f_<k>` (0 for the motions that the supports leave free, also in coupled runs; a note when rounding limits the lowest frequencies of a slender body, an error when it leaves them uncertain), `Solution.normalization` set by the solver. Axisym stationary outputs: `u` (u_r, u_z), `srr`, `szz` (axial), `sphi`, `srz`, `mises`, `s1..s3`, `mises_max`, `u_max`; thermal input as the planar models.
  - `piezoelectric` (elastic -> electrostatics, monolithic): orientation by `settings.crystals` (the em-modes / electrostatics `crystalsSchema`: per material cut / propagation / rotation, merged with the electrostatics physics' crystals; user-facing) or `settings.euler` (advanced: 3 angles, ZXZ, R = Rz(phi) Rx(theta) Rz(psi) maps crystal-frame to model-frame components, every material); exactly one (amended 2026-11-07 09:17 PST, coordinator decision). Electrodes from the electrostatics BCs: `ground` V = 0, `potential` V fixed (homogeneous in eigen), `terminal` = floating electrode (one DOF, net charge 0: open circuit), `zero-charge` natural. Eigen and stationary studies; 3d and plane-strain. Outputs: `u` (tag = from), `V` (tag = to, NaN off the dielectric), eigen `f_<k>`, `V_<terminal>_<k>`; stationary `V_<terminal>`, `Q_<electrode bc id>` (C, C/m in 2D; `Q_ground` for the ground set), `u_max`.
  - `acoustic-structure` (elastic -> acoustics, monolithic): unsymmetric u-p form, eigen only; wet interface = faces shared by elastic and acoustics cells; acoustics walls `sound-hard` or `pressure` (p = 0). Outputs `u` (tag = from), `p` (tag = to, NaN off the fluid), `f_<k>`; a closed cavity gives an f = 0 pair.
  - Material properties registered (provisional, until `@amp/materials` adopts them): `C` (Pa, tensor only: `hexagonal-6mm` C11 C12 C13 C33 C44; `tetragonal-4mm` + C66; `trigonal-3m` C11 C12 C13 C14 C33 C44; `cubic` C11 C12 C44), `e_piezo` (C/m^2, tensor only: `hexagonal-6mm` / `tetragonal-4mm` e15 e31 e33; `trigonal-3m` e15 e22 e31 e33), `eps_r` gains the `uniaxial` tensor form (perp, par; as in `@amp/materials`; piezoelectric materials give the clamped eps^S). Matrix forms and axis conventions: `packages/physics/src/coupled/tensors.ts` header. The couplings read tensor overrides from the spec or the flattened `<prop>.<component>` keys of `RunContext.materials`; a solid without `C` uses its isotropic E, nu.
  - `CouplingImpl` objects of MT carry an optional `readiness(spec, node): string[]` (requested as part of the interface, DevLog-033 s.5 R3).
  - 2026-11-07 09:38 PST additions: elastic `fixed` accepts `pnt:` selections (nodes from `Mesh.pointNode`); new elastic BC `displacement` (`bnd` / `pnt`, settings `ux`, `uy`, `uz`, any non-empty subset); `roller` on a point is an error. Elastic on hex8 is an error; 3D box-union hex8 meshes are split into tet10 by `elastic/hex2tet.ts` `hexToTet10` (call site in prepareRun requested from MC). Acoustic-structure solutions carry `detail.closedRegions` and a note: each closed fluid region (no p = 0) adds one f = 0 mode of the u-p form.

- 2026-11-07 10:21 PST, coordinator, audit fixes (fresh-context audit of the uncommitted multiphysics work; applied by lane FC, DevLog-035 s.13):
  - C11 table: `optomechanical` row added (elastic -> emw-axisym, monolithic, carries both eigen solutions; g0 / gOM per mode pair; owner MOM, DevLog-034). Thermo-optic property name `dndT` (was `dn_dT`). Electro-optic carries the nodal V of the electrostatics solve, E = -grad V evaluated at the quadrature points (was "E field per cell").
  - Rule: `couplings/index.ts` also concatenates `OPTOMECH_COUPLINGS` / `OPTOMECH_REGISTRATIONS` (and `OPTOMECH_NEEDS` into `COUPLING_NEEDS`).
  - Merged Solution (`packages/physics/src/driver.ts`): `notes` are concatenated and de-duplicated, not prefixed; only `normalization` is prefixed (`<physics ids joined by +>: <text>`, groups joined by `; `). The 08:46 MC entry is corrected accordingly.
  - prepareRun: library `n` and `dndT` are evaluated at the mode-study wavelength also for single-physics mode studies (not only in coupled studies), so wavelength-dependent library values can differ from the earlier lambda-free evaluation (`prepare.ts`).
  - Electro-optic one-terminal limit: the coupling uses one electrostatics solve, so the `from` electrostatics physics must have exactly one terminal condition (`settings.terminal` selects its 1 V solve; absent = the applied-potential solve); more than one terminal is a readiness reason (`studyReadiness`), since several terminals give one solve per terminal (param steps) that the coupling cannot use.

- 2026-11-06 15:3x PST (before commit 3698b3f), adopted from L7a (DevLog-006 s.5) and L8:
  - `eval/schema/amp-eval-0.schema.json` (owned by L8) is now authoritative for C8, including `spec`, `metric_id`, `gate`, `expected`, `field_reference`, structured `tolerance.rule`/`norm`, and `budget_s.native`.
  - The expected-value file format is `amp-eval-expected/0`, for all lanes.
  - New reserve case IDs use 21-39 for class a, 41-59 for class b and 61-79 for class c.
  - CP-05 (electro-osmotic slit) is class a and is filed by L7a only.
  - Rule targets that need a sequence (mesh levels, radii) report `pending`, not `fail`, when given a single value.
- 2026-11-06 15:2x PST: tsconfig.base `lib` = ["ES2023"]; packages add DOM or WebWorker themselves, never both (from L1).
- Open: affine temperature units (`degC`) in `@amp/core/units`, requested by L1 and L7a; to be decided in the core v1 pass.
- 2026-11-06 15:4x PST (before commit 79f9e87), adopted from L2 (DevLog-003 s.5):
  - C3 detail is now authoritative in `packages/spec` (zod schema, exported JSON Schema). The C3 text above is a summary only.
  - C7 gains the fields `kind`, `target`, `text`, `textHash` and a genesis line; the authoritative definition is in `packages/spec/src/types/`.
  - Shared C2/C4/C5/C6/C7 types are published in `packages/spec/src/types/`. Lanes drop their `contract-shim.ts`.
  - C1: `zod` (4.6.7, MIT) is an approved runtime dependency of `@amp/spec`.
  - Registry: physics, BC, study, feature, coupling and material-property types are registered by name. The seed in `packages/spec/src/provisional/wave1.ts` is provisional; L4 (physics) and L3 (features) replace it.
  - `degC` is handled in the spec layer for now.
- 2026-11-06 15:4x PST, from L7b: physics tag `solid-nonlinear` to be added (L8). Class-b `source` sub-keys to be documented in the schema (L8).
- 2026-11-06 15:5x PST, adopted from L6 (DevLog-005 s.7):
  - C9 gains the optional members `grid`, `views`, `setView`, `setParams`, `paint`, `overlay` and `info`, defined in `packages/rt/src`.
  - The grid gains an optional `lengthUnit` (Gray-Scott uses model units).
  - Eval readback names are listed in DevLog-005 s.7; L8 may wrap the `@amp/rt` gates directly.
- 2026-11-06 16:0x PST, coordinator decisions on L3's requests (DevLog-004 s.5):
  1. L3's optional C2 fields move into `@amp/spec` types in the contracts-v1 pass at the end of wave 1. Until then they live in `@amp/mesh` and are documented there.
  2. Mixed facet shapes: `facets2` stays for wave 1. Contracts v1 changes C2 `facets` to an array of blocks `{type, conn, boundary}[]`, and the migration happens in one pass across mesh, physics and web.
  3. `Mesh.tagHash` (optional) is added, hashing entity tags and boundary assignment. RunRecord gains an optional `tagHash`. `hash` keeps its meaning (geometry + connectivity).
  4. Approved: `zod` and `@amp/spec` as dependencies of the `@amp/geom/spec` and `@amp/mesh/spec` subpaths only. Core geom/mesh stays free of the spec dependency.
  5. `mesh.size.grading` = maximum ratio of size growth per unit distance (L3 mapping), to be documented in the spec schema description (contracts v1).
  6. Selections match split pieces: selecting `dom:X` selects every `dom:X#k` (expansion via parent links). Readiness messages report the expansion so the user sees which pieces were included.
- 2026-11-06 16:0x PST, adopted from L8 (DevLog-009 s.7):
  - `yaml` is approved as a runtime dependency of `@amp/eval`, which now also depends on `@amp/spec` (workspace).
  - C4 gains `prepareRun(spec, caseCtx)` on the physics package export (module registry `modules` plus `prepareRun`). L4 implements it.
  - C5: `@amp/post` exports `sample(solution, field, points)` returning values at points, used for probe and field targets. L4 implements it.
  - Units not yet supported: `lbf` and non-SI length units in case statements. Cases restate them in SI (L7a: SM-21).
- 2026-11-06 16:0x PST, from the L2 audit (DevLog/audits/2026-11-06-L2-spec-audit.md): operation log v1 work (id-anchored array paths, guarded inverses, replay recomputes derived fields, external head hash) is assigned back to L2. It is a dependency of L9 (agent).
- 2026-11-06 16:1x PST, from L7c (DevLog-008):
  - The rights tags `copy_with_attribution` and `reference_by_hash` are accepted.
  - FL-61 (Turek-Hron CFD1) stays class c: the values come from the FEATFLOW software benchmark pages.
  - A dataset adapter (The Well / PDEBench: start from the stored frame, integrate, VRMSE/nRMSE against our own convergence floor) is assigned to L8 in a later pass. Dataset targets stay `gate: false` until then.
  - validation/ gains devsim 2.11.2, requests, h5py and jsonschema.
- 2026-11-06 16:1x PST (commit 8249307), adopted from L2 audit corrections (DevLog-003 s.7):
  - C7 is now `amp-oplog/1`: `@id` path tokens for array elements, guarded inverses including an `absent` op, per-op effect tracking, revert rules, `coalesced` ops for slider drags, and a replay that recomputes inverse, validation, invalidations and the agent-reason rule. v0 logs do not replay (none exist outside tests).
  - C5 RunRecord gains an optional `oplogHead`, the head hash of the operation log stored outside the log.
  - Spec quantities must be finite, with physical bounds (sizes > 0, absolute T >= 0 K, emissivity 0..1). L4 reviews the property bounds.
  - Keys `__proto__`, `constructor` and `prototype` are rejected everywhere.
- 2026-11-06 16:15 PST, from the L8 audit (B5): the canonical signatures are L4's implementation, and L8 adapts to them. `@amp/post` `sample(solution, mesh, field, points, component?)`; `@amp/physics` exports `modules`, `registry` and `prepareRun` as defined in `packages/physics/src/index.ts` / `spec-adapter.ts`. The C4/C5 text is corrected in the contracts-v1 pass. Target lookup is by `metric_id` (slug grammar `[A-Za-z][A-Za-z0-9_.+-]*`, L7a), never by free-text `quantity`.
- 2026-11-06 16:16 PST, C2 entity-ID grammar decision (L2/L3):
  - Fragment overlap pieces use `&` (e.g. `dom:a&b`), and the spec grammar accepts it.
  - Layers are dotted sub-entities `.L<k>` (e.g. `dom:stack.L3`), not `@`: `@` is reserved for operation-log array-element tokens.
  - Split suffixes `#k` may repeat (up to 8 levels).
  - The one canonical resolver is `resolveEntityIds(table, kind, ids) -> {indices, unknown}` from `@amp/geom`. It never throws, and matches the exact id, split pieces at any depth, and parent links. `@amp/spec` `checkSelections` takes it injected.
- 2026-11-06 16:21 PST, from L10 materials (DevLog-013 s.5):
  - C1: zod 4.6.7 and yaml 2.9.1 are approved for `@amp/materials`.
  - `@amp/materials` owns the material-property types, including C, G, r_eo, mu, rho_e and dndT. L4 does not re-register them.
  - Queued for contracts v1 (L2 scope): a tensor override form in spec materials; basis vocabulary gains `paper_model_input` and `reference_correlation`; `materials/<id>` refs checked against library ids.
- 2026-11-06 16:21 PST, rights-tag vocabulary (from the L7c audit). The authoritative enum is in eval/schema (L8), defined as:
  - `cite_value`: numeric values cited with locator only.
  - `copy_with_attribution`: the licence permits copying source files into the repo, with licence and attribution kept.
  - `reference_by_hash`: data not redistributed; referenced by URL + revision + hash (the hash is required).
  - `copy_text`: verbatim prose allowed (rare; licence must permit derivatives).
  Same licence means the same tags (e.g. Code_Aster GPL-3.0 test files: `copy_with_attribution` in both SM-21 and SM-61). Other tags in use must be mapped to these four or added with a definition.
- 2026-11-06 16:27 PST, from L4 (DevLog-010 s.5):
  - zod 4.6.7 and `@amp/materials` are approved as dependencies of `@amp/physics`.
  - Readiness has no mesh, so mesh warnings go into `prepareRun` notes (accepted).
  - `sample()` keeps the mesh argument (already canonical).
  - Assigned to L2: expression BCs, T0 and time settings, physics-scoped BC types, material tensor overrides.
  - Assigned to L3: nested `refineUniform` and a curved tet10 cylinder mesher.
  - Assigned to L8: Richardson fallback on non-nested meshes.
  - Deferred to after M2: the C2 facet-block change; `facets2` stays until then.
- 2026-11-06 16:32 PST, metric-naming rule (from the L8 audit fixes):
  - Physics modules publish a documented result vocabulary (`RESULT_NAMES` in `@amp/physics`): `<physics>.<quantity>` (e.g. `acoustics.eigenfrequency`, `elastic.mises_max`, `heat.T`), with arrays for eigen and sweep results. Module-local names like `f_0` are not part of the contract.
  - Eval targets keep a case-level slug `metric_id` and map to engine output through `extract: {result: <RESULT_NAME>, index | at | select, reduce?}`. The mapping lives in the case, not in the module.
  - `sample` signature as implemented by L4: `sample(sol, field, points, {mesh})`. This changelog entry supersedes the 16:15 text.
  - Rights tag `cite_values` (plural, already used by 85 cases) is canonical, superseding `cite_value` in the earlier entry.
- 2026-11-06 16:38 PST, from L5 (DevLog-011 s.5):
  - C6 gains the worker messages `mesh` and `unavailable`, and the run options `meshScale`, `meshOnly` and `case` (defined in apps/web; to be moved to `@amp/spec` types in contracts v2).
  - C1: `three` 0.187.0 is approved as a runtime dependency of apps/web.
  - Interim (coordinator decision): when a hero spec has N/A materials, the browser uses the sourced inputs of the paired eval case, shows which case and its sources, and has a toggle. I1 is moving the real values into sims/ and linking each hero to its case in the spec, after which the SIM_CASE table goes away.
  - Assigned to L4 (follow-up after its audit): Nedelec field evaluation or H1 projection in `@amp/post`; `prepareRun` with an injected material library (no node alias); eigenmode normalization stated in the Solution.
- 2026-11-06 16:41 PST, from L9 (DevLog-012 s.5):
  - Approved: zod 4.6.7, yaml 2.9.1 and `@amp/spec` (workspace) for `@amp/agent`.
  - `@anthropic-ai/sdk` for apps/web is pinned exactly to 1.1.0 (published 2026-10-21; npm registry checked 16:41). Newer releases (1.6.0 of 2026-11-05) are too fresh under the two-week supply-chain rule. A newer pin needs a recorded reason (a feature the adapter requires) and a version at least two weeks old.
  - Memory uses its own `amp-memlog/0` log (noted).
  - Assigned to the next web pass: mount the chat panel per DevLog-012 s.6.1. Assigned to L4/L8: a Node `StudyRunner` over `@amp/physics` for the agent task suite. L2, optional: `renameId`, `applyText`.
- 2026-11-06 17:07 PST, from L4 (DevLog-010 s.7.5):
  - C5 Solution gains the optional fields `notes` (mesh warnings, readiness) and `normalization` (eigenmodes).
  - The harness runs readiness after prepareRun (L8).
  - Eval cases may set `convergence.h_factors` (e.g. [1, 0.5, 0.25]) and per-target expected orders (I1 for classes a and b).
  - `@amp/physics` no longer depends on `@amp/post` (accepted).
- 2026-11-06 22:56 PST, from R0 (DevLog-025):
  - C3: `results` is a grouped object `{datasets, evaluations, tables, plots}` that mirrors the model tree (Wentao, DevLog-023 s.5.1 Q1), replacing the flat list. New contract C10 (above) defines the node kinds, dataset compatibility, the expression vocabulary and value artifacts keyed by (node hash, run id). No export nodes (s.5.1 Q2): `exports` is reserved and rejected.
  - Migration: every `sims/*.yaml` with results (35) and the 6 spec test fixtures, by `packages/spec/scripts/migrate-results.ts` (rerunnable, comment-preserving). No eval case embeds a spec (all reference `sims/` or are pending), so none changed. Provenance keys into legacy results were rewritten (`results.T_E.at` -> `results.datasets.T_E_pt.points.0`, 3 files).
  - Readers: `headlineItems`, `surfaceItems`, `resultUnits`, `resultNodes` in `@amp/spec`; apps/web headlines, Graphics, tree, Play, the parametric single-run rewrite and the agent digest / `list_entities` use them. `packages/eval` does not read spec results (no change).
  - `ValidateOptions.resultDims` (optional): a resolver of physics result dimensions; requested from L4 / R1 so field expressions get unit checks.
  - JSON Schema size bound of the spec tests: 41053 -> 65536 B (62947 B with the results model). Replaced 2026-12-27 by a bound per part, see the last entry.
- 2026-11-06 23:45 PST, from R3 (DevLog-028):
  - C6: the post worker gains the results message set (defined in `apps/web/src/lib/results/api.ts`, to move to `@amp/spec` types in contracts v2): `results:run {key, solution, mesh, params}` (the worker holds up to 4 runs, LRU; key = `runId` of the C5 run record), `results:drop {key}`, `results:table {spec, id, runs}` (evaluation group or table -> rows x columns), `results:dataset {spec, id, expr, unit?, run, step?}` (points, arc length, values), `results:nodal {spec, expr, unit?, dataset?, run, step?}` (an expression at every mesh node), `results:adhoc {spec, q, runs}` (a temporary item, nothing stored). Replies `results:ok | results:table | results:dataset | results:nodal`, errors as the existing `error`. Tables and dataset values are cached by `artifactKey(resultNodeHash, runId)` (C10): a results edit recomputes only the nodes whose hash changed. The existing messages are unchanged.
  - C8: extract kind `result` (additive; `eval/schema/amp-eval-0.schema.json` enum + `node`, `step`): `extract: {kind: result, node: <evaluation item id>, step?, index?}` evaluates an evaluation item of the case spec's `results` on each level with the results adapter (`apps/web/src/lib/results/adapter.ts`, @amp/post kernels; loaded by path in the engine worker), SI value converted to the target unit. `index` = point of a point item with several points. No case uses it yet; class a unchanged.
  - Agent tools (C7 actors unchanged): `evaluate`, `get_table` (read-only, through the host's `ResultsHost`), `show_plot` (navigation; `NavigationHost.showPlot?(id)`, recorded in the trail). No `export` tool (DevLog-023 s.5.1).
- 2026-11-07 09:31 PST, coordinator: C2 adopted from MG (DevLog-036): G1 difference footprints add `bnd:<tool entity>` to `parent` of a final boundary lying entirely on that tool's edges inside the target (both owners' names select the shared piece); G2 box-grid min-side faces with several pieces are numbered over all pieces, exterior remainder first as `<box>.<dir>#1`, interface pieces list `bnd:<box>.<dir>#k` in parent; `<box>.<dir>` still selects every piece. G2 changes tagHash of affected box-grid meshes. Electrostatics: uniaxial eps_r tensors with `settings.crystals` (registration added by coordinator per MG R-MC-1); 3D capacitance unit F.
- 2026-11-18 09:18 PST, coordinator (chunk 1, DevLog-037):
  - C6: `RunOptions.studyId` (optional) selects the study a run solves; default stays the first study (T3, DevLog-040).
  - C8 (T2, DevLog-039): a case `spec` may be `{sim: sims/<id>.yaml, params, study}`; units with a parenthetical note (e.g. `1 (c/a)`) parse as the bare unit; extract kind `combine` computes one target from targets run on different sims; pending specs carry `ref` (sims file exists) or `proposed` (planned path); the loader errors on a missing spec path and warns on ref/proposed mismatches; round-off-sized level-to-level changes count as zero in the fallback rule; `pi` in expressions; CLI `--skip ID,ID`.
- 2026-11-18 09:20 PST, coordinator: material property types added by T4 (DevLog-041), registered through `registerMaterialProperties`: `p_pe` (photoelastic tensor, Voigt 6x6, cubic or trigonal-3m, unit 1), `kappa` (extinction coefficient, N = n + i kappa), `Tg` (glass transition temperature, K), `tcr` (temperature coefficient of resistance, 1/K). Formulas `cauchy`, `sellmeier-general`, `li1980-eq22`. API `dispersion(lib, id, lambda)` and `complexIndex(lib, id, lambda)`.
- 2026-11-18 09:23 PST, coordinator: em-modes settings added by S2 (DevLog-043), all optional and off by default (existing results bitwise unchanged): `loss` (eps = (n - j kappa)^2 from material n, kappa), `dispersion.dndlambda.<material>` (scalar or {perp, par}, 1/m; n_g through eps_g = n (n - lambda dn/dlambda)), `pml: [{select, strength, power, x, y}]` (complex coordinate stretching), `bend: {radius, x0, model: metric | conformal}` (bend in x-z, axis along y). Result scalars `kappaEff_<k>`, `Lprop_<k>`, `bendLossDbPer90_<k>`. Kernel option `transform`.
- 2026-11-18 09:26 PST, coordinator: driven 2D Helmholtz from S1 (DevLog-042). C4: physics type `emw-2d` (settings.polarization TM = Ez out of plane, TE = Hz), registered in `modules`; `acoustics` with a `frequency` study runs the same solver. Conditions: `pml` (domains; R0, order), `plane-wave` (scattered-field background; direction, amplitude), `port` (nModes, excite, power), `scattering`, `impedance` (EM Zs or sigma; acoustic Z), `normal-velocity`, `pec`/`pmc` for emw-2d. Study `frequency` accepts `values` (Hz) or `wavelengths` (m), exactly one. Steps kind `freq`. C5: complex fields as `<u>_re`, `<u>_im`, `<u>_abs` (`_sc_` for scattered), DG0 derived vectors; per-step scalars suffixed `_<step>` when a study has several frequencies; extra Solution property `wave2d` (per-frequency S matrix with keys, port betas, far field sigma(phi)). The wrapper now keeps a module's own `normalization` statement and adds the per-type one only when absent.
- 2026-11-18 09:28 PST, coordinator: C2 `extrude` geometry feature from S3 (DevLog-044): `settings: {z0, layers: [{id, thickness, sketch: [<2D feature ids>], nz | dz}]}`; in a 3D geometry, 2D features act as sketches. One merged 2D mesh swept through the layers (conforming interfaces; tet4 by the Dompierre 1999 minimum-global-index split; tet10 lifted from the quadratic 2D mesh, mid-nodes exact on circles). Names: domains `dom:<2D domain>.<layer>` (`dom:<2D domain>` = all layers, `dom:<stack>.<layer>` one layer, `dom:<stack>` all); side walls `bnd:<2D boundary>.<layer>`; caps `bnd:<D>.<layer>.top` / `.bottom` (the lower domain owns an interface; a split face is numbered exterior first); `bnd:<stack>.top` / `.bottom` outer caps. Mixed boxes and z-axis cylinders mesh as stacks and keep their primitive names; overlapping solids and x/y cylinders mixed with other solids still error, pointing to `extrude`.
- 2026-11-18 09:36 PST, coordinator: S4 (DevLog-045): stationary study `settings.solver` (`direct` default, `amg-pcg`, `auto`: AMG-PCG when the direct factor costs >= 3e5 flop per DOF or > 1 GiB) and `settings.rtol`, for heat, electrostatics and currents; solver, rtol, iterations and residual in Solution `stats` and a `notes` line. Core: WASM real triangular solve (Cholesky and LDL^T, one or many right-hand sides; bitwise identical to JS; JS fallback); `blockPattern` / `blockElementSlots`; common `cellBlockSlots` / `facetSlots`.
- 2026-11-18 09:41 PST, coordinator: I1 (DevLog-046): prepareRun binds library `kappa` for em-modes `loss` (optional; absent = lossless) at the mode wavelength; `dn_dlambda` (or `.perp` / `.par` for uniaxial n) for em-modes `dispersion`, with provenance notes (piecewise-linear or extrapolated slopes flagged); emw-2d reads eps_r, tan_delta, mu_r, n, kappa (all optional) at lambda = c0 / f for a single-frequency study (several frequencies: one lambda-free evaluation plus a note). `MaterialLibrary` gains optional `get` and eval options `component`, `alternative`, `extrapolate`. em-modes settings `dispersion.library.<material>: {alternative?, extrapolate?}`.
- 2026-11-18 10:00 PST, coordinator: emw-2d / acoustics frequency (F1, DevLog-042 s.7): with ports and volume or boundary sources, S-parameters come from source-free solves; scalar `P_src_<i>` (W/m) is the power the sources alone send out of port i; field output = excited-port field + source field. C2 (F3, DevLog-044 s.7): a side face shared by two solids is selected by both solids' face names (with or without the layer suffix); stack id `solids` is reserved for stacks built from solids.
- 2026-11-18 10:15 PST, coordinator: em-modes (F2, DevLog-043 s.8): lossy media use the complex eps_g = N (N - lambda dN/dlambda), N = n - j kappa; setting `dispersion.dkappadlambda.<material>` (1/m; absent = 0 with a note); result scalar `pmlFraction_<k>` (field energy fraction in PML regions); without `neffShift` the default shift uses non-PML cells and modes under half PML energy rank first; confinement, powerW and transverse H use the transformed permittivity and permeability weights. Kernel option `epsGIm`, export `PML_FRACTION_MAX`.
- 2026-11-18 13:43 PST, coordinator: agent (E7, DevLog-053): navigation tools `cancel_run`, `select_sweep_point`, `probe`, `quick_view` (optional `NavigationHost` methods `cancelRun`, `sweep`, `selectSweepPoint`, `probeAdd`, `probeList`, `probeRemove`, `quickView`, `setQuickView`; a host without them answers `<tool>_unavailable`; recorded in the trail); `set_camera` preset and look_at (look_at takes a `preset` direction) through `apps/web/src/lib/gfx/camera.ts` `setCameraPreset`; `run_study.study` optional, default `StudyRunner.defaultStudy?()` (workbench study picker), else the first study.
- 2026-11-18 13:50 PST, coordinator: E9 (DevLog-055): C8 Richardson fallback passes only on refined levels (DOF strictly growing, else h strictly decreasing; reason "levels not refined"); C8 expr term kind `result` (schema terms description updated); `@amp/post` `recoverDG0(mesh, field)` and `{smooth: true}` in `interpolate`, `sample`, `ExprOptions` (DG0 fields read through area-weighted nodal recovery per domain; for line / point datasets); `@amp/geom` `buildGeometry2D` merges curved keepTools pieces (option `mergeCurvePieces`, default true; export `mergeEdgePieces`, `MergeEdgeOptions`): meshes of coplanar-rings, nafems-t1-hotspot, phc-point-defect, phc-square-rods-lower / -upper changed.
- 2026-11-18 14:03 PST, coordinator: agent (E7, DevLog-053, addendum): tools `edit_tree` {op: add | delete | duplicate | rename, parent?, type?, pointer?, id?, reason} and `define_sweep` {id, study?, axes?: [{param, values?, start?, stop?, n?, unit?}], remove?, reason}, through the optional `ModelEditor` interface (packages/agent/src/edits.ts; web: apps/web/src/lib/agent/editor.ts over the workbench edit builders); each edit is one undoable agent op. Tool-definition size bound raised 16,000 -> 17,000 B (29 tools, 16,830 B).
- 2026-11-18 14:06 PST, coordinator: E8 (DevLog-054): eigen study settings `solver` (`direct` default | `ams` | `auto`: AMS when the direct factor would exceed 300 MiB; 3D electromagnetic eigen solve; ams finds the lowest modes only, a shift above them is refused) and `rtol`; C5 `RunRecord.solver?: SolverRecord & {byPhysics?}`, `SolverRecord {kind: direct | amg-pcg | ams-pcg; rtol, iterations, residual: number | null}` (type only; producers to follow); complex LDL^T triangular solve in WASM (bitwise identical to JS, JS fallback); web `EngineClient.runSweep(jobs, onPoint?, workers?)` worker pool, outcomes in sweep order.
- 2026-11-18 14:09 PST, coordinator: E2 (DevLog-048): prepareRun binds library `dkappa_dlambda` per lossy `ref:` material when an em-modes physics has `loss` and `dispersion` (central difference, provenance note); `Prepared.materialsAt(lambda, notes?)` returns the bound material table re-evaluated at another vacuum wavelength (cached, copy); em-modes rejects a lossy solve given `epsG` without `epsGIm` (kernel and solveModes); eval-case property fill: tensor components (`n.perp` / `n.par`) count as present, optional properties are filled only from the same material id.
- 2026-11-18 14:10 PST, coordinator: E4 (DevLog-050): bc `periodic` (emw-2d; select both opposite sides of one pair; optional setting `k` = k.a / 2 pi for eigen studies and source-driven frequency runs); the mesher gives both sides of each periodic pair the same nodes (2D; `mesh2d` option `periodic`, read by `meshFromSpec` from the physics conditions; meshes of specs without periodic conditions unchanged; the prepareRun mesh cache key includes the periodic selections). Study `bands` (settings `kPath` [{label, k: [k1, k2]}] in units of the reciprocal lattice vectors of the periodic conditions in listed order, `interpolate` (default 4), `nBands` (default 8)); emw-2d also runs the `eigen` study (closed PEC / PMC cavities, periodic cells at the conditions' k). emw-2d frequency studies with a plane wave and periodic conditions solve a Floquet cell (Bloch phase from the incident wave). Results: scalars `f_<b>` (eigen), `f_<b>_<k>`, `fmax_<b>`, `fmin_<b>` (Hz), `kx_<k>`, `ky_<k>` (1/m); fields `Ez_*` / `Hz_*` (re, im, abs) per field step, steps kind `eigen`; extra Solution property `wave2d.bands` = {labels [{index, label}], k (1/m), kReduced, distance (1/m), f (Hz, per k per band), lattice {a, b}, fieldSteps [{step, label, k, band}]}. A scattering condition next to a non-background cell under a plane wave is rejected; ports in a periodic cell are rejected. @amp/mesh exports `periodicSides`, `pairPeriodicNodes`, `periodicSelections`, `FLAT_TET_DEG` (flat-tet warning in layered 3D meshes below 5 degrees, a design threshold).
- 2026-11-18 14:23 PST, coordinator: web (E6, DevLog-052): Solution extras `wave2d` and `notes` typed in `apps/web/src/lib/engine/protocol.ts` (`wave2dOf`, `notesOf`); wire format unchanged. View state in the link: hash parameter `v=` (`gfx/view-link.ts`), added to Share links. Camera API `gfx/camera.ts`: `CAMERA_PRESETS` (iso, top, bottom, front, back, left, right; z up), `setCameraPreset`, `hasCameraView`, `cameraPose`, `applyCamera`.
- 2026-11-18 15:12 PST, coordinator: chunk 2 audit fixes: emw-2d uses a library n over a library eps_r only when the run has a wavelength (driven runs at lambda = c0 / f, per frequency through materialsAt); eigen and bands studies use the library eps_r with tan_delta (note per material); Floquet cells whose envelope LU would exceed 1 GiB of factor storage are refused (design limit); eigen studies with `solver: ams | auto` are refused unless the study solves an emw physics; web sweeps are capped at 200 points (design limit) and idle sweep workers are disposed after 10 s.
- 2026-11-18 18:34 PST, coordinator: C2 (G8, DevLog-065): geometry consumption rule: a feature referenced by a boolean leaves the final geometry (difference tools with keepTools stay, or return when consumed earlier); it may be referenced again by later booleans, each reference using that feature's own shape; an input listed twice in one boolean is an error. Specs where every feature feeds at most one boolean are unchanged. Layer stacks name points `pnt:<2D point>.<layer>.bottom|top` for every named 2D point of each layer sketch (rect corners, polygon / polyline vertices, arc ends, boolean intersection points); at a plane shared by two layers the lower layer's `.top` name owns the point and the upper `.bottom` name selects it too; `pnt:<2D point>` selects that corner at every plane and `pnt:<2D point>.<layer>` both planes of a layer; `Mesh.pointNode` maps them to nodes (tet4 / tet10), so point constraints work on stacks. Mixed boxes / z cylinders and `edg:` stay without such entities. 3D tag hashes cover domain and boundary ids. Flat-tet warnings name the layer, the worst cell's width and height and the remedy. Mesh option `size.maxLayerAspect` (stacks, dimensionless, off when absent): layers whose z cell height dz gives maxLayerAspect * dz < hmax are refined in plane to h = maxLayerAspect * dz (the 2D mesh is shared, so thick layers over that area need more z cells). @amp/mesh exports nothing new from its index; `tetMinDihedralDeg` lives in quality.ts. Spec `mesh.size.maxLayerAspect` registered.
- 2026-11-18 18:50 PST, coordinator: C1 / C4 (G1, DevLog-058): materials item gains optional `T` (temperature quantity, > 0 K). prepareRun evaluates the library tables / fits of a `ref:` material at its node T, else at the run temperature (CaseCtx.T), else without a temperature (T-dependent leaves then absent with a note, as before); overrides win at any T; the thermo-optic Tref still sets dndT. Provenance note per material with a node T; materialsAt keeps the node T (cache key lambda and run T).
- 2026-11-18 18:50 PST, coordinator: C5 / post (G2, DevLog-059; producer by G3): optional `FieldData.elementNodal` (element values at each cell's nodes before averaging, index (cell*k+a)*nc+j) for derived elastic stresses; @amp/post `recoverPerDomain`, option `derived: 'recovered' | 'element' | 'averaged'` on interpolate / evaluateField / sample / ExprOptions / integrate / extrema; default: per-material recovery at interface nodes (bitwise unchanged for fields without interfaces or without elementNodal).
- 2026-11-18 19:12 PST, coordinator: G4 (DevLog-061): C8 extract kind `resonance` {name (per-step scalar), power?, shape: peak | dip, baseline? (dip, default 1), axis: wavelength | frequency, window: [lo, hi], window_unit, scan? (default 13), output: center | fwhm | q | peak | center_halfmax | fwhm_halfmax | q_halfmax, tol? (default 1e-3), max_iter? (default 6)}: per mesh level the harness re-solves the target's frequency study at chosen points (study `wavelengths` or `values` replaced), coarse scan, Lorentzian refinement through a quadratic fit of 1 / p, secant half-maximum crossings; one search per level and definition, shared by targets; centre / width converted from the window unit; per-level `diag` (solves, iterations, centre change, fit residual, search time) in the target record (`levels` also kept for single-level targets with diagnostics). `@amp/eval` exports `nameDeclared(names, x)` (RESULT_NAMES wildcard rule). emw-2d / acoustics-frequency result names: higher port modes `S<i><j>_<p><q>_{re,im,abs,dB,phase}` and the step-suffixed `<name>_<s>` of every frequency-study scalar (several frequencies in one study).
- 2026-11-18 19:36 PST, coordinator: C5 (G3, DevLog-060): RunRecord.solver is filled by withStudySolver (heat, electrostatics, currents, elastic outside eigen studies; every run, with or without a study setting) and em3d; merged studies carry byPhysics keyed like stats.byPhysics. Stationary study `solver` now also applies to elastic (smoothed-aggregation AMG with the rigid-body near-nullspace, P2 -> P1 two-level step for tri6 / tet10). Symmetric shift-invert eigen solves run a Sylvester inertia completeness check (option `check`, default auto: factors up to 8e6 stored entries; on a miss up to 3 reruns, then status missed and a note). Option `AMP_TET_QUADRATURE=matched` / `setTetQuadrature` (default collapsed, unchanged).
- 2026-11-18 20:47 PST, coordinator: chunk 3 audit fixes (DevLog-066): C5 FieldData gains optional `cellGroup?: Int32Array` (derived fields with `elementNodal`): constitutive group per cell, equal values = same material constants, -1 outside the physics. @amp/post recovers derived fields per group at interface nodes and falls back to `cells.domain` when it is absent (additive; elastic and axisymmetric elastic producers fill it). @amp/post `evalGlobal(sol, expr, {step})`: on a frequency study with several frequencies `<name>_<step>` is resolved first (DevLog-061 R1). The web display copy (apps/web post field2d withPerDomain) uses the same cellGroup rule.
- 2026-12-26 12:53 PST, materials atlas M0 (approved by Wentao): `amp-material/0` gains an optional top-level block `models` (additive; files without it are unchanged). Kinds: `intrinsic_density`, `mobility_low_field`, `mobility_field`, `srh`, `plasma_dispersion`, `viscoelastic`, `creep`, `plasticity`. Each holds a law id, coefficients as printed, the units and ranges of its inputs, source, `fitted_to` and alternatives; equations are in `@amp/materials` `laws.ts`, coefficients only in `materials/`. API: `Library.getModel(material, kind, {alternative?, set?, carrier?})` returns the coefficients, ranges, provenance and `evaluate(inputs in SI, {extrapolate?})` -> `{values in SI, units, extrapolated?, unstated?}`; an input outside its range throws `MaterialRangeError`, an N/A set or coefficient throws `MaterialNAError` (default lifetimes are N/A). Plasma-dispersion rows are never interpolated. `anand` with `plasticity` is refused. No solver reads the block yet; one that ignores a model present on its material must add a note. `units.ts` gains `eV` (exact, whole string). Shape and rules: `DevLog/research/materials-atlas/M0-schema-proposal.md`.
- 2026-12-26 17:25 PST, chunk 4 step 0 (DevLog-083): C3 (named alternative values, units, optical index as default from 3 THz, planned entries), C4 (functions of time, list of stress-free strains, tetrahedra rule), C5 (imaginary parts, reserved step fields, Q_boundary, memory estimate), C8 (amp-repro/1, regression command), C11 (time, checkPower, planned couplings). Existing models and frozen setups stay valid.
- 2026-12-26 18:02 PST, chunk 4 (DevLog-083): C4: stationary solves check that the solution is determined, per connected body: heat needs a temperature, convection (h not 0) or surface-radiation condition; electrostatics, currents and magnetostatics a fixed potential (magnetostatics: the axis counts); elastic and piezoelectric solids supports against every rigid motion, also of parts that touch only at a point or an edge; a single electrode without a return is refused. Time, frequency and eigenvalue studies are not checked.
- 2026-12-26 17:49 PST, chunk 4 (DevLog-083): library defaults of silicon (index and dn/dT Frey 2006, conductivity Glassbrenner and Slack 1964, expansion Middelmann 2015), thermal oxide (film values) and fused silica (microwave permittivity) replaced after the audit of the materials atlas; the former values stay as named alternatives where their source may be shown. The silicon index now needs the material temperature T (20 to 300 K).
- 2026-12-26 20:06 PST, chunk 4 (DevLog-083): `amp-material/0` leaves gain optional `above_T` {rule: change | value, fit, source, locator, accessed, uncertainty, note}: a second source continues a scalar property above the upper end of `valid.T` ('change': the leaf at the top of its range plus the change of the fit from there; 'value': the fit). `PropertyValue.combined` marks such a value and its sources are both named; prepareRun gives a warning. Used by silicon `n` and `dndT`: Frey 2006 up to 300 K, then the dispersion formula of Li 1980 up to 750 K, 1.2 to 5.6 um. em-modes and emw-2d stop when the library holds an index that cannot be given at the wavelength and temperature (from 3 THz on, eps_r not stated in the model); the library permittivity no longer takes its place. Thermo-optic coupling: a library index that depends on T, with neither n nor dndT stated in the model, is read at each local temperature (`Prepared.indexAtT`), and the index without heating is the one at Tref.
- 2026-12-26 17:53 PST, chunk 4 (DevLog-083): lithium niobate defaults replaced after the audit: Pockels coefficients for 1550 nm (derived; the 633 nm set is `alternative: {r_eo: clamped_633nm}`), stiffness and piezoelectric constants of Ogi 2002 (former set: `alternative: warner1967`, both tables together). C3: wavelength rule for `r_eo`; `prepareRun({pockelsOutsideRange: 'note'})` keeps setups of `amp-repro/0` running.
- 2026-12-26 23:51 PST, chunk 4 lane 1 (DevLog-069): C4 physics `semiconductor` is solved (was planned in C3).
- 2026-12-26 23:45 PST, chunk 4 (DevLog-070): C3, C4: planar magnetic fields, eddy currents, solid turns, superconductors (paragraph in C3); driver: a magnetostatics frequency study counts as frequency steps; prepareRun resolves `sigma` (frequency study or solid turns) and `london_depth`, and stops when a library conductivity needs a temperature that the material does not give.
- 2026-12-26 23:53 PST, chunk 4 (DevLog-074): C3 and C4 heat: conductivity per direction and against temperature, flow with inlet, heat exchange per volume, growing time steps, response times, energy balance. An iteration with surface radiation that does not converge now stops the run instead of returning its last iterate. Rule `rate` of `amp-eval/0` accepts `of: value` for targets whose number is an error norm.
- 2026-12-26 23:42 PST, chunk 4 (DevLog-073): physics `moisture` and coupling `moisture-swelling` implemented (C3, C11); both leave the list of planned entries. A study may hold several physics with time steps when their stored times are equal.
- 2026-12-27 00:11 PST, chunk 4: the size bound of the exported JSON Schema (65536 B, taken on a registry with a few physics) is replaced by a bound on what an agent receives: the schema of one condition, coupling, study, geometry feature, the mesh or the settings of one physics stays below `MAX_SCHEMA_BYTES` (8000 B) in the complete registry. The whole schema (about 135 kB) is read by the browser forms only.
- 2026-12-27 00:15 PST, chunk 4 (DevLog-073): moisture runs say when the mesh or the time steps do not resolve a front, with the measured error; two `moisture-swelling` couplings of the same pair stop; `beta_moisture` in a solid domain without a feeding moisture physics gives a note (C3, C11).
- 2026-12-27 00:09 PST, chunk 4 (DevLog-070): C3: magnetostatics return conductors balance the coils, three undefined setups stop, `Rdc` includes the return conductors, `Lkin` of a film is that of the carriers, new `Lfilm_per_m` / `L_film`.
- 2026-12-27 00:28 PST, chunk 4 (DevLog-070): C3: symmetry plane that cuts a return conductor defined and checked; half models with coils run with a warning.
- 2026-12-27 00:25 PST, chunk 4 lane 1 after the audit (DevLog-069 s.7): C_ of a semiconductor contact is the low-frequency terminal capacitance (was the slope of the stored charge); runs with flat obtuse triangles and bias ramps that only creep stop.
- 2026-12-27 00:50 PST, chunk 4 (DevLog-069 s.8): `semiconductor` no longer shortens its steps beyond 26 V of reverse bias; no change of names or settings.
- 2026-12-27 00:21 PST, chunk 4 (DevLog-071): C3 `pmlCheck` of em-modes; C5 resonances of open structures (emw-2d eigen study with `pml`), refused before. Existing results unchanged.
- 2026-12-27 12:05 PST (DevLog-085): C3: heat takes a `frequency` study: `temperature`, `heat-flux`, `convection`, `heat-source` with `amplitude` (peak; a temperature difference in K where the value is a temperature) and `phase` (against cos); fields `T_mean` (if a condition holds the mean), `T_re`, `T_im`, `T_abs`, exp(+j w t). C4: `readiness(spec, id, study?)` has an optional third argument; the study types a physics solves are listed in `packages/physics/src/studies.ts`, a new physics needs a line there or it does not register; a study type a physics does not solve is refused, also inside a parametric study.
- 2026-12-27 12:04 PST, periodic cell with ports (DevLog/lanes/2026-12-27-periodic-cell-with-ports.md): C3, C5: emw-2d frequency study with a `periodic` pair accepts one or two `port` conditions on the open ends (order expansion; port setting `angle`, refused before); scalars `R`, `T`, `A`, `R_<m>`, `T_<m>` (m written 0, p1, m1), `r_re`, `r_im`, `t_re`, `t_im`, `kx`, `P_in`. Results: `tablegraph` gains `as: lines | map` (map: exactly two swept parameters). Existing results unchanged.
- 2026-12-27 13:17 PST, periodic solids (DevLog/lanes/2026-12-27-solid-periodic.md): C3, C5: bc `periodic` also for `elastic` (2D and 3D; both opposite, parallel sides; optional `k` = k.a / 2 pi), studies `eigen` at that wavevector and `bands`; `kPath` points take up to three components; the mesher gives both faces of a pair the same nodes in 3D too. Fields `u_re`, `u_im`, `normU`; scalars `f_<b>_<k>`, `fmax_<b>`, `fmin_<b>`, `kx_<k>`, `ky_<k>`, `kz_<k>`. Meshes and results of specs without periodic sides unchanged.
- 2026-12-27 12:52 PST (lane piezo-frequency): C3: `piezoelectric` takes a `frequency` study (`settings.values`, above 0 Hz); its setting `length` (2D) is the out-of-plane length that charges, currents, admittances and lumped elements belong to. Electrostatics `terminal`, only with this coupling: one of `V`, `Q`, `I`, `series {R, L, C}` (needs V) and `parallel {R, L, C}` (to ground). In eigen studies V is a short, elements enter the modes, R is refused; elements and I are refused in stationary studies. A ground is not needed when a terminal has V or, outside stationary studies, a parallel element. New property `loss_factor` (C (1 + i eta)), read with one-number `tan_delta` in the piezoelectric frequency study only; any other study with a solid that states it carries a note. C4: `CouplingImpl.readiness(spec, node, study?)`: the study asked for is judged, not the others of the model. C5: driven solutions have steps `freq`, fields `u_re u_im normu V_re V_im V_abs`, exp(+i w t), peak values, and per terminal the scalars `V_<t> Q_<t> I_<t> Y_<t> Y_<a>_<b>` and, with elements, `Yin_<t>`, each `_re _im _abs _phase` with the step index behind it. C8: line graphs draw one curve per step of `steps`, point and global graphs only those steps; a map draws one and names it; all forms are read by `plotSteps` (`apps/web/src/lib/results/adapter.ts`). A line graph without `steps` still draws the last step.
- 2026-12-27 14:05 PST, copies and animation (DevLog/lanes/2026-12-27-array-and-animate.md): C10: dataset type `array` (`data` = a solution dataset, `copies` = one count per periodic direction, optional `offsets` = one translation per direction, default those of the periodic pairs; optional `phase`: `floquet` (default: the wave vector the solution was computed with), `off`, or a stated wave vector in 1/m). The copy n carries u(x + n d) = u(x) exp(-j k.d n) before any magnitude is taken; a real field with a phase other than zero is refused. Display only: the graphics view draws it, evaluations use the solved cell. C8, animation: with e^(+j omega t) an instant is Re(u e^(j phi)) of each component, and |u| or von Mises is formed from the components of that instant. Names a driven solid stores for this, after those of static elasticity: `sxx syy szz sxy` (2D), `sxx syy szz syz sxz sxy` (3D), `srr sphi szz srz` (r, z), each as `<name>_re` and `<name>_im`, one component, same space and step; when all of them are present and `mises` is not, the view offers `mises`. No driven physics stores them yet. Results, meshes and saved values are unchanged.
- 2026-12-27 14:30 PST, driven 3D waves (DevLog/lanes/2026-12-27-driven-3d-waves.md). exp(+j w t), peak amplitudes. Results of the eigen study of `emw` unchanged.
  - C3: `emw` takes a `frequency` study (`settings.values`, Hz). Settings: `order` 1 or 2 (default 2), `solver` auto, direct or iterative, `farField`. Materials as in emw-2d (eps_r with loss tangent or conductivity, or n and kappa). Conditions: `pec`, `pmc` (both with `symmetry: true` for a plane that cuts a symmetric model; without it a plane is a real wall), `impedance` (R and X, or sigma), `scattering`, `pml` (box or sphere), `plane-wave`, `port` (`mode` rectangular, coaxial, numeric, lumped; `nModes`, `excite`, `excitedMode`, `power`, `phase`, `shift`, `neff`, `direction`, `Z0`). The first listed port is port 1.
  - C5 scalars, with the suffix `_<s>` when there are several frequencies: `S<i><j>_re|im|abs|dB|phase` (mode numbers `S<i><j>_<p><q>_...` with several modes), `beta_`, `neff_`, `alpha_<i>_<k>`, `Z0_<i>`, `Zin_<i>_re|im`, `P_in`, `P_ports` (leaves in reported waves), `P_accepted` = P_in - P_ports, `P_rest_<i>` (taken by port i outside its reported waves), `P_loss`, `P_wall`, `P_open`, `P_rad`, `P_balance` (share not accounted for), `D_max`, `G_max`, `Gr_max` (each also `_dBi`), `theta_max`, `phi_max`, `rcs_back`, `rcs_fwd`, `sigma_sca|abs|ext`. Directivity = 4 pi U / P_rad, gain = 4 pi U / P_accepted, realized gain = 4 pi U / P_in. Fields `E_re`, `E_im`, `normE`, `H_re`, `H_im`, `normH`, with a plane wave also `E_sc_re`, `E_sc_im`, `normE_sc`.
  - C5 table: `sol.wave3d = {freqs, perFrequency: [{f, S: {keys, re, im}, farField?}]}`; `farField = {theta, phi, directivity, gain, realizedGain}` or, with a plane wave, `{theta, phi, rcs}`. `theta` runs from 0 to pi with both ends, `phi` from 0 to 2 pi without its end, both in rad and evenly spaced; the value of direction (it, ip) is at index `it * phi.length + ip`; gains are linear, rcs in m^2.
  - C5: solver record kind `gmres` (iterations and residual) for the iterative solver.
  - C1/C2: 3D feature `revolve` (`sketch`, `angle`, `sectors`): a sketch turned about the z axis, curved cells of order 2, faces named after the sketch edges; it is the only solid of its geometry.
- 2026-12-27 15:26 PST, driven 3D waves after two audits (DevLog/lanes/2026-12-27-driven-3d-waves.md). C3: `pml` takes `shape: cylinder` (axis z through `center`); one stretching for all media of the layer, so a dielectric may run into it. `port`: `Z0` also for coaxial and numeric ports (S of the first mode stated for it, converted from the waves of the line; fields and powers stay those of a line without reflection), `voltagePath` for numeric ones (start and end points on two conductors, six lengths: line impedance and sign of S). Without a path a numeric mode points from the inner conductor to the one around it, else along + axis; without two conductors its mean field is positive. A lumped port must end on metal at both ends.
  - C5: scalars `Zline_<i>_<k>_re|im` (V^2 / (2 P) of the mode; replaces `Z0_<i>` of a coaxial port), `Z0_<i>` = stated impedance. Far field: a wall that touches the open boundary is a real ground only if it closes that side of the model, else the far field is refused; over a real ground directivity and cross-sections count the half above it (`sigma_*` those of the power into that half, tables zero below).
  - C4: `studyReadiness(spec, id, {library})` also names library materials without a permittivity at the frequencies of a wave study.
- 2026-12-27 14:01 PST, ports driven together and plane-wave directions (DevLog/lanes/2026-12-27-splitter-and-microsphere.md): C3, C5: emw-2d / acoustics frequency studies: several ports may have `excite: true`, each with `power` and the new setting `phase` (factor exp(j phase); refused before); scalars `P_out_<i>` (reported modes, all driven ports together) and `P_rest` = P_in - sum of P_out (radiated, absorbed, other modes), only without other sources. `plane-wave` takes `direction` or `directions` (list; `steps.kind` 'param', unit deg; scalars `<name>_<s>`, `direction_<s>`; `perFrequency[s].direction`), one factorisation for all. `scattering` takes `center` (outgoing cylindrical waves). Existing results unchanged.
- 2026-12-27 14:38 PST, corrections to the entry of 2026-12-27 14:01 (DevLog/lanes/2026-12-27-splitter-and-microsphere.md): C5: `P_out_<i>` counts the reported guided modes only; on a port line with absorbing layers other waves stay in the S-parameters, get a note and count in `P_rest`. A driven port whose line has absorbing layers and no guided wave throws. C2 (readiness and run): refused are `power` on a port that is not driven, a `center` of `scattering` on or outside its boundary, two media behind a plane wave, and another medium at an absorbing or open boundary under a plane wave.
- 2026-12-27 17:54 PST, driven 3D waves after the third audit (DevLog/lanes/2026-12-27-driven-3d-waves.md). C3: a `port` with a face in a `pml` or on its outer end is refused, before and during the run, at every such port; a computed port with an edge that lies neither on a conductor nor on a stated `pmc` that meets it there gives a warning when the field of its mode is strong at that edge (estimated addition to the reflection above 0.01, told in the sentence). C5: scalars `*_dB` and `*_dBi` carry the unit `dB`; `run.solver.residual` is also filled by the direct solver, with a warning above 1e-6 and a refusal above 1e-3. C10: `TableColumn.label` (label of the evaluation item) names the curve in legends.
- 2026-12-27 15:15 PST, datasets that chain (DevLog-087): C10: `array` reads any domain-like dataset without copies; `cutline`, `cutplane`, `cutpoint`, `mirror` and `revolve` read arrays, mirrored and revolved bodies; plots, evaluations and tables on them have values. Integrals run over all copies (complex quantities with their phases) and over the volume of a revolved body. `mirror.parity` may name a whole physics. Drawn on such datasets: `surface`, `volume`, `contour`, `deformation`; other plot items are refused with a sentence. No solver, mesh or stored value changes.
- 2026-12-27 15:55 PST, result datasets after their audit (DevLog-087): C10: offsets of an `array` that bring two copies to the same place are `degenerate`; `PlaneDataset` gains `notes` and `curved`; `CellMeta` and `DatasetValues` gain optional `notes` (whose values a cut on a border shows); `r` and `phi` on revolved bodies belong to the axis of each copy; unit `Wb` in `@amp/core`.
- 2026-12-27 17:03 PST, result datasets with the new toolbar (DevLog-087): C10: `DatasetValues` gains `turn` (arrays: largest change of phase per metre between copies, rad/m). `Space` gains `notes` (copies of curved bodies that the mesh cannot tell from overlapping); they reach `DatasetValues.notes`. Overlap found by halving curved cells is refused with the same text as before.
