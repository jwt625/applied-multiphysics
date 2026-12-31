// SPDX-License-Identifier: GPL-3.0-or-later
// Piezoelectric runs with silicon turned by the crystals of the solid (x = [110], normal y = [001]) against the same body
// with the turned tensor typed by hand, in every study and with every condition that has its own code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';

type Any = any;
const LN = { rho: '4700 kg/m^3', C: { symmetry: 'trigonal-3m', unit: 'GPa', components: { C11: 203, C12: 53, C13: 75, C14: 9, C33: 243, C44: 60 } }, e_piezo: { symmetry: 'trigonal-3m', unit: 'C/m^2', components: { e15: 3.7, e22: 2.5, e31: 0.2, e33: 1.3 } }, eps_r: { symmetry: 'uniaxial', unit: '1', components: { perp: 44, par: 29 } } };
const [a, b, g] = [165.64, 63.94, 79.51] as const;   // Hall 1967, materials/silicon.yaml
const cube = { symmetry: 'cubic', unit: 'GPa', components: { C11: a, C12: b, C44: g } };
const typed = { symmetry: 'orthotropic', unit: 'GPa', components: { C11: (a + b) / 2 + g, C22: a, C33: (a + b) / 2 + g, C12: b, C13: (a + b) / 2 - g, C23: b, C44: g, C55: (a - b) / 2, C66: g } };
type Way = 'listed' | 'typed' | 'not turned';
type Box = [id: string, x0: number, x1: number, y0: number, y1: number];
const FILM: Box[] = [['base', -0.5, 0.5, -0.4, 0], ['film', -0.5, 0.5, 0, 0.3]], sides = (ids: string[], more: object = {}): Any => ({ id: 'px', type: 'periodic', select: ids.flatMap((d) => [`bnd:${d}.left`, `bnd:${d}.right`]), ...more });

/** Silicon `base` (and `low`) below lithium niobate `film`, sizes in um; 3D: a slice along z. */
function body(study: Any, way: Way, o: { boxes?: Box[]; u?: Any[]; v?: Any[]; dim?: 2 | 3; euler?: string[] } = {}): Any {
  const boxes = o.boxes ?? FILM, dim = o.dim ?? 2, si = boxes.map((x) => x[0]).filter((d) => d === 'base' || d === 'low').map((d) => `dom:${d}`), wet = boxes.map((x) => x[0]).filter((d) => d === 'water' || d === 'far').map((d) => `dom:${d}`), all = [...si, 'dom:film'];
  const rects = boxes.map(([id, x0, x1, y0, y1]) => ({ id, type: 'rect', settings: { size: [`${x1 - x0} um`, `${y1 - y0} um`], center: [`${(x0 + x1) / 2} um`, `${(y0 + y1) / 2} um`] } }));
  return { schema: 'amp-spec/0', id: 't', title: 't', params: {}, geometry: { dim, features: dim === 2 ? rects : [...rects, { id: 's', type: 'extrude', settings: { z0: '0 um', layers: [{ id: 'l', thickness: '0.3 um', nz: 1, sketch: boxes.map((x) => x[0]) }] } }] },
    materials: [{ id: 'Si', override: { rho: '2329 kg/m^3', eps_r: 11.7, C: way === 'typed' ? typed : cube }, select: si }, { id: 'LN', override: LN, select: ['dom:film'] }, ...(wet.length ? [{ id: 'w', override: { rho: '1000 kg/m^3', c: '1500 m/s' }, select: wet }] : [])],
    physics: [{ id: 'u', type: 'elastic', select: all, settings: { model: dim === 2 ? 'plane-strain' : '3d', ...(way === 'listed' ? { crystals: [{ material: 'Si', x: [1, 1, 0], y: [0, 0, 1] }] } : {}) }, bcs: o.u ?? [] },
      { id: 'v', type: 'electrostatics', select: all, bcs: o.v ?? [{ id: 'g', type: 'ground', select: ['bnd:film.top'] }] },
      ...(wet.length ? [{ id: 'p', type: 'acoustics', select: wet, bcs: [sides(['water', 'far'], { id: 'pw' }), { id: 'open', type: 'pml', select: ['dom:far'] }] }] : [])],
    couplings: [{ id: 'pz', type: 'piezoelectric', from: 'u', to: 'v', settings: o.euler ? { euler: way === 'typed' ? ['0 deg', '0 deg', '0 deg'] : o.euler } : { crystals: [{ material: 'LN', cut: 'x', propagation: 'z' }] } }, ...(wet.length ? [{ id: 'fs', type: 'acoustic-structure', from: 'u', to: 'p' }] : [])],
    mesh: { size: { hmax: dim === 2 ? '0.12 um' : '0.3 um' } }, studies: [{ id: 'st', physics: ['u', 'v', ...(wet.length ? ['p'] : [])], ...study }] };
}
const eigen = (nModes = 4, shift = '2 GHz'): Any => ({ type: 'eigen', settings: { nModes, shift } }), drive = { type: 'frequency', settings: { values: ['2 GHz', '3.1 GHz'] } };
const V = [{ id: 'g', type: 'ground', select: ['bnd:base.top'] }, { id: 't', type: 'terminal', select: ['bnd:film.top'], settings: { V: '1 V' } }];
// a voltage across the crystal; the interface is the lower electrode
const LOW: Box[] = [['low', -0.5, 0.5, -1.4, -0.4], ...FILM], WET: Box[] = [...FILM, ['water', -0.5, 0.5, 0.3, 0.8], ['far', -0.5, 0.5, 0.8, 1.8]];
const across = (k: string): Any => ({ settings: { k } }), damp = { id: 'd', type: 'damped-density', select: ['dom:low'], settings: { strength: '((-0.4[um] - y)/1[um])^2' } };

const cases: Array<[string, Any, Parameters<typeof body>[2]]> = [
  ['stationary', { type: 'stationary' }, { u: [{ id: 'f', type: 'fixed', select: ['bnd:base.left', 'bnd:film.left'] }], v: V }],
  ['eigen, free body', eigen(), {}],
  ['eigen, periodic faces at a wavevector', eigen(), { u: [sides(['base', 'film'], across('0.3'))] }],
  ['bands', { type: 'bands', settings: { nBands: 4, kPath: [{ label: 'G', k: [0.1] }, { label: 'X', k: [0.5] }], interpolate: 1 } }, { u: [sides(['base', 'film'])] }],
  ['eigen, absorbing layer', eigen(3), { boxes: LOW, u: [sides(['low', 'base', 'film'], across('0.25')), { id: 'end', type: 'pml', select: ['dom:low'] }] }],
  ['eigen, damped density', eigen(3), { boxes: LOW, u: [damp] }],
  ['frequency, absorbing layer', drive, { boxes: LOW, u: [sides(['low', 'base', 'film']), { id: 'end', type: 'pml', select: ['dom:low'] }], v: V }],
  ['frequency, damped density', drive, { boxes: LOW, u: [damp], v: V }],
  ['frequency, ports', drive, { u: [{ id: 'l', type: 'port', select: ['bnd:base.left', 'bnd:film.left'], settings: { mode: 1 } }, { id: 'r', type: 'port', select: ['bnd:base.right', 'bnd:film.right'] }] }],
  ['frequency, water', drive, { boxes: WET, u: [sides(['base', 'film'])], v: V }],
  ['eigen, water', eigen(5, '3.8 GHz'), { boxes: WET, u: [sides(['base', 'film'])] }],
  ['3D eigen', eigen(), { dim: 3 }],
  ['3D frequency, repeating slice', drive, { dim: 3, u: [{ id: 'along', type: 'periodic', select: ['bnd:s.bottom', 'bnd:s.top'], settings: { uniform: true } }], v: V }],
  ['3D frequency, ports', drive, { dim: 3, u: [{ id: 'l', type: 'port', select: ['bnd:base.left', 'bnd:film.left'], settings: { mode: 1 } }, { id: 'r', type: 'port', select: ['bnd:base.right', 'bnd:film.right'] }] }],
  ['3D eigen, periodic faces', eigen(), { dim: 3, u: [sides(['base', 'film'], across('0.3'))] }],
];

/** Largest difference of the frequencies or of the scalars that carry the result, each on the scale of its name. */
function apart(x: Any, y: Any, modes: boolean): number {
  if (modes) { const f = Array.from(x.steps.values as number[]), h = Array.from(y.steps.values as number[]), key = Object.keys(x.scalars).filter((k) => /(^|\.)f_\d/.test(k)); assert.ok(key.length || f.length); return Math.max(...(key.length ? key.map((k) => Math.abs(x.scalars[k].value - y.scalars[k].value) / 2e9) : f.map((v, i) => Math.abs(v - h[i]!) / 2e9))); }
  const key = Object.keys(x.scalars).filter((k) => /(^|\.)(u_max|Y_t_abs|P_\w+|beta_\w+)(_\d+)?$/.test(k) && Number.isFinite(x.scalars[k].value)), by = (k: string): string => (/(^|\.)P_/.test(k) ? 'P' : k.replace(/(_\d+)+$/, '')), top: Record<string, number> = {};
  assert.ok(key.length);
  for (const k of key) top[by(k)] = Math.max(top[by(k)] ?? 0, Math.abs(y.scalars[k].value));
  return Math.max(...key.map((k) => Math.abs(x.scalars[k].value - y.scalars[k].value) / (top[by(k)] || 1)));
}
for (const [name, study, o] of cases) test(`silicon turned at the solid equals the typed tensor: ${name}`, async () => {
  const go = async (w: Way): Promise<Any> => runStudy(await prepareRun({ spec: body(study, w, o), library: null } as Any)), modes = study.type === 'eigen' || study.type === 'bands';
  const listed = await go('listed'), hand = await go('typed'), before = await go('not turned');
  assert.ok(listed.notes.some((n: string) => /'Si': solved with the stiffness of the crystal.*0\.707/.test(n)) && listed.notes.some((n: string) => /'LN': solved with the stiffness of the crystal/.test(n) && !/0\.707/.test(n)));
  const d = apart(listed, hand, modes), moved = apart(before, hand, modes);
  assert.ok(d < 1e-6, `listed against typed ${d}`); assert.ok(moved > Math.max(1e-4, 1000 * d), `the turn moves the result by ${moved}`);
});

test('Euler angles of the coupling turn the crystal that the solid does not list, and only that one', async () => {
  // crystal axes of the niobate moved by the Euler angles against the same axes given as cut and propagation
  const spec = body(drive, 'listed', { v: V, u: [sides(['base', 'film'])] }), other = structuredClone(spec);
  other.couplings[0].settings = { euler: ['90 deg', '0 deg', '0 deg'] };   // crystal x along model y, crystal z along model z
  const x = await runStudy(await prepareRun({ spec, library: null } as Any)), y = await runStudy(await prepareRun({ spec: other, library: null } as Any));
  assert.ok(apart(x, y, false) < 1e-7, `${apart(x, y, false)}`);
});
