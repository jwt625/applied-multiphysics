# Page memory of driven 3D waves, a finer curled horn, flat cells in the eigen solver

Branch `wave-memory`, started 2026-12-28 17:51 PST from the batch of release 0.2.22.

## Plan
1. [x] Measure by step what fills the page during a driven 3D solve; the cheapest change that brings the finer horn below 1.7 GB with the same scalars.
2. [x] Publish the finer horn: numbers, error statement, card, sweep in the page.
3. [x] Eigen solver: a trial with the unknowns of flat cells solved directly; keep it if it gains, else write down why not.

## 1. What fills the page
- How to measure: the resident memory of the page (`ps`) is too low when the machine is busy, because the system compresses it; one run read 1041 MB with a real 1715 MB. The process footprint of macOS (`footprint -p`) includes compressed memory
  and keeps its peak. All numbers of the page below are such peaks, for one frequency.
- The finer mesh has fewer unknowns (264 142 against 274 326) but needs more memory, because cells flatter than 0.1 go with all their unknowns into the block that is solved directly. Two layers in the board make its cells flat: the
  block grows from 94 535 to 128 219 unknowns, its factor from 452 to 799 MB, the largest front from 59 to 166 MB, the stack of update matrices from 82 to 148 MB.
- Two peaks of the same height: the end of the factorisation (factor, front, stack), and the end of GMRES (factor, the front that is no longer used, 102 vectors of 2 MB each).
- Not the reason: mesh and assembly (matrices 210 MB, element slots 62 MB, about the same for both meshes), kept fields (55 MB).

| Change (same mesh, the finer one) | Highest page memory (MB) |
|---|---|
| before | 2132 |
| factor kept in single precision; the vectors of GMRES in the front and the stack; two arrays of zeros not made | 1700 |
| the block's entries read from the matrix itself instead of a copy | 1615, 1617, 1617 |
| the published mesh before all changes, for comparison | 1672 |

- The factor only preconditions, so single precision does not limit the result: the factorisation itself, the matrix and GMRES stay in double precision. Steps: 60 for the finer mesh. S11, gain and input impedance of the published mesh
  move by less than 1e-9 relative; the other changes leave every bit.
- Tried and not taken: a flatness limit of 0.06 instead of 0.1 cuts the block to 85 912 unknowns, but GMRES needs 108 steps instead of 60.

## Paused 2026-12-28 19:15 PST, work in progress
- Done: 1 (memory) and 3 (flat cells in the eigen solver: 133-169 steps become 21-22, 21 s become 3.2 s, 11 350 unknowns, same frequency; even meshes keep every bit). `pnpm check` passed before the last merge of main and before 3 (3: physics types and tests only).
- Started: 2. The model has the new mesh, but its error texts, its card and its comparison level are still those of the old mesh. Do not publish before that.
- Changes of the complex S11 under one refinement each, at 2, 3, 4, 5, 6 GHz: feed 1.6 mm 0.001 0.009 0.005 0.013 0.023; three board layers 0.006 0.007 0.007 0.004 0.001; more air layers at most 0.001; cells 17 mm 0.001 0.006 0.010
  0.009 0.011; space above 60 mm 0.013 0.012 0.014 0.011 0.009; first air layer 2 mm 0.028 0.030 0.031 0.021 0.019; space beside 65 mm 0.014 0.018 0.016 0.018, at 6 GHz missing. Sums 0.063 0.083 0.083 0.076, at 6 GHz 0.066 without
  the last one. Sums of the gain 0.34 0.24 0.28 0.34 dB, at 6 GHz 0.21 without it. S11 of the new mesh: -16.4 -17.0 -17.5 -12.8 -13.7 dB. The feed and board runs took 2.4 and 2.3 GB in Node, above the 2 GB rule.
- Left: space beside at 6 GHz (a run with one frequency has names without `_0`, which `refine.mjs` does not read); texts; card; 9 frequencies in the page with the footprint; eigen solver at 96 986 unknowns; web tests; pull request.
- Next command: fix that name in `refine.mjs`, then `one fine6 6; one wide6 6` of `refine3.sh`. Scripts and results: `logs/handover-20261228/wave-memory/` in the main folder; they expect the old scratch paths.

## 2026-12-29, 16:16 to 17:20 PST: joined with 0.2.24, horn finished
- Joined with the rule that cells too large for the wave go into the direct block (at most 5 % of the cells). Same S within 2e-7; in Node:

| Model | Steps without / with that rule | Direct block | Highest resident memory (MB) |
|---|---|---|---|
| horn, 4 GHz | 60 / 59 | 128 219 / 128 477 | not compared |
| horn, 6 GHz | 204 / 104 | 128 219 / 140 681 | 1607 / 1714 |
| tapered slot antenna | 73 / 66 | 92 395 / 101 281 | 986 / 1396 |
| star coupler | 100, 113, 119 / the same | 96 075, the same | 1058 / 1310 |

  The star coupler solves the same block in both runs, so resident memory scatters by 250 MB here; the factor of the horn grows by 77 MB, that of the slot antenna by 50 MB.
- The sweep of the horn in the page first went over 2 GB (stopped at 2058 and 2065 MB). Four causes, each removed, results the same bit for bit:

| Change | Highest page memory of the sweep (MB) |
|---|---|
| the worker of the last frequency ends at once; one frequency kept in the page instead of three, and dropped ones also leave the results client | 1813, 1817 |
| factor let go before the fields are made | 1795 |
| the element slots (62 MB) let go after the last matrix, the matrix after the last solve | 1713 |
| the answer of the order-1 block written to the same arrays in every step | 1755 |
| slots and matrix freed at once (`ArrayBuffer.transfer`) instead of at the next garbage collection | 1565 |

- Cost: in sweeps of 3D waves, going back to another frequency solves it again (25 to 42 s for the horn); before, three were kept.
- Left over: space beside at 6 GHz changes the complex S11 by 0.009 and the gain by 0.05 dB, both runs with cells of 20 mm. Sums at 6 GHz 0.075 and 0.26 dB.
- Horn in the page, 9 frequencies: 280 s, 1565 MB. S11 -16.4 -12.5 -17.0 -24.0 -17.5 -19.8 -12.8 -12.7 -13.7 dB, realized gain 5.5 5.6 6.0 7.2 7.6 7.5 7.2 7.6 8.4 dBi from 2 to 6 GHz.
- Its accuracy level belonged to the old mesh and is taken out: comparison not finished.
- Not done: eigen solver at 96 986 unknowns; complete suite, regression and interface smoke (joined batch).
- Checked: `pnpm check`; web tests 522 of 523, the last one (list of records without `FRESH`) passes after an entry for the flat cells of the eigen solver; tests of the 3D waves and of the complex solves; browser smoke of the horn, the slot antenna and the star coupler passes, resident page memory 1658, 1485, 1518 MB.
- 2026-12-29, 17:50 PST, joined with main (30d1e997): points beside the shown one are dropped only when two of them take more than 64 MB, so small models keep three. Horn, 9 frequencies on the development build: one point of 54 MB held, page memory at most 1709 MB, 274 s, same values. Complete suite, regression, 20 interface checks and the 34 models with 3D waves pass.
