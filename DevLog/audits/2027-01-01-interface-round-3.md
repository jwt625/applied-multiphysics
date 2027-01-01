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
