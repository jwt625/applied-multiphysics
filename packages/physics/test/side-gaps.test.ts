// SPDX-License-Identifier: GPL-3.0-or-later
// Notes on conditions that leave out a stretch of a flat outer side, and on numbered metal pieces inside the model. Extents
// are known from the drawing; a model without a hole gets no note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun } from '../src/index.ts';

type Any = any;
const rect = (id: string, x: number[], y: number[], unit = 'um'): Any => ({ id, type: 'rect', settings: { size: [`${x[1]! - x[0]!} ${unit}`, `${y[1]! - y[0]!} ${unit}`], center: [`${(x[0]! + x[1]!) / 2} ${unit}`, `${(y[0]! + y[1]!) / 2} ${unit}`] } });
const spec = (features: Any[], doms: string[], type: string, bcs: Any[], study: Any, over: Any, h: string, dim = 2): Any => ({
  schema: 'amp-spec/0', id: 't', title: 't', params: {}, geometry: { dim, features }, materials: [{ id: 'm', override: over, select: doms }],
  physics: [{ id: 'p', type, select: doms, ...(type === 'elastic' ? { settings: { model: dim === 3 ? '3d' : 'plane-strain' } } : {}), bcs }], mesh: { size: { hmax: h } }, studies: [{ id: 's', physics: ['p'], ...study }] });
const notes = async (s: Any): Promise<string[]> => (await prepareRun({ spec: s, library: null } as Any)).notes.filter((n) => /flat outer side|side names with a number/.test(n));
const mode = { type: 'mode', settings: { wavelength: '1.55 um', nModes: 1 } }, still = { type: 'stationary' }, solid = { E: '100 GPa', nu: 0.3 };

test('mirror plane that misses the body lying on it: the note names the stretch, its extent and share', async () => {
  // window 0..4 by -2..2 um, body on its left side from -0.3 to 0.5 um: 0.8 of 4 um
  const f = [rect('win', [0, 4], [-2, 2]), rect('slot', [0, 1], [-0.3, 0.5]), { id: 'air', type: 'difference', settings: { base: 'win', tools: ['slot'], keepTools: true } }], all = ['left', 'right', 'top', 'bottom'].map((s) => `bnd:win.${s}`);
  const s = (select: string[], type = 'pec'): Any => spec(f, ['dom:air', 'dom:slot'], 'em-modes', [{ id: 'walls', type, select }], mode, { n: 1.5 }, '0.5 um');
  const w = await notes(s(all));
  assert.equal(w.length, 1, w.join('\n'));
  assert.match(w[0]!, /'walls' \(pec\) .* x = 0 um\. Without any condition: 'bnd:slot\.left' \(y -0\.3 to 0\.5 um; 20 % of the side\)/);
  assert.deepEqual(await notes(s([...all, 'bnd:slot.left'])), []);
  assert.deepEqual(await notes(s(all, 'pmc')), []);           // equal to stating nothing
  assert.deepEqual(await notes(s(all.slice(1))), []);         // the whole side is open: a choice, not a hole
});

test('sides at an angle, and loads or supports on a part', async () => {
  // quarter of a disk turned by 30 degrees: two straight sides, one of them in two bodies
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6), at = (x: number, y: number): string[] => [`${c * x - s * y} mm`, `${s * x + c * y} mm`];
  const poly = (id: string, p: number[][]): Any => ({ id, type: 'polygon', settings: { points: p.map(([x, y]) => at(x!, y!)) } });
  const f = [poly('a', [[0, 0], [1, 0], [1, 2], [0, 2]]), poly('b', [[1, 0], [3, 0], [3, 2], [1, 2]])];
  const el = (bcs: Any[]): Any => spec(f, ['dom:a', 'dom:b'], 'elastic', bcs, still, solid, '0.5 mm');
  const w = await notes(el([{ id: 'sym', type: 'roller', select: ['bnd:a.e0'] }]));
  assert.equal(w.length, 1, w.join('\n'));
  assert.match(w[0]!, /'sym' \(roller\) .* at an angle\. Without any condition: 'bnd:b\.e0' \(.*66\.67 % of the side\)/);
  assert.deepEqual(await notes(el([{ id: 'sym', type: 'roller', select: ['bnd:a.e0', 'bnd:b.e0'] }])), []);
  assert.deepEqual(await notes(el([{ id: 'sym', type: 'roller', select: ['bnd:a.e0'] }, { id: 'pull', type: 'boundary-load', select: ['bnd:b.e0'], settings: { traction: ['1 Pa', '0 Pa'] } }])), []);
  assert.deepEqual(await notes(el([{ id: 'glue', type: 'fixed', select: ['bnd:a.e0'] }])), []);
});

test('3D: one layer of a side is missing', async () => {
  const f = [rect('a', [0, 4], [0, 2], 'mm'), { id: 'st', type: 'extrude', settings: { z0: '0 mm', layers: [{ id: 'low', thickness: '1 mm', sketch: ['a'], nz: 1 }, { id: 'up', thickness: '3 mm', sketch: ['a'], nz: 2 }] } }];
  const s = (sel: string[]): Any => spec(f, ['dom:st'], 'elastic', [{ id: 'foot', type: 'fixed', select: ['bnd:st.bottom'] }, { id: 'sym', type: 'roller', select: sel }], still, solid, '1 mm', 3);
  const w = await notes(s(['bnd:a.left.low']));
  assert.equal(w.length, 1, w.join('\n'));
  assert.match(w[0]!, /x = 0 mm\. Without any condition: 'bnd:a\.left\.up' \(y 0 to 2 mm, z 1 to 4 mm; 75 % of the side\)/);
  assert.deepEqual(await notes(s(['bnd:a.left'])), []);
});

test('numbered metal piece between two solved regions', async () => {
  // body b covers the middle of the right side of a; the rest of that side is an outer side
  const f = [rect('a', [0, 1], [0, 3]), rect('b', [1, 2], [1, 2])];
  const at = async (sel: string[]) => { const s = spec(f, ['dom:a', 'dom:b'], 'em-modes', [{ id: 'walls', type: 'pec', select: sel }], mode, { n: 1.5 }, '0.4 um'); return notes(s); };
  const p = await prepareRun({ spec: spec(f, ['dom:a', 'dom:b'], 'em-modes', [{ id: 'walls', type: 'pec', select: ['bnd:a.left'] }], mode, { n: 1.5 }, '0.4 um'), library: null } as Any);
  const ids = p.mesh.entities.boundaries.map((b) => b.id), pieces = ids.filter((i) => /^bnd:a\.right#/.test(i));
  assert.ok(pieces.length >= 2, ids.join(' '));
  const w = (await at(pieces)).filter((n) => /side names with a number/.test(n));
  assert.equal(w.length, 1);
  assert.match(w[0]!, /'walls' \(pec\) .*1 um in total, '[^']+' \(dom:[ab] and dom:[ab], 1 um\)\. /);
  assert.deepEqual((await at(['bnd:a.right'])).filter((n) => /side names with a number/.test(n)), []);   // stated as a whole: meant
});
