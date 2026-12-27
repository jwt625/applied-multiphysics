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

## Tasks

- [ ] spec: shapes, chains, refusals, parity of a whole physics
- [ ] post: spaces, mapped fields and gradients, lines, planes, integrals, max/min
- [ ] tests against closed forms: plane wave through 5 cells, revolved field on a plane, integral of a revolved body, mirrored half
- [ ] web adapter: values, tables, line plots, picture of a cut plane or mirrored body
- [ ] tree: add dataset on a dataset, pickers, hover details, shortcuts
- [ ] graphics view (after the branch of the viewer is merged)
- [ ] three library models; contract C10; checks; local server
