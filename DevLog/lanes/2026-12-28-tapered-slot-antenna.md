# Lane: tapered-slot antenna on a board

Started 2026-12-28 10:16 PST. Branch `tapered-slot-antenna`, from 0.2.15.

## Two builds
- A, for a local comparison: the exact shape and board of an input sheet without results. Not published. Whoever compares gets it frozen; this lane does not compare.
- B, the published model: same kind of antenna, own round dimensions, board from `materials/`.

## Plan
- [x] Check of the lumped port against known answers: line between two plates, matched and mismatched (exact), and a microstrip of the width of the feed.
- [x] A: a slot that opens exponentially in the top metal, a round opening at its closed end, a feed strip on the other side that crosses the slot and ends on a wall to the top metal. 2 to 6.5 GHz. The matched layer of a sphere is replaced by a box: simple open faces for the sweep, their distance varied, one check with a matched layer (tried, see 13:00).
- [x] A: at least three meshes, every direction and the open space alone, uncertainty stated. Frozen: S11 at 10 frequencies (complex), Ey on the plane of the top metal on a grid of points.
- [x] B: dimensions, mesh for a page well below 2048 MB, S11 over frequency, Ey with animation, far field.
- [x] Saved plots, library entries, README count, changelog, tests, browser checks, PR.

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
- 2026-12-28 15:38 PST. Build B, dimensions and mesh.
  - Tried: round opening of 8 and 10 mm radius, feed 1 to 6 mm from the closed end of the slot, slot 15 and 20 mm, mouth 40 and 50 mm, strip 2.4 and 2.8 mm. The larger opening with the feed close to it is the best of these: S11 of about -9 dB or better from 2 GHz.
  - Published: board 105 x 70 x 1.5 mm, opening from 0.5 to 40 mm over 60 mm, slot 20 mm, round opening of radius 10 mm. Board values 4.8 and 0.011 are those of the library at 5 GHz; its table over frequency is refused by driven waves in 3D (`prepare.ts`), which should read it.
  - Mesh: 29 400 cells, 190 358 unknowns, two layers in the board, cells of 1.8 mm at the feed. The air has two tall layers on each side (16 and 22 mm). The solver warns that they are 8 times as high as the layer beside them; with three layers S11 changes by 0.001 to 0.012, but the page needs 1765 to 1925 MB instead of 1435 to 1606 MB.
  - Changes of the complex S11 at 10 frequencies from 2 to 6.5 GHz: finer feed with three board layers 0.017 to 0.053, slot 0.005 to 0.017, air cells 14 mm 0.004 to 0.026, first air layer 1.3 mm 0.006 to 0.018, 60 mm of space beside the board 0.002 to 0.015, above it 0.002 to 0.042. Sum with the layers 0.065 to 0.115; gain 0.2 to 0.8 dB.
  - The far field holds 10 % more power than the open boundary passes at 2 GHz, 8 % at 2.5 and 3 GHz, 2 % at 3.5 GHz, about 1 % or less above.
- 2026-12-28 15:38 PST. Feeds of the published antennas, change of the complex S11 with finer cells at the feed, all else as published.
  - Horn, two layers in the board and cells of 1.6 mm at the feed: 0.024, 0.021, 0.041, 0.011 and 0.021 at 2, 3, 4, 5 and 6 GHz. At 4 GHz from -19.8 to -17.0 dB; 1 mm gives the same. Two board layers alone give 0.030 of the 0.041.
  - Slot antenna at 2 GHz: 0.003 with 2 mm instead of 4 mm (it has two board layers). Bow-tie at 1 GHz: 0.017 with 2 mm instead of 8 mm. Both are below their stated errors.
  - A mesh for the horn that holds the right feed: cells of 2 mm at the feed, two board layers, air layers of 3, 21 and 21 mm (264 142 unknowns, fewer than the 274 326 published). It is within 0.002 to 0.010 of the finer feed up to 5 GHz and 0.023 at 6 GHz. The page needs 1941 to 2011 MB with it, against 1319 to 1798 MB as published in the same test, so it does not fit with a margin. Four other meshes with two board layers were tried (241 to 329 thousand unknowns) and none fits: 1833 to 2143 MB. Fewer unknowns do not help there; what fills the memory is not known.
- 2026-12-28 16:12 PST. Checks of build B.
  - Page: one frequency in 21 to 27 s, 19 frequencies in 7 min. Largest memory of the page in nine runs of the browser test 1372 to 1868 MB (limit 2048), in the built site 1.4 to 1.8 GB for both studies.
  - Type checks, `pnpm check`, 1866 tests, daily regression (0 moved), interface checks 19 of 19, model check: pass. Pictures at 1440 and 390 px looked at; the field runs through one period in the animation.
