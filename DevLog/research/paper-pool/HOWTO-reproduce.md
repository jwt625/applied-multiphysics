# How to reproduce a paper

You simulate a published measurement without seeing the measured values, then compare. You write one setup file; one command does the rest and gives every paper the same result format. Needs Node 23.6 or later; run from the repo root.

```bash
node packages/eval/src/repro/cli.ts <setup.yaml> <step>      # without a step: what is done, what is next
```

| Step | What it does |
|---|---|
| `check` | setup valid, every model builds, every place in the key exists and is clear (no value is shown), tests with a known answer pass |
| `freeze` | records hashes of setup, blind file, model, materials and limits, with the time |
| `run` | solves every target |
| `converge` | solves again on every mesh level |
| `vary` | changes one input at a time |
| `compare` | opens the key, the only step that does; needs a freeze and a finished run |
| `report` | writes `RESULT.md` (fill in the TODO lines) and `record.json` (`amp-measured/0`) |

## Before you start
1. Pick a paper in `DevLog/research/paper-pool/runs/blind/`. Read `<paper>.yaml` only. **Never open `<paper>.key.yaml`**: it holds the measured values. If you already know a value, write that under `assumptions`.
2. Make the folder `DevLog/research/paper-pool/runs/<paper>/` and put `setup.yaml` in it.
3. Model: use a file in `sims/`, or write one and place it there. Its lengths, materials and loads should be `params`.

## Worked example: a steel bar that rings
A square bar, 5.177 cm long, hangs free. At which frequency does it first bend? This setup is complete and takes about 20 s in total.

```yaml
schema: amp-repro/1
id: steel-bar-I-12b
title: Square steel bar with free ends, first bending resonance
citation: S. Spinner, T. W. Reichard, W. E. Tefft, J. Res. Natl. Bur. Stand. 64A(2), 147 (1960)
doi: 10.6028/jres.064a.014
blind: DevLog/research/paper-pool/runs/blind/spinner1960-bar-flexure.yaml
model: sims/steel-bar-rectangular.yaml
study: bend_edge
params: {L: 5.177, w: 1.796, d: 1.796, E: 208.4, nu: 0.285, rho: 7849.5, cells: 2}
mode: {rule: {kind: value, order: lowest}, range: {min: '1[Hz]'}}     # the free motion of the bar is at 0 Hz
mesh: {levels: [1, 0.5, 0.3333333333333333, 0.25], limit_pct: 0.02}
targets:
  - id: f1
    label: First bending resonance
    unit: Hz
    extract: {kind: mode}
    key: {target: 1, at: I-12b}
    limit: {rel: 0.005}
    simple: 4.730040744862704^2/(2*pi*L^2)*sqrt(E*w^2/12/rho)
known:
  - id: cube, shear vibration of a square section (Lame)
    unit: Hz
    params: {L: 3.495, w: 3.495, d: 3.495}
    set:
      physics.edge.bcs.px_edge: {id: px_edge, type: roller, select: ['bnd:bar.xmin']}
      studies.bend_edge.settings.nModes: 6
    mode: {rule: {kind: value, order: nearest, target: 'sqrt(E/(2*(1 + nu))/rho)/(sqrt(2)*w)'}}
    extract: {kind: mode}
    exact: sqrt(E/(2*(1 + nu))/rho)/(sqrt(2)*w)
    limit: {rel: 0.0001}
vary:
  targets: [f1]
  level: 0.5
  changes: [{param: nu, values: [0.269, 0.292]}]
simple_formula: Euler-Bernoulli, 4.730^2/(2 pi L^2) sqrt(E w^2/(12 rho)); no shear and no rotation of the section.
assumptions: ['Poisson ratio 0.285, density in the middle of the stated range, sharp edges']
```

Result: f1 = 26735.07 Hz, last mesh step -0.0004 %, known answer within 0.0007 %, measured 26704 Hz: +0.12 %, pass. The simple formula is 33 % high.

## Writing the setup
- **`key`** says where the measured value will be, not what it is: `target` is the entry in the blind file (from 0), `at` the name of the row: its first cell, or several leading cells or table levels (`'0,1.5'`, `'S182,60'`). `column` is the cell, from 0; it must be given when a row has more than one possible value, since one may be the uncertainty. `unit` if it differs from the target.
  - Mean: `mean: [1.2, 2.9]` over rows, `column: [0, 1, 2]` over cells. Several rows with one name: `nth: 0` is the lowest value, `nth: 1` the next. Plain list of values: `column`, or `at` when `compute_at` of the blind file names each.
  - `check` lists wrong places. In a setup that is already frozen, `compare` lists them and keeps the key closed: give the right ones with `--key-map <file.yaml>`.
  - A value derived from several places: `key: {target: 0, expr: b - a, of: {a: {at: 1}, b: {at: 2}}}`. Numbers as written in the key; `unit` is that of the result; a member may name another `target`.
- **Measured positions not in the blind file?** Use `curve: {param: w, values: [360, 375, 390], scale: log}` and leave out `at`. Each measured point is interpolated.
- **`extract`**: `{kind: scalar, name: T_max}`, `{kind: mode}` (with a `mode` rule), `{kind: mode, name: lossDbPerM}` (another value of that mode), `probe`, `reduce`, `expr` as in evaluation cases, `{kind: position, field: T, from: [0, 0], to: [L, 0]}` (distance from `from` to the maximum on that line; `op: min` for the minimum), `{kind: combine, expr: '(a - b)/20[nm]', targets: {a: f_440, b: f_460}}`, `{kind: hook}`. Points may be expressions: `[w/2, 0]`.
- **One result from two solves** (two arms of a modulator, a difference between two states): `{kind: join, of: {kind: mode, name: VpiL}, arms: {a: {params: {off: 0.3}}, b: {params: {off: -0.3}}}, expr: '2/(1/a + 1/b)'}`. Every arm is the same extraction `of` with its own `params` or `set`; `expr` uses the names of the arms, and `unit` is the unit of the arms when it differs from the target's. For half-wave voltages times length a and b, each computed as if both arms were equal, the formula above is the joined value; from the index changes per volt it is `lambda/(2*(abs(a) + abs(b)))`. Mesh levels, variations, curves and combinations work as for any target. A change may not set what the arms set.
- **`mode`** picks a mode by its shape, never by its number: `{rule: {kind: pattern, pattern: {x: 'sin(pi*x/w)'}, domains: ['dom:wire']}}`, `swept-volume`, `energy-share`, or `value` (highest, lowest, nearest), with `where` and `range` filters. Rules: `packages/post/src/modes.ts`. The report says when the choice was not clear. A pair of modes split by the mesh is named; `near: 1e-3` sets how close its two halves may lie.
- **`limit`**: `{rel: 0.03}`, `{abs: 0.2}`, `{factor: 2.5}` or one-sided `{side: below}` (must not exceed the measured value; `rel` or `abs` allow a margin), from the measurement uncertainty and the unknown inputs. `gated: false` reports a target without grading it.
- **`params`** changes model parameters; **`set`** changes anything else by path, list members by id: `{'materials.Si.override.C.components.C11': 165.6}`; `null` removes an entry. Both work for the setup, a target, a known answer or a change.
- **`mesh.levels`** are factors on the element size, coarse to fine. `use` is the level for results (default: finest), `converge` the targets to refine. `limit_abs: {shift: 1.0e-6}` replaces the percent limit for a value that is zero by symmetry, in the unit of the target.
- **Other material values**: `alternative: <id>` in the material entry of the model takes a named alternative of the library file. Library Pockels coefficients (`r_eo`) hold for one wavelength: elsewhere the run stops and names the sets; choose one or type your values.
- **Undetermined problems** are refused: a stationary study needs something that holds the temperature, the potential or the solid in every separate body.
- **Heater power** typed as `power` must equal the solved heat within 1 %; `checkPower: false` in the coupling turns the stop into a note.
- **Expressions** use the model parameters and units in brackets: `250[nm]`. `%` is a unit of a target; an absolute limit is then in percentage points.
- All entries: `packages/eval/src/repro/setup.ts`. A wrong entry is named with what is allowed.

## When the engine lacks something
Add `hook: {file: hook.ts, gap: 'one sentence on what is missing'}`. The module may export `edit(model, c)`, `extract(solution, c)` and `simple(id, params)`; `params` and `c.params` hold every model parameter in SI units; `check` computes every estimate; `c.level` is the mesh level; types in `packages/eval/src/repro/model.ts`. Keep it small. Its use appears under Gaps in the report; add a row to `ENGINE-FEEDBACK.md`.

## Rules the command enforces
- After the freeze, a changed input stops every step. Restore it from `attempt-N/inputs/`, or `check` and `freeze --reason "..."` again: that is attempt N+1, and attempt N is kept. If the key was open by then, the new attempt is marked as not blind.
- A solve above 2 GB is stopped (`--memory <MB>` allows more; the message gives the estimate made before the solve), as is one above 10 minutes (`--minutes <n>`).
- A stopped step goes on where it was: finished solves are kept in `attempt-N/solves/`.
- `RESULT.md` is never overwritten once it exists.

## Afterwards
Report misses as they are; do not tune inputs or limits. For the dashboard the paper also needs a case `eval/cases/b/MEAS-NNN.yaml` that points to the model (DevLog-082, section 1). `eval/measured/MEAS-NNN.json` is then written by `node packages/eval/scripts/measured-record.ts --case MEAS-NNN`.
