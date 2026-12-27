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
