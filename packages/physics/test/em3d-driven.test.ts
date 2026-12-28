// SPDX-License-Identifier: GPL-3.0-or-later
// Driven 3D waves in guides against theory. Guide WR-10 (EIA size 2.54 mm x 1.27 mm), TE10 at 95 GHz.
//   empty guide: S21 = exp(-j beta L); slab: transmission-line theory of TE10 in layers (exact); lossy walls: attenuation
//   formula of D. M. Pozar, Microwave Engineering, 4th ed., eq. (3.96); refusals as sentences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh } from '../src/common/mesh.ts';
import { studyReadiness } from '../src/index.ts';
import { C0, ETA0, S, c, drive, rect, runSpec, stackSpec, type C } from './em3d-common.ts';

const a = 2.54e-3, b = 1.27e-3, f = 95e9, k0 = (2 * Math.PI * f) / C0, beta = Math.sqrt(k0 * k0 - (Math.PI / a) ** 2);
const walls = { id: 'w', type: 'pec', select: ['xmin', 'xmax', 'ymin', 'ymax'].map((s) => `bnd:box.${s}`) };
const ends = [{ id: 'p1', type: 'port', select: ['bnd:box.zmin'], settings: {} }, { id: 'p2', type: 'port', select: ['bnd:box.zmax'], settings: {} }];
const guide = (n: number, L: number, w: unknown = walls, order = 2) => drive({ mesh: boxMesh({ x: [0, a], y: [0, b], z: [0, L], nx: n, ny: Math.ceil(n / 2), nz: n, cell: 'tet4' }), f, settings: { order }, bcs: [w, ...ends] });

test('empty guide: phase, reflection and convergence order', async () => {
  const L = 3e-3, exact = c.exp([0, -beta * L]), err: number[] = [];
  for (const n of [3, 6]) { const s = await guide(n, L); err.push(c.abs(c.sub(S(s, 'S21'), exact))); assert.ok(c.abs(c.sub(S(s, 'S21'), S(s, 'S12'))) < 1e-9); if (n === 6) { assert.ok(s.v('S11_abs') < 1e-4); assert.ok(Math.abs(s.v('P_balance')) < 1e-3); } }
  const rate = Math.log2(err[0]! / err[1]!);
  assert.ok(err[1]! < 2e-3); assert.ok(rate > 3.5);
});

test('lossy walls: attenuation and phase shift of TE10', async () => {
  const L = 3e-3, R = 0.5, alpha = (R / (a ** 3 * b * beta * k0 * ETA0)) * (2 * b * Math.PI ** 2 + a ** 3 * k0 * k0);
  const s = await guide(6, L, { ...walls, type: 'impedance', settings: { R: `${R} ohm`, X: `${R} ohm` } }), s0 = await guide(6, L);
  // ratio to the lossless run on the same mesh; an inductive wall of X = R slows the wave by the same amount
  const q = c.div(S(s, 'S21'), S(s0, 'S21')), got = [-Math.log(c.abs(q)) / L, -Math.atan2(q[1], q[0]) / L];
  assert.ok(Math.abs(got[0]! / alpha - 1) < 0.01); assert.ok(Math.abs(got[1]! / alpha - 1) < 0.01);
  assert.ok(Math.abs(s.v('P_wall') / (1 - Math.exp(-2 * alpha * L)) - 1) < 0.01);
});

test('dielectric slab across the guide, lossless and lossy, through the whole model path', async () => {
  const f3 = [90e9, 100e9], t = 0.6e-3, d = 1e-3;
  for (const [er, td] of [[4, 0], [4, 0.05]] as const) {
    const s = await runSpec(stackSpec({ features: [rect('g', [0, 2.54], [0, 1.27])], layers: [['a', 1, ['g']], ['s', 0.6, ['g']], ['b', 1, ['g']]], hmax: 0.4, f: f3,
      materials: [{ id: 'air', select: ['dom:g.a', 'dom:g.b'], override: { eps_r: { value: 1, unit: '1' } } }, { id: 'slab', select: ['dom:g.s'], override: { eps_r: { value: er, unit: '1' }, tan_delta: { value: td, unit: '1' } } }],
      bcs: [{ id: 'w', type: 'pec', select: ['g.bottom', 'g.right', 'g.top', 'g.left'].flatMap((x) => ['a', 's', 'b'].map((l) => `bnd:${x}.${l}`)) }, { id: 'p1', type: 'port', select: ['bnd:g.a.bottom'], settings: {} }, { id: 'p2', type: 'port', select: ['bnd:g.b.top'], settings: {} }] }));
    f3.forEach((fr, i) => {
      const k = (2 * Math.PI * fr) / C0, kc = Math.PI / a, b1 = Math.sqrt(k * k - kc * kc), z: C = [er * k * k - kc * kc, -er * td * k * k], r = Math.sqrt(c.abs(z)), h = Math.atan2(z[1], z[0]) / 2, b2: C = [r * Math.cos(h), r * Math.sin(h)];
      // one layer between equal guides: r = (Z2 - Z1) / (Z2 + Z1) with Z ~ 1 / beta
      const g = c.div(c.sub([b1, 0], b2), c.add([b1, 0], b2)), e = c.exp([b2[1] * t, -b2[0] * t]), g2 = c.mul(g, g), e2 = c.mul(e, e), den = c.sub([1, 0], c.mul(g2, e2)), ph = c.exp([0, -2 * b1 * d]);
      const s11 = c.mul(ph, c.div(c.mul(g, c.sub([1, 0], e2)), den)), s21 = c.mul(ph, c.div(c.mul(e, c.sub([1, 0], g2)), den));
      const e11 = c.abs(c.sub(S({ v: (n) => s.v(`${n}_${i}`) }, 'S11'), s11)), e21 = c.abs(c.sub(S({ v: (n) => s.v(`${n}_${i}`) }, 'S21'), s21));
      assert.ok(e11 < 3e-3 && e21 < 3e-3);
      assert.ok(Math.abs(s.v(`P_loss_${i}`) - (1 - c.abs(s11) ** 2 - c.abs(s21) ** 2)) < 4e-3);
    });
  }
});

test('what a frequency study cannot do is refused in a sentence', () => {
  const base = { features: [rect('g', [0, 2.54], [0, 1.27])], layers: [['a', 1, ['g']]], hmax: 0.4, f };
  const why = (bcs: unknown[]) => { const r = studyReadiness(stackSpec({ ...base, bcs })); assert.equal(r.ready, false); return r.reasons.join('; '); };
  assert.match(why([]), /needs a port or a plane wave/);
  assert.match(why([{ id: 'p', type: 'port', select: ['bnd:g.a.bottom'], settings: { mode: 'lumped' } }]), /reference impedance Z0/);
  assert.match(why([{ id: 'w', type: 'plane-wave', select: ['dom:st'], settings: {} }]), /open boundary/);
});
