// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries for the driven 2D wave optics and RF sims (frequency-domain Helmholtz with PML and ports).
// Shape: CatalogEntry from ./catalog.ts (type-only import). One entry per new sims/<id>.yaml; `ref` records run
// outcomes only (pass / fail / pending / info / not-run, ISO date, repo-relative log), never physical values.
// Numbers and references: DevLog-047 s.4.

import type { CatalogEntry } from './catalog';

export const CATALOG_DRIVEN: CatalogEntry[] = [
	// scattering (plane wave, PML, far field)
	{ id: 'si-nanowire-scattering', title: 'Silicon nanowire scattering (TM plane wave)', category: 'optics', physics: ['emw-2d'], dimension: '2D',
		evalCases: ['WO-70'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-11-18', targets: '18/18 gated (2 mesh levels, 3 wavelengths)', via: 'harness', log: 'logs/eval-20261118T141640.jsonl', note: 'scattering width back / forward / total vs the Bessel series' },
		tags: ['scattering', 'Mie', 'nanowire', 'silicon', 'PML', 'far field', 'scattering width', 'plane wave', '1550 nm', 'author model inputs'] },
	{ id: 'pec-post-scattering', title: 'Metal post scattering at 10 GHz (TM plane wave)', category: 'rf', physics: ['emw-2d'], dimension: '2D',
		evalCases: ['RF-70'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-11-18', targets: '6/6 gated (2 mesh levels)', via: 'harness', log: 'logs/eval-20261118T141637.jsonl', note: 'scattering width back / forward / total vs the Bessel series (Balanis 2012)' },
		tags: ['scattering', 'PEC', 'cylinder', 'radar cross section', 'PML', 'far field', 'plane wave', 'Balanis', 'author model inputs'] },
	// ports and S-parameters
	{ id: 'bragg-mirror-ports', title: 'Bragg mirror reflection spectrum (Si3N4 / SiO2 quarter-wave stack)', category: 'optics', physics: ['emw-2d'], dimension: '2D',
		evalCases: ['WO-71'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-11-18', targets: '42/42 gated (2 mesh levels, 5 wavelengths, normal and oblique)', via: 'harness', log: 'logs/eval-20261118T141651.jsonl', note: '|S11|, |S21| vs the transfer matrix; peak reflectance vs the quarter-wave closed form' },
		tags: ['Bragg', 'DBR', 'thin film', 'transfer matrix', 'S-parameters', 'ports', 'stopband', 'silicon nitride', 'author model inputs'] },
	{ id: 'anti-reflection-quarter-wave-layer', title: 'Quarter-wave anti-reflection layer over angle and frequency', category: 'optics', physics: ['emw-2d'], dimension: '2D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; the reflectance agrees with the three-medium film formula in the solver tests (packages/physics/test/bloch-ports.test.ts)' },
		tags: ['anti-reflection', 'thin film', 'Fresnel', 'ports', 'periodic', 'plane wave', 'oblique incidence', 'sweep', 'author model inputs'] },
	{ id: 'anti-reflection-glass-wedges', title: 'Glass wedges against reflection over angle and frequency', category: 'optics', physics: ['emw-2d'], dimension: '2D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; reflectance and diffraction orders agree with a coupled-wave staircase in the solver tests (packages/physics/test/bloch-ports.test.ts)' },
		tags: ['anti-reflection', 'moth eye', 'grating', 'diffraction orders', 'ports', 'periodic', 'plane wave', 'oblique incidence', 'sweep', 'author model inputs'] },
	{ id: 'mmi-1x2-splitter', title: 'MMI 1x2 power splitter (silicon, 2D in-plane model)', category: 'optics', physics: ['emw-2d'], dimension: '2D',
		evalCases: ['WO-72'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-11-18', targets: '18/18 gated (2 mesh levels, 3 wavelengths)', via: 'harness', log: 'logs/eval-20261118T141705.jsonl', note: '|S11|, |S21| vs eigenmode expansion; reciprocity, energy and balance' },
		tags: ['MMI', 'splitter', 'self-imaging', 'silicon photonics', 'S-parameters', 'ports', 'eigenmode expansion', 'reciprocity', 'author model inputs'] },
	{ id: 'silicon-splitter-both-ways', title: 'Silicon splitter used in both directions', category: 'optics', physics: ['emw-2d'], dimension: '2D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; guided modes against the slab dispersion relation and ports driven together against the standing wave of two modes in the solver tests (packages/physics/test/wave2d-drive.test.ts)' },
		tags: ['MMI', 'splitter', 'combiner', 'reciprocity', 'radiation loss', 'in phase', 'out of phase', 'silicon photonics', 'ports', 'S-bend', 'author model inputs'] },
	{ id: 'glass-disc-two-wires', title: 'Two thin wires under a glass disc', category: 'optics', physics: ['emw-2d'], dimension: '2D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; scattering by a dielectric and a conducting cylinder agrees with the Bessel series in the solver tests (packages/physics/test/wave2d-scatter.test.ts)' },
		tags: ['scattering', 'microsphere', 'superresolution', 'near field', 'photonic nanojet', 'plane wave', 'oblique incidence', 'far field', 'fused silica', 'author model inputs'] },
	{ id: 'ring-resonator-bus', title: 'Add-drop ring resonator (silicon, 2D in-plane model)', category: 'optics', physics: ['emw-2d'], dimension: '2D',
		evalCases: ['WO-73'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-11-18', targets: '8/8 gated (2 mesh levels): reciprocity and energy', via: 'harness', log: 'logs/eval-20261118T141734.jsonl', note: 'resonances, free spectral range and loaded Q vs the exact isolated-ring modes: scripted scan on two mesh levels (not a harness gate)' },
		tags: ['ring resonator', 'add-drop', 'microring', 'free spectral range', 'Q factor', 'whispering gallery', 'silicon photonics', 'S-parameters', 'author model inputs'] },
	// 3D, ports and antennas
	{ id: 'coax-to-wr10-launcher', title: 'Coaxial line to WR-10 waveguide, 90 degrees', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; coaxial and guide ports agree with line theory in the solver tests (packages/physics/test/em3d-ports.test.ts)' },
		tags: ['waveguide', 'WR-10', 'coax', 'launcher', 'transition', 'S-parameters', 'ports', 'millimetre wave', 'sweep', 'author model inputs'] },
	{ id: 'star-coupler-100ghz', title: 'Star coupler of silicon for 100 GHz', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; ports with modes computed on the section are checked against line theory in the solver tests (packages/physics/test/em3d-lines.test.ts)' },
		tags: ['star coupler', 'power splitter', 'silicon', 'dielectric waveguide', 'millimetre wave', 'terahertz', 'S-parameters', 'ports', 'PML', 'symmetry', 'author model inputs'] },
	{ id: 'slot-antenna-board', title: 'Slot antenna on a circuit board', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; the open boundary, the lumped port and the far field are checked on a dipole in the solver tests (packages/physics/test/em3d-open.test.ts)' },
		tags: ['antenna', 'slot', 'microstrip', 'circuit board', 'far field', 'realized gain', 'input impedance', 'PML', 'lumped port', 'symmetry', 'sweep', 'author model inputs'] },
	{ id: 'bow-tie-antenna', title: 'Bow-tie antenna with parallel strips', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; the open boundary, the lumped port and the far field are checked on a dipole in the solver tests (packages/physics/test/em3d-open.test.ts)' },
		tags: ['antenna', 'bow-tie', 'parallel strips', 'far field', 'realized gain', 'input impedance', 'open boundary', 'lumped port', 'sweep', 'author model inputs'] },
	{ id: 'car-radar-echo', title: 'Radar echo of a pickup truck made of flat plates', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; the cross sections of a metal sphere agree with the exact series in the solver tests (packages/physics/test/em3d-mie.test.ts)' },
		tags: ['radar cross section', 'scattering', 'plane wave', 'truck', 'flat plates', 'far field', 'PML', 'symmetry', 'sweep'] },
	{ id: 'curled-horn-on-board', title: 'Horn with curled ridges on a circuit board', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; the open boundary, the lumped port and the far field are checked on a dipole in the solver tests (packages/physics/test/em3d-open.test.ts)' },
		tags: ['antenna', 'horn', 'Vivaldi', 'microstrip', 'circuit board', 'far field', 'realized gain', 'input impedance', 'open boundary', 'lumped port', 'sweep', 'author model inputs'] },
	{ id: 'microstrip-pair-to-wr10', title: 'Differential microstrip pair to WR-10 waveguide', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; ports with modes computed on the section and their line impedance agree with line theory in the solver tests (packages/physics/test/em3d-lines.test.ts)' },
		tags: ['waveguide', 'WR-10', 'microstrip', 'differential pair', 'transition', 'probe', 'S-parameters', 'ports', 'line impedance', 'millimetre wave', 'sweep', 'author model inputs'] },
	{ id: 'half-wave-dipole', title: 'Half-wave dipole antenna', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'impedance, resonance and directivity against an integral equation, without a limit; also in the solver tests (packages/physics/test/em3d-open.test.ts)' },
		tags: ['antenna', 'dipole', 'far field', 'directivity', 'gain', 'input impedance', 'PML', 'lumped port', 'symmetry', 'author model inputs'] },
	// acoustics, frequency domain
	{ id: 'acoustic-duct', title: 'Duct with a matched end (plane wave)', category: 'acoustics', physics: ['acoustics'], dimension: '2D',
		evalCases: ['AC-01'], evalClass: ['b'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-11-18', targets: '2/2 gated (max and min along the axis)', via: 'harness', log: 'logs/eval-20261118T141921.jsonl', note: 'pressure magnitude vs rho c v along the duct (EAA benchmark duct, 2D)' },
		tags: ['duct', 'plane wave', 'impedance', 'frequency domain', 'EAA benchmark', 'Hornikx 2015'] },
	// grating coupler (photonics examples, part 2)
	{ id: 'si-grating-coupler-2d', title: 'SOI grating coupler, upward power (2D)', category: 'optics', physics: ['emw-2d'], dimension: '2D',
		evalCases: ['WO-74'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { status: 'pass', date: '2026-11-18', targets: '4/4 gated (2 mesh levels) + 10 info', via: 'harness', log: 'logs/G5-cli-final-20261118T190421.log', note: 'input-mode index vs the exact slab, Poynting balance; upward fraction vs Taillaert et al. 2006 Fig. 3 informative (number of periods not given in the paper)' },
		tags: ['grating coupler', 'SOI', 'fiber coupling', 'directionality', 'Poynting flux', 'PML', 'ports', 'Taillaert 2006'] },
	// waves in a periodic cell
	{ id: 'silicon-beam-crystal-cell', title: 'Silicon photonic crystal beam for millimetre waves, one cell', category: 'rf', physics: ['emw'], dimension: '3D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'no evaluation case; bands of an empty cell, a metal box, a filled guide and a stack of layers are checked against exact results in the solver tests (packages/physics/test/em3d-cell.test.ts)' },
		tags: ['photonic crystal', 'band diagram', 'Bloch', 'light line', 'silicon', 'dielectric waveguide', 'millimetre wave', 'eigenmodes', 'symmetry', 'sweep', 'author model inputs'] },
];
