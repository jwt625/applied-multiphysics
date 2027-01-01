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
- **Movement of a formula: the rule.** Every complex field f becomes f e^(j phi); a mode shape without an imaginary part too. Fields that are no waves (T_mean, eps_r, positions, parameters) stay.
  1. The value is linear in the fields (sums, products and quotients with things that stay, `real imag conj`, `d()`): the picture is cos(phi) A + sin(phi) B, A the formula at phase 0 and B at a quarter period. Two evaluations, then the graphics card. For a formula without `imag` and `conj` this is Re(w e^(j phi)).
  2. `abs(w)` around a linear w: moves as Re(w e^(j phi)), as `p_abs` does today. `arg(w)` stands still: a phase is a number of the whole wave. Stored von Mises stress and the length of a vector written out: as today.
  3. Anything else: at each instant a name is the real value Re(f e^(j phi)) and the formula is computed from those. Inside `real()`, `imag()` and `arg()` the fields keep both parts, so `real(p*conj(v))/2`, a mean over the period, stands still, and the old names `p_re`, `p_im` move as `real(p)`, `imag(p)`. Computed picture by picture (32 per period), with one colour range, like a run over frequencies.
  4. No field of the formula moves: no animation is offered. A stored size in a formula (normE, We) stands still and is named below the plot.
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
- A mean over the period such as `real(p*conj(v))/2` stands still.
- Labels of probes read `Re p`, `Im u component 1`, `|p|`.

## Models that the new spelling would change (95, files not touched)
acoustic-duct, anti-reflection-glass-wedges, anti-reflection-quarter-wave-layer, beam-with-blocks-bands, bow-tie-antenna, bragg-mirror-ports, car-radar-echo, channel-guided-sound, chirped-finger-transducer, coax-to-round-flat-guide, coax-to-wr10-launcher, coil-current-crowding, complex-potential-levels, curled-horn-on-board, cylinder-array-channel-pocket, cylinder-array-straight-channel, eddy-hollow-cylinder, egg-in-changing-water, fan-probe-guide-to-chip-line, fibre-into-silicon-taper, fibre-vibration-weight, flat-guide-round-tube, floquet-slab-oblique, folded-channel-acoustic-cell, glass-disc-two-wires, half-wave-dipole, light-behind-black-strip, line-between-capacitors, line-current-index-by-angle, ln-beam-cavity, ln-beam-light-and-motion, ln-block-between-block-rows, ln-block-two-strips, ln-cantilever-metal-films, ln-disk-on-tethers, ln-film-gapped-electrodes, ln-film-on-silicon-100ghz, ln-line-beside-shield, ln-plate-in-water, ln-ridge-on-sapphire-sound, ln-shield-cell-1d, ln-shield-cell-2d, ln-silicon-bender, ln-to-silicon-sound-guide, ln-transducer-cell-on-silicon, meep-ring, metal-comb-on-ln-ridge, microstrip-pair-to-wr10, mmi-1x2-splitter, nitride-grating-antenna, nitride-on-silicon-dual-grating, one-way-surface-wave-transducer, open-coax-end-with-pin, open-ring-resonator, pec-post-scattering, phc-square-rods-bands, phc-triangular-rods-bands, plastic-pipe-stack-microwaves, plate-cell-four-phases, plate-cell-two-phases, plate-wave-transducer, poled-ln-beam-cell, resonator-in-shell-under-water, ring-resonator-bus, sapphire-lens-in-water, si-grating-coupler-2d, si-nanowire-scattering, silicon-blazed-vertical-grating, silicon-guide-between-metal-guides, silicon-guide-vibration-shield, silicon-guide-widening, silicon-nanobeam-breathing-cell, silicon-plate-waves, silicon-splitter-both-ways, silicon-strip-on-metal-comb, silicon-wavy-beam-light-and-motion, slanted-guide-end, slot-antenna-board, sound-barrier-cylinder-rows, sound-source-in-graded-air, star-coupler-100ghz, stretched-film-ring-in-tube, strip-transducer-under-water, strips-on-sapphire-normal-drive, surface-wave-cell, surface-wave-two-strips, tapered-slot-antenna, tethered-silicon-guide-cell, transducer-into-silicon-plate, two-coupled-resonators, two-wired-ln-blocks, wave-billiard-triangle, wave-machine-arms, wave-machine-meander, wave-ring
- 2027-01-01 15:24 PST Coordinator: built and looked at in the page. Sapphire lens, plot block_s as -(solid.sxx + solid.syy + solid.szz)/3: 12 frames over several periods, signs swap between 162 and 342 degrees, one colour range. Independent review started.
