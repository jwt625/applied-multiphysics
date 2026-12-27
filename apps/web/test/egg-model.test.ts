// SPDX-License-Identifier: GPL-3.0-or-later
// Egg in water of changing temperature: the shipped model made round (yolk and white concentric spheres) against the closed
// form of two layers, with T r = sinh(s r) in the yolk and a cosh, sinh pair in the white, s = (1 + j) / thermal depth; and
// the shipped egg against its own refined mesh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { evalPoint } from '@amp/post';
import { prepareRun, runStudy } from '@amp/physics';
import { defaultLibrary } from '@amp/materials/node';

type C = [number, number]; type Mat = { k: number; rho: number; cp: number };
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], times = (a: C, c: number): C => [a[0] * c, a[1] * c];
const div = (a: C, b: C): C => times(mul(a, [b[0], -b[1]]), 1 / (b[0] ** 2 + b[1] ** 2));
const cosh = (z: C): C => [Math.cosh(z[0]) * Math.cos(z[1]), Math.sinh(z[0]) * Math.sin(z[1])], sinh = (z: C): C => [Math.sinh(z[0]) * Math.cos(z[1]), Math.cosh(z[0]) * Math.sin(z[1])];

const load = () => parseYaml(readFileSync(new URL('../../../sims/egg-in-changing-water.yaml', import.meta.url), 'utf8')).data as any;
async function solve(spec: any) {
	const ctx = await prepareRun({ spec, library: defaultLibrary() } as unknown as Parameters<typeof prepareRun>[0]) as any, sol = await runStudy(ctx);
	const read = (name: string, pts: number[][], step: number) => evalPoint(sol, `ht.${name}`, pts, { mesh: ctx.mesh, step }).values;
	return { mats: ctx.materials as Record<string, Mat>, freqs: Array.from(sol.steps!.values), at: (pts: number[][], step: number): C[] => { const re = read('T_re', pts, step), im = read('T_im', pts, step); return pts.map((_, i) => [re[i]!, im[i]!]); } };
}
const A = 20, a = 0.015, R = 0.02, worst = (u: C[], v: C[]) => Math.max(...u.map((x, i) => Math.hypot(x[0] - v[i]![0], x[1] - v[i]![1]))) / A;

/** Amplitude at radius r of a sphere (radius a) in a shell (radius R) whose surface swings by A. */
function layers(r: number, f: number, yolk: Mat, white: Mat): C {
	const s = (m: Mat): C => { const q = Math.sqrt(Math.PI * f * m.rho * m.cp / m.k); return [q, q]; }, s1 = s(yolk), s2 = s(white);
	const u = sinh(times(s1, a)), flux = times(add(mul(s1, cosh(times(s1, a))), times(u, -1 / a)), yolk.k / white.k), slope = add(flux, times(u, 1 / a));
	const outer = (x: number): C => add(mul(u, cosh(times(s2, x - a))), mul(div(slope, s2), sinh(times(s2, x - a))));
	const T = r === 0 ? s1 : times(r <= a ? sinh(times(s1, r)) : outer(r), 1 / r);
	return times(div(T, times(outer(R), 1 / R)), A);
}

test('made round, the model gives the closed form of two concentric spheres at every frequency, centre and both layers', async () => {
	const spec = load(); spec.params.a_white.value = spec.params.b_white.value;
	const s = await solve(spec), radii = Array.from({ length: 20 }, (_, i) => i * 1e-3);
	assert.notEqual(s.mats.egg_yolk!.k, s.mats.egg_white!.k);
	for (const [i, f] of s.freqs.entries()) { const e = worst(s.at(radii.map((r) => [r, 0]), i), radii.map((r) => layers(r, f, s.mats.egg_yolk!, s.mats.egg_white!))); assert.ok(e < 1.5e-4, `${f} Hz: ${e}`); }
	// the two layers matter: with white throughout the centre differs by far more than the limit
	assert.ok(worst([layers(0, 1e-3, s.mats.egg_yolk!, s.mats.egg_white!)], [layers(0, 1e-3, s.mats.egg_white!, s.mats.egg_white!)]) > 0.005);
});

test('the egg itself: the mesh resolves the highest frequency, and slow swings reach the centre', async () => {
	const model = load(), fine = load(); fine.params.h_in.value /= 2; fine.params.h_s.value /= 2;
	for (const m of [model, fine]) m.studies[0].settings.values = ['0.01 mHz', '1 mHz', '4 mHz'];
	const [s, t] = [await solve(model), await solve(fine)], pts = [...Array.from({ length: 31 }, (_, i) => [0, i * 1e-3]), ...Array.from({ length: 20 }, (_, i) => [i * 1e-3, 0])];
	for (const i of s.freqs.keys()) assert.ok(worst(s.at(pts, i), t.at(pts, i)) < 1.5e-4);
	const centre = s.freqs.map((_, i) => Math.hypot(...s.at([[0, 0]], i)[0]!));
	assert.ok(centre[0]! > 19.9 && centre.at(-1)! < 1 && centre.every((v, i) => i === 0 || v < centre[i - 1]!), `${centre}`);
});
