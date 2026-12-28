# Lane result-datasets (DevLog-087)

2026-12-27, branch `result-datasets`, started from version 0.2.4, moved onto 0.2.5 (ab7d76e).

- 14:30 PST: plan in DevLog-087.
- 14:41 PST (4760116): `packages/spec` shapes and refusals; `packages/post` space, mapped fields, planes, lines, integrals; adapter.
- 14:47 PST (a756d16): surface of repeated, mirrored and revolved 3D bodies with the inner faces left out.
- 15:10 PST (110da26): menus, dataset pickers, shortcuts, plots of derived datasets, three library models, their previews.

## Checks

| check | result |
|---|---|
| plane wave through 5 cells: jump from cell to cell | < 1e-12 |
| integrals over copies against count and phase sum | 1e-12 |
| integral of a revolved body against the axisymmetric one | 1e-13 |
| cut plane through or across the axis; beside it; slanted | 1e-12; 1e-5; 2e-5 to 3e-5 (flat triangles) |
| mirrored half against the full model | 1e-10 to 1e-12 |
| Bloch phase along the wedge line, real solve | < 1e-9 |
| mirrored line integral, quarter plate: normal stress twice, shear cancels | 1e-9 |
| real modes at 0 and 180 degrees: shape to both sides, magnitude equal | mirrored bar, revolved shell, five beam cells |

Looked at in the headless browser: all three shortcuts, node selected with its settings, off again, view links of 0.2.4, GIF of a
cut plane and of a revolved body, width 390 px, sweep animation.

## Found on the way

- A mode plotted by a formula, such as the length of the displacement, was drawn on a derived dataset with its arbitrary amplitude
  (1e10 nm) and could not move; now normalized and moving as on the solution.
- The first version of the mirror shortcut turned an eighth of the bar into a half: the antisymmetric plane was missing.
- Changed tests, because the behaviour changed: a dataset node now takes additions (`tree.test.ts`); a mirrored dataset now has
  values, so the "not evaluated" test keeps the join and checks the mirrored integral instead (`results-eval.test.ts`).

## After the audit

| check | result |
|---|---|
| shell of a sphere, 6 curved elements from pole to pole, central, slanted and shifted planes | area within 2.5e-3 (was 5.5e-2) |
| plane on a border of two domains, normal up and down, one side open | 1e-9, side as stated |
| mirrored quarter plate against the half plate solved alone | displacement 5e-5, drawn motion 4e-5, integrals 2e-6, stress 6e-3 |
| mirrored wire around an axis against the pair solved together | potential 6e-4, total current 5e-6, current density 1.3e-2 (5e-3 with a finer wire mesh) |
| array of one wedge cell against three wedges solved together | complex field 2e-4, pictures at 0, 90 and 180 degrees 3e-4 |

The meshes of the compared models differ. The port of three cells sends the same power as that of one, so its field is lower by the
square root of three; the comparison takes that out.

2026-12-27 17:03 PST: merged with the new toolbar and the four points of the second audit; list and times in DevLog-087, last section.
