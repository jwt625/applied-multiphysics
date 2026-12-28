# Lane: missing modes of periodic solids, and the view of repeated copies

Started 2026-12-27 15:31 PST. Branch `wave-machine-modes`, from 1aa0a8b.

## Found before any change
- Reproduced: a half arm cell at one wavevector lacks its slowest wave (2.91 Hz) with the default search frequency and has it with 1 Hz; a second cell lacks number 5 of 6.
- Cause: the projected matrix of the Krylov search is built with plain dot products and is not symmetric, although the operator is symmetric in the mass. Equal eigenvalues (every one is double in the real form of a complex pencil) then come out as complex pairs with a tiny imaginary part. The search kept real values only (limit 1e-9), so it threw such a pair away at a restart and at the end. The search was complete before the restart: 2.91 Hz is there in cycles 4, 6 and 8 and gone in 5, 7 and 9.
- The far shift makes this likely, it is not the fault itself: all wanted values lie within 1e-4 of each other, so pairs stay uneven over many restarts.
- A search that did not settle within its restarts was not reported anywhere.

## Plan
- [x] 1 Search: block Lanczos in the inner product of the mass, in which the operator is symmetric (`packages/physics/src/common/lanczos.ts`). Its projected matrix is symmetric, so no eigenvalue can be complex and none is thrown away. (First idea, to keep the two parts of a complex pair: given up, it repairs the symptom only.)
- [x] 2 Completeness check on large factors and on the split solver: time and memory measured; the search is repeated when a mode is missing.
- [x] 3 Shift: a shift more than ten times farther below 0 than the wanted values moves once to their size, when the first basis does not settle. A default shift from the softness of the structure is not needed: the first basis shows the softness.
- [x] 4 Words at the result when the check could not run, failed, or the search did not settle.
- [x] 5 Tests: dense comparison on small meshes; slender, free, stiff bodies; sweeps.
- [x] 6 Library: eigen models before and after; daily regression.
- [x] 7 Three wave machine models solved again; texts, previews.
- [x] 8 Default view aims at the middle of all copies.

## Progress
- Two equal chains with soft links and uneven masses, 108 cases against dense values: the old search is wrong in 88, the new one in none, and every check passes.
- Count on the split solver: number of negative pivots of the inside plus that of the condensed sides (Haynsworth). 0.1 to 0.9 s at 33,000 to 48,000 unknowns. The condensed matrix now comes from one LDL^T with the sides last, 0.9 to 1.5 s instead of 3.4 to 7.6 s, so a whole run is not slower.
- Count on direct factors up to 6e7 stored entries (before 8e6): the solve of the largest library models takes 1.5 to 2.2 times as long (4.4 to 7.4 s, 6.3 to 14.1 s), at most 0.4 GB more memory. From 8e6 entries on the factor of the search is given up before that of the count is made.
- Unknowns that no element uses gave perturbed pivots and kept the count from being made in two optical models. Such empty rows are now left out of the judgement.
- Library, 1aa0a8b against this branch, all eigen and bands studies: equal to 1e-7 or better, with three reasons for a difference:
  - `wave-machine-meander`, study `path`, third wavevector: wave 4 was missing. Now 171.6 Hz where the list gave 304.4 Hz; the band is smooth.
  - `membrane-air`, membrane in vacuum: 21.18510 to 21.18490 Hz, 9e-6. `layered-cantilever-bending`: 1.2e-7. Both are slender; the values are limited by the rounding of the stiffness.
  - The note that the check did not run is gone wherever the count now runs. In no library model does a note remain.
- Published wave machine models at the wavevector of their text: unchanged to 1e-6, and equal to the direct solver with a search at 1 Hz. Ring for m = 0 to 12: each wave changes smoothly from m = 2 on, every count passes.
- Meander, accuracy of the mesh: 2.2 percent (phi 0.2) and 2.3 percent (phi 1) against a mesh of three times the unknowns; with finer slot ends and more layers, each refined on its own, an estimate of 2.6 percent at phi 0.2. "Up to 3 percent" in the text of the model holds.
- 2026-12-27 16:16 Complete suite: 1447 of 1450 pass. Records without `...FRESH`: repaired, passes now. Out-of-date preview of the meander: made again, passes now. `version.test.ts` refuses the heading "Unreleased" until the release number is set.
- 2026-12-27 16:19 Daily regression, 11 records: 8 the same, 2 within the allowed difference, 1 moved, no verdict changed. The moved value is `m0_ez_2` of krupka2006, the share of E_z in a mode that has none: rounding noise (4e-29).
- 2026-12-27 16:23 Browser, own build: `wave-ring` opens centred on all 24 copies; frames at 0 and 180 degrees are opposite; points can be picked on copies; z component drawn on all copies, x refused; the warning shows in the view and above the table of modes (tried with a note put in by hand). Largest browser process, before and now: ring (sweep of 7 points, several at once) 3.6 and 4.0 GB in 22 and 23 s, meander 1.0 and 1.3 GB in 7 s, arms 0.7 and 0.8 GB in 4 and 5 s. The memory of the ring sweep: see below.
- Readiness of a sector refuses a material with its stiffness tensor in the model, when solid and material name a common body. A tensor material of other bodies is no reason to refuse; the run itself judges by the cells.

## Second part, from 2026-12-27 16:25
- Memory of the ring sweep: up to four points at once, about 1 GB each, not results held back (the page with one, two and all points at once: 1.5, 2.5 and 4.0 GB). In one run the matrices weighed more than the factor: the complex pencil as a real one of twice the size took about 300 MB, the factor 35 MB. Now the search multiplies with the complex matrices as they are, one storage serves every shift, and an old factor is let go before the next. Live arrays of one run: 516 to 250 MB.
- Sweeps: the first point runs alone until its mesh is known; then as many points at once as fit into 2 GB, by the nodes of the mesh. A large point gets a fresh worker.
- Solid with fluid (`coupled/eigen-ns.ts`): 2 or 3 equal cells apart from each other; the search lost modes in 6 of 20 cases, always reported as settled. Now 0 of 20.
- Guided light (`modes/vector-mode.mjs`), 1 to 4 equal guides (square silicon, nitride, metal box, weak square), order 1 and 2: modes lost in 27 of 40 cases, also in one square guide alone. Now 0 of 40.
- Neither pencil has a product in which the search is symmetric (free fluid motions; the longitudinal field enters with the other sign), so block Lanczos cannot serve here. The old search stays the first one, so results that were complete are the same to the last bit; then the count (`common/count.ts`), and only when a mode is missing a wider search that counts a complex pair as the two real values it stands for.
- Count for guides: levels close above a material index give small pivots, and later ones grow. 16000 counts at levels between known modes were right up to a growth of 3e6; the limit there is 1e6.
- Guided light with losses, absorbing layers or bends: no count from pivots exists. The search is made again without the modes found; what then comes up nearer to the shift was missed. Before: 2 of 40 cases lost a mode and 8 stopped with an error (`QR iteration did not converge`, also one square metal guide alone). Now 0 of 40. The iteration measures a split by the whole matrix after 60 steps, where it gave up before.
- Library, all 72 studies of models with guided light, before and after: every value the same to the last bit; no model had lost a mode. Time: mostly up to 0.9 s more for the extra factor or search; `inp-ridge-metal-clad` 14.9 to 18.0 s.
- Time of the count for solids: one more factor on each side of the search frequency (`pzt4-cube` 3.4 and 3.0 s). A factor cannot serve twice, its signs belong to one value; the analysis of the pattern can, and is now shared. Longer by more than 2 s: `pzt4-cube` 6.3 to 12.3 and 8.8 to 16.5 s, `pzt5a-rod-resonances` 6.3 to 10.7 s, `ln-block-two-strips` 4.4 to 7.4 s, `pzt5a-disc-resonances` 5.3 to 8.0 s, `cylinder-cavity` 5.1 to 7.2 s.
- 2026-12-27 17:16 Trial merge with `viewer-fixes`, then rebase onto main (0.2.7). The one real conflict is in `common/eigen.ts`: keep the search of this branch and put the sign rule (first of the largest entries positive) in place of the line that divides by `nm`. Merged state: type check of all packages passes but for a test file of the other branch, corrected there since; 37 tests of eigenmodes pass, the one of the fixed sign among them.
- 2026-12-27 17:30 After the rebase: type check passes; 1470 of 1471 tests, the last one (records without `...FRESH`) repaired and passing now; daily regression as before, only the rounding noise of krupka2006 moves, no verdict changed. Largest browser process, own build: ring (7 points, two at once) 1.9 GB in 30 s, meander 0.88 GB in 5 s, arms 0.61 GB in 3 s.
