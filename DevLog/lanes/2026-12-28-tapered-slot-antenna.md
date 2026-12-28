# Lane: tapered-slot antenna on a board

Started 2026-12-28 10:16 PST. Branch `tapered-slot-antenna`, from 0.2.15.

## Two builds
- A, for a local comparison: the exact shape and board of an input sheet without results. Not published. Whoever compares gets it frozen; this lane does not compare.
- B, the published model: same kind of antenna, own round dimensions, board from `materials/`.

## Plan
- [x] Check of the lumped port against known answers: line between two plates, matched and mismatched (exact), and a microstrip of the width of the feed.
- [x] A: a slot that opens exponentially in the top metal, a round opening at its closed end, a feed strip on the other side that crosses the slot and ends on a wall to the top metal. 2 to 6.5 GHz. The matched layer of a sphere is replaced by a box: simple open faces for the sweep, their distance varied, one check with a matched layer (tried, see 13:00).
- [x] A: at least three meshes, every direction and the open space alone, uncertainty stated. Frozen: S11 at 10 frequencies (complex), Ey on the plane of the top metal on a grid of points.
- [ ] B: dimensions, mesh for a page well below 2048 MB, S11 over frequency, Ey with animation, far field.
- [ ] Saved plots, library entries, README count, changelog, tests, browser checks, PR.

## Progress
- 2026-12-28 10:26 PST. Lumped port against known answers.
  - Line between two plates of the size of the feed (3.2 x 1.524 mm, permittivity 3.38, 20 mm long; exact TEM solution): 97.6 ohm at both ends (matched), 50 ohm at both ends (mismatched) and 50 ohm with a short at the end. Largest error of the complex S11 and S21 from 2 to 6.5 GHz: 9e-6 with cells of 2 mm.
  - Microstrip of the same section, 20 mm, ports at the edges of the board: S11 for ports of 100 ohm agrees with the 50 ohm result converted by hand to 1e-3 or better, S21 to 2e-3 (5e-4 on the finer mesh). The port is a pure 50 ohm at the terminals it stands on.
  - The feed line itself is not that accurate on common meshes. Its impedance at 2 GHz from computed modes: 49.1 ohm with cells of 3.2 mm, one layer in the board and 2 mm of air beside it; 50.3 with 2 mm; 52.3 with 1 mm and two layers; 53.1 with 0.5 mm and four layers; 53.3 with 0.3 mm and six. Closed formula (Hammerstad and Jensen 1980, static) 53.1. The index moves by 0.7 % only. An impedance 4 ohm too low is 0.04 in the reflection of one end, up to 0.08 in S11 of a line. So the edges of a feed strip need cells of about a third of its width and two layers in the board; the curled horn has cells of 3 mm on a strip of 3.2 mm and one layer.
- 2026-12-28 13:00 PST. Build A frozen (outside the repository). Not compared here.
  - Three meshes of 284, 397 and 512 thousand unknowns, cells at the feed strip 1.6, 1.1 and 0.9 mm, two layers in the board. The complex S11 changes by 0.004 to 0.023 from the second to the third.
  - Single changes: finer air cells up to 0.048, a curve of 40 instead of 20 pieces up to 0.019, 65 instead of 45 mm of open space beside the board up to 0.019 and above it up to 0.025. Sum with 0.018 for the feed line: 0.07 to 0.115.
  - A matched layer around the box had 511 thousand unknowns and needed more than 4 GB; on the coarsest mesh the iterative solver did not converge with it. The open boundary is checked by its distance only.
  - The reduced sweep is good to 1e-4 or better in S11 for this antenna: 16 to 18 of 46 frequencies are solved in full.
  - Below about 2 cells per wavelength in the air the iterative solver stops with a clear message (24 mm cells at 6.5 GHz).
- 2026-12-28 13:01 PST. Merged main; example type "Another solver", comparison not finished.
