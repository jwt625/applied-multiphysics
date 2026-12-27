# Lane: thin nitride strip guide, 2026-12-27

Goal: publish a weakly guided thin nitride strip as a model, and let the engine say which modes of a large closed box are guided.

## Found before any change (12:09)
- Strip 1.5 um x 80 nm, library indices, box 40 um wide, 20 um oxide below, 15 um air. The default search starts above the largest index and lists by index, so a guided mode, if there is one, is mode 0.
- Fault: with 0.5 and 0.2 um of oxide on top nothing is guided, and `neff_0` is then a mode of the box (about 1.4442, below the oxide index 1.44442). Nothing in the output says so.

## Plan
1. em-modes `settings.guided` (optional; absent = no change): a mode is guided when its index lies above the largest index at the outer walls, both with the walls as given and with electric and magnetic walls exchanged. Only guided modes are returned; the change of the index is reported as `neffWallError_<k>`. No guided mode: the run stops and says why.
   - `cutoff`: stated index where a film reaches the side walls (index of its slab mode). `keep`: boundaries that are part of the guide (mirror planes).
   - refused together with pml, bend and the coupled path.
2. Tests: slab against its closed form, no guided mode below cutoff, film at the wall, mirror plane.
3. sims: strip with a sweep over the top oxide; leakage into silicon with the absorbing layer if it holds.
4. Checks: slab closed form, mesh and box convergence, second formulation if the repo has one.

## Progress
- 12:25 `settings.guided` in `packages/physics/src/modes/guided.ts`; absent = the earlier path, unchanged. Costs one more solve.
- What was there already and stays enough: search from above and order by index (a guided mode is first), power by region as an integral in the results, and for the leakage `pml` with `pmlCheck` and `neffShift`. Missing was only the decision guided or not.
- Published model: guided from 0.7 um of oxide on top (1.444709) to 6 um (1.452121), none at 0.2 and 0.5 um: these points of the sweep stop with the reason. From 4 um on a TM mode is guided too (1.444487, only 6e-5 above the oxide index).
- Box: 20, 40, 80 um wide gives 1.447647, 1.447648, 1.447650 at 1 um on top (coarse mesh) and 1.444665, 1.444712, 1.444714 at 0.7 um. Mesh: 75 k to 386 k unknowns moves the index by 6e-7 at most (0.75, 1 and 5 um).
- Second formulation written for this lane, finite differences on a graded Yee grid (`validation/optics/thin_strip_fd.py`): index differs by 4e-6 to 5e-6.
- Leakage into silicon: the absorbing layer holds for this geometry. 1094.0, 261.8, 18.15 dB/m at 3, 4, 6 um of oxide below against 1094.6, 261.9, 18.18 dB/m by finite differences. Own change with layer thickness, window, silicon mesh: below 0.1 %.

## Limits
- `guided` is refused with pml, bend and the thermo-optic and electro-optic couplings. A film that runs into the side walls needs the index of its slab mode as `cutoff`: without it modes above the film index are still found, otherwise the run stops and asks.
- The leakage model needs a start value for the search, taken from the model without silicon.

## Checks (12:38)
- `pnpm check` exit 0; all 61 tests of the mode solver pass; everyday set: 2 of 1169 failed, both the model count in the README (168 to 170, corrected, test repeated). Quick regression: 11 of 11 papers the same. The complete suite and the merge regression were not run.
- Previews of both models made and looked at.

## After the audit (13:13)
- Cutoff from the largest principal value of the permittivity tensor (off-diagonal part included).
- Comparison mode by mode dropped. Index alone was considered and not used: walls can lift one mode as given and a different one when exchanged. Now the field must lie in the span of the modes of the second solve near its index; the distance in index that holds half of its power is `neffWallError_<k>` and must be smaller than the distance to the cutoff. More modes of the second solve are taken until every mode is found (64 at most, then the run says that it is not decided).
- Walls are all outer edges of the solved cells, also towards cells that are not solved. Holes and conductors inside stay as they are.
- `neffShift`, pml, bend, couplings and cutoff N/A are refused by readiness and run with the same sentence.
- Absorbing medium at the walls is refused: the continuum there lies on n^2 = eps - s in the complex plane, so no real index separates it from guided modes.
- Audit cases: 7 cores with 1, 3, 14 modes and 5 cores with 3 all confirmed; 183 small windows, none accepted.
- Left to the user: a stated `cutoff` that is too low, or a kept wall next to a medium above the cutoff; a note says when the walls still move a mode by more than 1e-4.
