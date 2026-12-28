# DevLog-087: result datasets that chain, and shortcuts

Started 2026-12-27 14:30 PST, branch `result-datasets` (from version 0.2.4). Build log: `lanes/2026-12-27-result-datasets.md`.

Request (Wentao, 2026-12-27): easy setup and customisation are a trade-off, so offer both: a general workflow (build a
dataset with array or revolve, then cut lines, cut planes and plots on it), and shortcuts for setups that usually go
together (periodic faces with an array, axial symmetry with a revolution).

## Design

1. One mechanism. A shortcut writes ordinary dataset nodes into the model; they can be opened, changed, chained, deleted.
2. solution -> array | mirror | revolve -> cut plane | cut line | points -> plots, evaluations, tables. A point of a dataset
   is mapped back to a point of the solved mesh, with a complex factor and a rotation or reflection. The solution is not copied.
   Normal form of every chain (`packages/post/src/space.ts`):
   `x = R_out (revolve_phi (R_in q + t_in)) + t_out`, q in the solved mesh. Without a revolution only the inner list is used.
3. Fields at a mapped point (`packages/post/src/mapped.ts`):
   - complex pairs (`_re`, `_im`, and the `Im` names of the mode solver): factor first, then component, then any function of the
     expression. A real field without an imaginary part is repeated only where that is right (`realRepeat`), else refused.
   - vectors: v' = s R v; H and B are axial: s det(R) R v. Stresses: R S R^T. Components stored as separate fields (`Ex`,
     `sxy`, `Hz_re`) follow the same rules.
   - mirror: s = parity of the field, +1 unless stated. s = -1 for every field of a physics is the odd solution (E at a perfect
     conductor); then E and H keep Maxwell's equations.
   - revolution: E_r cos(m phi), E_phi sin(m phi), E_z cos(m phi) for the field the solver gives with an order m; every other
     field of a solution with m > 0 is refused.
   - d(f, x): the gradient turns with the vector, with the 1/r terms of the revolved field.
4. Integrals: over copies, per copy with its own factor and place (so a real quantity gives the count times the value, a complex
   one its phases); over a revolved body in the volume of the body, no second 2 pi r; the angle by a rule that is exact for the
   polynomials in cos and sin that occur. Cut planes: across the axis of a revolved body and through it exactly by
   construction, oblique ones by flat triangles.
5. Points on the border of two copies: the copy whose middle is nearest, the first in order when equal. Points outside: no value.
6. Refused, each with a sentence: array of an array (use two directions of one), array of a point, line or plane; a mirror plane
   that cuts the body (the halves would overlap); a mirror across the direction in which the phase changes from cell to cell;
   a mirror of an axisymmetric section in any plane but z; offsets of an axisymmetric section other than along z; copies that
   overlap (offset shorter than the cell in every direction); revolution of a body that is not axisymmetric; join as before.

## Changes against the design of the brief

- `parity` may also name a whole physics (`{w: [-1]}`): without it an odd mirror needs one entry for every field (E, H, their
  real and imaginary parts), and a forgotten one gives a wrong picture. Fields that are magnitudes stay even.
- Shortcut "Mirror to the full body" only for conditions that mean a symmetry plane (`roller`, `pmc`) and cover the whole flat
  side of the body, not for every wall with a zero flux: many outer borders are such walls without being planes of symmetry.

- Geometry and mesh views, view links and the Play pages keep the copies as a view option: a shared link must not edit the model.
  In the results view of the workbench the same control makes or edits the array dataset.
- "Mirror to the full body" also takes antisymmetric planes of a solid: held along the plane, free across it, the only physics.
  They get parity -1, so an eighth of a bar gives the whole bent bar.
- The older `mirror` display setting of some library models stays; for those the shortcut is not offered.
- The menu of a dataset also offers a plot group, so that a chain ends in a picture without a detour.

## Repairs after the audit (2026-12-27)

- Named quantities by class: in (r, z) models a current density stored as one number (`J`, `J_re`, `J_im`) turns around the axis like
  `A_phi`; it was treated as pointing along z, so a coil mirrored in z got its current reversed. All stored names of all solvers were
  gone through; this was the only one. The signs are tested by class (polar, axial, stress, magnitude, scalar) in both geometries.
- r and phi, one convention: they belong to the axis of the revolved copy a point lies in, for components (`u.r`), stored fields (`Br`,
  `srr`) and the coordinate r alike; x, y, z are those of the whole body.
- Overlap of copies: every pair is tested (cells against cells, any thickness above 1e-6 of the size), nearest first and with a bound on
  the work. Offsets that lead back to the same place are refused by the model check; overlap is listed under Messages and at the
  dataset as soon as there is a mesh.
- Cuts through curved cells divide the cells into straight pieces until the error is below 2e-3 of the cell, at most 16 pieces a side.
- A cut on the border of two domains keeps its values and says whose they are: a plane takes the side its normal points away from; a
  line or point states the domain it reads (tooltip of the value, note of the plot).
- Shortcuts write the physics of the shown field. A shortcut switched off removes what it made, unless that was changed since or is
  read by something else. What a button made is remembered in the session, not in the model: after a reload nothing is removed.
- A thin membrane has very many sides: its revolved surface is drawn with fewer steps around the axis, at least 24, instead of refused.
- The unit Wb was unknown to the unit parser, so no expression could read `A_phi`; added.
- Undo with a folder of the results tree open ended in an error page: the comparison of two lists of different length. Adding to an
  open folder did the same; released on its own as 0.2.7.

## Tasks

- [x] spec: shapes, chains, refusals, parity of a whole physics
- [x] post: spaces, mapped fields and gradients, lines, planes, integrals, max/min
- [x] tests against closed forms: plane wave through 5 cells, revolved field on a plane, integral of a revolved body, mirrored half
- [x] web adapter: values, tables, line plots, picture of a cut plane or mirrored body
- [x] tree: add dataset on a dataset, pickers, hover details, shortcuts
- [x] graphics view (after the branch of the viewer is merged)
- [x] three library models; contract C10; checks; local server
- [ ] Wentao looks at it; merge

## Library models that show it

- `anti-reflection-glass-wedges`: cut line through five wedge cells (Ez, real part and magnitude).
- `egg-in-changing-water`: the whole egg, and a cut plane 6 mm beside its axis.
- `beam-with-blocks-bands`: sideways movement along five periods, now and a quarter period later.

## Open

- Several curves, also from different datasets, in one polar plot: needs a polar plot group (today the only polar picture is the
  far field inset). Left out, more than a small change.
- Animation over a swept parameter for a complex field: works since 0.2.4 ("Sweep of theta" in the glass wedge model, looked at
  again at 0, 30 and 60 degrees with five cells); nothing added.
- Complex far field as a quantity (only the scattering width is one today).
- A rainbow colour map.
- On derived datasets: arrows, streamlines, lines, markers, points, slices and isosurfaces are refused; no probe by a click on a
  3D body, no selection or hiding of parts, no saved camera.
- Faces of curved 3D elements are drawn as 4 flat triangles each; values at the corners are exact, between them linear.
- A section with more than 25,000 quadratic triangles (all copies together) is drawn with one flat triangle per cell on its two
  cut faces instead of four.
- Overlap of curved bodies that the mesh cannot tell from touching is allowed with a note.
- Values on a `join` and on anything built on one.
- Copies of a revolved body whose axis is turned by a slanted mirror plane are refused: their overlap is not tested.
- A cut line exactly along a border may read one side on one stretch and the other side on the next; the note says so.

## Cost, measured

- Pictures (time shown in the graphics corner, per frame): 0.2 to 7.6 ms.
- Work on the branch: 14:30 to about 15:20 PST by one agent. Tokens: N/A (not visible to the agent).

## With the new toolbar, 2026-12-27 17:03 PST

- The three shortcuts are fixed controls of the group Copies (DevLog-088): always there, grey with a reason, pressed when active.
- One way to revolve: the dataset. Play uses it on a copy of the model, nothing is written to the model. The revolution that lived
  in the viewer only is gone; its cases (values per cell, jumps between cells, unsolved parts) are tests of the dataset now.
- Second audit, four points: thin overlaps of curved bodies refused by halving the cells, or a note when undecided; a second
  click after Undo uses the plot that is there; a plane through 8 copies of 3072 strongly bent cells: integral 8.3 s to 0.9 s, picture
  0.6 s to 0.12 s, same accuracy; one sentence about |u.x| over a full turn in the "i" text of evaluations.
- Found while looking at Play: the body of a section with 115,200 cells took 25 s to build, now 1.6 s (box of the mesh taken once,
  number keys instead of text; same geometry). Values of the section were scaled for another unit while the worker was busy after
  switching Revolve off; the section now always asks in its own unit.
- Looked at: animation on the revolved egg, the mirrored bar and the second study of the steel shell at 1440 and 390 px.
- 2026-12-27 18:21 PST, on the final toolbar branch: derived datasets follow its rules. Automatic bend: 10 % of the diagonal of the solved
  bodies over the whole period (`bentScale`, one function with the view of the solution), less where the phase turns between
  copies (`DatasetValues.turn`). Animate starts at the phase of the still picture. The curve panel and the one-line toolbar use
  the measured heights here too. Mirror says why it is grey: periodic sides, no symmetry planes, a revolved body, or Play.
- Helmholtz coil revolved: framed at the region of interest of the model (`focus`), colours over 1 to 99 % of the drawn area in
  it: 0.70 to 28.8 uT, the section shows 0.70 to 28.7. Without a region the whole body is framed, as before.
- Animation bar in one line at 844 x 390, 1024 and 390 px (band diagram of the square rods); in Play the headline stands below it.
- 2026-12-27 18:59 PST, recheck. Mirror took the first solid of the model for its signs, not the one the study solves (steel bar with four
  solids). Repeat cells, the reasons on grey buttons, the quick view and the drawing of a dataset now ask the study too
  (`physicsOf`, `isPeriodic` in chains.ts). New test: every shortcut that is not grey on all library models and all their
  studies (103 studies with something to look at, 16 s, no solve). The 3D camera uses the free area below the toolbar, as in 2D
  (`setRoof`); looked at with the beam, the egg and the steel bar at 844 x 390, 390 and 1440 px, still and animated.
