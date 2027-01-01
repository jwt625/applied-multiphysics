// Arrays of shapes up to the solved fields: every way a 3D mesh is made, and the grating coupler of the library with its
// teeth as an array against its typed outline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpecText, parseYaml } from '@amp/spec';
import { registerGeomFeatures } from '@amp/geom/spec';
import { physicsRegistry, prepareRun, runStudy } from '../src/index.ts';

const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);
const box = '{id: b, type: box, settings: {size: [1 um, 1 um, 1 um], center: [0 um, 0 um, 0 um]}}';
const post = '{id: b, type: cylinder, settings: {radius: 1 um, height: 1 um, base: [0 um, 0 um, 0 um], axis: z}}';
const rect = '{id: b, type: rect, settings: {size: [1 um, 1 um], center: [1 um, 0 um]}}';
const arr = (n: number, step: string) => `{id: a, type: array, settings: {input: b, count: ${n}, step: [${step}]}}`;

/** Heat of 1e6 W/m^2 into `hot`, 300 K at `cold`, k = 10 W/(m K): the hot face of a straight body of height h is q h / k warmer. */
async function heat(feats: string[], cold: string, hot: string, mesh = '{size: {hmax: 0.5 um}}') {
  const text = `schema: amp-spec/0\nid: a\ntitle: a\ngeometry:\n  dim: 3\n  features:\n${feats.map((f) => `    - ${f}`).join('\n')}
materials:\n  - {id: m, select: ["dom:a"], override: {k: 10 W/(m*K)}}
physics:\n  - {id: h, type: heat, select: ["dom:a"], bcs: [{id: cold, type: temperature, select: ["${cold}"], settings: {T: 300 K}}, {id: q, type: heat-flux, select: ["${hot}"], settings: {q: 1e6 W/m^2}}]}
mesh: ${mesh}\nstudies: [{id: s, type: stationary, physics: [h]}]\n`;
  assert.deepEqual(parseSpecText(text, registerGeomFeatures(physicsRegistry())).issues.filter((i) => i.severity !== 'notice').map((i) => i.message), []);
  const s = await runStudy(await prepareRun({ spec: parseYaml(text).data, physicsId: 'h', studyId: 's' }));
  return s.scalars.T_max!.value;
}

test('3D arrays: boxes, cylinders, extrusions and revolutions are solved, all copies and one copy selected', async () => {
  const cases: Array<[string, string[], string, string, string?]> = [
    ['3 boxes', [box, arr(3, '2 um, 0 um, 0 um')], 'bnd:a.zmin', 'bnd:a.zmax'],
    ['1 box', [box, arr(1, '2 um, 0 um, 0 um')], 'bnd:a.zmin', 'bnd:a.1.zmax'],
    ['3 boxes, finer at the top of all and in one', [box, arr(3, '2 um, 0 um, 0 um')], 'bnd:a.zmin', 'bnd:a.zmax', '{size: {hmax: 0.5 um}, refine: [{select: ["bnd:a.zmax", "dom:a.2"], h: 0.2 um}]}'],
    ['3 cylinders', [post, arr(3, '3 um, 0 um, 0 um')], 'bnd:a.bottom', 'bnd:a.top'],
    ['1 cylinder', [post, arr(1, '3 um, 0 um, 0 um')], 'bnd:a.bottom', 'bnd:a.1.top'],
    ['3 extruded', [rect, arr(3, '2 um, 0 um'), '{id: t, type: extrude, settings: {layers: [{id: L, thickness: 1 um, sketch: [a]}]}}'], 'bnd:a.L.bottom', 'bnd:a.L.top'],
    ['3 revolved', [rect, arr(3, '2 um, 0 um'), '{id: t, type: revolve, settings: {sketch: [a]}}'], 'bnd:a.bottom', 'bnd:a.top'],
  ];
  for (const [name, feats, cold, hot, mesh] of cases) near(await heat(feats, cold, hot, mesh), 300.1, 1e-6, name);
  near(await heat([box, arr(3, '0 um, 0 um, 1 um')], 'bnd:a.1.zmin', 'bnd:a.3.zmax'), 300.3, 1e-6, '3 boxes on top of each other');
});

test('grating coupler: slab, groove and 30 repeats give the values of the 124 typed points', { timeout: 120_000 }, async () => {
  const run = async (file: string) => {
    const spec = parseYaml(readFileSync(new URL(file, import.meta.url), 'utf8')).data as { physics: Array<{ id: string }>; studies: Array<{ id: string }> };
    return (await runStudy(await prepareRun({ spec: spec as never, physicsId: spec.physics[0]!.id, studyId: spec.studies[0]!.id }))).scalars;
  };
  const typed = await run('../../../sims/si-grating-coupler-2d.yaml'), array = await run('../../geom/test/fixtures/grating-array.yaml');
  // The shapes are equal to rounding; the triangles differ, because the parts are inserted in another order. The typed
  // outline begun at another point moves |S11| by 1.6e-4 (DevLog-097), so the limit is that scatter with some room.
  for (const k of ['S11_abs', 'S21_abs']) near(array[k]!.value, typed[k]!.value, 3e-4, k);
});
