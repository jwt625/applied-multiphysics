# Lane C: engine feedback from the reproduced papers

Contract: DevLog-082. Owns `packages/{physics,post,spec}`, `DevLog/research/paper-pool/ENGINE-FEEDBACK.md`, this file. No git, no change to materials, tolerances or default results.

## Plan (2026-12-26 14:03 PST, before any code)
Part 1: gap list from 14 finished runs (13 result files at the start, steel bars added on request) and the `engine.missing` field of 225 pool records; each row checked against the code.

Part 2, small and additive only:
1. `emw`, `emw-axisym`: warn when the library low-frequency permittivity is used at an optical search frequency; opt-in `permittivity: optical` takes n^2 there. Default numbers unchanged.
2. `emw-axisym`: azimuthal limit 64 to 1000, tested through a spec against Bessel zeros; Q from `tan_delta`, which was ignored without a word.
3. Eigen solves: note when the missed-mode check did not run; note when the reported residual comes from rigid-body modes. The residual number itself is not changed (decision).
4. Elastic: error when a stiffness tensor is given and would be ignored; note when the library has one.
5. `em-modes`: show solver warnings that were dropped; note when a library permittivity stands in for a missing index; give the real reason when the dispersion slope is missing.
6. `@amp/post`: mode ranking by swept volume, displacement pattern and energy share, with degenerate groups; sign changes along a line.
7. Clearer messages: tensor given where one value is needed; roller on two sides; missing-property notes only for materials a physics uses.

Stop rule: any change of an existing number becomes a decision, not an edit.
Originals of the three packages are copied to `<scratch>/engine-feedback/orig`.

## Log

- 14:05 baseline before any physics edit: spec 65/65, post 23/23, physics 215/215.
- 14:05 `rankModes`, `sweptVolume`, `signChanges` in `packages/post/src/modes.ts`; post 27/27.
- 14:08 goppl2008 added on request. Residual of iterative solves returned (small). Edge-graded box grids not done: they need `packages/mesh`, a spec field and a second-order cell path.
- 14:09 plan items 1 to 7 coded, plus two found on the way: ignored mesh settings on 3D boxes, ignored loads in eigenfrequency studies. Deviation: `permittivity: optical` also applies to the per-wavelength material table.
- 14:11 `ENGINE-FEEDBACK.md` written. Steel-bar cube with `rankModes` and the pattern (-yz, xz, 0): 41983 Hz pair on 8 cells per half edge (the run's converged value is 41967 Hz); the two modes alone score 0.87 and 0.11, together 0.975.
- 14:12 all 2D models in `sims/` prepared: one new note (tsv-stress-axisym, silicon solved as isotropic), no permittivity warning.
- 14:14 physics 227/227, post 27/27, spec 65/65 (one test was red at 14:11 while `sims/steel-shell-resonator.yaml` was being written by the other lane), type checks clean, ten evaluation cases of the CI subset pass.

### Release audit fixes
- 14:49 `permittivity: optical` stops on an absorbing material (k above 0.01 n; at that ratio n^2 - k^2 is 1e-4 below n^2 and absorption limits Q to 50); smaller k is left out with a note that gives the Q limit. Tested on library gold and silica.
- Axisymmetric cavity solver, also inside the optomechanical coupling: warning that names outer edges without a condition. Default and numbers unchanged. Four axisymmetric models in `sims/` checked: none triggers it.
- `rankModes`: patch tested in `<scratch>/engine-feedback/rankmodes-patch/rankmodes.patch`, not applied. New `split` list and `near` tolerance (default 1e-3 relative, neighbour above 1 % of the best score); `clear` is then false. Wait for liu2026m, kittlaus2020 and xu2008a (its script imports `rankModes`).
- 14:52 physics 229/229, type check clean, ten CI cases pass.
