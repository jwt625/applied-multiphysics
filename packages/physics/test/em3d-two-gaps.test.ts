// SPDX-License-Identifier: GPL-3.0-or-later
// Lumped port made of the two gaps beside one strip. References: the half model with a magnetic wall in the middle of the
// strip and one gap per port at twice the impedance (another model of the same thing), the limit of a line much shorter
// than the wavelength (S11 = (Z2 - Z1) / (Z2 + Z1), whatever the widths of the gaps), reciprocity and power.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { S, c, rect, runSpec, stackSpec } from './em3d-common.ts';

type Any = any;
/** Coplanar strip, 0.3 mm wide, on a board of eps 4 over a metal floor; the gaps beside it are g1 (above) and g2 (below) wide. The ports are pieces of the gaps at both ends. */
const line = (o: { half?: boolean; Z?: [number, number]; g?: [number, number]; f?: number | number[]; settings?: object; port?: object; h?: number; open?: boolean; strip?: 'cut' | 'none' } = {}): Any => {
  const [g1, g2] = o.g ?? [0.2, 0.2], x = [-1.5, -1.2, 1.2, 1.5], half = o.half === true, w = 0.15, Y = 1.2, h = o.h ?? 0.2, port = o.port ?? (half ? {} : { gaps: 2 }), [Z1, Z2] = o.Z ?? [70, 70];
  const cut = o.strip === 'cut', rows: Array<[string, number, number]> = [...(half ? [] : [['gl', -Y, -w - g2], ['l', -w - g2, -w], ...(cut ? [['sl', -w, -0.05], ['sm', -0.05, 0.05], ['s', 0.05, w]] : [['s', -w, w]])] as Array<[string, number, number]>), ...(half ? [['s', 0, w] as [string, number, number]] : []), ['u', w, w + g1], ['gu', w + g1, Y]];
  const parts = rows.flatMap(([n, a, b]) => x.slice(1).map((e, i) => rect(`${n}${i}`, [x[i]!, e], [a, b]))), names = parts.map((p) => p.id), at = (re: RegExp, s: string): string[] => names.filter((n) => re.test(n)).map((n) => `bnd:${n}.${s}`);
  const metal = o.strip === 'none' ? /^g[lu]/ : cut ? /^(g[lu]|s\d|sl)/ : /^(g[lu]|s)/, ends = names.filter((n) => /[02]$/.test(n)).flatMap((n) => ['board', 'air'].map((l) => `bnd:${n}.${/0$/.test(n) ? 'left' : 'right'}.${l}`));
  return stackSpec({ features: parts, layers: [['board', 0.3, names], ['air', 0.5, names, 2]], hmax: 0.4, refine: [[names.filter((n) => /^[lu]\d/.test(n)).map((n) => `dom:${n}`), h]], f: o.f ?? 20e9, settings: o.settings,
    materials: [{ id: 'board', select: names.map((n) => `dom:${n}.board`), override: { eps_r: { value: 4, unit: '1' } } }, { id: 'air', select: names.map((n) => `dom:${n}.air`), override: { eps_r: { value: 1, unit: '1' } } }],
    bcs: [{ id: 'floor', type: 'pec', select: names.map((n) => `bnd:${n}.board.bottom`) }, { id: 'metal', type: 'pec', select: at(metal, 'board.top') }, ...(half ? [{ id: 'mid', type: 'pmc', select: at(/^s/, 'bottom') }] : []),
      ...(o.open ? [{ id: 'out', type: 'scattering', select: [...ends, ...names.map((n) => `bnd:${n}.air.top`)] }] : []),
      ...['0', '2'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: at(new RegExp(`^[lu]${e}`), 'board.top'), settings: { mode: 'lumped', direction: 'y', Z0: `${[Z1, Z2][i]! * (half ? 2 : 1)} ohm`, ...port } }))] });
};

test('two gaps, one voltage: S of the half model with a magnetic wall and twice the impedance; reciprocity and power', async () => {
  const two = await runSpec(line({ open: true, Z: [70, 40] })), one = await runSpec(line({ open: true, half: true, Z: [70, 40] }));
  const d = ['S11', 'S21', 'S12', 'S22'].map((n) => c.abs(c.sub(S(two, n), S(one, n))));
  assert.ok(Math.max(...d) < 1e-3, d.join(' '));
  assert.ok(two.v('S11_abs') > 0.1 && two.v('S21_abs') > 0.3);
  assert.ok(c.abs(c.sub(S(two, 'S21'), S(two, 'S12'))) < 1e-9);
  assert.ok(Math.abs(two.v('P_balance')) < 1e-9 && two.v('P_open') > 1e-3, `${two.v('P_balance')} ${two.v('P_open')}`);
});

test('unequal gaps: a line much shorter than the wavelength joins the two impedances', async () => {
  const s = await runSpec(line({ g: [0.1, 0.3], Z: [50, 100], f: 1e8 }));
  assert.ok(c.abs(c.sub(S(s, 'S11'), [1 / 3, 0])) < 5e-3 && Math.abs(s.v('S21_abs') - Math.sqrt(8) / 3) < 2e-3, `${S(s, 'S11')} ${s.v('S21_abs')}`);
});

test('two gaps in a sweep from a few full solutions', async () => {
  const f = Array.from({ length: 13 }, (_, i) => (4 + 2 * i) * 1e9), all = await runSpec(line({ f, h: 0.4 })), few = await runSpec(line({ f, h: 0.4, settings: { sweep: 'reduced' } }));
  assert.ok(few.stats.solvedFrequencies! < f.length, `${few.stats.solvedFrequencies} full solutions`);
  for (let i = 0; i < f.length; i++) for (const n of ['S11', 'S21']) assert.ok(c.abs(c.sub([all.v(`${n}_re_${i}`), all.v(`${n}_im_${i}`)], [few.v(`${n}_re_${i}`), few.v(`${n}_im_${i}`)])) < 1e-5);
});

test('wrong settings of a port with two gaps are refused', async () => {
  await assert.rejects(runSpec(line({ port: {} })), /port 'p1': its faces lie apart along y.*state gaps: 2/);
  await assert.rejects(runSpec(line({ half: true, port: { gaps: 2 } })), /port 'p1': gaps: 2 needs two gaps that lie apart along y.*form one piece along y/);
  await assert.rejects(runSpec(line({ port: { gaps: 2, direction: 'x' } })), /port 'p1': gaps: 2 needs two gaps that lie apart along x/);
  await assert.rejects(runSpec(line({ port: { gaps: 2, direction: 'radial' } })), /port 'p1': gaps: 2 needs a voltage along x, y or z/);
  await assert.rejects(runSpec(line({ strip: 'none' })), /port 'p1': a lumped port joins two metals, but only one end of its voltage in the gap below the conductor \(along y\)/);
  await assert.rejects(runSpec(line({ strip: 'cut' })), /port 'p1': gaps: 2 stands for one conductor between two gaps, but the metals at the inner sides of its gaps are not joined/);
  await assert.rejects(runSpec(line({ port: { mode: 'numeric', direction: undefined, Z0: undefined, gaps: 2 } })), /port 'p1': gaps belongs to a lumped port/);
});
