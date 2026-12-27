# DevLog-071: open optics: resonances with Q, check of the absorbing layer, bent and leaky loss

Lane 3 of chunk 4 (DevLog-083 s.5.1). Base: 5b59c0b plus the follow-up engine patch (loss tangent and permittivity in `prepare.ts`).
Started: 2026-12-26 23:52 PST. Plan and tolerances below were written before any code or run.
F = fact, E = estimate, D = decision.

## 1. Resonances (`packages/physics/src/wave2d/resonance.ts`)

Equations. Scalar wave in the plane, exp(+j omega t). TM (u = E_z): a = 1/mu, m = eps; TE (u = H_z): a = 1/eps, m = mu.
`K u = k0^2 M u`, `K = int a (s_y/s_x u_x v_x + s_x/s_y u_y v_y)`, `M = int m s_x s_y u v`; both complex symmetric.
The stretch s and the material values are taken at the search frequency and held, so the problem is linear in k0^2.
Decaying modes have Im k0 > 0; omega = c k0, `Q = Re omega / (2 Im omega)`, linewidth f / Q.
Solver: K - sigma M factored once by the complex LDL^T, block Arnoldi on (K - sigma M)^-1 M in complex arithmetic (block 2, because every whispering-gallery mode is a pair), Rayleigh quotients without conjugation, residual of the pencil per mode.
Trigger (D): an `eigen` study of `emw-2d` with a `pml` condition. That input was refused before, so no existing result changes. A positive search frequency is required.

False modes of the layer: the layer turns the continuum of outgoing waves into discrete modes that live in it. Two signs are used together: share of the energy in the layer, and movement when the layer is changed. Each run is solved three times on the same mesh: as given, stronger layer, layer starting farther out. A true resonance stays within its linewidth, a layer mode moves by about its own linewidth or more. The spread of Q over the three solves is reported and a warning is written above 1 %.

Dispersion: index at the search frequency. Per mode, a second value is given with the library index taken at the mode's own frequency (first order in the change of permittivity), when the material comes from the library.

## 2. Layer check in the mode solver (`packages/physics/src/modes`)

Cause of the false loss (F, results-slab.json of the cai2019 run): 1.66e-3 (TE) and 2.33e-3 dB/cm (TM) for a top layer 0.7 um above the film and 0.5 um thick, the same for every oxide thickness. The field there is evanescent; an imaginary stretch turns the cut-off tail into an imaginary part of the index.
Fix: a side of the window where no medium has a local index above n_eff (index times Re h in a bend) carries no wave away. Such a side gets the real stretch `1 + a xi^p` instead of `1 - j a xi^p`: the tail decays faster and adds no imaginary part. Sides that can radiate stay absorbing.
Setting `pmlCheck: true` (optional, off): solve as given, pick the sides, solve again, then twice more with the absorbing sides stronger and starting farther out. The loss of the second solve is reported; its spread is `lossErrorDbPerM_<k>`; a warning is written when the spread exceeds 5 % of the loss and the solver floor.
Without the setting nothing changes.

## 3. Bent and leaky loss

Same check with the bend metric. References: bent slab roots of the Bessel and Hankel equation (`validation/modes2/bent_slab_ref.jsonl`), leaky slab from the layer recursion, both independent of the finite elements.

## 4. Tests and tolerances (fixed before the first run)

| Case | Reference | Tolerance |
|---|---|---|
| ring n 3.4, radii 1 and 2 (WO-05), orders 3, 4, 5 | exact roots in `eval/expected/WO-05.json` | f 1e-4, Q 1e-2 |
| open disc, TM and TE, several orders, Q about 10 to 1e6 | complex roots of J_m'(nkR) H_m(kR) equation, mpmath, `validation/optics/` | f 1e-4, Q 1e-2 |
| no resonance missed or invented for the disc in a frequency window | list of all exact roots in the window with Q > 10 | same list |
| lossless guide, layer as in the bad case | loss 0 | below the floor of the same guide with a distant layer; E 1e-6 dB/cm |
| leaky slab, oxide 1 um, good and bad top layer | exact slab root | 1e-2 of the loss |
| bent slab R 10, 20, 50 um | exact roots | n 1e-4, loss 3e-3 (R 50: 1e-2) |
| existing models | stored numbers before and after | same bits |

## 5. Results

Resonances (`wave2d/resonance.ts`, `wave2d/arnoldi-complex.ts`), each value against the exact one:

| Check | Result | Tolerance |
|---|---|---|
| ring n 3.4 (WO-05, `sims/meep-ring.yaml`, harness, 3 mesh levels) | f 0.11819163 / 0.14743112 / 0.17577964 against 0.11819169 / 0.14743103 / 0.17577937 (at most 1.5e-6); Q 77.2545 / 343.917 / 1634.15 against 77.2554 / 343.916 / 1634.21 (at most 3.6e-5) | f 1e-4, Q 1e-2 |
| disc n 2.5, TM and TE near kR 2.5, 4.5, 6.4, 16 modes each, Q 10 to 8.5e5, mesh lambda/12 | f at most 3.7e-5, Q at most 2.5e-4; every exact root in reach found, twice for orders above 0 | f 1e-4, Q 1e-2 |
| example ring (`sims/open-ring-resonator.yaml`), order 11, exact 189.0908 THz, Q 33189.8 | default mesh f 7.3e-5, Q 6.3e-4; half mesh f 4.7e-6, Q 4e-6 | f 1e-4, Q 1e-2 |

The first run of the disc gate used mesh lambda/8 of the search frequency and missed two lines: f 1.5e-4 (TM) and 1.7e-4 (TE) for modes at kR 3 found from a search at 2.5 (mesh error, it falls with lambda/12). The same run also showed that one TE mode, 1.8145 + 0.9040i, is outside the reference list, which ends at an imaginary part of 0.4; the exact equation has a root there (1.813 + 0.910i). The gate now uses lambda/12 and names such modes; the tolerances are unchanged.

Mode solver (`modes/layer-check.ts`, setting `pmlCheck`), slab with a top layer 0.7 um above the film and 0.5 um thick:

| Check | As given | With `pmlCheck` | Exact |
|---|---|---|---|
| substrate 3 um below, TE / TM (dB/cm) | 1.66e-3 / 2.33e-3 | 9.7e-10 / 1.72e-7 | 2.2e-10 / 1.70e-7 |
| substrate 1 to 2 um below | false part added | within 4e-5 of exact | leaky slab |
| bent slab, R 10 TE / R 20 TM / R 50 TE | - | loss error 1.5e-3 / 1.1e-3 / 4.2e-3 | Bessel and Hankel roots |

Floor of the loss: about 1e-9 dB/cm. Known-answer check only (cai2019 slab); the 2D rib of that setup was not run again.

### How Q depends on the layer

Disc, base: distance and thickness half a wavelength (outside medium), reflection setting 1e-6, mesh lambda/6. Command: `gates/open-resonance.ts --study`.

- Distance is the main input at high Q. At Q 2.7e5: 0.05 to 0.125 wavelengths give a wrong Q by factors, 0.25 gives 3 to 9 %, 0.5 to 1 about 2e-3. At Q 147 even 0.05 is good to 3e-3.
- Thickness: 1/8 wavelength fails at high Q (7 to 100 %), 1/4 gives 1 to 56 %, 1/2 and 1 about 1e-3.
- Strength: reflection 1e-2 gives 0.5 to 5 %, 1e-4 to 1e-8 at most 6e-3, 1e-12 up to 3 % on the same mesh (the layer is then under-resolved).
- `QSpread_<b>` follows the true error in all these runs; the warning comes above 1 %.
- Mesh: f error 8e-4, 2e-4, 7e-5, 1.7e-5 at 4, 6, 8, 12 elements per wavelength.

### Existing results

All studies of the shipped models that use emw-2d or em-modes, mesh factor 1.6, old and new code in one process: 52 studies solved by the optics module alone and 28 (coupled, or models with several physics) through the study driver, 58 models together, scalars and fields with the same bits. Parameter sweeps were not run as sweeps. The notes of 13 studies differ: two texts on absorbing layers now name `pmlCheck`.

## 6. Limits

- 2D in-plane scalar waves only; absorbing layers are Cartesian frames. No open 3D or axisymmetric resonators, no port-mode selection in a layer.
- Linear in k0^2: layer and materials belong to the search frequency. Modes far from it see a thinner layer and a coarser mesh. `Q_<b>` holds the index constant and lacks a factor of about n_g / n, also exactly at the search frequency. `QDispersive_<b>` contains it for library materials; for an index stated in the model the note says what is missing. For large distances search again at the frequency found.
- Strongly damped modes can be left out as modes of the layer: Q below about 1.5 in general, and up to about 8 with a thin or very weak layer. The note lists the frequency and Q of what was left out.
- `scattering`, `periodic` and `port` conditions are refused together with `pml` in an eigen study.
- `pmlCheck` picks the sides from the lowest index of the run; side layers of a slab model stay absorbing. Not available through the thermo-optic and electro-optic couplings.
- Q was tested up to 8.5e5, not above.
- Spread is an estimate from two changes of the layer, not a bound; mesh error is not in it.

## 7. Progress

- [x] exact references  - [x] resonance solver  - [x] filter and layer study  - [x] mode solver check  - [x] example  - [x] regression

- 2026-12-26 23:52 PST: plan written.
- 2026-12-27 00:30 PST: solver, checks, two models, evaluation wiring, contract text done; full tests started.
- 2026-12-27 00:37 PST: full tests pass (physics 283, spec 66, eval 138, agent 78, web 233), type checks clean, both models solve in the browser, previews made and looked at.
- 2026-12-27 01:16 PST: independent audit: core confirmed, three silent wrong Q found (section 8).
- 2026-12-27 01:24 PST: corrected. 2026-12-27 01:41 PST: all with Node 24.24.0: physics 286, spec 66, eval 138, agent 78, web 233 tests pass, type checks clean, disc gate and WO-05 pass with the same numbers, 80 studies of shipped optics models with the same bits as before this lane.

## 8. Corrections after the audit of 2026-12-27

Three cases gave a wrong Q without a word:

| Case | Exact Q | Before | Now |
|---|---|---|---|
| silicon disc with the library index, TM order 5, search at the resonance | 262.78 | 247.96 | `QDispersive` 262.72, and a note to use it above 1 % difference |
| layer on three of four sides | 236.7 | 200.0 and 160.6 | same numbers, and a note that names the open edges and says that they act as mirrors |
| model without a `mesh` block, n 3, TM order 8 | 37126 | 71 | the run stops and says which domain is too coarse |

- Dispersion: the index was read at Re k only. It now includes d eps / dk times i Im k. Eleven modes, TM and TE, Q 17 to 3.8e5: at most 2.3e-4 from the exact roots of `validation/optics/disc_dispersive.py`.
- Mesh: elements per local wavelength 2 pi / (k |sqrt(eps mu)|), with the longest edge that 90 % of the area of a domain stays below. Six disc modes, Q 18 to 2.8e6, Q error against the count:

| Elements per wavelength | Order 2 | Order 1 |
|---|---|---|
| 2 | up to 100 % | - |
| 3 | 0.7 to 37 % | - |
| 4 | 0.4 to 3.7 % | up to 100 % |
| 5 | 0.2 to 1 % | - |
| 8 | at most 0.2 % | 4 to 100 % |
| 12 | - | 0.8 to 11 % |
| 16 / 24 | - | at most 2 % / 1.1 % |

Limits: warning below 5 (order 1: 20), stop below 3 (order 1: 10).
- Modes that are not guided get no loss from `pmlCheck` (before: about 1e-10 dB/cm).
- The note lists modes left out with frequency and Q; frequencies are written with THz, GHz, MHz; the contract says that modes are numbered by frequency.
- Compiler fault (V8, DevLog-084): records of modes, eigenpairs and boxes in `resonance.ts` and `arnoldi-complex.ts` start with `...FRESH`.

## 9. After the recheck, for the second release (2026-12-27 02:21 PST)

- Mode table: with a library index, the columns read "Q with dispersion" and "f with dispersion" (`QDispersive`, `fDispersive`) and come first; `Q` and `f` are named "without dispersion". A value that differs by less than 1e-4 gets no column of its own.
- `pmlCheck` gives no loss also when no mode of the run is guided.
- Metal or strong absorber (Im n above half of Re n): only the elements at its surface count. Metal core (radius 0.5) in a shell of index 3 (radius 1), TE: a mesh 10 to 20 times coarser inside changed Q by at most 8e-4. At the surface, index 0.5 - 10j: 5.2 elements per wavelength of the metal give Q within 8e-4, 3.0 within 6e-3, 1.8 within 2 % (against the finest mesh of the same model). Against the exact layered cylinder (core of index 1.5, gold-like shell 0.52 - 10.7j) the audit measured 6.7 % at 1.2 elements and 4.8 % at 1.5, both with the warning. Warning below 5 as elsewhere, stop below 1 (order 1: 3.3).
- The whole part was moved onto the second release (commit fae4af5).
- The records of the resonance solver keep their own numbers (`...FRESH`); one literal that only holds call options is listed in `tools/shared-numbers-open.json`.
- Checks on this version (02:43 PST, Node 24.24.0): `pnpm check` exit 0; unit tests physics 403, spec 66, eval 138, web 242, agent 79, none failed; WO-05 6 of 6; disc gate passes. 75 studies of 59 shipped models with optics give the same bits as fae4af5 in numbers and fields (mesh factor 1.6, notes not compared); the 9 parametric sweeps were not run.
- Not done: look in the browser, new previews, web build.

## 10. Surface waves on a metal, after the third audit round (2026-12-27 03:41 PST)

- Fault: in TE the wave on an interface where Re eps changes sign is much shorter than the waves inside both materials when the two values nearly cancel. A rod in vacuum with eps -1.10 gave Q wrong by 21 to 27 % without a mesh warning.
- Now the elements on both sides of such an interface are counted against that wave: index |sqrt(e1 e2 / (e1 + e2))| for the stop; for the warning its decay into the dielectric is added as root of the sum of squares. Limits as before (order 2: warning below 5, stop below 3; order 1: 20 and 10). At e1 = -e2 without loss the count is 0 and the run stops; the message says so.
- Checked against exact roots of rods in vacuum (own equation agrees with the roots of the audit), order 2. eps -1.10: 6.7 elements per vacuum wavelength stop; runs with the warning are off by up to about 10 % in Q; runs without it by up to about 2 % in Q and 0.6 % in frequency. eps -1.32: without warning at most 0.4 % in Q. eps -1.7: 0.1 %. eps -4: 0.06 %. Order 1 was sampled only in the coarse range (warning or stop).
- Limit: close to the cancellation Q is still uncertain by 1 to 2 % when the warning is gone; refine until Q no longer changes.
- Without the decay the warning came too late: Q off by up to 4 % for one mode at 5.1 elements (12.6 % for a mode of another order in the same run).
- Mode table: the hover text of `fIm` and `linewidth` says that the index is held fixed.
- Checks (03:46 PST, Node 24.24.0): `pnpm check` exit 0; unit tests physics 399, web 244, none failed. Both ring models give the same bits and notes as before; no other shipped model uses this solver.
- Thin gap between metals: the check assumes one interface, but the wave in a gap is shorter. Metal with eps -4, core of radius 0.5, vacuum gap of 0.05, shell to radius 1, m = 6, exact kR 2.19872, Q 5.5046 (numbers of the audit, order 2): with 6.1 elements and no mesh warning Q is 9.1 % and frequency 5.2 % off, with 9.1 elements Q 0.3 %. Thin metal films can have the same error and were not tested. TE runs with a change of sign of Re eps and no mesh warning therefore get a note to refine until Q no longer changes.
- Checks of this note (04:22 PST, Node 24.24.0): `pnpm check` exit 0; tests of the resonance solver 18 and of shared numbers 3, none failed; both ring models give the same bits and notes.
