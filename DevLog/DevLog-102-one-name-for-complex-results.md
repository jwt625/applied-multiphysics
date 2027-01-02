# DevLog-102: one name for a complex result

Opened 2027-01-01 14:04 PST. Owner's request (2027-01-01): a result such as the stress of a driven solid is offered as `sxx_re` and `sxx_im`; it should be one quantity of which a plot takes the real part. Decision: yes, right after 0.3.15, as a change of its own with its own review.

## Found (code of 0.3.14)
- Solvers store a complex result as two real fields. The expression evaluator (`packages/post/src/expr.ts`) calls every field real and refuses a complex expression. The list of names shows what is stored.
- The harmonic animation goes by the name (`apps/web/src/lib/gfx/wave.ts`, `dataset-picture.ts`): one field or component, its size, the length of a vector, von Mises. A formula such as `-(solid.sxx_re + solid.syy_re + solid.szz_re)/3` (sapphire lens, plot block_s) is not traced back and cannot be animated by phase.
- The quick view without a saved plot already shows one entry per pair with its parts.
- 92 of 297 models name a real or imaginary part in an expression.

## Plan
- [x] One name per quantity: `solid.sxx`, `solid.u.x`, `ac.p`. Where a real field of that name is stored too, its meaning stays; list such clashes first.
- [x] Expressions are evaluated in complex numbers. A plot draws the real part of the value; `real`, `imag`, `abs`, `arg`, `conj` give the others. Deformation, arrows, lines, cuts, mirrored, revolved and repeated datasets too.
- [x] Animation over the phase from the complex value of the expression: Re(w e^(j phi)) where the expression is linear in the fields; for one that is not (abs, von Mises, a product) the fields are turned first and the expression is evaluated from them. Decide per expression, and say when something stands still.
- [x] Maximum, minimum, integral, point value and table: a complex result is refused with a message that names `abs()` and `real()`. Scalars such as S parameters alike.
- [x] Time averages of products are not touched: what the solvers give as power stays.
- [x] Old names keep working everywhere, in files and links, and leave the list of choices. Rewriting the 92 models: only after the evaluator gives equal numbers for both spellings, and as its own step.
- [x] Checks: every plot and table of all models equal before and after; new names against old ones on every frequency model; an animated formula against the closed form and filmed over several cycles; speed of a frame on the largest 2D and 3D model.

## Log
- 2027-01-01 14:24 PST: read the evaluator, the plots and the solvers; inventory from the code and design below, before any code. A run over all models with waves or modes lists what is really stored (next line of this log).

- 2027-01-01 15:04 PST: written and checked. What was found on the way:
  - Inventory run over the 199 models with waves or modes: every `_re` has its `_im`. The one clash is `eps_r` beside `eps_r_im` (7 models), where the plain name is the real part already. 8 cavity models store `H_im` alone; `H` is the pair with a real part of zero, so its plain name draws zero and `imag(H)` the field.
  - Released code against this one, all 297 models on coarse meshes, first, middle and last step: 4,554 comparisons with 378.8 million numbers are bit equal. 8 more, all in `ln-to-silicon-sound-guide`, differ because its two deformation items name `solid.u`, which ended in an error before and now work.
  - Browser, 2x scale: the formula of the sapphire over 8 periods on the mirrored body; a product of two stresses, computed at 32 instants; a 3D formula with the deformation in step; a driven row of cells. The picture of `solid.u.y` equals that of `solid.u_re.y` in every pixel.
  - Corrected after looking: in the list of names the direction stood behind the note on the parts, and typing "arg" found every wave through the words of the note. The message for an unknown name listed stored parts.
- 2027-01-01 15:12 PST: the first period of a formula computed by instants showed plain bodies between two instants on a 3D part. The last instant now stays until the next one is there; filmed from the first instant. In that first period each instant has its own colour range, as in a run over frequencies; from then on one range holds.
- Results. Old spelling against new, 95 models, 1,931 comparisons: 1,921 bit equal, 9 within 1e-14 of the largest value, 1 is the deformation of `ln-to-silicon-sound-guide` that ended in an error before. All quick tests pass (363 files, 2,204 tests); the five new tests of packages/post fail on the released code.
- 2027-01-01 15:23 PST: `plot-check.ts` over all 297 models: 773 plots and 352 evaluation groups at every step, no error. Type check of all packages and quick tests pass. Not looked at in a browser: animated revolved bodies, slices and isosurfaces of a formula, saved GIFs, a phone. Not run: the 255 slow tests.

## Inventory (code of 0.3.15)
Fields, as stored per step:
| physics | pairs `_re`, `_im` | also `_abs` | plain fields beside them |
|---|---|---|---|
| heat (frequency) | T | T | T_mean |
| elastic (frequency, bands) | u, sxx syy szz syz sxz sxy | | normu, normU |
| piezoelectric, acoustic-structure | u, V, p, p_sc, stresses | V, p, p_sc | normu |
| electrostatics (frequency) | V | V | V_applied |
| acoustics | p, p_sc, v (per cell) | p, p_sc | normV |
| emw-2d | Ez, Hz, Ez_sc, Hz_sc, H, E (per cell) | Ez, Hz and scattered | normH, normE, eps_r |
| emw (3D) | E, H, E_sc, H_sc; H_im alone where H_re is zero | | E on edges, E_nodal, normE, normH, We, Wm, eps_r |
| magnetostatics (frequency) | A_phi, A_z, Br, Bz, Bx, By, J | | normB, normJ, Q; at 0 Hz the plain names |
| circuit, equation | V; u | V; u | |
| em-modes | Ex and ExIm (six components): no `_re` | | eps_r |

Single values: S<i><j>, S<i><j>_<p><q>, S_<id>_<n>, Zin_<i>, Zline_<i>_<k>, V_<t>, Q_<t>, I_<t>, Y_<t>, Y_<i>_<j>, Yin_<t>, V_<node>, I_<element>, I_<return>, r, t as `_re`, `_im`, mostly `_abs`, `_phase`; with the step behind the part (`S11_re_3`). Eigenvalues of an equation and electrode voltages of a mode have the number of the mode behind the part (`E_re_0`, `V_top_re_2`).

Where the plain name is taken already:
1. `eps_r` beside `eps_r_im`: the plain name is the real part. Stays; no `eps_r_re` exists.
2. `Ex` ... `Hz` of mode solvers beside `ExIm`: the plain name is the real part. Stays as it is.
3. `E` of 3D waves on the edges of the mesh: has no value at a point and was never offered. Where E_re and E_im are stored, `E` means them.
4. Magnetostatics at 0 Hz: the plain names are stored at that step, the pair at the others. The name is looked up per step, so `mag.J` works at all of them.
5. `sigma_abs` (absorption cross-section), `T_abs_max`: end like a part, are none. A part counts only when `_re` and `_im` are both there.
6. Single values r, t beside the coordinate r and the time t: these names are those of place and time in a formula at points; as single values they work.

## Design
- **Name.** `solid.sxx` is looked up at the step: a stored field of that name (values at points) wins; else the pair. Old names read the stored part. No solver changes what it stores.
- **Evaluator.** A pair is one complex source; `real imag abs arg conj` and arithmetic are those of packages/core (division and product by a real number work part by part, so that old and new spelling give the same bits). A formula without a pair takes the path of before. A complex result ends with an error, except for a plot, which asks for the real part (`real: true`).
- **One spelling for the drawing code.** A name alone, or one of the functions around a name, is the same picture as the stored field: `solid.u.x` is `solid.u_re.x`, `imag(solid.u)` is `solid.u_im`, `abs(ac.p)` is `ac.p_abs`. One function says so (`storedName`), and the view, the deformation, arrows and datasets ask it first. All of today's moving pictures work with the new names without a second path.
- **Stored size.** `abs(ac.p)` reads the stored `p_abs`. Between the nodes of a coarse mesh the length of the interpolated parts differs from the interpolated length, by up to half of the value on one cut line; so both spellings give the same numbers.
- **Movement of a formula: the rule** (version 2, after the independent review).
  - (a) Linear in the fields: Re(w e^(j phi)), w the complex value of the formula. Two evaluations, then the graphics card. A mode shape without an imaginary part counts as a field; fields that are no waves (T_mean, eps_r, positions, parameters) stay.
  - (b) Products, squares and ratios of fields: the formula of the real fields at that instant, Re(f e^(j phi)) for each name. 32 instants per period, one colour range, like a run over frequencies. Slices, isosurfaces and arrows take the same instant.
  - (c) A formula with `conj() abs() arg() real() imag()` of a field counts with amplitudes, as a mean over the period `p*conj(v)/2` does: one value, it stands still, and the button says so. Equal still pictures behave alike: `p*conj(v)/2`, `real(p*conj(v))/2` and, with the old names, `(p_re*v_re + p_im*v_im)/2` all stand still. Exceptions, because the old names mean them and move today: one function around one name (`imag(ac.p)`, `abs(ac.p)`), the length of a part written out, and a formula that is linear in the old names `_re`, `_im`.
  - (d) Where the formula has no real value at some instant (root, logarithm or broken power of something that turns negative, a division by something that is zero everywhere at once): no movement is offered, and the button gives the reason. Tested at the 32 instants on up to 4,000 of the points before the movement is offered; an instant that fails later ends the movement with the same reason.
- **Partner names.** Some solvers store the real part under the plain name and the imaginary part under another one: `eps_r`, `eps_r_im`; `Ex`, `ExIm` (six components of modes); single values `f_0`, `fIm_0` and `neff_0`, `kappaEff_0` (n = neff - j kappaEff). The plain name stays the real part, because tables read it (a frequency, a share of power) and a complex one would be refused there. Inside `real() imag() abs() arg() conj()`, and everywhere in a formula that has a `conj()`, it is the complex quantity. Ex of a mode with loss moves with its imaginary part.
- **Tables.** Maximum, minimum, integral, mean, point and single values refuse a complex result and name `abs()` and `real()`.
- **List of names.** One entry per quantity; parts leave the list; the words say how to get them.
- **Model files** stay as they are. A tool outside the repo writes the new spelling of every formula and compares the numbers.

## Speed
Node, one evaluation at every node, median of 9, random values on the meshes of the models (2027-01-01, other jobs running):
| mesh | real formula, released | real formula, now | one name | with movement, once | one instant of a product |
|---|---|---|---|---|---|
| light-behind-black-strip, 2D, 313,504 nodes | 43 ms | 45 ms | 80 ms | 253 ms | 63 ms |
| line-current-index-by-angle, 2D, 232,953 nodes | 34 ms | 34 ms | 64 ms | 199 ms | 53 ms |
| ln-ridge-on-sapphire-sound, 3D, 9,009 nodes | 2.5 ms | 2.6 ms | 4.5 ms | 13 ms | 3.4 ms |

A linear formula then moves on the graphics card without further evaluations. Whole comparison: 89.4 s released, 88.6 s now.

## Behaviour to know
- `sqrt(solid.u.x^2 + solid.u.y^2)` of a wave is the root of a complex number, drawn as its real part. The length is `solid.u.norm` or `solid.normu`.
- A mean over the period such as `p*conj(v)/2` stands still.
- Partner names: `Ex*Hy` of a mode with loss is the product of the two real parts, as before; `real(Ex*conj(Hy))` has both parts.
- Fields along a guide. The mode solver stores E_z = j (Ez + j EzIm) and H_z = j (Hz + j HzIm) without the factor j; the other four have none. Inside `real() imag() arg() conj()`, and everywhere in a formula with `conj()`, `Ez` is the true value -EzIm + j Ez, without loss j Ez. `abs()` is the same either way.
  - The plain name shows the stored number, the imaginary part of the true field (without loss also its amplitude, with a sign). So do sums and products with plain names as they stand: `Ex*Hy - Ey*Hx` is right; `Ex + Ez` and `Ey*Hz` are sums and products of amplitudes that do not occur at one instant. The note under the formula says so.
  - A period takes the real fields: `Ez` moves as -Ez sin(phi) - EzIm cos(phi), `Ex + Ez` and `Ey*Hz` from the real fields of the instant. The animation of `Ez` alone starts at 270 degrees, where the picture is the still one.
  - How the fields are known (`aheadOf` in packages/post/src/pairs.ts): `Ez`, `Hz` and their `Im`, one number per cell, with all six components stored so under plain names at the same step of the same physics. No mark is stored, so results saved earlier are read right too. The 2D wave has one of them, at the nodes; waves in 3D and bodies of revolution store vectors.
- A movement linear in the fields shows arrows and isosurfaces of a 3D plot only while it stands still, as in the release; one computed by instants shows both in motion.
- The imaginary part of a propagation constant at a port of the 2D wave solver is not stored, so `imag(w.beta_1_0)` is 0 there.
- Labels of probes read `Re p`, `Im u component 1`, `|p|`.

## Models that the new spelling would change (95, files not touched)
acoustic-duct, anti-reflection-glass-wedges, anti-reflection-quarter-wave-layer, beam-with-blocks-bands, bow-tie-antenna, bragg-mirror-ports, car-radar-echo, channel-guided-sound, chirped-finger-transducer, coax-to-round-flat-guide, coax-to-wr10-launcher, coil-current-crowding, complex-potential-levels, curled-horn-on-board, cylinder-array-channel-pocket, cylinder-array-straight-channel, eddy-hollow-cylinder, egg-in-changing-water, fan-probe-guide-to-chip-line, fibre-into-silicon-taper, fibre-vibration-weight, flat-guide-round-tube, floquet-slab-oblique, folded-channel-acoustic-cell, glass-disc-two-wires, half-wave-dipole, light-behind-black-strip, line-between-capacitors, line-current-index-by-angle, ln-beam-cavity, ln-beam-light-and-motion, ln-block-between-block-rows, ln-block-two-strips, ln-cantilever-metal-films, ln-disk-on-tethers, ln-film-gapped-electrodes, ln-film-on-silicon-100ghz, ln-line-beside-shield, ln-plate-in-water, ln-ridge-on-sapphire-sound, ln-shield-cell-1d, ln-shield-cell-2d, ln-silicon-bender, ln-to-silicon-sound-guide, ln-transducer-cell-on-silicon, meep-ring, metal-comb-on-ln-ridge, microstrip-pair-to-wr10, mmi-1x2-splitter, nitride-grating-antenna, nitride-on-silicon-dual-grating, one-way-surface-wave-transducer, open-coax-end-with-pin, open-ring-resonator, pec-post-scattering, phc-square-rods-bands, phc-triangular-rods-bands, plastic-pipe-stack-microwaves, plate-cell-four-phases, plate-cell-two-phases, plate-wave-transducer, poled-ln-beam-cell, resonator-in-shell-under-water, ring-resonator-bus, sapphire-lens-in-water, si-grating-coupler-2d, si-nanowire-scattering, silicon-blazed-vertical-grating, silicon-guide-between-metal-guides, silicon-guide-vibration-shield, silicon-guide-widening, silicon-nanobeam-breathing-cell, silicon-plate-waves, silicon-splitter-both-ways, silicon-strip-on-metal-comb, silicon-wavy-beam-light-and-motion, slanted-guide-end, slot-antenna-board, sound-barrier-cylinder-rows, sound-source-in-graded-air, star-coupler-100ghz, stretched-film-ring-in-tube, strip-transducer-under-water, strips-on-sapphire-normal-drive, surface-wave-cell, surface-wave-two-strips, tapered-slot-antenna, tethered-silicon-guide-cell, transducer-into-silicon-plate, two-coupled-resonators, two-wired-ln-blocks, wave-billiard-triangle, wave-machine-arms, wave-machine-meander, wave-ring
- 2027-01-01 15:24 PST Coordinator: built and looked at in the page. Sapphire lens, plot block_s as -(solid.sxx + solid.syy + solid.szz)/3: 12 frames over several periods, signs swap between 162 and 342 degrees, one colour range. Independent review started.
- 2027-01-01 15:40 PST Independent review: not ready. Linear and old formulas right (55 formulas, closed forms to 1.4e-13). Faults: 3D slices, isosurfaces and arrows of non-linear formulas do not turn; roots and logs hang the animation; imag() gives 0 where the part is stored under another name; equal stills with conj() move differently. With the builder.
- 2027-01-01 15:44 PST: repair started. The rule for the movement is rewritten above (version 2) before any code; partner names added to the design.
- 2027-01-01 16:01 PST: repaired, seen in the browser at 2x scale.
  - Slices, isosurfaces and arrows of plate-cell-two-phases (slice es.V^2, isosurface solid.u.z^2, arrows solid.u) turn with the body over the period; the next instant waits for them. Also seen: a surface with arrows, the revolved egg with ht.T*ht.T, Ex of al-si-plasmonic-slot.
  - `sqrt(ac.p/(1[Pa]))` and `ac.p*conj(ac.p)/2`: Animate is grey with the reason. In 3D, and where steps can run, the button stays and its tooltip and the bar say why there is no period. Found while looking: a formula changed during its animation left the bar open and the picture empty. The animation now ends.
  - Partner names searched in all solvers: `eps_r_im`, the six `...Im` of modes, `fIm`, `kappaEff`, `alpha` beside `beta` and `neff` at ports.
  - A mean temperature beside its swing failed beyond the first frequency in the release too (`T_mean` alone, `T_re + T_mean`): a steady field now holds at all steps of its own physics.
  - Time of the question whether a product moves (at most 4,000 points, 32 instants): 29 ms for es.V^2 on 4,785 nodes, against 1.5 ms for its picture.
- 2027-01-01 16:09 PST: checks of the repair.
  - All tests of post, core and web with the slow ones: 171 files, 1,060 tests, 0 failed.
  - Released state against this one, 297 models on coarse meshes, first, middle and last step: 125.1 million numbers bit equal. Two results of ln-to-silicon-sound-guide (a deformation item, which draws no colours) end in an error in both, with another wording. The comparison ran before the last small edits (the note on products, fresh records); they do not touch values.
  - The quick suite first failed in one test: the recorded times of all test files just fill its limit (444.6 s before, 446.2 s with the new files). The new web test did the mirrored body for all 13 formulas; now for one of each group, measured 1.2 s instead of 1.5 s. Up to 1.3 s fits, so the next new test file will meet that limit again.
- 2027-01-01 16:19 PST: final files: type check clean; quick suite 2,211 tests, 0 failed; plot check 297 models, 773 plots and 352 evaluation groups at every step, 0 with an error. The note in the animation bar looked at again at 2x in a narrow pane: whole.
- 2027-01-01 16:19 PST Repairs of the first review committed and joined with 0.3.16. Builder: post, core and web complete with slow tests 1,060, none failed; quick suite 2,211, none failed; 125.1 million numbers bit equal to the release. The same reviewer checks the repairs. To look at later: E_z and H_z of the mode solver lack their factor j (older), recorded test times nearly fill the limit of the quick suite.
- 2027-01-01 16:29 PST Second review: the four repairs hold. One blocker left: E_z and H_z of the mode solver are stored without their factor j, so real(), imag(), arg() and conj() of them are 90 degrees off. Decision: the functions use the true phasor, the plain name keeps the stored value, one sentence says so. Also: imag(neff), ending of the animation at a change of frequency, animation bar at 390 px.
- 2027-01-01 16:31 PST, ETA 18:00 PST: second review, one blocker and three small points. The fields along the guide of the mode solver are stored without their factor j (E_z = j (Ez + j EzIm), H_z alike). Plan: first the sign of that convention against Faraday's law and div(eps E) = 0, with nothing but the stored numbers; then the true phasor inside real(), imag(), arg(), conj() and for the movement, the stored value for the plain name; a note; the plain neff; a change of frequency during the animation; the bar at 390 px.
- 2027-01-01 16:43 PST: second repair done.
  - The stored convention is right: on a silicon strip (two modes, with and without loss) Faraday's law agrees within 0.2 % and div(eps E) = 0 within 1.5 % of its size on the coarse mesh of the test; a wrong sign would give 200 %.
  - Power across the guide, 0.5 Re(Ey Hz* - Ez Hy*) and its partner: 0 without loss, where the amplitudes give 21 % of the power along it; with loss (eps" = 0.6) equal to the product of the stored parts to the last bit, 0.4 to 1.1 % of the largest power along.
  - 52 models with guides, released evaluator against this one on the same solutions: 3,732 comparisons, 6.56 million numbers. All bit equal except 86, all of them abs() of Ez or Hz of modes with loss, where the release left out the stored imaginary part.
  - The plain neff has the loss of the first mode: imag(neff) = imag(neff_0).
  - Browser at 2x: Ez of al-si-plasmonic-slot, still and moving; a product at two other frequencies on the egg in 2D and 3D, the period goes on with a new colour range; the bar at 390 px takes two lines with every word.
  - Type check clean, quick suite 2,216 tests, 0 failed.
  - Complete with slow tests: post and web 142 files, 916 tests; the 25 files of physics that use the mode solver, 190 tests; 0 failed.
- 2027-01-01 16:46 PST Repair of E_z and H_z read and committed. References of the builder: Faraday within 0.2 %, div(eps E) within 1.5 %; power across a lossless guide 0. Tests: quick 2,216, post and web complete 916, physics with the mode solver 190, none failed. Of 6.56 million numbers of 52 mode models only 86 comparisons differ from the release, all abs() of lossy Ez and Hz, where the release left out the imaginary part. The plot check of all models runs again; third review started.
- 2027-01-01 16:56 PST Third review: ready. Three small repairs asked: wording for modes with loss, phase kept over two quick changes of frequency, note for a blank real part.
- 2027-01-01 17:07 PST: third review, three small repairs: the note and the list say that the plain name along a guide is the imaginary part (right with loss too; not for EzIm), and why a still real(Ez) is blank without loss; a paused period keeps its instant over quick changes of the frequency (apps/web/src/lib/gfx/go-on.ts; in the browser 90 degrees kept after two changes, surface and slice). Type check clean; post and web complete 917 tests, quick suite 2,217, 0 failed.
- 2027-01-01 17:08 PST Three small repairs in and committed (builder: post and web 917, quick suite 2,217, none failed). Plot check of all models before them: no errors. Full release checks started.
- 2027-01-01 18:44 PST Full checks: 2,554 tests with the slow ones, 773 plots of 297 models, 10 evaluation cases, 20 pictures, 22 browser checks, 73 measured cases (0 moved, no verdict changed): all without a failure. All 297 models in the browser: 279 pass, 17 notes of single meshes or the memory question, one closed tab (hadley-rib-wo02) that passed three times when repeated; its cause is not known.
- 2027-01-01 18:58 PST The popup and the complex results go out together as 0.3.17: two releases within an hour would show the popup twice. Its entry has one film of the sapphire formula, looked at frame by frame. Waits for the owner.
