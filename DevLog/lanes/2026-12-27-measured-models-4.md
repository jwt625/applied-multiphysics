# Lane log: measured examples as shared models, round six (DevLog-082)

## Plan (written after the start, 2026-12-27 03:08 PST)
- [x] Cases MEAS-070 to 074 by script from setup and comparison; records from CLI runs; comparison with the frozen runs
- [x] Recheck of the misses against the papers: section 9 of runs/GEOMETRY-RECHECK.md and the later findings of the cases
- [x] Rows 70 to 84 of ENGINE-FEEDBACK.md, rows and table of round six in RIGHTS.md
- [x] Catalog, previews, README counts, browser checks

## Log

| Case | Paper | Models | Pass / miss / reported | Largest relative difference from the frozen run |
|---|---|---|---|---|
| MEAS-070 | Peron 2020 | flax-laminate-curvature | 4 / 2 / 0 | 2.7e-9 |
| MEAS-071 | Yoo 2022 | silicon-rib-junction-capacitance, -resistance | 3 / 2 / 0 | 2.5e-11 |
| MEAS-072 | Tolpygo 2021, lines | niobium-line-ground-planes, niobium-microstrip | 5 / 1 / 2 | 0 |
| MEAS-073 | Tolpygo 2021, slots | niobium-line-slotted-planes | 3 / 0 / 1 | 0 |
| MEAS-074 | Hickman 1922 | single-layer-coil-round-wire | 6 / 3 / 24 | 0 |

- Sum 21 of 29 graded values within the limits, 8 misses, equal to the frozen runs.
- Peron: the curvature is read from the end of the straight part instead of a circle through the middle line, so no paper code is needed.
- Yoo: the reference values were derived by the authors with a circuit model; every row and the open remark say so. Phase and loss of the same paper are still to be run blind; their record and key are held back.
- Tolpygo: a case cannot exchange a material, so the microstrips have a model file of their own, made by script from the frozen setup. One reported value (microstrip over a slot) is taken from the frozen run through `paper_run`.
- Hickman: departures of the run stand in the case: the finest mesh step was solved on a coil of 80 turns only, and three trial solves went above 2 GB.
- Hickman, model file: the default mesh size at the wire surface is 1.2 mm instead of 0.6 mm (browser peak 1249 instead of 1633 MB). The case sets 0.6 mm in every row, so the graded solves are those of the frozen run.
- Plots have readable names. No change to physics, geometry or materials of the frozen models.
- Peak memory of the CLI runs: 070 0.68, 071 0.57, 072 2.2, 073 1.65, 074 1.9 GB (9 min). MEAS-072 needs a process of its own.

## Dashboard, 2026-12-27
- First plots: every model opens on a line plot that can be read. Added for that, results sections only: an upright cut line through the niobium lines, a cut line along the slab of the resistance model. The field maps stay as second plots; the air regions are so large that the lines are a dot there.
- The coil opens with the coarse mesh; the card says how it differs from the compared solve.
- The three niobium models open on one solve. Their sweeps solve several points side by side and need 2.2 to 2.8 GB in the browser; the card says so.
- The head of a line plot in the workbench shows its `label` instead of its id when there is one, as the toolbar does for maps (one line in Workbench.svelte).
- Browser peak of one Compute, all processes of the browser: flax 710, capacitance 1331 (sweep of five voltages), resistance 560, niobium 954 to 1059, coil 1312 MB.

## Follow-up on the display, 2026-12-27 05:22
- Distance axis of a line plot: the unit follows the longest line of the plot, no longer the size of the model. An `xunit` in the model file still decides. 19 models change: 17 with a line plot of their own, and the two heated wires, whose preview is drawn along the radius.
- Coil: the cut line ends 0.1 % inside the wire. The last point lay on the edge and read 0; it now reads 0.0114 A/mm^2, like its neighbours. One graded solve repeated (coil 8.24 cm, 3 kHz): the same number to the last bit.
- Card text of models that need refined meshes: the largest error is taken over all graded values, not only over those outside their limit. Only the RDL microstrip changes (0.22 to 0.28 %).
- Narrow phones: result and dimension of a card go over two lines when they do not fit on one (one card: axisymmetric cylinder cavity).
- Seen, not changed: the line plot of the voltage in the TFLN modulator model says that the field has no step 1. The line graph asks for a step of the mode solution, the voltage has only one.
