# DevLog-085: rebuilding the owner's earlier simulations

Started 2026-12-27. Goal: rebuild the owner's earlier simulations in this engine and use them to find gaps in solver, harness and interface.
Delivery: one worktree, branch and pull request per change; merged only on the owner's word.

## Rules for this work (owner, 2026-12-27)
- The earlier models, their configurations and their results stay on the owner's machine. This log names engine gaps, tests against theory, and rebuilt models. It never states a benchmark value or a difference to one.
- Rebuilt models take material values from cited open sources, not from the earlier files.
- Who builds a model gets its inputs, not its results. The comparison comes after the setup is fixed. A miss stays a miss; no limit is widened and no value tuned to fit.
- Archive: read only, one-shot read commands. Local copies are listed in an ignored file and removed by name at the end.
- Results are read from the packaged files directly; the original program is not started.
- Models by colleagues: for local validation.

## Tasks
| # | Task | Engine work | State |
|---|---|---|---|
| 0 | Inventory and ranked list (local file) | none | done 2026-12-27 |
| 1 | Refuse study types a physics does not solve | study check for every physics and coupling | built, audit running |
| 2 | Periodic heating of a two-layer body | heat driven at a frequency (complex amplitude) | solver built, audit running; model waits for material values with a source |
| 3 | Surface wave cell, 2D | periodic faces for solids, eigenmodes at a wavevector | running |
| 4 | Acoustic guide between soft claddings, 2D | wavevector sweep, band plot for solids | after 3 |
| 5 | Plastic beam with wide sections, 3D | periodic faces in 3D | after 3 |
| 6 | Piezoelectric block with two electrodes | response over frequency, terminal admittance | running |
| 7 | Same block with inductor and capacitor | circuit elements on a terminal | after 6 |
| 8 | Transducer cells with two and four phases | periodic faces and absorbing layer for piezoelectric models | after 3 and 6 |
| 9 | Anti-reflection layer against cones, 2D | ports in a periodic cell, map over angle and frequency | running |
| 10 | Thin nitride guide | picking the guided mode among box modes | after the reference reader |
| 11 | Reader for stored results (local tool) | none | running |

Later waves: sloped walls and booleans in 3D, driven 3D electromagnetics with ports, point sources, static piezoelectric benders, elastic ports; then open 3D cavities, optics with mechanics in 3D, piezoelectric solids in a fluid, layout import.

## Gaps found by reading the code (abf7d38)
- elastic, electrostatics, currents, heat: a frequency study is accepted and the static result returned without a note (packages/physics/src/elastic/index.ts:593).
- No periodic faces, absorbing layer or frequency response for solids and piezoelectric models.
- 2D waves: ports and periodic sides exclude each other (packages/physics/src/wave2d/index.ts:79).
- 3D electromagnetics: closed cavities only. 3D shapes: boxes, one cylinder or one stack with vertical walls. No import.

## Log
- 2026-12-27 11:38 PST: inventory done, order and rule wording confirmed by the owner. Files for tasks 2 to 9 copied for local use, checksums equal to the archive. Lanes started for tasks 1 to 3, 6, 9 and 11.
- 2026-12-27 12:05 PST: tasks 1 and 2 (solver) built (lane log `lanes/2026-12-27-study-check-and-periodic-heating.md`). Memory estimate of frequency studies corrected: complex factors hold 16 bytes per entry, not 8.
