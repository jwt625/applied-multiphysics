# Lane: wave machine and ring with cyclic symmetry

Started 2026-12-27 13:53 PST. Branch `wave-machine`.

## Plan
- [x] 1 Geometry: the parts are flat; layer stack through the thickness of the arm. Repair the overlay of layers whose outlines share a circle or a line ("arrangement inconsistent"). No new solids.
- [ ] 2 Wave machine: one cell with periodic sides, lowest bands over the wavevector, wave speed from the slope. Mesh error from finer meshes.
- [ ] 3 Cyclic symmetry in the periodic condition of solids: sides turned about an axis, displacement turned with the sector, azimuthal number m as input. 2D and 3D elastic; refused elsewhere.
- [ ] 4 Tests: free ring or disc with known modes; the sector against the whole ring; shifts and turns without strain at m = 0 and 1.
- [ ] 5 Models with own dimensions, material values sourced or labelled as example values; views: row of cells moving at its wavevector, ring at m = 3, band diagram (needs the branch with copies and animation).
- [ ] 6 Checks: `pnpm check`, tests of the packages touched, daily regression, previews last.

## Method of the cyclic condition
Sector angle alpha = 2 pi / N, R the turn by alpha about the axis. A mode of azimuthal number m has u(R x) = R u(x) exp(-j m alpha), time exp(+j omega t).
A node on the second side takes the value of its partner, turned by R and multiplied by the phase; the test function takes the
transposed conjugate, so the reduced pencil stays Hermitian. Different m from 0 to N/2 are different problems; m and -m have equal frequencies.
Nodes on the axis meet both sides: u = R u exp(-j m alpha) there, which leaves only some components free (m = 0: along the axis; m = 1: across it; others: none).

## Progress
2026-12-27 13:53 PST: geometry checked against the existing stack: rods build and mesh; meander and tapered arms stop in the overlay; cause found (false crossings of coincident pieces), repair tried in a copy.

2026-12-27 13:57 PST: item 1 done. Pieces of one circle, ellipse or slanted line from different layers crossed at false points, and the overlay stopped.
Such pieces now meet at their ends only, but only when the first attempt is inconsistent. Applied always, the rule gives slightly
different meshes for 15 models of the library (rings, rods, pipes, coils: circles that several features share), which carry a few false points today
without harm. Mesh hashes over the library: 274 studies, all identical. Three tests, each stopped before the change.

2026-12-27 14:27 PST: cyclic condition done (item 3, 4). The sector equals the whole ring on the same mesh to 1e-7 for every m (2D, 5 sectors; 3D, 4 sectors);
thin ring against the closed form below 2e-3 (m = 2, 3); disc at m = 0 against the zero of J2 below 1e-4; m and -m agree. Larger 3D cells eliminate the
inside once and keep a dense matrix on the periodic sides; equal to the whole factor to 1e-8. The completeness check does not run in that case.
`pnpm check` 0; geom 61, mesh 36, spec 66, physics 483, web 297 pass (one list entry for whole-number records added after the first run); mesh hashes of the library unchanged; daily regression: all sets the same.

2026-12-27 14:38 PST: three models with own dimensions (item 5): row of arms on a thin spine, upright meander arms, ring of 24 arms as one sector. No printed plastic
with a source is in the materials library, so E, nu and rho are labelled numbers of the model. Mesh error against finer meshes: 1.2 % (slowest wave, spine), up to
2.2 % (meander), about 2 % (ring). Every plot and table has values; previews made and looked at; web tests 297 pass. The m sweep of the ring takes about 100 s.
