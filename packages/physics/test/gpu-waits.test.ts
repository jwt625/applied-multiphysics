// SPDX-License-Identifier: GPL-3.0-or-later
// A graphics processor that does not answer, a run stopped while it waits for it, and two runs in one worker.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { meshBoxes } from '@amp/mesh';
import type { Mesh, Solution } from '@amp/spec/types';
import { hexToTet10 } from '../src/elastic/hex2tet.ts';
import { solveElastic, type ElasticProblem } from '../src/elastic/index.ts';
import { setGpuSolids } from '../src/elastic/on-gpu.ts';
import { setGpuSource, type GDevice, type GpuSource } from '../src/gpu/device.ts';
import { prepareRun, runStudy } from '../src/index.ts';

const never = new Promise<never>(() => {});
type Fn = (...a: unknown[]) => unknown;
async function real(): Promise<GDevice | null> { const { nodeGpu } = await import('../../rt/src/node-gpu.ts'); return ((await nodeGpu())?.device ?? null) as unknown as GDevice | null; }
/** an object with some of its parts replaced */
const like = <T extends object>(x: T, o: Record<string, unknown>): T => new Proxy(x, { get: (d, k) => { if (k in o) return o[k as string]; const v = Reflect.get(d, k, d) as unknown; return typeof v === 'function' ? (v as Fn).bind(d) : v; } });
/** the buffer itself has to stay one of the device: only its method is replaced */
const answers = (b: object, mapAsync: Fn): void => { Object.defineProperty(b, 'mapAsync', { value: mapAsync }); };
function body(): ElasticProblem {
  const m = hexToTet10(meshBoxes([{ id: 'a', x: [0, 2], y: [0, 1], z: [0, 0.5] }], { h: 0.5 }) as unknown as Mesh), nc = m.cells.domain.length;
  return { mesh: m, model: '3d', E: new Float64Array(nc).fill(2e11), nu: new Float64Array(nc).fill(0.3), bcs: [{ type: 'fixed', select: ['bnd:a.xmin'] }, { type: 'traction', select: ['bnd:a.xmax'], t: [1e5, -2e5, 3e4] }] };
}
const said = (s: object): string => ((s as { notes?: string[] }).notes ?? []).filter((n) => /graphics processor/.test(n)).join('; ');
/** places where the device can fall silent; `reached` is called there */
const places = (d: GDevice | null, reached: () => void): Record<string, GpuSource> => {
  const quiet = (): Promise<never> => { reached(); return never; };
  return { 'adapter or device': quiet, ...(d ? {
    kernels: async () => ({ device: like(d, { createComputePipelineAsync: quiet }) }),
    'error scope': async () => ({ device: like(d, { popErrorScope: () => { void d.popErrorScope(); return quiet(); } }) }),
    buffer: async () => ({ device: like(d, { createBuffer: (o: { usage: number }) => { const b = d.createBuffer(o as never); if (o.usage & 1) answers(b, quiet); return b; } }) }),
  } : {}) };
};
const yieldOnce = (): Promise<void> => new Promise((ok) => setImmediate(ok));

test('a silent graphics processor: the processor solves, says so, and the device is not asked again', { timeout: 60_000 }, async () => {
  const d = await real(), p = body(); setGpuSolids({ off: true }); const ref = (await solveElastic(p)).u; setGpuSolids({ from: 0 });
  let asks = 0;
  for (const [name, source] of Object.entries(places(d, () => { asks++; }))) {
    setGpuSource(source); asks = 0; mock.timers.enable({ apis: ['setTimeout'] });
    try {
      let out: Awaited<ReturnType<typeof solveElastic>> | null = null; const run = solveElastic(p).then((s) => { out = s; });
      // the clock runs only once the device is silent
      const end = Date.now() + 5000; while (!out && Date.now() < end) { if (asks) mock.timers.tick(200); await yieldOnce(); }
      assert.ok(out, `${name}: still waiting`); await run;
      assert.match(said(out), /on the processor, not on the graphics processor: .*no answer for \d+ s/, name); assert.deepEqual((out as { u: Float64Array }).u, ref);
      const before = asks, again = await solveElastic(p); assert.match(said(again), /no answer|without an answer/, name); assert.equal(asks, before, `${name}: asked again`); assert.deepEqual(again.u, ref);
    } finally { mock.timers.reset(); setGpuSource(null); }
  }
  setGpuSolids({});
});

test('a stopped run does not wait for the device', { timeout: 30_000 }, async () => {
  const d = await real(), p = body(); setGpuSolids({ from: 0 });
  try {
    let stop = new AbortController();
    for (const [name, source] of Object.entries(places(d, () => { setImmediate(() => stop.abort(new Error('stopped'))); }))) {
      stop = new AbortController(); setGpuSource(source);
      const late = new Promise((ok) => { setTimeout(() => ok('waits'), 3000).unref(); });
      assert.match(String(await Promise.race([solveElastic({ ...p, signal: stop.signal }).catch((e) => e), late])), /stopped/, name);
    }
  } finally { setGpuSource(null); setGpuSolids({}); }
});

test('two runs in one worker: each keeps its solver record and its iterations', { timeout: 60_000 }, async (t) => {
  const d = await real(); if (!d) { t.skip('no graphics processor'); return; }
  const spec = parseYaml(readFileSync(new URL('../../../sims/nafems-le10.yaml', import.meta.url), 'utf8')).data as { studies: Array<{ id: string; type: string; physics: string[] }> };
  const study = spec.studies.find((x) => x.type === 'stationary')!, prep = await prepareRun({ spec, hFactor: 1, physicsId: study.physics[0], studyId: study.id } as never);
  // the first run is stopped by the second one while it is on the device, as in the page
  const stop = new AbortController(); let second: Promise<Solution> | null = null;
  const buffer = (o: { usage: number }): object => { const b = d.createBuffer(o as never); const map = b.mapAsync.bind(b); if (o.usage & 1) answers(b, (m) => { if (!second) { stop.abort(new Error('replaced')); second = runStudy({ ...prep }, { studyId: study.id }); } return map(m as number); }); return b; };
  setGpuSource(async () => ({ device: like(d, { createBuffer: buffer }) })); setGpuSolids({ from: 0 });
  try {
    await assert.rejects(runStudy({ ...prep }, { studyId: study.id, signal: stop.signal }), /replaced/);
    const s = (await second!) as Solution & { run?: { solver?: { kind: string; iterations: number | null } }; convergence?: unknown[]; notes?: string[] };
    assert.match(said(s), /solved on the graphics processor/); assert.equal(s.run?.solver?.kind, 'amg-pcg'); assert.ok(s.run!.solver!.iterations! > 0); assert.equal(s.convergence?.length, 1);
    // the bits of the solve stand in the record; a study in 64 bit only stays on the processor, and so says one the device gives up
    type Bits = Solution & { run?: { precision?: { bits: unknown; iterated?: number; rounds: number | null }; solver?: { kind: string } }; notes?: string[] };
    const bits = (s as Bits).run!.precision!; assert.equal(bits.bits, 32); assert.equal(bits.iterated, 1); assert.ok(bits.rounds! >= 1, JSON.stringify(bits));
    const wide = { ...spec, studies: spec.studies.map((x) => (x === study ? { ...x, settings: { ...(x as { settings?: object }).settings, precision: 'double' } } : x)) };
    const c = (await runStudy(await prepareRun({ spec: wide, hFactor: 1, physicsId: study.physics[0], studyId: study.id } as never), { studyId: study.id })) as Bits;
    assert.equal(said(c), ''); assert.ok([undefined, 64].includes(c.run!.precision?.bits as never), JSON.stringify(c.run!.precision));
    setGpuSource(async () => ({ why: 'test' })); const f = (await runStudy({ ...prep }, { studyId: study.id })) as Bits;
    assert.match(said(f), /on the processor, not on the graphics processor/); assert.equal(f.run!.precision?.iterated, undefined); setGpuSource(async () => ({ device: d }));
    // two at once, none stopped; the record of the one in front must not hold the solve of the other
    const two = await Promise.all([runStudy({ ...prep }, { studyId: study.id }), runStudy({ ...prep }, { studyId: study.id })]) as Array<typeof s>;
    for (const x of two) { assert.equal(x.run?.solver?.kind, 'amg-pcg'); assert.equal(x.convergence?.length, 1); assert.equal(x.run!.solver!.iterations, x.stats.iterations); assert.equal((x.convergence![0] as { x: number[] }).x.length, x.stats.iterations); }
  } finally { setGpuSource(null); setGpuSolids({}); }
});
