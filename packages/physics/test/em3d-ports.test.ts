// SPDX-License-Identifier: GPL-3.0-or-later
// Ports of the driven 3D waves against theory that does not use the solver: a dielectric bead in a coaxial line (line
// theory, exact for the TEM mode), a slab-loaded guide (transcendental equation of its TE modes), and a thick inductive
// window (mode matching in TE_m0 modes, written here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evalIntegral } from '../../post/src/index.ts';
import { C0, ETA0, S, c, circle, rect, runSpec, stackSpec, type C } from './em3d-common.ts';

const eps = (id: string, select: string[], v: number) => ({ id, select, override: { eps_r: { value: v, unit: '1' } } });

test('coaxial line with a bead: coaxial, numeric and lumped ports, reference planes, two driven ports', async () => {
  const ri = 0.25, ro = 0.575, f = 60e9, k0 = (2 * Math.PI * f) / C0, Z0 = (ETA0 / (2 * Math.PI)) * Math.log(ro / ri), lumped = { mode: 'lumped', direction: 'radial', Z0: `${Z0} ohm` };
  const n = 2, g = (1 - n) / (1 + n), e = c.exp([0, -k0 * n * 0.4e-3]), e2 = c.mul(e, e), den: C = [1 - g * g * e2[0], -g * g * e2[1]], back = c.exp([0, -k0 * 0.5e-3]);
  const r = c.div([g * (1 - e2[0]), -g * e2[1]], den), t = c.div(c.mul(e, [1 - g * g, 0]), den);
  const run = (p1: object, p2: object) => runSpec(stackSpec({ features: [circle('o', ro), circle('i', ri), { id: 'g', type: 'difference', settings: { base: 'o', tools: ['i'] } }], hmax: 0.35, f,
    layers: [['a', 0.5, ['g']], ['s', 0.4, ['g']], ['b', 0.5, ['g']]], materials: [eps('air', ['dom:g.a', 'dom:g.b'], 1), eps('bead', ['dom:g.s'], n * n)],
    bcs: [{ id: 'w', type: 'pec', select: ['o.edge', 'i.edge'].flatMap((x) => ['a', 's', 'b'].map((l) => `bnd:${x}.${l}`)) }, { id: 'p1', type: 'port', select: ['bnd:g.a.bottom'], settings: p1 }, { id: 'p2', type: 'port', select: ['bnd:g.b.top'], settings: p2 }] }));
  const a = await run({ mode: 'coaxial', shift: '0.5 mm' }, { mode: 'numeric' });
  assert.ok(Math.abs(a.v('Zline_1_0_re') - Z0) < 1e-6 && Math.abs(a.v('neff_2_0') - 1) < 1e-9);
  // port 1 is moved to the face of the bead, port 2 is not
  assert.ok(c.abs(c.sub(S(a, 'S11'), r)) < 5e-4); assert.ok(Math.abs(a.v('S21_abs') - c.abs(t)) < 3e-4);
  assert.ok(c.abs(c.sub(S(a, 'S21'), S(a, 'S12'))) < 1e-10); assert.ok(c.abs(c.sub(S(a, 'S22'), c.mul(r, c.mul(back, back)))) < 5e-4);
  const l = await run({ ...lumped, excite: true, power: '2 W' }, { ...lumped, excite: true, phase: { value: Math.PI / 2, unit: 'rad' } });
  assert.ok(c.abs(c.sub(S(l, 'S21'), c.mul(t, c.mul(back, back)))) < 5e-4);
  assert.ok(Math.abs(l.v('P_in') - 3) < 1e-12 && Math.abs(l.v('P_balance')) < 1e-3);
});

test('numeric port on a section of two materials: slab-loaded guide', async () => {
  const a = 2.54e-3, w = 1e-3, er = 4, f = 80e9, k = (2 * Math.PI * f) / C0, L = 1.5e-3;
  // E_y ~ sin(k1 x) in the slab, sin(k2 (a - x)) beside it; tangential H is continuous
  const F = (b: number) => { const k1 = Math.sqrt(er * k * k - b * b), d2 = k * k - b * b, h = a - w, q = Math.sqrt(Math.abs(d2)); return k1 / Math.tan(k1 * w) + (d2 > 0 ? q / Math.tan(q * h) : q / Math.tanh(q * h)); };
  const root = (lo: number, hi: number) => { let A = lo, B = hi; const s = Math.sign(F(A)); for (let i = 0; i < 80; i++) { const m = (A + B) / 2; if (Math.sign(F(m)) === s) A = m; else B = m; } return A; };
  let beta = 0; for (let i = 1999; i > 0 && !beta; i--) { const hi = (2 * k * i) / 2000, lo = (2 * k * (i - 1)) / 2000; if (F(lo) * F(hi) < 0 && Math.abs(F(lo)) + Math.abs(F(hi)) < 2e4) beta = root(lo, hi); }
  const s = await runSpec(stackSpec({ features: [rect('d', [0, 1], [0, 1.27]), rect('v', [1, 2.54], [0, 1.27])], layers: [['l', 1.5, ['d', 'v']]], hmax: 0.3, f, materials: [eps('di', ['dom:d'], er), eps('air', ['dom:v'], 1)],
    bcs: [{ id: 'w', type: 'pec', select: ['bnd:d.left', 'bnd:d.bottom', 'bnd:d.top', 'bnd:v.right', 'bnd:v.bottom', 'bnd:v.top'] }, ...['bottom', 'top'].map((q, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:d.l.${q}`, `bnd:v.l.${q}`], settings: { mode: 'numeric' } }))] }));
  const S21 = S(s, 'S21'), ph = c.exp([0, -beta * L]);
  assert.ok(Math.abs(s.v('beta_1_0') / beta - 1) < 1e-4);
  assert.ok(Math.min(c.abs(c.sub(S21, ph)), c.abs(c.add(S21, ph))) < 2e-3); assert.ok(s.v('S11_abs') < 1e-3);
});

test('power through a plane that crosses two materials: read cell by cell it is the power sent in', async () => {
  // slab on the wide wall: E stands on the interface and jumps by the ratio of the permittivities
  const s = await runSpec(stackSpec({ features: [rect('d', [0, 2.54], [0, 0.5]), rect('v', [0, 2.54], [0.5, 1.27])], layers: [['l', 0.8, ['d', 'v']], ['m', 0.7, ['d', 'v']]], hmax: 0.35, f: 80e9, materials: [eps('di', ['dom:d'], 4), eps('air', ['dom:v'], 1)],
    bcs: [{ id: 'w', type: 'pec', select: ['bnd:d.left', 'bnd:d.bottom', 'bnd:d.right', 'bnd:v.right', 'bnd:v.left', 'bnd:v.top'] }, ...[['l', 'bottom'], ['m', 'top']].map(([l, q], i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:d.${l}.${q}`, `bnd:v.${l}.${q}`], settings: { mode: 'numeric' } }))] }));
  const Pz = '0.5*(em.E_re.x*em.H_re.y + em.E_im.x*em.H_im.y - em.E_re.y*em.H_re.x - em.E_im.y*em.H_im.x)', P = (derived: 'element' | 'averaged') => evalIntegral(s, Pz, { kind: 'boundary', ids: ['bnd:d.l.top', 'bnd:v.l.top'] }, { mesh: s.mesh, derived }).value / s.v('P_in');
  // measured: 1.017 and 1.031 (cells of 0.35 mm); 1.0086 and 1.0088 with cells of 0.2 mm
  assert.ok(Math.abs(P('element') - 1) < 0.02 && P('averaged') - P('element') > 0.01, `${P('element')} ${P('averaged')}`);
});

/** S11 and S21 at the faces of a centred window of width d and length t in a guide of width a (TE_m0 modes, half problems with an electric and a magnetic wall in the middle). */
function window(a: number, d: number, t: number, k: number, N: number): [C, C] {
  const M = Math.round((N * a) / d), gam = (kc: number): C => (kc > k ? [Math.sqrt(kc * kc - k * k), 0] : [0, Math.sqrt(k * k - kc * kc)]);
  const g = Array.from({ length: M }, (_, m) => gam(((2 * m + 1) * Math.PI) / a)), x0 = (a - d) / 2;   // only modes even about the middle
  // overlap of sqrt(2/a) sin(p x) and sqrt(2/d) sin(q (x - x0))
  const P = g.map((_, m) => Array.from({ length: N }, (_, n) => { const p = ((2 * m + 1) * Math.PI) / a, q = ((2 * n + 1) * Math.PI) / d; return (2 / Math.sqrt(a * d)) * (2 * q * Math.sin(p * x0) / (q * q - p * p)); }));
  const half = (odd: boolean): C => {
    const A = Array.from({ length: N }, (_, i) => Array.from({ length: N + 1 }, (_, j): C => {
      if (j === N) return c.mul([2 * P[0]![i]!, 0], g[0]!);
      let s: C = [0, 0]; for (let m = 0; m < M; m++) s = c.add(s, c.mul([P[m]![i]! * P[m]![j]!, 0], g[m]!));
      if (i !== j) return s;
      const G = gam(((2 * i + 1) * Math.PI) / d), u = c.exp(c.mul(G, [-t, 0])), T = c.div(c.sub([1, 0], u), c.add([1, 0], u));
      return c.add(s, odd ? c.div(G, T) : c.mul(G, T));
    }));
    for (let i = 0; i < N; i++) for (let r = 0; r < N; r++) if (r !== i) { const h = c.div(A[r]![i]!, A[i]![i]!); for (let j = i; j <= N; j++) A[r]![j] = c.sub(A[r]![j]!, c.mul(h, A[i]![j]!)); }
    return A.reduce((s, row, i) => c.add(s, c.mul([P[0]![i]!, 0], c.div(row[N]!, row[i]!))), [-1, 0] as C);
  };
  const e = half(false), o = half(true);
  return [[(e[0] + o[0]) / 2, (e[1] + o[1]) / 2], [(e[0] - o[0]) / 2, (e[1] - o[1]) / 2]];
}

test('thick inductive window in a guide against mode matching', async () => {
  const f = 95e9, k = (2 * Math.PI * f) / C0, [r, t] = window(2.54e-3, 1.4e-3, 0.3e-3, k, 40);
  assert.ok(Math.abs(c.abs(r) ** 2 + c.abs(t) ** 2 - 1) < 1e-9);
  // cells of 0.1 and 0.05 mm at the edges (0.025 mm: 9e-4, 57 000 unknowns, not repeated here); nothing depends on the height, so the guide is made low
  for (const [hf, tol] of [[0.1, 6e-3], [0.05, 2.5e-3]] as const) {
    // the guide is cut in the window and the rest, so that the metal face around the window has a name
    const s = await runSpec(stackSpec({ features: [rect('g', [0, 2.54], [0, 0.1]), rect('win', [0.57, 1.97], [0, 0.1]), { id: 'r', type: 'difference', settings: { base: 'g', tools: ['win'], keepTools: true } }], layers: [['a0', 0.7, ['r']], ['a1', 0.2, ['r']], ['a', 0.1, ['r'], Math.ceil(0.1 / hf)], ['m', 0.3, ['win'], Math.ceil(0.3 / hf)], ['b', 0.1, ['r'], Math.ceil(0.1 / hf)], ['b1', 0.2, ['r']], ['b0', 0.7, ['r']]], hmax: 0.3, f, refine: [[['bnd:win.left', 'bnd:win.right'], hf]],
    bcs: [{ id: 'w', type: 'pec', select: ['bottom', 'right', 'top', 'left'].flatMap((e) => ['a0', 'a1', 'a', 'b', 'b1', 'b0'].map((l) => `bnd:g.${e}.${l}`)).concat('bnd:win.left.m', 'bnd:win.right.m', ...['a0', 'a1', 'a', 'm', 'b', 'b1', 'b0'].flatMap((l) => [`bnd:win.top.${l}`, `bnd:win.bottom.${l}`]), 'bnd:r.a.top', 'bnd:r.b.bottom') },
      { id: 'p1', type: 'port', select: ['bnd:r.a0.bottom', 'bnd:win.a0.bottom'], settings: { shift: '1 mm' } }, { id: 'p2', type: 'port', select: ['bnd:r.b0.top', 'bnd:win.b0.top'], settings: { shift: '1 mm' } }] }));
    assert.ok(c.abs(c.sub(S(s, 'S11'), r)) < tol && c.abs(c.sub(S(s, 'S21'), t)) < tol);
  }
});
