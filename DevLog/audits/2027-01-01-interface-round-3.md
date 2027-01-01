# Audit: third round of the workbench interface, first pass

2027-01-01 05:17 PST. Independent audit of branch `ui-gaps-3` at c00ba6b5 against `origin/main` (release 0.3.7), on a copy made with `git archive`. Node 24.24.0. The repairs made in the worktree during the audit are not in this pass.

**Not ready.** Three blockers, all in `apps/web/src/lib/state/crystal-axes.ts`. The fixes below are proposals and were not tried.

## Blockers
1. **The words and the numbers disagree for an own stiffness tensor.** `readers()`, line of `elastic`: without an entry it says `average`. The solver (`crystalMaterials` in `packages/physics/src/elastic/crystal.ts`) takes an own `C` or `compliance` along the axes of the model.
   - Reproduce: solid in 3D, silicon, own value C (165.64, 63.94, 79.51 GPa), direction "average over all directions". A bar in tension gives E = 130.024 GPa, the <100> value by hand. The average of the library is 162.58 GPa.
   - Saved models that show wrong words (read, not solved): aln-stack-overtones (two materials, "average"), flax-laminate-curvature ("not chosen").
   - Fix: `free: 'model'` also when the override has C or compliance, and no "average" in the list then.
2. **The direction is written twice when the coupling comes last.** Solid and electrostatics on one body, PZT-4 from the library, then the piezoelectric coupling: `fitAxes` has written an entry at both physics, and the solver stops. In 3D its text speaks of 2D sections. Choosing the direction again keeps both entries. Without entries, as 0.3.7 left the model, it solves. Same in 2D.
   - Fix: adding the coupling keeps the entry of the solid only; `putAxes` writes one entry where a coupling joins the two physics.
3. **The direction of another material stays.** In a piezoelectric solid with PZT-4 and silicon, silicon changed to fused silica keeps the silicon entry, and the solver stops: the material has no stiffness tensor. The form says "Polarisation along z" for the silica. Cause: `fitAxes`, branch `if (!lib)`, condition `!poledIn(...)`.
   - Fix: drop the entry when another library material without a direction is chosen and there is no own tensor.

## Smaller faults
- A second solid physics added later has no entry. The form says "<110> along x" from the first one, while the second solves with the average of E and nu. The line "Stiffness" above it does say both. `axesOf` reads only the first entry.
- The coupling taken away: the electrostatics alone has no entry and stops, while the form shows the direction as chosen; the choice that is shown already cannot be chosen again.
- Silicon in a piezoelectric solid offers "average over all directions", but the solver has none there: the list then shows <100> (3D) or the axes of the model (2D).
- Material chosen before the physics: no usual direction is set. A 2D piezoelectric plate then solves with the axis out of the section; the form says so.
- An own poled ceramic is called "C axis along z (z-cut)".
- List of entities: its rows are not reached with Tab (tabindex -1, as in 0.3.7), only the boxes that show and hide.
- "show all" opened 65 names and the button below it says "take all 97": names that read the same are joined in one count only.
- Raw names such as `bnd:tsv.edge` stand in the tree and in the heading of a refinement. The code that writes them is not in this diff.

## Changelog
- "starts with its usual direction: ... the c axis through the plate" is not true for waveguide modes of lithium niobate and lithium tantalate, which start x-cut with the c axis along x. Add that.
- "A material of the library chosen later brings its usual direction along" holds only when a physics that reads it has the body already.
- The other lines that were tried (list below) are true. Not tried: sweep, edge dataset and average, mesh that cannot be built, "same in all directions", rows of a material without a physics.

## Passed
| Check | Result |
|---|---|
| Offered directions, derived by hand | right-handed and orthogonal, 2D and 3D; the solver reads the rows with the same meaning |
| Silicon bar, 3D and plane stress | <110> 168.956, <100> 130.024 GPa; by hand 168.956 and 130.024 |
| PZT-4 plate, 1 V on the upper face | 3D thickness -272.79 pm, length +473.18 pm; by hand -272.79 and +473.16. 2D plane strain -219.32 and +304.70 pm; by hand -219.32 and +304.70 |
| Own eps_r 10 and 40, 3D and 2D | 40.000 along the axis, 10.000 across it, as the words say |
| Own n 1.5 and 2 in a metal box | 1.8541, 1.9645, 1.4524; by hand the same |
| Own C, e_piezo, eps_r in a piezoelectric plate | -272.79 pm/V along the field |
| Guides of LiNbO3, LiTaO3, AlN, 4H-SiC in oxide, three directions | TE and TM see the index that the words say |
| PZT-4 cube rebuilt from the start page | the same 10 frequencies as `sims/pzt4-cube.yaml` to 0.01 Hz, short and open |
| Piezoelectric starters with materials without a direction | 396 run, 0 faults, notes of the page unchanged |
| Models of the library | 297 valid with the new schema; no refinement on a line |
| Single cylinders | 2 models (cylinder-cavity, cylinder-cavity-qd), none with refinement, hmin or grading; same mesh hash as `origin/main`. No evaluation case has its own cylinder |
| Refined cylinder | three axes, five settings: no inverted cell, volume 0.995 to 0.999 of the exact one |
| Browser at 1440 and 390 px | names as shown, a name not taken twice, "show all", list with filter, reason of greyed entries on hover (306 ms), tap and focus, emptied library field, Undo, Escape |
| Type check | exit 0 |
| Tests | web 732, mesh 65, spec 77, agent 79, all pass |
| Build | exit 0; private check 1952 files, nothing found |
| Content scan | clean, 41 files |
| Private numbers | 3 places, all index numbers in the generated list of notes |
| Smoke | pzt4-cube, cylinder-cavity, tsv-stress-3d pass; tfln-rib-air warns: group index 2.15e-6 from its reference on a single mesh level |

## Not checked
- That all 297 models are written back unchanged, and their run keys: only the tests of the branch cover it.
- Evaluation cases and regression set; base path check; landing pages; returning visitors.
- A refined cylinder solved with a physics; agent texts beyond a search for line refinements.
- The changelog lines named above as not tried.

# Second pass

2027-01-01 06:47 PST. Heads looked at in turn: 1f0c1408, 6a03b019, 8cc5514d, d44956a7 and 4f0e0110 (release 0.3.9). Copies made with `git archive`, same way as in the first pass. Results of an earlier head are kept only where the later ones do not touch the code concerned.

**Ready**, at 4f0e0110. No blocker is left. Four more faults were found on the way and repaired.

## Found in this pass
| Head | Fault | State |
|---|---|---|
| 1f0c1408 | A refined single cylinder was drawn refined but solved on the plain mesh: 1032 cells with and without refinement (`baseMesh` in `packages/physics/src/prepare.ts`) | repaired in 6a03b019 |
| 1f0c1408 | die-warpage-3d: the solid taken off its study and put back turned silicon from the average to <110> along x; sxx changed by 11.5 % (norm over the nodes) | repaired in 8cc5514d |
| 6a03b019 | A solid ticked into the study after it was added stayed at the average of silicon. The repair proposed by this audit caused it | repaired in 8cc5514d |
| 1f0c1408, 8cc5514d | A library material whose direction the app has written cannot be deleted: "needed by Physics, elastic1: crystals 1 material; change that first" (`deleteNodePatch` in `apps/web/src/lib/state/edit-ops.ts`). In `origin/main` the silicon of a new solid model is deleted | repaired in d44956a7 |

## Blockers of the first pass
All three are repaired. Own stiffness: shown <100> along x, solved 130.024 GPa. Coupling last: one entry. Silicon to fused silica: entry gone, solves. A file with two entries says so, and one choice repairs it.

## Order of steps
- 14 orders in 3D and in 2D, bodies given later in some, solved against axes written by hand: 28 runs, 0 faults, Undo exact in all (8cc5514d).
- `crystal-axes-solver.test.ts` compares with the axes that the functions of the solver return, not with a second copy of the words. Run on the sources of c00ba6b5, with stand-ins for two functions that did not exist then, it fails with 5145 disagreements. It leaves out waves in 3D, and it counts states that the solver refuses without a check.
- Solid added to heat, electrostatics or currents, 2D and 3D, silicon: the same words when it is added, when it has its body and when it is ticked; the solver uses C (8cc5514d).
- A solid without a body in a model of four materials gets entries for every material with a direction, and they stay. No issue in the validation; frequencies identical with and without them for each material, 2D and 3D.
- A solid added to 253 library models, given all bodies and ticked: 20 materials then have a second reading at the average, or along the axes of the model. Those traced take their direction from angles of the coupling, so there is no entry to take over. The words name both readings. The same on 1f0c1408.
- Solid off the only study (2 models): words unchanged, the list of what is missing gets only notes on results that read the solid. No library model has a solid that no study lists.

## Cylinder (6a03b019)
Rod of 1 mm radius and 2 mm height, heat flux on the top, side held. By hand 5.34686 K.

| Mesh | Cells | Rise (K) |
|---|---|---|
| plain | 1032 | 5.36634 |
| finer at the side, axis z and axis x | 3456 | 5.36296 |
| finer at the top | 8436 | 5.36048 |
| finer at the side, level 1 | 27648 | 5.34964 |
| fine all over | 53601 | 5.34898 |

Sound in the same rod with closed walls, finer at the side: first radial pair 100511.2 Hz in order 2 and 100902.1 and 100903.5 Hz in order 1; at level 1 100510.5 and 100611.1 Hz; by hand 100510.5 Hz. The two cylinder models of the library keep the same mesh hash as with the earlier call.

## Other checks
| Check | Head | Result |
|---|---|---|
| Waves in 3D with a crystal | 1f0c1408 | LiNbO3, own eps_r 4 and 9, sapphire: permittivity along the axis that the words say |
| 297 models | 1f0c1408 | text back byte for byte after an edit and Undo, run keys and meshes equal to `origin/main`, 0 faults |
| Off and on, solved | 6a03b019 | aln-plate-resonator-six-fingers, clamped-ln-drum, strip-transducer-under-water: same values, also where the entry moves to the other side of the pair |
| Smoke | 1f0c1408 | pzt4-cube, ln-silicon-bender, cylinder-cavity, tsv-stress-3d pass |
| Base path | 1f0c1408 | exit 0 |
| Landing links | 1f0c1408 | hot-arm-actuator, ln-block-two-strips, silicon-rib-junction-capacitance: 5 pictures come out of their link |
| Browser, 1440 and 390 px | 1f0c1408 | "show all" adds nothing; coupling taken away keeps the direction, Undo brings it back; mesh that cannot be built is listed; "same in all directions" gives one field |
| Sweep, 1440 px | 1f0c1408 | each parameter brings its own value and unit |
| Mesh tests | 6a03b019 | 65 pass |
| Physics tests | 6a03b019 | 797 pass |
| Type check, web tests | 4f0e0110 | exit 0; 741 pass |
| Production build | 4f0e0110 | exit 0, with and without the test hooks; private check 1952 files, nothing found |
| 297 models again | 4f0e0110 | text back, run keys and meshes equal to `origin/main`, 0 faults |
| Off and on, solved again | 4f0e0110 | the three models above and die-warpage-3d: same values for every physics |
| Smoke again | 4f0e0110 | the same four models pass |
| Material deleted in every model | d44956a7 | 55 materials with a direction: deleted with their rows and the notes on them, no path left that leads nowhere, Undo gives the text back byte for byte |
| Material deleted by click, 1440 px | 4f0e0110 | silicon, PZT-4, lithium niobate, fused silica in new models, and silicon in silicon-guide-vibration-shield: gone, Undo gives the text back |
| Heat first, silicon, solid added and put in the study by click, 1440 and 390 px | 4f0e0110 | "(100) wafer, <110> along x" before and after |

- A direction that nothing read passed from lithium niobate to silicon (<100> instead of <110>, with right words): found on 8cc5514d, repaired in d44956a7.

## Smaller, open
- List of parts for a mesh refinement: Enter takes a row, the new mesh rebuilds the rows and the focus falls to the page; a second Enter ends picking instead of dropping the row. With the mouse it works. The changelog line "Enter takes or drops one" is not true there. Planned for the next round.
- `hmaxZ` on a single cylinder is ignored without a note.

## Notes on the audit
- One set of solves (rod, up to 53601 cells) was started without the guard by mistake and repeated with it. For about a minute three jobs were queued instead of two. The web tests of 6a03b019 and the builds of 8cc5514d were stopped because a newer head was coming.

## Not checked
- Landing links and base path on a later head than 1f0c1408.
- Evaluation cases and the regression set; returning visitors; agent texts.
- Average and edge dataset that start empty: only the test of the branch, not by click.
