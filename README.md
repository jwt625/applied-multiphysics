# <img src="apps/web/static/favicon.svg" width="32" height="32" alt=""> applied-multiphysics

Open-source (GPL-3.0-or-later), browser-native, agent-native multiphysics simulation. Heat, solid mechanics, electromagnetics, wave optics, acoustics and real-time GPU fluids/waves run client-side, in Web Workers and on WebGPU. Results are visualized interactively. Every edit, by a human or an AI agent, is an inspectable, reversible operation on a typed model spec.

## Demo

[![Demo of the app: example library, mesh, solve, fields, and earlier simulations beside the same devices in the browser](https://files.outside5sigma.com/applied-multiphysics/demo-preview.webp?v=1)](https://files.outside5sigma.com/applied-multiphysics/applied-multiphysics-demo.mp4?v=1)

[Watch the full demo](https://files.outside5sigma.com/applied-multiphysics/applied-multiphysics-demo.mp4?v=1) (2 min, no sound, recorded with version 0.2.23)

## Try it

Each picture opens the live page; nothing to install.

| [Example library](https://outside5sigma.com/applied-multiphysics/) | [Workbench: silicon hot-arm actuator](https://outside5sigma.com/applied-multiphysics/workbench?sim=hot-arm-actuator) |
|---|---|
| [![Example library](https://files.outside5sigma.com/applied-multiphysics/readme-examples.webp)](https://outside5sigma.com/applied-multiphysics/) | [![Workbench with the solved hot-arm actuator](https://files.outside5sigma.com/applied-multiphysics/readme-workbench.webp)](https://outside5sigma.com/applied-multiphysics/workbench?sim=hot-arm-actuator) |
| **[Play: plate with a hole](https://outside5sigma.com/applied-multiphysics/play/kirsch-plate)** | **[Materials](https://outside5sigma.com/applied-multiphysics/materials)** |
| [![Play view with sliders](https://files.outside5sigma.com/applied-multiphysics/readme-play.webp)](https://outside5sigma.com/applied-multiphysics/play/kirsch-plate) | [![Table of materials](https://files.outside5sigma.com/applied-multiphysics/readme-materials.webp)](https://outside5sigma.com/applied-multiphysics/materials) |

More to open: [horn antenna with curled ridges](https://outside5sigma.com/applied-multiphysics/workbench?sim=curled-horn-on-board), [2.5D interposer, heat](https://outside5sigma.com/applied-multiphysics/workbench?sim=interposer-thermal-3d), [lithium niobate block with two strips](https://outside5sigma.com/applied-multiphysics/workbench?sim=ln-block-two-strips), [fluid flow on the graphics processor](https://outside5sigma.com/applied-multiphysics/play/rt/lbm-d2q9).

## Current state (2026-12-30)

**Live:** https://outside5sigma.com/applied-multiphysics/ (static site; models are solved in your browser)

| Part | What it offers |
|---|---|
| [Example library](https://outside5sigma.com/applied-multiphysics/) | 282 models with previews; filters for physics, dimension, example type and accuracy |
| [Workbench](https://outside5sigma.com/applied-multiphysics/workbench) | Start a model in four steps; edit geometry, materials, physics and studies; mesh, solve, sweep and plot; undo every edit; optional AI agent with your own API key |
| [Play](https://outside5sigma.com/applied-multiphysics/play/kirsch-plate) | 6 models with sliders (4 also with drag handles), and 3 real-time GPU panels: [fluid flow](https://outside5sigma.com/applied-multiphysics/play/rt/lbm-d2q9), [2D waves](https://outside5sigma.com/applied-multiphysics/play/rt/fdtd-tmz), [reaction-diffusion](https://outside5sigma.com/applied-multiphysics/play/rt/gray-scott) (WebGPU needed) |
| [Materials](https://outside5sigma.com/applied-multiphysics/materials) | 42 materials, 2,432 values with conditions, sources and licences: 2,020 collected in tables and 412 more in the simulation library, a curve counts once; plots, CSV and YAML downloads |
| Measured examples (in the library) | 81 models compared with measurements from 71 published papers |

**Engine** (`packages/`)

| Physics | Works now |
|---|---|
| Heat | steady and transient; convection and radiation; conductivity per direction and against temperature; heat carried by a given flow, first-order reaction; energy balance, rise times; 2D, axisymmetric, 3D |
| Solid mechanics | linear elasticity and vibration modes; stiffness by direction with crystal orientation; support forces; 2D, axisymmetric, 3D |
| Rubber | large deformation (Mooney-Rivlin), contact with rigid walls, friction; 2D cross-sections |
| Electrostatics, currents | capacitance matrix, conduction, Joule heating |
| Magnetic fields | planar and axisymmetric conductors and coils; inductance; eddy currents, resistance and inductance against frequency; superconductors by their penetration depth |
| Moisture | uptake and drying with several materials, steady or in time; swelling into solid mechanics; 2D, axisymmetric, 3D |
| Circuits | nodes with resistors, inductors, capacitors, sources and uniform lines over frequency |
| Semiconductor devices | potential, electrons and holes in steady state; current and capacitance against bias; 2D, axisymmetric |
| Optical waveguides | full-vector modes with loss, bends, leakage and dispersion |
| Electromagnetic and acoustic waves | driven 2D with ports and absorbing layers, 2D photonic-crystal bands, resonances with quality factor of open 2D structures, closed-cavity resonances (3D and axisymmetric); driven 3D electromagnetic waves with ports, open boundaries and far field, 3D bands |
| Couplings | thermal expansion, swelling by moisture, thermo-optic, electro-optic, piezoelectric, acoustic-structure, optomechanical |

**Evaluation** ([`eval/`](eval/README.md)): 216 cases.

| Class | Cases | Reference |
|---|---|---|
| a | 29 | analytic and textbook; 18 pass, 0 fail, 11 have no model yet |
| b | 121 | published papers, 74 of them the measured examples; 25 comparisons made for library models, mostly with formulas |
| c | 66 | other solvers and datasets |

Measured examples, graded values only:

- Comparisons with measurements: 421 values are within their limits, 117 miss, 4 are pending. A value solved with two sets of crystal constants counts once and is within its limit only when both results are.
- Comparisons with calculations, counted separately: 7 within, 0 miss.

The model and its limits are fixed before the run, without looking at the measured values; misses stay in the results, and a case says so when a value was already known.

**Does not work yet**

- Resonances of open structures in 3D and with an axis, eddy currents in 3D.
- Flow in the finite-element engine (only the real-time panel), contact between two deformable bodies, plasticity, buckling.

**Next:** fixes for known engine gaps.

**Where things are**

- Plans, decisions and progress: [`DevLog/`](DevLog/); start with the [plan](DevLog/DevLog-001-plan-poc-and-eval.md) and the [roadmap](DevLog/DevLog-037-roadmap-chunks.md).
- What is new in each release: [`CHANGELOG.md`](CHANGELOG.md).
- Interfaces between packages, with changelog: [contracts](DevLog/contracts/CONTRACTS-v0.md).
- Add a measured example: [write the case](eval/README.md#writing-a-case), then [add the model to the library](DevLog/lanes/2026-12-26-measured-dashboard.md#adding-a-model).
- Material tables: [format](materials/observations/FORMAT.md) and [source licences](materials/observations/LICENSES.md).
- Rules for contributors and AI agents: [`CLAUDE.md`](CLAUDE.md).

## Run

```
pnpm install
pnpm test
node packages/eval/src/cli.ts --class a
cd apps/web && pnpm dev --port <free port>
```

## License

GPL-3.0-or-later (`LICENSE`). Some algorithms are adapted from Apache-2.0 sources, and the WASM meshers carry their own licences; see the `NOTICE` and `THIRD_PARTY_NOTICES.md` files in each package.

Our own compilation and table format in `materials/` (collected tables and simulation values) is released under CC0 1.0 (`materials/LICENSE`). This does not cover the code or the rights of others: the terms of each original source are listed in `materials/observations/LICENSES.md` and still apply, including attribution where the source asks for it.
