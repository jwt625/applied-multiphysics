// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FieldData } from '@amp/spec/types';
import { drawnAs, driven, interleave, stressWave, waveOf, wavePeak, waveValue } from '../src/lib/gfx/wave.ts';

const f = (name: string, data: number[], components = 1, o: Partial<FieldData> = {}): FieldData => ({ name, unit: '1', space: 'H1P2', components, data: Float64Array.from(data), step: 0, ...o }) as FieldData;
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} vs ${b}`);

test('a stored field is traced to its complex solution', () => {
	const re = f('Ez_re', [1, 0]), im = f('Ez_im', [0, 2]), abs = f('Ez_abs', [1, 2]), all = [re, im, abs];
	assert.deepEqual([waveOf(all, re, 0, false)!.kind, waveOf(all, im, 0, false)!.phase0, waveOf(all, abs, 0, false)!.kind], ['part', -Math.PI / 2, 'abs']);
	// Im u = Re(u e^(-j pi/2)); a quarter period later Re is minus Im
	const w = waveOf(all, im, 0, false)!, d = drawnAs(w, null);
	near(waveValue([0], [2], d.mode, d.cs), 2);
	const r = drawnAs(waveOf(all, re, 0, false)!, { phase: Math.PI / 2 });
	near(waveValue([0], [2], r.mode, r.cs), -2);
	assert.equal(waveOf([f('T', [1, 2])], f('T', [1, 2]), 0, false), null, 'a real field has no period');
	assert.equal(waveOf([], f('p', [1, -1]), 0, true)!.parts[0]!.im, null, 'a real mode shape moves as u cos(phi)');
	// another step is not the partner
	assert.equal(waveOf([re, f('Ez_im', [0, 2], 1, { step: 1 })], re, 0, false), null);
});

test('the length at an instant comes from the instantaneous vector, not from the magnitude', () => {
	const re = f('u_re', [1, 0, 3, 0], 2), im = f('u_im', [0, 1, 0, 0], 2), n = f('normU', [Math.SQRT2, 3]);
	const w = waveOf([re, im, n], n, -1, false)!;
	assert.equal(w.kind, 'norm');
	// circular motion: constant length 1, while the magnitude is sqrt(2)
	for (const phase of [0, 0.4, 1.3, 2.9]) { const d = drawnAs(w, { phase }); near(waveValue([1, 0], [0, 1], d.mode, d.cs), 1); }
	const s = drawnAs(w, null);
	near(waveValue([1, 0], [0, 1], s.mode, s.cs), Math.SQRT2);
	// a field of that name that is not the length of u is left alone
	assert.equal(waveOf([re, im, f('normU', [1, 3])], f('normU', [1, 3]), -1, false), null);
});

test('von Mises at an instant from complex stress components', () => {
	// uniaxial stress on the real part, pure shear on the imaginary part
	const mk = (n: string, a: number, b: number) => [f(`${n}_re`, [a]), f(`${n}_im`, [b])];
	const fs3 = [...mk('sxx', 10, 0), ...mk('syy', 0, 0), ...mk('szz', 0, 0), ...mk('syz', 0, 0), ...mk('sxz', 0, 0), ...mk('sxy', 0, 4)];
	const w = stressWave(fs3, 0)!;
	assert.equal(w.parts.length, 6);
	const at = (phase: number) => { const d = drawnAs(w, { phase }); return waveValue(w.parts.map((p) => p.re.data[0]!), w.parts.map((p) => p.im!.data[0]!), d.mode, d.cs); };
	near(at(0), 10); near(at(Math.PI / 2), 4 * Math.sqrt(3)); near(at(0.7), Math.hypot(10 * Math.cos(0.7), 4 * Math.sqrt(3) * Math.sin(0.7)));
	near(wavePeak(interleave(w.parts.map((p) => p.re.data))!, interleave(w.parts.map((p) => p.im!.data)), 6, 'mises'), 10);
	assert.equal(stressWave(fs3.slice(1), 0), null, 'a missing component gives no von Mises');
	// plane: xx, yy, zz, xy; axisymmetric: rr, phi, zz, rz
	assert.deepEqual(stressWave([...mk('sxx', 1, 0), ...mk('syy', 0, 0), ...mk('szz', 0, 0), ...mk('sxy', 0, 0)], 0)!.parts.map((p) => p.re.name), ['sxx_re', 'syy_re', 'szz_re', 'sxy_re']);
	assert.equal(stressWave([...mk('srr', 1, 0), ...mk('sphi', 0, 0), ...mk('szz', 0, 0), ...mk('srz', 0, 0)], 0)!.parts.length, 4);
});

test('peak over the period is reached and never passed; the factor of a copy only shifts the phase', () => {
	const re = [0.3, -1.2, 0.8, 0.1, 0.5, -0.4], im = [1.1, 0.2, -0.6, 0.9, -0.3, 0.7], fac = { re: Math.cos(1.1), im: -Math.sin(1.1) };
	for (const mode of ['norm', 'mises'] as const) {
		const peak = wavePeak(Float32Array.from(re), Float32Array.from(im), 6, mode);
		let mx = 0;
		for (let i = 0; i < 2000; i++) mx = Math.max(mx, waveValue(re, im, mode, [Math.cos((i * Math.PI) / 1000), Math.sin((i * Math.PI) / 1000)]));
		near(mx, peak, 1e-5);
		near(waveValue(re, im, mode, [Math.cos(0.9), Math.sin(0.9)], fac), waveValue(re, im, mode, [Math.cos(0.9 - 1.1), Math.sin(0.9 - 1.1)]));
	}
	// a load ramp scales the real field
	const d = drawnAs({ kind: 'part', parts: [{ re: f('p', [2]), im: null, k: 0 }], phase0: 0, base: 'p' }, { load: 0.25 });
	near(waveValue([2], null, d.mode, d.cs), 0.5);
});

test('a driven solid that stores complex stress components offers von Mises at each instant', () => {
	const names = ['sxx', 'syy', 'szz', 'syz', 'sxz', 'sxy'], re = [3, -1, 0.5, 0.2, 0.7, 1.1], im = [0.4, 2, -1, 0.9, -0.3, 0.6];
	const all = names.flatMap((n, i) => [f(`${n}_re`, [re[i]!], 1, { unit: 'Pa' }), f(`${n}_im`, [im[i]!], 1, { unit: 'Pa' })]);
	const vm = (s: number[]) => Math.sqrt(0.5 * ((s[0]! - s[1]!) ** 2 + (s[1]! - s[2]!) ** 2 + (s[2]! - s[0]!) ** 2) + 3 * (s[3]! ** 2 + s[4]! ** 2 + s[5]! ** 2));
	const [m, ...rest] = driven(all);
	assert.equal(rest.length, 0);
	assert.deepEqual([m!.name, m!.unit], ['mises', 'Pa']);
	near(m!.data[0]!, vm(re));
	const w = waveOf([...all, m!], m!, 0, false)!;
	assert.equal(w.kind, 'mises');
	for (const phase of [0, 0.7, 2.2, 5]) { const d = drawnAs(w, { phase }); near(waveValue(re, im, d.mode, d.cs), vm(re.map((x, i) => x * Math.cos(phase) - im[i]! * Math.sin(phase)))); }
	assert.equal(driven([...all, f('mises', [1])]).length, 0, 'a stored one is kept');
	assert.equal(driven(all.slice(0, 10)).length, 0, 'a missing component: nothing is offered');
	// a real mode: von Mises goes with |cos|
	near(waveValue([4], null, ...Object.values(drawnAs(waveOf([], f('mises', [4]), 0, true)!, { phase: 2 })) as ['norm', [number, number]]), 4 * Math.abs(Math.cos(2)));
});
