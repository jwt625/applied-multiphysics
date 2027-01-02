# Laminar flow: closed forms and textbook benchmarks

Collected 2027-01-01 for DevLog-111. Steps: 1 = flow in 2D and axisymmetric, 2 = with heat and buoyancy, 3 = 3D steady with heat in the solid.

- Section 1: 21 exact, series or similarity solutions. Values: `validation/fluids/closed-forms.json`, written by `validation/fluids/closed_forms.py` (about 2 s, `--check` compares without writing).
- Section 2: benchmarks with published tables that are not in `eval/cases`.
- Evaluation cases so far: FB-02 (CP-46) and FB-07 (CP-45), both waiting for the flow solver.

## 0. Start with these

| Step | First choice | Why |
|---|---|---|
| 1 | FC-01, FC-03, FC-05, FC-06, FC-08, FC-09 | axisymmetric weights, wall forces, time, convection, nonlinear flow in and out, pressure and drag |
| 2 | FC-13, FC-16, FC-17, FC-19 | convected heat, buoyancy sign and size, two-way coupling, heat across a solid wall |
| 3 | FC-02, FC-20, FB-01, FB-02 | duct friction and Nusselt number, full 3D convection term, 3D cavity flow, 3D buoyancy |

Gap: no conjugate benchmark in 3D with an open table was found. FC-19 and FB-07 cover the coupling in 2D. See section 4.

## 1. Closed forms

All quantities are dimensionless and all inputs are synthetic, so there are no material values to source. Density, viscosity and conductivity are 1 unless stated.
Basis of every value: computed by the script. Grade A means: value, geometry and conditions are complete. Step 3 entries marked "2D" can be run as a cross-section first.
Rights: own computation, no restriction.

### 1.1 Problems and values

| Id | Problem, geometry, conditions | Reynolds number (length) | Target quantities and values | Step | Effort | Grade |
|---|---|---|---|---|---|---|
| FC-01 | Annulus r = 0.5 to 1, pressure gradient G = 1, no slip. Axisymmetric, steady | any laminar; 0.02 with these inputs (hydraulic diameter) | flow rate 0.0494738; u_max 0.0316594; wall shear inner 0.291011, outer 0.229495 | 1 | S | A |
| FC-02 | Rectangular duct, sides 1:1, 2:1, 4:1, 8:1, developed flow. Nu_H1: uniform axial heating, wall temperature uniform around the section. Nu_T: uniform wall temperature | any laminar (hydraulic diameter) | table 1.2 | 3, or 2D | M | A |
| FC-03 | Cylinders r = 0.5 (turning, speed 1 rad/s) and r = 1 (fixed). 2D plane, steady | 0.25 (inner wall speed, gap) | torque per length on inner -4.188790, outer +4.188790; u at r = 0.75 0.194444; pressure outer minus inner 0.0543006 | 1 | S | A |
| FC-04 | Pipe radius 1, driving pressure gradient -dp/dx = cos(wt), Womersley number 5. Axisymmetric, periodic in time | linear, any | mean velocity over steady value: amplitude 0.241795, phase -1.245342 rad; centre: 0.185674, -1.568221 rad | 1 | S | A |
| FC-05 | Pipe radius 1, pressure gradient switched on at t = 0 | linear, any | mean over steady value at nu t/a^2 = 0.05, 0.2, 0.5: 0.275821, 0.698972, 0.946910; centre 0.199617, 0.651796, 0.938518 | 1 | S | A |
| FC-06 | Decaying vortices in a periodic box 2 pi, carried by a constant velocity (1, 0.5). nu = 0.05, t = 2. Start: u = 1 + sin x cos y, v = 0.5 - cos x sin y | 20 (vortex speed 1, length 1) | at x = 3 pi/16, y = 5 pi/16: u 0.191841, v 0.502378; mean square fluctuation 0.335160 | 1 | S | A |
| FC-07 | Stagnation flow on a wall, outer flow u = x (plane) or u = r (axisymmetric), nu = 1 | local, x^2 | wall shear over x: plane 1.232588, axisymmetric 1.311938; u over outer u at height 1: 0.777865, 0.829868; displacement 0.647900, 0.568902 | 1 | S | A |
| FC-08 | Wedge of half angle 5 degrees, purely radial flow. Inlet and outlet arcs carry the exact profile | 50 outflow, -50 inflow (centre speed times r times half angle / nu) | u at half the half angle over centre: 0.626948 out, 0.833326 in; wall slope -1.109327, -2.833951; centre curvature -3.539416, -1.121989 | 1 | S | A |
| FC-09 | Sphere radius 1 moving along the axis at speed 1 in a fixed sphere radius 2, no inertia | 0 (Stokes) | drag over 6 pi mu a U: 7.294118 | 1 | S | A |
| FC-10 | Channel gap 1, slip length 0.1 at both walls, G = 1 | any laminar | flow rate 0.1333333; wall speed 0.05 | 1 | S | A |
| FC-11 | Channel half gap 1 with drag term mu u/K, K = 0.01, G = 1. A shallow cell of depth s has K = s^2/12 | linear | flow rate 0.0180000; centre speed 0.00999909; wall shear 0.1000000 | 1, optional term | S | A |
| FC-12 | Corner between two walls, 90 and 60 degrees, stirred from far away, no inertia | 0 near the corner | ratio of successive eddy sizes 16.5674 and 4.99972; ratio of eddy speeds 2189.09 and 687.463 | 1 | M | A |
| FC-13 | Pipe, developed flow, wall temperature step, no axial conduction. x* = x/(D Re Pr) | any laminar; set by Pe | Nu far down 3.656793; local Nu 4.916064 at x* = 0.01, 3.709988 at 0.05; bulk temperature 0.751106, 0.395299; parallel plates far down 7.540701 | 2 | S | A |
| FC-14 | Uniform wall flux, developed: pipe; plates heated on both sides; plates heated on one side, other insulated | any laminar (hydraulic diameter) | Nu 48/11 = 4.363636; 140/17 = 8.235294; 70/13 = 5.384615 | 2 | S | A |
| FC-15 | Cloud of solute or heat in developed flow, Pe = 10 (mean speed, radius or half gap) | set by Pe | effective over molecular diffusion: pipe 3.083333, plates 2.904762 | 2 | M | A |
| FC-16 | Slot of gap 1 between walls at T = -1/2 and +1/2, no net flow, far from the ends. Velocity unit g beta dT d^2/nu | keep Gr small enough for the steady one-dimensional flow; the limit is N/A here | v_max 0.00801875; heat carried upward 1/720; wall shear 1/12 | 2 | S | A |
| FC-17 | Layer heated from below, rigid plates at fixed temperature, periodic box of length 2, Pr 0.71 | near zero at onset | critical Ra 1707.762 (any length, wavenumber 3.11632), 1707.922 in this box; growth rate at Ra 1500 -1.440987, at Ra 2000 +1.888371, in kappa/d^2 | 2 | M | A |
| FC-18 | Heating by friction, walls at T = 0: pressure-driven (centre speed 1, half gap 1) and wall-driven (wall speed 1) | any laminar | centre temperature 1/3 and 1/8; wall flux 4/3 in the first | 2 | S | A |
| FC-19 | Channel 0 < y < 1 over a wall -0.5 < y < 0, period 4, wall 10 times more conductive. Flux cos(pi x/2) into the outer face, top insulated, mean speed 1, Pe = 100 | 100 if Pr = 1 (mean speed, gap); values depend on Pe only | temperature amplitude and phase: outer face 0.0753212, -0.0946436 rad; interface 0.0450217, -0.210986 rad; interface flux 0.316707, +0.311697 rad | 2 and 3 | S | A |
| FC-20 | Ethier-Steinman flow in the cube [-1, 1]^3, a = pi/4, d = pi/2, nu = 1, exact values on the boundary. 3D, in time | about 2 (half side, speed at the point below) | at (0.3, -0.4, 0.5), t = 0.1: u -1.192263, v -1.032887, w 0.0566936, p -1.245780 | 3 | M | A |
| FC-21 | Infinite rotating disk, omega = 1, nu = 1. Axisymmetric with swirl | local, r^2 | radial shear 0.510233, swirl shear -0.615922, inflow speed 0.884474 | optional | M | A, needs swirl |

Definitions and notes.
- FC-04: phase p means cos(wt + p), relative to the driving gradient -dp/dx. Each amplitude is over the steady value of the same quantity.
- FC-07: on a box of height H (6 or more) set at the top u = x, v = -(H - 0.647900) (plane) or u = r, w = -2 (H - 0.568902) (axisymmetric). At H = 6 this is exact to 3e-9. On the outer side set the exact profile, u = x f'(y), v = -f(y) or u = r f'(z), w = -2 f(z): the pressure varies along x, so a plain outlet with one pressure is not exact.
- FC-08: slope and curvature are derivatives of u over centre speed with respect to angle over half angle. All values are the same at every radius, because u falls as 1/r; use for example r = 1 to 2.
- FC-13: bulk temperature = (T_bulk - T_wall)/(T_inlet - T_wall), weighted with the velocity. The local Nu uses the local bulk temperature. Plates: Nu on twice the gap. Switch axial conduction off or make Pe large: at Pe = 100 (mean speed, diameter) it lowers the decay rate far down by 0.09 %, at Pe = 10 by 8 %; near the inlet the effect is larger.
- FC-15: taken from the growth rate of the variance long after the start. The start-up part dies as exp(-14.7 D t/a^2) in the pipe and exp(-9.87 D t/h^2) between plates (a radius, h half gap).
- FC-19: temperatures in flux amplitude times gap over fluid conductivity; interface flux from wall to fluid, over the applied amplitude. Phase p means cos(pi x/2 + p); flow towards +x, so negative p is downstream.
- FC-19: only fluxes are given, so the temperature level is free. The stored values have zero mean along x; pin one value or subtract the mean.
- FC-19: the temperature at the insulated top is also in the file, but its amplitude is 1.5e-5. Do not use it as a target.
- FC-20 with its pressure has one free constant; the value above is the formula without an added constant.
- FC-16: give the slot a closed box only if the height is far larger than the gap; otherwise use a periodic height.

### 1.2 FC-02, rectangular ducts

Friction factor after Fanning, both numbers on the hydraulic diameter.

| Sides | f Re | u_max / u_mean | Nu_H1 | Nu_T |
|---|---|---|---|---|
| 1:1 | 14.22708 | 2.096256 | 3.607951 | 2.977523 |
| 2:1 | 15.54806 | 1.991796 | 4.123305 | 3.392291 |
| 4:1 | 18.23278 | 1.773681 | 5.331069 | 4.440497 |
| 8:1 | 20.58464 | 1.628266 | 6.490353 | 5.593659 |

The standard printed table is Shah and London (Stanford Technical Report 75, 1971, https://apps.dtic.mil/sti/pdfs/AD0736260.pdf). Record only: not read (the server refused with 403 on 2027-01-01).
For the square duct the audit of 2027-01-01 found printed values that agree: Nu_H1 3.60795 and f Re 14.226 (https://bura.brunel.ac.uk/bitstream/2438/6936/1/MNF2009.pdf, Table I and eq. 19). It also confirmed all four ducts with a separate finite-volume solution. No opened source prints Nu_T.

### 1.3 Formula, and the fault each entry catches

| Id | Formula or equation | Fault that it catches and the others do not |
|---|---|---|
| FC-01 | u = G/(4 mu) [R2^2 - r^2 + (R2^2 - R1^2) ln(r/R2)/ln(R2/R1)] | missing factor r in the axisymmetric weight; unequal wall shears expose it, a plain pipe hides part of it |
| FC-02 | single Fourier series for u, double sine series for Nu_H1, lowest eigenvalue for Nu_T | wrong hydraulic diameter, perimeter or bulk temperature; weak corners in 3D meshes |
| FC-03 | u = A r + B/r, torque 4 pi mu B, dp/dr = rho u^2/r | wall force from grad u alone instead of the symmetric stress; curved walls meshed with straight edges |
| FC-04 | 1 - J0(i^1.5 alpha r)/J0(i^1.5 alpha) | phase error of the time scheme, which an amplitude check does not show |
| FC-05 | steady profile minus Bessel series | first steps from rest, where the pressure jumps; order of the time scheme |
| FC-06 | fluctuation decays as exp(-2 nu t) and moves with the constant velocity | without the constant velocity the convection term is balanced by pressure and can be wrong unseen; with it, it cannot |
| FC-07 | f''' + m f f'' + 1 - f'^2 = 0, m = 1 or 2 | axisymmetric form of the convection term; boundary layer resolution |
| FC-08 | f''' + 2 Re a f f' + 4 a^2 f' = 0 | sign and size of convection in a flow that speeds up or slows down; outflow condition on a curved edge |
| FC-09 | K = (1 - l^5)/(1 - 9l/4 + 5l^3/2 - 9l^5/4 + l^6), l = 1/2 | pressure part of the drag; terms in 1/r^2 at the axis. Bounded, so no error from a far boundary as with a free sphere |
| FC-10 | Q = G h^3 (1 + 6 Ls/h)/(12 mu) | slip treated as a fixed velocity; slip with the wrong sign |
| FC-11 | u = G K/mu [1 - cosh(y/sqrt K)/cosh(1/sqrt K)] | drag term of a shallow channel or porous fin field, factor 12 |
| FC-12 | sin(2a p) + p sin(2a) = 0, 2a the corner angle | false pressure patterns and lost weak eddies; needs mesh grading |
| FC-13 | Kummer functions, Nu = beta^2/2 | convected heat in the thermal entry; outlet condition |
| FC-14 | rational numbers | energy balance along the channel; definition of the bulk temperature |
| FC-15 | 1 + Pe^2/48, 1 + 2 Pe^2/105 | false diffusion from upwinding or stabilisation: it adds directly to the result |
| FC-16 | v = xi/24 - xi^3/6 | sign and reference temperature of buoyancy; net flow in a closed cell |
| FC-17 | determinant of the even modes | two-way coupling as a whole: a wrong factor in either direction shifts the onset in proportion |
| FC-18 | centre mu U^2/(3k), mu U^2/(8k) | friction heat missing, or taken from grad u instead of the symmetric part |
| FC-19 | theta'' = (k^2 + 6 i k Pe y(1 - y)) theta in the fluid, theta'' = k^2 theta in the wall | flux continuity at the interface, conduction along the wall, both with convection |
| FC-20 | formula in the script; Ethier and Steinman, Int. J. Numer. Meth. Fluids 1994 (from memory, to be checked) | wrong index in the 3D convection term |
| FC-21 | H' = -2F, F'' = F^2 - G^2 + F'H, G'' = 2FG + G'H | coupling between swirl and the r-z flow |

Source of the formulas: from memory, each then checked by the second route. The only formula source opened is OEIS A282581 (https://oeis.org/A282581) for the pipe Nusselt number 3.6567934577632923619; the script gives 3.65679346. A search excerpt of arXiv patt-sol/9911005 gives Ra 1707.762 and wavenumber 3.117, in agreement with FC-17; the paper was not opened.

### 1.4 How far the two routes agree

| Largest relative disagreement | Entries |
|---|---|
| 7.2e-8, the largest of all | FC-13 (local values near the entry; the step at x = 0 limits the collocation) |
| 4.7e-8 | FC-17 (the critical wavenumber: a flat minimum) |
| 3.7e-8, 8.5e-9, 1.6e-9, 8.2e-10 | FC-02 at 8:1, 4:1, 2:1, 1:1 |
| 2e-10 or better | all others |

What this does not show:
- FC-07, 08, 12, 17, 19 and 21: both routes start from the same reduced equation. A mistake in the reduction would pass the script. The audit of 2027-01-01 checked these reductions separately and found them right (`DevLog/audits/2027-01-01-fluids-examples.md`).
- FC-21: both routes also share the domain height, 28. The inflow speed is 0.8844734 at height 20, 0.8844741 at 24, 28, 32 and 36.
- FC-20: route 2 is the residual of the full equations at three points, not a second value.
- FC-09: the dissipation integral uses the same flow coefficients; the printed formula for the drag is the independent part.
- Five broken copies of the script (FC-02, 06, 09, 19, 20, one factor changed in each) were run; each was reported as failed.

### 1.5 Considered and left out

| Solution | Reason |
|---|---|
| Plane and circular Poiseuille | FL-01 has the plane one; FC-01 and FC-05 contain the pipe |
| Plane Couette | contained in FC-18 |
| Stokes first and second problem | FC-05 and FC-04 test the same terms in a bounded domain |
| Elliptic and triangular ducts | nothing beyond FC-02; quadratic or cubic polynomials, useful only as a unit test |
| Free sphere in an unbounded fluid | the far boundary spoils it; FC-09 replaces it |
| Hadamard-Rybczynski drop | two fluids with an interface, outside the scope |
| Electro-osmotic slit | CP-05 |
| Fin channel with one-dimensional fins | the textbook fin formula is an approximation and would hide engine errors of a few percent; FC-19 is exact |

## 2. Benchmarks with published tables

"Page reader" means that the numbers were taken from the web page by an automated reader and not seen in the original layout: read the table once more before making a case. No licence was found on any of these pages unless stated; cite single values, copy no table or figure.

### 2.1 Usable

**FB-01 Lid-driven 3D cavity, Re 1000, steady. Step 3 (flow only). Grade A. Effort M to L.**
- Tests: 3D convection and pressure without heat.
- Geometry and conditions: box 1 x 1 x 2 (x, y, z), lid x = 1 moves along y with speed 1, all other walls fixed. Half the box with a symmetry plane is enough. Re = 1000 on the side length 1, laminar.
- Source: Guermond and Minev, Int. J. Numer. Meth. Fluids 68 (2012) 856-871, doi 10.1002/fld.2583, Table II, which also prints the spectral values of its reference [4]. Full text read from the author's copy, https://people.tamu.edu/~guermond/PUBLICATIONS/guermond_minev_ijnmf_2012.pdf. Basis: computed benchmark. Rights: journal copyright.

| On y = 1/2, z = 1: x | v, spectral [4] | v, Guermond-Minev | On x = 1/2, z = 1: y | u, spectral [4] | u, Guermond-Minev |
|---|---|---|---|---|---|
| 0.9531 | 0.3800975 | 0.380120 | 0.9063 | 0.4720530 | 0.47176 |
| 0.7344 | 0.1037698 | 0.103720 | 0.8047 | 0.2042160 | 0.20416 |
| 0.5000 | -0.0129662 | -0.012960 | 0.5000 | 0.0006955 | 0.00070 |
| 0.2813 | -0.1385097 | -0.138540 | 0.2344 | -0.2378601 | -0.23784 |
| 0.1016 | -0.3054909 | -0.305220 | 0.1563 | -0.2924917 | -0.29239 |

- The two columns agree to 5e-4 of the lid speed over the whole table. Gate proposal: 0.005 of the lid speed.
- Tables III to X give the start-up at t = 4, 8, 12 for Re 1000 and 5000. That is 3D in time, outside step 3. Minus signs in those tables need a check against the page images.
- Missing: nothing for the steady case. Table I of the same paper has a misprint (0.2579868 for 0.0257987 at y = 0.5).

**FB-02 Natural convection in a cube, Ra 1e3 to 1e6, steady. Step 3 (no solid). Grade A. Effort L. Evaluation case CP-46.**
- Tests: 3D flow with two-way heat coupling.
- Geometry and conditions: cube, two opposite vertical walls hot and cold, other four insulated, no slip, air Pr 0.71, Boussinesq. Reynolds number N/A (Ra given on the side length); laminar steady at these Ra.
- Reference: Tric, Labrosse, Betrouni 2000 (original read 2027-01-02), spectral, 81^3 nodes, accuracy stated by the authors 0.03 to 0.05 %, estimated from the largest velocities. Comparison: Wakashima, Saitoh 2004 (original read 2027-01-02), finite differences, extrapolated.

| Ra | Mean Nu of the wall, Tric | Same, Wakashima | Nu of the wall on the symmetry plane, Tric |
|---|---|---|---|
| 1e3 | 1.0700 | N/A | 1.0873 |
| 1e4 | 2.0542 | 2.0624 | 2.2505 |
| 1e5 | 4.3370 | 4.3665 | 4.6127 |
| 1e6 | 8.6407 | 8.6973 | 8.8771 |

- The second Nu value of Tric is the wall gradient averaged over the height only, at mid-depth, where the vertical symmetry plane meets the wall. It is larger than the mean of the wall. It is not the mean over the plane half-way between hot and cold wall, which Wakashima prints and which equals the wall mean in a steady state.
- The two papers differ by 0.4 to 0.7 % in the wall mean, more than Tric states as its error. Tric is taken as right: converged on four grids, and supported by other solutions at Ra 1e5 and 1e6. At Ra 1e4 the choice rests on convergence alone. Details, tolerances and replaced values: CP-46.
- Replaced: an earlier table from Li, Yang, Zhang, arXiv 1511.04633, which reprints four papers. Its second Nu values 2.25 and 4.61 are those of Tric; the other pair, 2.30 and 4.67, is not identified (Fusegi et al. as reprinted by Tric: 2.302 and 4.646). Peng et al. 2003 not read.
- Missing: nothing for the case. Temperature gradient and vorticity at the centre come from Wakashima only and are compared, not gated, except the gradient at Ra 1e6.
- Limits in CP-46, provisional until the 2D mesh study of CP-01: Nusselt numbers 0.1 %, at Ra 1e6 0.2 %; velocities 0.2 to 0.5 %.
- Second reading 2027-01-02 01:10 PST: table and statements confirmed against the page images of both papers.

**FB-03 Backward-facing step without inlet channel, Re 800, steady 2D. Step 1. Grade B. Effort S.**
- Tests: long separated flow, outflow condition. FL-42 is a step with another set-up and is marked untestable; this one is fully defined.
- Geometry and conditions: channel 0 < x < 30, -0.5 < y < 0.5. At x = 0: u = 24 y (0.5 - y) for y > 0, zero below. No slip on both walls, zero pressure at the end. Density 1, viscosity 0.00125. Re = 800 on mean speed 1 and channel height 1. Steady and laminar in 2D.
- Values of Gartling 1990: lower eddy length 6.10, centre (3.35, -0.20), stream function -0.0342, vorticity -2.283; upper eddy from x = 4.85 to 10.48, length 5.63, centre (7.40, 0.30), stream function 0.5064, vorticity 1.322. MFIX-Exa, finest mesh: 6.095 and 5.67.
- Source: MFIX-Exa guide, steady backward-facing step, Tables 5 and 6, https://mfix.netl.doe.gov/doc/mfix-exa/guide/latest/tutorials/fluid/steady-backward-facing-step.html, citing Gartling, Int. J. Numer. Meth. Fluids 11 (1990), doi 10.1002/fld.1650110704. Page reader; original not opened.
- Missing: the profile tables at x = 7 and 15 (only figures on that page).

**FB-04 Sphere in a uniform stream, Re 20, 100, 200, steady axisymmetric. Step 1. Grade B. Effort M.**
- Tests: drag with inertia, axis, far boundary.
- Geometry and conditions: sphere diameter 1, uniform stream 1. Re on the diameter, laminar.

| Re | Drag coefficient, earlier computations | Immersed-interface computation |
|---|---|---|
| 20 | 2.707 (Magnaudet), 2.7240 (Tabata and Itakura) | 2.6940 |
| 100 | 1.092 (Magnaudet), 1.0895 (Tabata and Itakura), 1.0852 (Fornberg) | 1.0920 |
| 200 | 0.765 (Magnaudet), 0.77176 (Tabata and Itakura), 0.7683 (Fornberg) | 0.7852 |

- Sources: arXiv 2206.06875, Table 5; arXiv 1812.06840 v4, Table 3 (domain 60 x 60 x 60 diameters, sphere 15 from the inlet). Page reader, second hand.
- Assumption to state: domain size, since the sources differ; a 2 % band at Re 20 and 100.
- Wake length and separation angle: only seen in a search excerpt (0.87 to 0.88 diameters and 53 degrees at Re 100, citing Johnson and Patel 1999). Grade C until the paper is read.

**FB-05 Natural convection in a vertical annulus, Ra 1e3 to 1e5. Step 2, axisymmetric. Grade B. Effort S.**
- Tests: buoyancy in axisymmetric form. Nothing in the repo does.
- Geometry and conditions: radius ratio 2, height over gap 2, inner wall hot, outer cold, ends insulated, Pr 0.7. Reynolds number N/A; laminar. The length in Ra is not confirmed.
- Values, mean of the inner and outer Nusselt number: Ra 1e3: 1.688, 1.692. Ra 1e4: 3.211, 3.037, 3.163, 3.215. Ra 1e5: 5.781, 5.760, 5.882, 5.798. The spread of 6 % at Ra 1e4 comes from the older papers.
- Source: arXiv 1806.10241, Table 1. Page reader.
- Same paper, Table 2: cylinder heated from below, height over radius 1, Ra 5000, Pr 0.7, largest speed 0.353 (up) and 0.351 to 0.353 (down) in units of sqrt(g beta H dT). Useful as a second point.

**FB-06 Entrance length of pipe and channel. Step 1. Grade B. Effort S.**
- Tests: developing flow from a uniform inlet; at low Re also the inlet condition itself.
- Values: pipe L/D = [0.619^1.6 + (0.0567 Re)^1.6]^(1/1.6); channel L/H = [0.631^1.6 + (0.0442 Re)^1.6]^(1/1.6). Re on diameter or channel height, laminar.
- Source: Wikiversity, Fluid Mechanics for Mechanical Engineers, Internal Flows, citing Durst et al., J. Fluids Eng. 127 (2005) 1154-1160. Page reader. Basis: fit to computations.
- Assumption to state: length where the centre speed reaches 99 % of its final value (from memory, to be checked; the page gives no definition). A fit, so no tight gate: arXiv 1707.04947 is reported in a search excerpt to state errors up to 3.9 % for this form.

**FB-07 Step with heat in a solid slab below it. Step 3 in 2D. Grade A. Effort M. Evaluation case CP-45.**
- Tests: flow, heat in the fluid and heat in the solid together, with a computed flow.
- Geometry and conditions: steady 2D, Re 800, Pr 0.71, slab 4 step heights thick, conductivity ratio 1, 10, 100, 1000.
- Values: eddy positions, mean Nusselt number and interface temperature, with a mesh study and a second code (CFX). Basis: computed benchmark.
- Source: Ramsak, Int. J. Heat Mass Transfer 84 (2015) 791-799, doi 10.1016/j.ijheatmasstransfer.2015.01.067. Full text read 2027-01-02. It replaces Kanna and Das, same journal 49 (2006) 3929-3941: do not use the older one.
- Needs work packages 1, 2 and 4. Missing: nothing for the steady case.

### 2.2 Weak or outside

| Id | Example | State | Grade |
|---|---|---|---|
| FB-08 | Cavity with one thick conducting wall (Kaminski and Prakash, same journal 29 (1986) 1979), step 2 | only a garbled search excerpt: Nu 2.08, 3.42, 3.72, 4.08 for conductivity ratio 1, 5, 10, infinite; Ra definition and wall thickness N/A | C, fetch |
| FB-09 | Horizontal annulus with buoyancy (Ansys VMFL009, after Kuehn and Goldstein 1978): radii 17.8 and 46.25 mm, 373 and 327 K | page opened; results only as figures, density not given. Same radii as the 1976 paper, which has printed tables: use evaluation case CP-47 and paper pool `F1/kuehn1976-annulus-convection` | C, replaced |
| FB-10 | Step, Re 200 (Ansys VMFL064, after Armaly et al. 1983): step 4.9 mm, inlet 5.2 mm, reattachment 5.0 step heights | original read 2027-01-02: no measured mark at Re 200; 5.0 lies on the drawn curves. Use the measured points at Re 100, 150 and 300 in paper pool `F1/armaly1983-backward-step` | replaced |
| FB-11 | Pipe with sudden expansion 1:2 (Cantwell, Barkley, Blackburn, Phys. Fluids 22, 034101), step 1 | author's copy exists at https://homepages.warwick.ac.uk/staff/D.Barkley/Research/Papers/POFv22_034101.pdf; not opened | C, fetch |
| FB-12 | Closed cylinder with turning lid, swirl | arXiv 1806.10241 shows curves only | C, needs swirl |
| FB-13 | Step with heat, Re 28000 (Ansys VMFL013) | turbulent | outside |

## 3. Remarks on the scope

- Swirl: an azimuthal velocity on a fixed axisymmetric mesh needs no moving mesh and no rotating part in the mesh. FC-21, FB-12 and the axisymmetric form of FC-03 need it. It is one more equation. Decide whether it belongs in step 1; nothing for cold plates depends on it.
- Drag term (FC-11): the same term serves shallow channels and porous fin fields. Cheap, and useful for cold plates before step 3 exists.
- Time: FC-17 needs flow and heat together in time. If step 2 is steady only, keep the critical Ra and drop the growth rates.
- Step 3 is steady. FC-20 and the start-up tables of FB-01 are in time. FC-20 can still be used in a steady solver by adding its time derivative as a body force.

## 4. To fetch

| Paper | For | Priority |
|---|---|---|
| Tric et al. 2000 (Int. J. Heat Mass Transfer 43, 4043-4056) | FB-02: fetched and read 2027-01-02, now the reference of CP-46 at Ra 1e3 to 1e6 | done |
| Gartling 1990 | FB-03 profiles | 2 |
| Johnson and Patel 1999, Flow past a sphere up to a Reynolds number of 300 | FB-04 wake | 2 |
| Durst et al. 2005 | FB-06 definition | 2 |
| Kaminski and Prakash 1986 | FB-08 | 3 |

FB-07 covers the coupling in 2D. A 3D conjugate reference still has to be computed: one silicon channel with fins, FC-02 and FC-19 as its limits.
