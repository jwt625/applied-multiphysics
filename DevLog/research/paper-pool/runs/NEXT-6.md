# Sixth round of blind runs: 4 papers, 6 files

Prepared 2026-12-27 00:33 PST. **Second reading and leak check by another reader: finished 2026-12-27.** Engine released 2026-12-27, commit 7550537: files 1 to 5 can start. File 6 is closed until the step from carriers to the optical mode exists. 2026-12-27: yoo2022 split into files 5 and 6 so that 5 can be compared while 6 stays closed; the loss change is report only, because the paper does not say which arms had the bias. This file holds no measured values and does not say which simple estimates work, so runners may read it. No simulation was run to prepare it.

## Rules for the runner
- Follow the skill run-blind. Of this round read this file and your own blind file; no other round file is needed.
- Never open `*.key.yaml` (the command does it), the records and READMEs in the letter folders, `RIGHTS.md`, `references/`, `blind/SECOND-READER.md` or any file with LEAKS in its name.
- Hash the setup before the first solve. Freeze the results before the key is opened. Limits and the choices under `main_run` are fixed. A range under `missing` is a separate sensitivity run.
- Pointing to the key in a setup: `target` counts from 0 in the order of the blind file. `at` is the first cell of a row. Rows with two or three input columns are named with all cells, for example '16,2.5'.
- One heavy process at a time, Node heap at most 1536 MB.
- "Not released" in a blind file dates from before commit 7550537; the parts named there are now in the engine, except the optical step of file 6.

Closed for this round, whole folders with their audits and READMEs: `M4`, `N3`, `P6`. Also closed: all DevLogs (the numbers below only say where a statement comes from), every LEAKS file, every key. Do not search the DevLog tree by paper name. A runner who has read one of them says so in the result.

## Files

| Order | Blind file (`blind/`) | Physics | Graded | Memory (estimate) | Input gaps |
|---|---|---|---|---|---|
| 1 | `hickman1922-single-layer-coils.yaml` | axisymmetric eddy currents, 160 turns with the same net current | 9 values, 5 and 7 % | small to medium | conductivity of the wire |
| 2 | `tolpygo2021-ground-slot-inductance.yaml` | superconductors in 2D, planes with a slot | 3 ratios, 4 % | small | width of the planes |
| 3 | `tolpygo2021-nb-line-inductance.yaml` | superconductors in 2D, one or two planes | 6 values, 10 and 6 % | small | real line width |
| 4 | `peron2020-flax-laminate-curvature.yaml` | direction-dependent elasticity, swelling per ply | 6 values, larger of 15 % and 0.004 1/mm | small | size of the strip in water |
| 5 | `yoo2022-pn-junction-capacitance-resistance.yaml` | carriers in silicon | 5 values, 20 and 25 % | medium | doping profile, place of the via |
| 6, closed | `yoo2022-pn-junction-phase-loss.yaml` | carriers in silicon, optical mode | 3 values, 20 % | medium | doping profile, definition of the product |

Order: physics not covered yet, clear geometry, small memory. Expected agreement was not used.

## What the engine needs, from the lane reports of 2026-12-27
- Eddy currents and superconductors as volumes: DevLog-070. Solid turns take a net current each; planes that share the return current use `return-conductor`. The series resistance and the direct-current resistance of a coil are outputs. The resistance of one turn inside a coil is not: give the middle turn its own coil condition and add its own and its mutual part.
- Stiffness per direction: DevLog-072, 2D plane stress takes the tensor of each material. The free strain is equal in all directions of one material; the blind file allows that.
- Swelling: DevLog-073, proportional to the content. With a uniform content per state a free strain per ply is enough; a negative one must be accepted, otherwise use thermal expansion with an equivalent coefficient. The curve against time is outside the engine: swelling is not proportional to the content.
- Carriers: DevLog-069, capacitance and conductivity. The step from carriers to index and loss is not built; phase and loss wait for it. Files 5 and 6 have separate keys. The runner of file 5 leaves file 6 and its key closed.

## Versions to check before the freeze, 2026-12-27
Engine: commit 7550537, source hash 3f57b9bc9396 (first 12 digits, as the command writes it into every solve file under `engine.source`; it covers `packages/{core,geom,materials,mesh,physics,post,spec}/src`). A later commit is fine if the source hash is the same. If a hash differs, stop and tell the coordinator.

| File (blind files in `runs/`, materials in the repo root) | SHA-256 |
|---|---|
| `blind/hickman1922-single-layer-coils.yaml` | 0b949b757e76091c7b69971331c016ed956ce543d26e50942c752de20c9507f3 |
| `blind/tolpygo2021-ground-slot-inductance.yaml` | 127ac0edad2027a561ffa77a96453de153f890166519048224342da99ec0e275 |
| `blind/tolpygo2021-nb-line-inductance.yaml` | 43307c4bc244b85953fda65ed28a04ff311fb516356f009c3f85f220a462b588 |
| `blind/peron2020-flax-laminate-curvature.yaml` | 6e9ee9d3da3bb65f68246e7cff72f942112296d7012f0816899b391f28a48f4f |
| `blind/yoo2022-pn-junction-capacitance-resistance.yaml` | e8ce6373c1102a10d03a0c131666d3a632c6f3717f53e27a2b84af884b470888 |
| `materials/copper.yaml` | 3ce693e901029c22366b965cf310dc50fcb9b394b2f7829f155b71bed4d62e16 |
| `materials/silicon.yaml` | e3e413d5210a71296fd29d8b65e5885dbef8600c9cc0a1dd7830e8eadd5ed36d |
| `materials/sio2-thermal-oxide.yaml` | 91da736c27b7ab892fe2208a3836d0237f28dbfea818b405040ed83734e0ebef |

Check with `shasum -a 256 <file>`, own files only, no wildcard.

## Before the first solve
Plot the geometry and compare it with the blind file.
- hickman1922: the mean diameter runs from wire axis to wire axis; with 160 turns the middle plane lies between two turns.
- tolpygo2021: heights are clear distances between metal surfaces, not between middle planes. The near plane is the upper one for layer 6.
- peron2020: one ply along the strip and five across, equal thickness; strains count from 50 % humidity, not from dry.
- yoo2022: the widths of N and P count from the junction, so they include half of the rib.

## Not in this round
- placette2012: a controlling length in the paper is in doubt.
