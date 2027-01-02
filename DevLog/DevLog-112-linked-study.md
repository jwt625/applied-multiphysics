# DevLog-112: linked study, several solvers on their own regions in one study

| Field | Value |
|---|---|
| Date | 2027-01-02 |
| Status | Plan only, nothing built |
| Release | after 1.0.0, marked experimental; no hurry |
| First example | stray light of a compact silicon 2x2 splitter and its neighbour |

F = read in code or in a run log; E = estimate; D = decision.

## Decisions (owner, 2027-01-02)
- D: the compact splitter, its results and the ported code are published here under the GPL.
- D: released after 1.0.0, so the new study type does not delay the stable model format (DevLog-109).
- D: the name is "linked study".

## Why a new study type
Couplings run physics one after the other or as one system, but on one shared mesh: the driver stops when two physics of a study have different meshes (F, `packages/physics/src/driver.ts`). Stray light needs a different region and method per step: 3D fields around the component, slab light across the chip in 2D, plane waves through the layers above and below.

## Design
- **Steps**: an ordered list. Each points to a normal study, or to a light solver (slab propagation, layer stack), and has its own region, mesh and placement (offset, rotation).
- **Hand-offs**, three to start: field on a closed line, field on a plane, overlap with a port.
- **Order**: one way, or back and forth for a set number of passes. One pass back is the one-loop case.
- **Checks**: each hand-off reports the field mismatch per stretch of its line and the power balance, as results a user sees.
- Possible later uses: package model to die submodel, mode solver into a 3D model, optical loss into a larger heat model.

## Known answer: compact 2x2 splitter, 1550 nm
Source: earlier Meep 1.36 runs, 16 cells/um, one mesh only. **No mesh convergence yet, so these values are a reference for the method, not for the device.** Body 4.0 x 17.5 um, 220 nm silicon (n 3.4777) in oxide (n 1.4440), ports at +-0.6875 um, 2 um trench, unetched slab beyond.

| Quantity | Value |
|---|---|
| Straight / cross output | 0.4964 / 0.4789 |
| Into the slab / out of plane | 0.153 % / 1.87 % |
| Worst parallel neighbour, overlap / 3D run | -62.3 / -63.6 dB |
| Worst neighbour turned by 90 deg, overlap / 3D run | -79.1 / -79.2 dB |
| Worst other angle, about 118 deg, overlap only | -62.5 dB |
| Power balance with one loop, four placements | within 0.4 % |

## Steps
- [ ] 1 Reference: cleaned Python code and small data in `validation/`, run with `uv`
- [ ] 2 Linked study with slab propagation and layer stack, from the stored field around the splitter; neighbour moved and turned by hand, crosstalk at all four ports
- [ ] 3 3D FDTD on WebGPU with mode source, absorbing layers and frequency monitors, compared with the Meep runs
- [ ] 4 Mesh convergence of the splitter, then the full loop in the browser

Size of step 3: 37.5 x 13 x 3.3 um at 16 cells/um, 1.6 million cells after two symmetries, 8320 steps; Meep took 754 s (F). The 2D kernel makes about 3.1e9 cell updates/s at 1024 x 1024 (F, DevLog-005). If 3D is 3 to 6 times slower, a run takes about 15 to 30 s without monitors (E).

## Rules learned from the earlier work
- The time sign there is exp(-i w t), here exp(+j w t): conjugate fields on import.
- The slab constant must be that of the grid in use. 11.6413 /um belongs to Meep at 16 cells/um.
- The line must be closed, also across the access guides, and lie away from the scatterer.
- Block the arriving field with its exact values first, then add what the component sends out. Subtracting two 3D runs leaks light into the shadow.
- Read fields on grid nodes or with cubic interpolation. Linear interpolation read 7 % too low.
- Angles must be fine: 65536 samples. With 720 the coupling was wrong by tens of dB.
- Measure the floor with a straight guide: the mode source radiates too.
- A worst case needs a search over position and angle.

## Limits to state in the example
Access guides outside each box are not modelled; 2 to 5 % of the light that arrives falls on them in three of four placements. TE light only. Wafer without a back side. One wavelength for the crosstalk.

## Not taken over
Microlenses, grating coupler, 304 um splitter, layout files, notebook and conversation record.

## Progress
- 2027-01-02 00:32 PST: earlier work read, repository inspected, plan written.
