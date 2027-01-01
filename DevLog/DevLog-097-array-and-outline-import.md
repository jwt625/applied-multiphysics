# DevLog-097: array shape and import of an outline

Date: 2026-12-31. Branch `geometry-array` from main at fc00cb22 (0.3.2). Geometry part of phase 3 of DevLog-089 (gaps 18 and 19). The tables and the drawing are built in another branch (`draw-tables`); this branch does not touch `apps/web/src`.

## Plan

Written 2026-12-31 13:40, before any code.

1. Hashes of the meshes and the built geometry of all 296 library models, before the first edit.
2. `array` as a feature of `@amp/geom` (kernel, spec registration, 3D solids), with the check of names of copies that are gone in `@amp/spec`.
3. "For the interface" below, then tests: areas and lengths against exact values, touching and overlapping copies, counts, nesting, booleans, extrusion, boxes and cylinders.
4. The grating with slab, groove and array as a test fixture against the typed one.
5. `readOutline`: points as text, SVG paths, plain DXF if it stays small.
6. Hashes again, test suites, contract entry, changelog.

- [x] Hashes before
- [x] Array in the kernel and in the model file
- [x] For the interface
- [x] Tests of the array
- [x] Grating
- [x] Outline
- [x] Hashes after
- [x] All checks (one web test waits for the icon, point 6 of the list for `apps/web/src`)

### Rules of the array
- Copy n stands at the place of the input plus (n - 1) times the step, n = 1 ... count. Copy 1 is the input itself. Counting starts at 1, as for pieces (`#1`) and modes.
- The input is used up, as by a union. Any later shape may use it again.
- The array is an area of its own. As the tool of a difference, in a union or in an intersection its copies may touch and overlap, because the result is the same in every order. As separate bodies they may touch (they share the wall), and an overlap is refused, as for any two shapes.
- Count 1 to 2000, for nested arrays the product. 0, a value that is not whole and larger counts are refused with the reason. The limit is one of time: as tools whose shapes are kept, 300 circles took 1.4 s to build, 1000 took 6.4 s, 2000 took 22 s.
- Boxes and cylinders: copies may touch, overlapping ones are always refused, because solids cannot be joined here.
- Names: `<array>.<n>` is the body, `<array>.<n>.<edge>` its edge. `<array>` and `<array>.<edge>` are all copies. The names of the input go on standing for all copies.

## For the interface

For the agent of `draw-tables`. Written 2026-12-31; kept true with the code.

### The array in a model file

```yaml
schema: amp-spec/0
id: comb
title: Strip with five teeth
params:
  N: {value: 5, description: number of teeth}
  pitch: {value: 2, unit: um}
geometry:
  dim: 2
  features:
    - {id: strip, type: rect, settings: {size: ["N*pitch", 1 um], center: ["N*pitch/2", 0.5 um]}}
    - {id: tooth, type: rect, settings: {size: [1 um, 1 um], center: [1 um, 1.5 um]}}
    - {id: teeth, type: array, settings: {input: tooth, count: N, step: [pitch, 0 um]}}
materials:
  - {id: metal, override: {k: 100 W/(m*K)}, select: ["dom:strip", "dom:teeth"]}
physics:
  - id: ht
    type: heat
    select: ["dom:strip", "dom:teeth"]
    bcs:
      - {id: hot, type: temperature, select: ["bnd:strip.bottom"], settings: {T: 400 K}}
      - {id: cold, type: temperature, select: ["bnd:teeth.top"], settings: {T: 300 K}}
      - {id: side, type: heat-flux, select: ["bnd:teeth.5.right"], settings: {q: 1000 W/m^2}}
mesh: {size: {hmax: 0.3 um}}
studies:
  - {id: s, type: stationary, physics: [ht]}
```

| Setting | Form | Meaning |
|---|---|---|
| `input` | id of an earlier shape | rect, circle, ellipse, polygon, pixels, arc, polyline, union, intersection, difference, fragment, box, cylinder or another array; not extrude or revolve |
| `count` | whole number, parameter or formula | 1 to 2000, the shape itself counted in; for an array of an array the product counts |
| `step` | vector of lengths | 2 values (x, y) for a 2D shape or a sketch, 3 (x, y, z) for boxes and cylinders |

The schema of `step` is a vector of any length (`Vector_m`, no `x-amp-length`): ask `stepLength` how many fields to show.

### Names
- Body of copy n: `dom:teeth.3`; edge: `bnd:teeth.3.top`; corner: `pnt:teeth.3.p0`. n counts from 1; copy 1 is the shape at its own place.
- All copies: `dom:teeth`, `bnd:teeth.top`. The names of the input stay valid and mean all copies too (`bnd:tooth.top`), so conditions made before the array was added go on working.
- An input made of other shapes keeps their names after the number: for `teeth` over a difference of `core` and `hole`: `bnd:teeth.3.core.top`, `bnd:teeth.3.hole.edge`.
- An array of an array: `dom:lattice.<row>.<column>`; `dom:lattice.2` is the whole second copy.
- In a layer: `dom:teeth.3.full`, `bnd:teeth.3.top.full`, `bnd:teeth.3.full.top`; all copies `dom:teeth.full`, `bnd:teeth.full.top`. Boxes: `bnd:posts.3.xmin`, all `bnd:posts.xmin`.
- Pieces as before: `bnd:teeth.3.top#2`.

### Functions, from `@amp/geom/spec`
| Function | Gives |
|---|---|
| `stepLength(features, node)` | 2, 3 or null (input not known yet) |
| `isSketch(features, node)` | true for a 2D feature and an array of one |
| `solidType(features, node)` | 'box', 'cylinder' or null, also for an array of them |
| `solidShapes(features)` | the shapes that make the bodies of a 3D model, `{type, many}`; inputs of arrays are not in it |

`features` = `geometry.features` of the model, `node` = one entry of it. From `@amp/geom`: `MAX_COPIES`.

### What has to change in `apps/web/src`
Found by reading; nothing there was edited.
1. `state/edit-ops.ts`, `solidRule`: `array` is not in `SOLIDS`, so it is grey in a 3D model of boxes and cylinders ("cannot be combined with sketches"). It must be offered there.
2. `engine/picture.ts`, `SOLIDS`: an array of boxes counts as a sketch and is left out. Use `isSketch` for `flat`. The test `features.every(box)` for the size of the grid should use `solidShapes`.
3. `state/open-items.ts`, `BODIES`: an array of boxes is a body (`solidType`).
4. `state/pick.ts`, `lastingName`: with count 1 the name `bnd:teeth.top` stands for `bnd:teeth.1.top` alone and is stored; after the count grows it means all copies. Keep the number for names of arrays.
5. `state/edit-base.ts`: renaming a shape inside an input (`core` above) does not rename it in `bnd:teeth.3.core.top`; and `selPieces` splits `dom:teeth.3&core` into `teeth.3` and `core`, so renaming `teeth` misses the first.
6. `lib/icons/map.ts`, `TREE_TYPES.feature`: add `array: ['copies']` (the picture exists, the dataset array uses it). Until then the web test "model tree: every type of the model format has its icon" fails with `feature array`.
7. A new shape array starts empty: `input`, `count`, `step` each report `missing required key`.

### Messages of the array
All have the place of the field, so the list of what is missing can lead there.

| Place | Text |
|---|---|
| `count` | `the count is 0: an array has at least 1 copy, the shape itself; for none, switch the array off or take it out` |
| `count` | `must be a whole number (got 2.5 1)` |
| `count` | `5000 copies: at most 2000 are built, because the time grows with the square of the number; use a periodic cell for longer rows` |
| `step` | `the step is 0: all copies would lie on each other` |
| `step` | `the step of a 2D shape has 2 values (x, y), here 3`; `the step of a box has 3 values (x, y, z), here 2` |
| `input` | `extrude 'e' cannot be repeated: repeat the sketch it is made from` |
| `input` | `'g' is not an earlier geometry feature` |
| a selection, code `gone_name` | `'bnd:teeth.7.top', 'bnd:teeth.8.top': not there: teeth has 5 copies, numbers 1 to 5`: one message per selection and array, at the first such name; an error, the model does not run until they are taken out |
| two materials, code `material_overlap` | `'dom:teeth.2' overlaps 'dom:teeth' of material 'metal' (...)` |
| `union.inputs` | `a union takes 2 or more shapes, or one array` |
| when built | `copies teeth.1 and teeth.2 overlap: make the step of teeth larger, or join them into one body with a union that has teeth as its input` |
| when built, solids | `posts: copies posts.1 and posts.2 overlap: make the step of posts larger; boxes and cylinders cannot be joined into one body` |

### Import of an outline, from `@amp/geom/outline`

```ts
const r = readOutline(text, { unit: 'um' });          // never throws
if (!r.ok) show(r.reason, r.line);                     // line of the text from 1, when it is known
else settings = outlineSettings(r.outlines[0], 'um');  // { points: [['0 um', '1 um'], ...] } of a polygon
```

| Option | Meaning |
|---|---|
| `unit` | required, a unit of length (`um`, `nm`, `mm`, `inch` ...). Ask the person; a unit named in a DXF file is only told in `notes` |
| `format` | `points`, `svg` or `dxf`; without it `outlineFormat(text)` looks at the text |
| `comma` | `decimal` or `thousands`: the answer to a text such as `1,234` that can be read in two ways. Offer the choice when the reason says "say what the comma means" |
| `tolerance` | for curves: largest distance between the curve and its straight pieces, in `unit`. Default: 1/1000 of the larger side of the outline |

The result has `format`, `outlines`, `left` (parts of the file that were not read: `{name, reason}`) and `notes` (what was assumed for the whole text). An outline has `name`, `points` (numbers in the unit of the caller), `direction`, `notes` (points left out, closed by a line, tolerance used) and `inside` (index of the outline around it, or null: a hole is made with a difference). Show `left` and both `notes`; without them a person cannot see what was changed. All these texts can cite the file: show them as text, never as markup.

What is read
- Points: two columns, split by tab, semicolon, comma or spaces; empty lines and one header line are left out; decimal comma where only one reading is possible.
- SVG: `path` with all commands (lines, cubic and quadratic curves, arcs), `transform` of the path and of its groups. y points down in the file and is turned up. Numbers are those of the viewBox. Other shapes (`rect`, `circle`, text) are not read and are listed in `left`.
- DXF (ASCII): LWPOLYLINE and 2D POLYLINE with arcs (bulge), CIRCLE, and LINE and ARC that join into closed outlines within one layer. 3D polylines, meshes, copies of blocks (INSERT), shapes inside blocks and all other entities are listed in `left`. All layers are read, also hidden ones; with several the notes and the names of the outlines give them. The notes tell the unit of the header ($INSUNITS) or that there is none; the numbers are always taken in the unit of the caller. A line width is not used and is told.

What is done with an outline: the closing point and double points are taken out, an open one is closed by a straight line, the order of the points stays as in the file (both directions are allowed in a polygon) and is told in `direction`.

Refused with the reason: text above 5 million characters, more than 5000 points, no or a wrong unit, a line without two columns, a word that is no number, a comma with two readings, fewer than 3 points, all points on one line, an outline that crosses or touches itself or runs back on itself (the points are named), an SVG or DXF that is broken or cut off, SVG entities and shapes moved by a style sheet, binary DXF. In a file with several paths a faulty one goes to `left` and the others are read.

No library was added: a DXF or SVG library would read far more than outlines, and the text is untrusted.

### Other interfaces that changed
- `parseEntityId` of `@amp/spec`: `features` holds the names without what follows the point; new `subs`, the parts after each (`dom:a.3&b`: features `a`, `b`; subs `['3']`, `[]`).
- A registration of a feature may have `goneName(node, sub, ctx)`: why a name of that feature stands for nothing. Its answer becomes the issue `gone_name`.
- Tree operations (add, rename, delete) are in `apps/web/src/state`, not in a package; they are left to `draw-tables` (list above).

## Results

### Grating coupler
`packages/geom/test/fixtures/grating-array.yaml` is `sims/si-grating-coupler-2d.yaml` with slab, one groove, array and difference in place of the 124 typed points. The published file is unchanged.

- Both have 140 corners, 149 edges and 10 bodies. Largest distance between matching corners 3.4e-21 m; areas of the bodies equal to 2e-16 (relative).
- The triangles differ, because the mesher gets the parts in another order. So the solved values are not equal to the last digit:

| at 1.55 um | typed | array | typed, begun at another point |
|---|---|---|---|
| unknowns | 111,110 | 111,509 | not noted |
| \|S11\| | 0.071833 | 0.071875 | 0.071988 |
| \|S21\| | 0.0429647 | 0.0429599 | not noted |
| power upwards | 0.47119 | 0.47068 | 0.47039 |
| \|S11\|, half the cell size | 0.0717842 | 0.0717869 | 0.0717935 |
| power upwards, half the cell size | 0.470044 | 0.469922 | 0.470022 |

- Beginning the same typed outline at another point moves the values more than the array does, and the differences shrink with the cell size: this is the error of the mesh, not of the shape. Exception: power upwards at half the cell size, where the array differs by 1.2e-4 and the other start by 2e-5.
- 60 periods: one value changed (`N`), 269 edges, 197,993 unknowns, solved, |S21| 0.00179 at 1.55 um.

### 3D
Heat through bodies with an exact answer (300.1 K; three touching boxes 300.3 K): 3 boxes, 1 box, a finer mesh at the top of all copies and in one copy, touching boxes, 3 cylinders, 1 cylinder, an extruded and a revolved sketch. All within 1e-6 K (`packages/physics/test/array-shape.test.ts`).

### Existing models
Geometry, mesh, body and boundary tags, names and number of nodes of all 296 library models before and after: the two lists are the same byte for byte (first mesh, order 1).

## Left out and not checked
- Turning, mirroring or scaling from copy to copy; steps that change; joining, subtracting or rounding of solids.
- Arrays of extruded or revolved bodies: the sketch is repeated instead.
- A row of more than 2000 copies.
- Nothing was tried in the browser: the interface for both parts is built in `draw-tables`.
- The outline import was tested with texts written for the tests, not with files saved by drawing programs.

## Progress
- 2026-12-31 13:40: plan. 13:42: "For the interface" with the array.
- 2026-12-31 13:53: array, outline import, tests, comparison of the grating and of the library finished; the one fault found late was an array of one cylinder, which took the mesh of a single cylinder and lost its names.
- 2026-12-31 14:12: hashes repeated on the final code, all 296 the same. Tests without a failure: geom 85, spec 76, mesh 59, agent 79, physics 793, eval 158. Web: 578 pass, 1 fails (the icon of `array` in `apps/web/src`, not edited here). Type check: exit code 0.
- 2026-12-31 15:17, in branch `draw-tables`: the DXF reader takes POLYLINE, CIRCLE and ARC; blocks, layers and the unit are told; a closed polyline or chain no longer says that its last point repeats the first unless the file repeats it. The DXF texts of the tests are written after the published reference, not saved by a program.
