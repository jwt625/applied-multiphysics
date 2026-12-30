// SPDX-License-Identifier: GPL-3.0-or-later
// Vibration of a strip bent to an arc, both ends clamped: the same ring segment drawn as a turned cross-section, which is
// meshed by other code (revolve), has the same frequencies; the flat strip does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';

const steel = { id: 'steel', select: ['dom:strip'], override: { E: '200 GPa', nu: 0.3, rho: '7800 kg/m^3' } };
const model = (features: unknown[], ends: string[], more: unknown[] = []): any => ({
  schema: 'amp-spec/0', id: 'm', title: 'm', params: {}, geometry: { dim: 3, features }, materials: [steel],
  physics: [{ id: 'solid', type: 'elastic', select: ['dom:strip'], settings: { model: '3d' }, bcs: [{ id: 'ends', type: 'fixed', select: ends }, ...more] }],
  mesh: { size: { hmax: '3 mm' } }, studies: [{ id: 's', type: 'eigen', physics: ['solid'], settings: { nModes: 6 } }],
});
const strip = { id: 'strip', type: 'rect', settings: { center: ['30 mm', '10 mm'], size: ['60 mm', '20 mm'] } };
const bent = (radius: string | null, more: unknown[] = []) => model([strip, { id: 'st', type: 'extrude', settings: { layers: [{ id: 'low', thickness: '4 mm', nz: 2, sketch: ['strip'] }], ...(radius ? { bend: { radius } } : {}) } }], ['bnd:strip.left', 'bnd:strip.right'], more);
const freqs = async (spec: any): Promise<number[]> => { return [...(await runStudy(await prepareRun(spec)) as any).steps.values]; };

test('six frequencies of a bent strip: those of the turned cross-section within 5e-3, far from the flat strip', async () => {
  const a = await freqs(bent('50 mm')), flat = await freqs(bent(null));
  // cross-section 4 x 20 mm between the radii 46 and 50 mm, turned by 60 / 50
  const ring = await freqs(model([{ id: 'strip', type: 'rect', settings: { center: ['48 mm', '10 mm'], size: ['4 mm', '20 mm'] } }, { id: 'rev', type: 'revolve', settings: { sketch: ['strip'], angle: '1.2 rad' } }], ['bnd:strip.rev.start', 'bnd:strip.rev.end']));
  a.forEach((f, k) => assert.ok(Math.abs(f / ring[k]! - 1) < 5e-3, `mode ${k}: ${f} Hz, ${ring[k]} Hz`));
  assert.ok(a[0]! > 1.5 * flat[0]!);
});

test('an edge of a bent body is refused with a way out', async () => {
  await assert.rejects(async () => runStudy(await prepareRun(bent('50 mm', [{ id: 'line', type: 'displacement', select: ['edg:strip.top.low.bottom'], settings: { uz: '0 m' } }]))), /edges of a bent body \(extrude bend\) cannot be selected; use a face or a point/);
});
