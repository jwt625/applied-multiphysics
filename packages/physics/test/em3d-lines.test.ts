// SPDX-License-Identifier: GPL-3.0-or-later
// Line ports of the driven 3D waves: the sign of a numeric mode, decaying modes at a port close to a step, the line
// impedance and S for a stated impedance (line theory with the propagation constant and impedance of a filled coaxial
// line and of two plates), and what a model is told before it runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C0, ETA0, S, boxed, c, circle, drive, rect, runSpec, stackSpec, type C } from './em3d-common.ts';
import type { Mesh } from '@amp/spec/types';
import { prepareRun, studyReadiness } from '../src/index.ts';
import { toReference } from '../src/em3d/ports.ts';
import { defaultLibrary } from '@amp/materials/node';

const eps = (id: string, select: string[], v: number, more: object = {}) => ({ id, select, override: { eps_r: { value: v, unit: '1' }, ...more } });
const near = (a: C, b: C, tol: number, what: string): void => { const d = c.abs(c.sub(a, b)); assert.ok(d < tol, `${what}: ${d.toExponential(2)}, allowed ${tol}`); };

test('step in a coaxial line: a numeric mode has the sign of the coaxial one on every mesh', async () => {
  for (const h of [0.35, 0.25]) {
    const run = (m1: string, m2: string) => runSpec(stackSpec({ features: [circle('o', 0.575), circle('i', 0.25), circle('j', 0.2), { id: 'ring', type: 'difference', settings: { base: 'i', tools: ['j'], keepTools: true } }, { id: 'g', type: 'difference', settings: { base: 'o', tools: ['ring', 'j'], keepTools: true } }], hmax: h, f: 20e9, layers: [['a', 0.5, ['g']], ['b', 0.5, ['g', 'ring']]],
      bcs: [{ id: 'w', type: 'pec', select: ['bnd:o.edge.a', 'bnd:o.edge.b', 'bnd:i.edge.a', 'bnd:j.edge.b', 'bnd:ring.b.bottom'] }, { id: 'p1', type: 'port', select: ['bnd:g.a.bottom'], settings: { mode: m1 } }, { id: 'p2', type: 'port', select: ['bnd:g.b.top', 'bnd:ring.b.top'], settings: { mode: m2 } }] }));
    const a = await run('coaxial', 'coaxial'), n = await run('numeric', 'numeric'), x = await run('coaxial', 'numeric');
    near(S(n, 'S21'), S(a, 'S21'), 2e-3, `S21, cells ${h} mm`); near(S(x, 'S21'), S(a, 'S21'), 2e-3, `S21 from a coaxial to a numeric port, cells ${h} mm`);
    assert.ok(Math.abs(n.v('Zline_2_0_re') / ((ETA0 / (2 * Math.PI)) * Math.log(0.575 / 0.2)) - 1) < 2e-3);
  }
});

test('numeric port close to a step: decaying modes are taken up, modes that are not listed are named', async () => {
  // filling to 0.8 mm and to 0.4 mm height in a WR-10 section; port 2 stands 1 mm and 2 mm behind the step
  const step = (L: number) => runSpec(stackSpec({ features: [rect('d', [0, 2.54], [0, 0.4]), rect('e', [0, 2.54], [0.4, 0.8]), rect('v', [0, 2.54], [0.8, 1.27])], layers: [['l', 1, ['d', 'e', 'v']], ['u', L, ['d', 'e', 'v']]], hmax: 0.4, f: 75e9, materials: [eps('di', ['dom:d', 'dom:e.l'], 6), eps('air', ['dom:v', 'dom:e.u'], 1)],
    bcs: [{ id: 'w', type: 'pec', select: ['d.left', 'd.right', 'd.bottom', 'e.left', 'e.right', 'v.left', 'v.right', 'v.top'].map((x) => `bnd:${x}`) }, { id: 'p1', type: 'port', select: ['d', 'e', 'v'].map((x) => `bnd:${x}.l.bottom`), settings: { mode: 'numeric', nModes: 6 } }, { id: 'p2', type: 'port', select: ['d', 'e', 'v'].map((x) => `bnd:${x}.u.top`), settings: { mode: 'numeric' } }] }));
  const a = await step(1), b = await step(2);
  // without the decaying modes: 2.3e-2 at 1 mm and |S11| lower by 0.012
  assert.ok(Math.abs(a.v('P_rest_2')) < 2e-4 && Math.abs(b.v('P_rest_2')) < 2e-4, `${a.v('P_rest_2')} ${b.v('P_rest_2')}`);
  assert.ok(Math.abs(a.v('S11_abs') - b.v('S11_abs')) < 2e-3 && Math.abs(a.v('S21_abs') - b.v('S21_abs')) < 1e-3);
  // WR-10 far above its band: eight modes run, one is reported
  const o = await runSpec(boxed({ f: 190e9, hmax: 0.5, port: { mode: 'numeric' } })), said = (o.notes ?? []).filter((x) => /also propagate/.test(x));
  assert.equal(said.length, 2); assert.match(said[0]!, /^port 'p1': 7 more modes also propagate/);
  // a coaxial port in the near field of a step takes up its TEM mode only and says so
  const close = await runSpec(stackSpec({ features: [circle('o', 0.575), circle('i', 0.45), circle('j', 0.1), { id: 'ring', type: 'difference', settings: { base: 'i', tools: ['j'], keepTools: true } }, { id: 'g', type: 'difference', settings: { base: 'o', tools: ['ring', 'j'], keepTools: true } }], hmax: 0.35, f: 60e9, layers: [['a', 0.5, ['g']], ['b', 0.05, ['g', 'ring']]],
    bcs: [{ id: 'w', type: 'pec', select: ['bnd:o.edge.a', 'bnd:o.edge.b', 'bnd:i.edge.a', 'bnd:j.edge.b', 'bnd:ring.b.bottom'] }, { id: 'p1', type: 'port', select: ['bnd:g.a.bottom'], settings: { mode: 'coaxial' } }, { id: 'p2', type: 'port', select: ['bnd:g.b.top', 'bnd:ring.b.top'], settings: { mode: 'coaxial' } }] }));
  assert.ok((close.notes ?? []).some((x) => /^warning: port 'p2': .* % of the input power passes its faces outside the reported modes/.test(x)), String(close.notes));
});

/** S of a line of impedance Zc and phase g = j beta L (complex) between two references Z. */
function lineS(Zc: C, g: C, Z: number): [C, C] {
  const p = c.exp(g), m = c.exp([-g[0], -g[1]]), ch: C = [(p[0] + m[0]) / 2, (p[1] + m[1]) / 2], sh: C = [(p[0] - m[0]) / 2, (p[1] - m[1]) / 2];
  const B = c.div(c.mul(Zc, sh), [Z, 0]), D = c.mul(c.div(sh, Zc), [Z, 0]), den = c.add([2 * ch[0], 2 * ch[1]], c.add(B, D));
  return [c.div(c.sub(B, D), den), c.div([2, 0], den)];
}

test('S for a stated impedance: filled coaxial line with loss, plates, and a step converted by hand', async () => {
  const ri = 0.15, ro = 0.575, L = 1e-3, f = 40e9, er = 2.2, td = 0.1, k0 = (2 * Math.PI * f) / C0;
  const coax = (p1: object, p2: object) => runSpec(stackSpec({ features: [circle('o', ro), circle('i', ri), { id: 'g', type: 'difference', settings: { base: 'o', tools: ['i'] } }], hmax: 0.25, f, layers: [['a', 0.5, ['g']], ['b', 0.5, ['g']]], materials: [eps('fill', ['dom:g'], er, { tan_delta: { value: td, unit: '1' } })],
    bcs: [{ id: 'w', type: 'pec', select: ['o.edge', 'i.edge'].flatMap((x) => ['a', 'b'].map((l) => `bnd:${x}.${l}`)) }, { id: 'p1', type: 'port', select: ['bnd:g.a.bottom'], settings: p1 }, { id: 'p2', type: 'port', select: ['bnd:g.b.top'], settings: p2 }] }));
  // sqrt(eps) = n (1 - j ...) of the lossy filling: Zc = eta ln(b/a) / (2 pi sqrt(eps)), gamma = j k0 sqrt(eps)
  const r = Math.hypot(er, er * td), sq: C = [Math.sqrt((r + er) / 2), -Math.sqrt((r - er) / 2)], Zc = c.div([(ETA0 * Math.log(ro / ri)) / (2 * Math.PI), 0], sq), g = c.mul([0, k0 * L], sq);
  const [s11, s21] = lineS(Zc, g, 50);
  for (const m of ['coaxial', 'numeric']) {
    const a = await coax({ mode: m, Z0: '50 ohm' }, { mode: m, Z0: '50 ohm' });
    near([a.v('Zline_1_0_re'), a.v('Zline_1_0_im')], Zc, 0.05, `${m}: line impedance`);
    near(S(a, 'S11'), s11, 1e-3, `${m}: S11 at 50 ohm`); near(S(a, 'S21'), s21, 1e-3, `${m}: S21 at 50 ohm`); near(S(a, 'S12'), S(a, 'S21'), 1e-10, 'reciprocity');
    assert.equal(a.v('Z0_1'), 50);
    // the same run without a stated impedance, converted here through Z = (I + S)(I - S)^-1 of the symmetric two-port
    const b = await coax({ mode: m }, { mode: m }), z = [1, -1].map((q): C => { const e: C = [b.v('S11_re') + q * b.v('S21_re'), b.v('S11_im') + q * b.v('S21_im')], Z = c.mul([b.v('Zline_1_0_re'), b.v('Zline_1_0_im')], c.div(c.add([1, 0], e), c.sub([1, 0], e))); return c.div(c.sub(Z, [50, 0]), c.add(Z, [50, 0])); });
    // S11 of the two ports differ by the mesh
    near(S(a, 'S11'), [(z[0]![0] + z[1]![0]) / 2, (z[0]![1] + z[1]![1]) / 2], 2e-4, `${m}: by hand`);
  }
  // two plates 0.5 mm apart, 1 mm wide, magnetic walls at the sides: eta H / W; the mode field points along + axis
  const plates = await runSpec(stackSpec({ features: [rect('g', [0, 1.5], [0, 1])], layers: [['l', 0.25, ['g']], ['u', 0.25, ['g']]], hmax: 0.4, f: 50e9,
    bcs: [{ id: 'w', type: 'pec', select: ['bnd:g.l.bottom', 'bnd:g.u.top'] }, ...['left', 'right'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: ['l', 'u'].map((l) => `bnd:g.${e}.${l}`), settings: { mode: 'numeric', Z0: '50 ohm', ...(i ? { voltagePath: ['1.5 mm', '0.5 mm', '0.5 mm', '1.5 mm', '0.5 mm', '0 mm'] } : {}) } }))] }));
  const [p11, p21] = lineS([ETA0 / 2, 0], [0, ((2 * Math.PI * 50e9) / C0) * 1.5e-3], 50);
  assert.ok(Math.abs(plates.v('Zline_1_0_re') - ETA0 / 2) < 1e-3 && Math.abs(plates.v('Zline_2_0_re') - ETA0 / 2) < 1e-3);
  near(S(plates, 'S11'), p11, 1e-4, 'plates S11'); near(S(plates, 'S21'), [-p21[0], -p21[1]], 1e-4, 'plates S21, the stated path of port 2 runs the other way');
  // conversion to the own impedance changes nothing; a guide keeps its own waves
  const own: C[][] = [[[0.3, 0.1], [0.2, -0.5]], [[0.2, -0.5], [-0.1, 0.4]]], same = toReference(own, [{ Zc: [70, 0], Zr: 70 }, null]);
  own.forEach((row, i) => row.forEach((v, j) => near(same[i]![j]!, v, 1e-14, 'own impedance')));
});

test('a model is told before it runs what it lacks', async () => {
  const lib = defaultLibrary(), m = (ref: string, more: object = {}) => ({ ...boxed({ f: 95e9, hmax: 0.5 }), materials: [{ id: 'm', select: ['dom:st'], ref: `materials/${ref}`, ...more }] });
  for (const [ref, why] of [['air', /no permittivity at 95 GHz: .*no permittivity source.*outside the fit range/], ['copper', /has no property 'eps_r'/], ['silicon', /state a temperature T of the material/]] as const) {
    const r = studyReadiness(m(ref) as never, undefined, { library: lib });
    assert.ok(!r.ready && why.test(r.reasons.join()), r.reasons.join()); await assert.rejects(runSpec(m(ref)), why);
  }
  assert.ok(studyReadiness(m('silicon', { T: '300 K' }) as never, undefined, { library: lib }).ready);
  // an eigen study beside the frequency study asks for mu_r, the frequency study does not
  const two = boxed({ f: 95e9, hmax: 0.5 }); two.studies.push({ id: 'e', type: 'eigen', physics: ['em'], settings: { nModes: 1 } });
  assert.deepEqual(studyReadiness(two as never, 'fd').reasons, []); assert.ok((await runSpec(two)).v('S21_abs') > 0.999);
  // a lumped port that ends in the air; cells far below the wavelength; a filling below zero
  const half = stackSpec({ features: [rect('g', [0, 1], [0, 1])], layers: [['l', 0.25, ['g']], ['u', 0.25, ['g']]], hmax: 0.5, f: 30e9, bcs: [{ id: 'w', type: 'pec', select: ['bnd:g.l.bottom', 'bnd:g.u.top'] }, { id: 'p1', type: 'port', select: ['bnd:g.left.l'], settings: { mode: 'lumped', direction: 'z', Z0: '50 ohm' } }] });
  await assert.rejects(runSpec(half), /only one end of its voltage lies on a conducting surface/);
  half.physics[0].bcs[1].select.push('bnd:g.left.u'); half.studies[0].settings.values = ['1e5 Hz'];
  await assert.rejects(runSpec(half), /far smaller than the wavelength/);
  half.studies[0].settings.values = ['1e6 Hz']; assert.ok((await runSpec(half)).notes!.some((x) => /^warning: the cells at 0\.001000 GHz are far smaller/.test(x)));
  const neg = boxed({ f: 95e9, hmax: 0.5 }); neg.materials[0].override.eps_r.value = -3; await assert.rejects(runSpec(neg), /no mode propagates through its section: the filling has a permittivity of -3\.00/);
});

const pml = (select: string[]) => ({ id: 'o', type: 'pml', select });
test('ports at a matched layer: faces in it are refused before and during a run, a line that a layer cuts off is told', async () => {
  const walls = { id: 'w', type: 'pec', select: ['bottom', 'right', 'top', 'left'].map((x) => `bnd:g.${x}`) };
  // the outer end of the layer that ends a guide
  for (const mode of ['rectangular', 'numeric']) {
    const end = (second: boolean) => stackSpec({ features: [rect('g', [0, 2.54], [0, 1.27])], layers: [['a', 2, ['g']], ['l', 1.5, ['g'], 3]], hmax: 0.6, f: 95e9,
      bcs: [walls, { id: 'p1', type: 'port', select: ['bnd:g.a.bottom'], settings: { mode } }, pml(['dom:g.l']), ...(second ? [{ id: 'p2', type: 'port', select: ['bnd:g.l.top'], settings: { mode } }] : [])] });
    const why = /port 'p2': its faces lie in the matched layer 'o'/, r = studyReadiness(end(true) as never, 'fd');
    assert.ok(!r.ready && why.test(r.reasons.join()) && !/'p1'/.test(r.reasons.join())); assert.deepEqual(studyReadiness(end(false) as never, 'fd').reasons, []);
    // the solver itself, without the check before it: a fixture mesh has no geometry to read
    const { mesh } = await prepareRun(end(true)) as unknown as { mesh: Mesh }; await assert.rejects(drive({ mesh, f: 95e9, bcs: end(true).physics[0].bcs }), why);
    const s = await runSpec(end(false)); assert.ok(s.v('S11_abs') < 0.02 && !s.notes!.some((x) => /cuts off/.test(x)));
  }
  // open microstrip, 60 GHz: strip 0.24 mm, substrate 0.1 mm; the layer at `side` from the strip, the port up to it or across it
  const line = (side: number, across: boolean) => {
    const x = 0.12 + side, all = ['s', 'l', 'r', 'pl', 'pr'], own = across ? all : ['s', 'l', 'r'], on = (l: string) => all.map((d) => `dom:${d}.${l}`), v = (value: number) => ({ eps_r: { value, unit: '1' } });
    return stackSpec({ features: [rect('s', [-0.12, 0.12], [0, 1]), rect('l', [-x, -0.12], [0, 1]), rect('r', [0.12, x], [0, 1]), rect('pl', [-x - 0.5, -x], [0, 1]), rect('pr', [x, x + 0.5], [0, 1])], layers: [['b', 0.1, all, 2], ['u', side, all], ['t', 0.5, all, 2]], hmax: 0.3, refine: [[['dom:s'], 0.1]], f: 60e9,
      materials: [{ id: 'd', select: on('b'), override: v(4.5) }, { id: 'v', select: [...on('u'), ...on('t')], override: v(1) }],
      bcs: [{ id: 'w', type: 'pec', select: [...all.map((d) => `bnd:${d}.b.bottom`), 'bnd:s.b.top'] }, pml(['pl.b', 'pl.u', 'pr.b', 'pr.u', 's.t', 'l.t', 'r.t', 'pl.t', 'pr.t'].map((d) => `dom:${d}`)),
        ...['bottom', 'top'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', settings: { mode: 'numeric' }, select: own.flatMap((d) => (across ? ['b', 'u', 't'] : ['b', 'u']).map((l) => `bnd:${d}.${e}.${l}`)) }))] });
  };
  const both = studyReadiness(line(0.15, true) as never, 'fd').reasons.join(); assert.ok(/port 'p1': its faces lie in/.test(both) && /port 'p2': its faces lie in/.test(both));
  const near = await runSpec(line(0.15, false)); assert.equal(cutOff(near).length, 2); assert.ok(cutOff(near).every((x) => /matched layer 'o'/.test(x)));
  assert.ok(near.v('S11_abs') > 0.05, 'the case told is really off');
});

const cutOff = (s: { notes?: string[] }): string[] => s.notes!.filter((x) => /^warning: port '\w+' cuts off the field of the line/.test(x));
const addsUpTo = (s: { notes?: string[] }): number => Math.max(0, ...cutOff(s).map((x) => Number(/up to about ([\d.]+)/.exec(x)![1])));

test('a port that ends in the field of its line is told, whatever lies beyond its edge; ports closed by walls and wide ones are not', async () => {
  // open microstrip as above; the port ends `gap` before the layer, the space between has no condition on the end plane
  const line = (side: number, gap: number, L: number, more: object = {}) => {
    const x = 0.12 + side, p = x - gap, all = ['s', 'l', 'r', ...(gap ? ['gl', 'gr'] : []), 'pl', 'pr'], on = (l: string) => all.map((d) => `dom:${d}.${l}`), v = (value: number) => ({ eps_r: { value, unit: '1' } });
    return stackSpec({ features: [rect('s', [-0.12, 0.12], [0, L]), rect('l', [-p, -0.12], [0, L]), rect('r', [0.12, p], [0, L]), ...(gap ? [rect('gl', [-x, -p], [0, L]), rect('gr', [p, x], [0, L])] : []), rect('pl', [-x - 0.5, -x], [0, L]), rect('pr', [x, x + 0.5], [0, L])],
      layers: [['b', 0.1, all, 2], ['u', side, all], ['t', 0.5, all, 2]], hmax: 0.3, refine: [[['dom:s'], 0.1]], f: 60e9, ...more,
      materials: [{ id: 'd', select: on('b'), override: v(4.5) }, { id: 'v', select: [...on('u'), ...on('t')], override: v(1) }],
      bcs: [{ id: 'w', type: 'pec', select: [...all.map((d) => `bnd:${d}.b.bottom`), 'bnd:s.b.top'] }, pml(['pl.b', 'pl.u', 'pr.b', 'pr.u', ...all.map((d) => `${d}.t`)].map((d) => `dom:${d}`)),
        ...['bottom', 'top'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', settings: { mode: 'numeric' }, select: ['s', 'l', 'r'].flatMap((d) => ['b', 'u'].map((l) => `bnd:${d}.${e}.${l}`)) }))] });
  };
  const S: number[] = [];
  for (const [side, gap] of [[0.15, 0.03], [0.25, 0.1], [0.35, 0.2]] as const) { const s = await runSpec(line(side, gap, 1)); S.push(s.v('S11_abs')); assert.equal(cutOff(s).length, 2, `${side} ${gap}`); assert.ok(S.at(-1)! > 0.06 && addsUpTo(s) >= 0.8 * S.at(-1)! && addsUpTo(s) < 2 * S.at(-1)!, `${side} ${gap}: ${S.at(-1)}, told ${addsUpTo(s)}`); }
  // the estimate comes from the mode: the same for a short piece, another mesh and another frequency nearby
  for (const more of [{}, { refine: [[['dom:s'], 0.07]], hmax: 0.25 }, { f: 50e9 }]) { const t = addsUpTo(await runSpec(line(0.25, 0.1, 0.2, more))); assert.ok(t >= 0.09 && t <= 0.1, String(t)); }
  const wide = await runSpec(line(0.7, 0, 1)); assert.deepEqual(cutOff(wide), []); assert.ok(wide.v('S11_abs') < 0.01);
  // guide with walls; half of it with its symmetry plane stated, and with that plane forgotten
  const half = (plane: object[]) => stackSpec({ features: [rect('g', [0, 1.27], [0, 1.27])], layers: [['a', 0.6, ['g']]], hmax: 0.6, f: 95e9, bcs: [{ id: 'w', type: 'pec', select: ['bottom', 'top', 'left'].map((x) => `bnd:g.${x}`) }, ...plane, ...['bottom', 'top'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:g.a.${e}`], settings: { mode: 'numeric' } }))] });
  assert.deepEqual(cutOff(await runSpec(boxed({ f: 95e9, hmax: 0.6, port: { mode: 'numeric' } }))), []);
  assert.deepEqual(cutOff(await runSpec(half([{ id: 'm', type: 'pmc', select: ['bnd:g.right'], settings: { symmetry: true } }]))), []);
  const open = cutOff(await runSpec(half([]))); assert.ok(open.length === 2 && /state a symmetry plane/.test(open[0]!) && !/matched layer/.test(open[0]!));
  // quarter of a rod of eps 11.9, 0.5 mm wide, whose mode has decayed at the layer
  const rod = stackSpec({ features: [rect('c', [0, 0.25], [0, 0.25]), rect('i', [0, 0.55], [0, 0.55]), { id: 'air', type: 'difference', settings: { base: 'i', tools: ['c'], keepTools: true } }, rect('z', [0, 1.05], [0, 1.05]), { id: 'p', type: 'difference', settings: { base: 'z', tools: ['i'] } }], layers: [['a', 0.4, ['c', 'air', 'p']]], hmax: 0.12, refine: [[['dom:c'], 0.08]], f: 190e9,
    materials: [{ id: 'r', select: ['dom:c'], override: { eps_r: { value: 11.9, unit: '1' } } }, { id: 'v', select: ['dom:air', 'dom:p'], override: { eps_r: { value: 1, unit: '1' } } }],
    bcs: [{ id: 'e', type: 'pec', select: ['c', 'i', 'z'].map((d) => `bnd:${d}.left`) }, { id: 'm', type: 'pmc', select: ['c', 'i', 'z'].map((d) => `bnd:${d}.bottom`) }, pml(['dom:p']), ...['bottom', 'top'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', settings: { mode: 'numeric' }, select: [`bnd:c.a.${e}`, `bnd:air.a.${e}`] }))] });
  const r = await runSpec(rod); assert.deepEqual(cutOff(r), []); assert.ok(r.v('S11_abs') < 0.002, String(r.v('S11_abs')));
});

test('a lumped port may touch a matched layer: the layer goes on as the space beside it', async () => {
  const plates = (d: number) => {
    const x = 0.5 + d, own = d ? ['p', 'l', 'r'] : ['p'], all = [...own, 'a', 'b', 'e'];
    return stackSpec({ features: [rect('p', [-0.5, 0.5], [0, 2]), ...(d ? [rect('l', [-x, -0.5], [0, 2]), rect('r', [0.5, x], [0, 2])] : []), rect('a', [-x - 1.5, -x], [0, 2]), rect('b', [x, x + 1.5], [0, 2]), rect('e', [-x - 1.5, x + 1.5], [2, 3.5])], layers: [['g', 0.4, all]], hmax: 0.6, f: 40e9,
      bcs: [{ id: 'm', type: 'pec', select: all.flatMap((n) => [`bnd:${n}.g.bottom`, `bnd:${n}.g.top`]) }, pml(['a.g', 'b.g', 'e.g'].map((n) => `dom:${n}`)), { id: 'p1', type: 'port', select: ['bnd:p.bottom.g'], settings: { mode: 'lumped', direction: 'z', Z0: '50 ohm' } },
        ...(d ? [{ id: 's', type: 'pmc', select: ['bnd:l.bottom.g', 'bnd:r.bottom.g'] }] : [])] });
  };
  const [at, away] = [await runSpec(plates(0)), await runSpec(plates(1))];
  assert.ok(Math.hypot(at.v('S11_re') - away.v('S11_re'), at.v('S11_im') - away.v('S11_im')) < 0.003);
});

test('the direct solver checks its answer with the matrix and reports the residual', async () => {
  const s = await runSpec(boxed({ f: 95e9, hmax: 0.6 })), r = s.run.solver as { kind: string; residual: number };
  assert.equal(r.kind, 'direct'); assert.ok(r.residual > 0 && r.residual < 1e-10, String(r.residual)); assert.equal(s.stats.residual, r.residual);
});
