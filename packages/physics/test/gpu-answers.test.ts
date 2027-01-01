// SPDX-License-Identifier: GPL-3.0-or-later
// A graphics processor that gives back a wrong displacement: the answer is right all the same, or comes from the processor with a note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meshBoxes } from '@amp/mesh';
import type { Mesh } from '@amp/spec/types';
import { hexToTet10 } from '../src/elastic/hex2tet.ts';
import { solveElastic, type ElasticProblem } from '../src/elastic/index.ts';
import { setGpuSolids } from '../src/elastic/on-gpu.ts';
import { setGpuSource, type GDevice } from '../src/gpu/device.ts';

const largest = (x: Float32Array): number => { let k = 0; for (let i = 1; i < x.length; i++) if (Math.abs(x[i]!) > Math.abs(x[k]!)) k = i; return k; };
type Case = { wrong: (x: Float32Array, round: number) => void; /** the processor has to solve, for this reason */ why?: RegExp };
const equations = /on the processor, not on the graphics processor: .*does not satisfy the equations/, cases: Record<string, Case> = {
  'all zeros': { wrong: (x) => { x.fill(0); }, why: equations },
  'zeros once': { wrong: (x, k) => { if (k === 0) x.fill(0); } },
  'zeros from the first correction on': { wrong: (x, k) => { if (k > 0) x.fill(0); } },
  'largest entry missing': { wrong: (x) => { x[largest(x)] = 0; } },
  'largest entry missing once': { wrong: (x, k) => { if (k === 0) x[largest(x)] = 0; } },
  'corrections with the wrong sign': { wrong: (x, k) => { if (k > 0) for (let i = 0; i < x.length; i++) x[i] = -x[i]!; } },
  'corrections 20 times too large': { wrong: (x, k) => { if (k > 0) for (let i = 0; i < x.length; i++) x[i]! *= 20; } },
  'first correction 20 times too large': { wrong: (x, k) => { if (k === 1) for (let i = 0; i < x.length; i++) x[i]! *= 20; } },
  'first correction with the wrong sign': { wrong: (x, k) => { if (k === 1) for (let i = 0; i < x.length; i++) x[i] = -x[i]!; } },
  'second half of a correction missing': { wrong: (x, k) => { if (k === 1) x.fill(0, x.length >> 1); } },
  'one NaN': { wrong: (x) => { x[7] = NaN; }, why: /on the processor, not on the graphics processor: .*not finite/ },
  'one NaN in the correction': { wrong: (x, k) => { if (k === 1) x[x.length - 1] = NaN; }, why: /not finite/ },
};

test('a wrong displacement from the graphics processor is never accepted', { timeout: 60_000 }, async (t) => {
  const { nodeGpu } = await import('../../rt/src/node-gpu.ts'), d = (await nodeGpu())?.device as unknown as GDevice | undefined; if (!d) { t.skip('no graphics processor'); return; }
  const m = hexToTet10(meshBoxes([{ id: 'a', x: [0, 2], y: [0, 1], z: [0, 0.5] }, { id: 'b', x: [0, 1], y: [0, 1], z: [0.5, 1] }], { h: 0.25 }) as unknown as Mesh), nc = m.cells.domain.length, bytes = 4 * m.nodes.length;
  const p: ElasticProblem = { mesh: m, model: '3d', E: new Float64Array(nc).fill(2e11), nu: new Float64Array(nc).fill(0.3), bcs: [{ type: 'fixed', select: ['bnd:a.xmin'] }, { type: 'traction', select: ['bnd:a.xmax'], t: [1e5, -2e5, 3e4] }] };
  const note = (s: object): string => ((s as { notes?: string[] }).notes ?? []).filter((n) => /graphics processor/.test(n)).join('; ');
  try {
    setGpuSolids({ off: true }); const ref = await solveElastic(p); setGpuSolids({ from: 0 });
    for (const [name, c] of Object.entries({ 'nothing wrong': { wrong: () => {} }, ...cases } as Record<string, Case>)) {
      let round = 0;
      // the displacement is the only thing read back in this size
      const device = new Proxy(d, { get: (o, k) => { if (k === 'createBuffer') return (q: { size: number; usage: number }) => { const b = o.createBuffer(q); if (q.usage & 1 && q.size === bytes) { const range = b.getMappedRange.bind(b); Object.defineProperty(b, 'getMappedRange', { value: () => { const x = new Float32Array(range().slice(0)); c.wrong(x, round++); return x.buffer; } }); } return b; }; const v = Reflect.get(o, k, o) as unknown; return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(o) : v; } });
      setGpuSource(async () => ({ device })); const s = await solveElastic(p), said = note(s); assert.ok(round > 0, name);
      let e = 0, big = 0; for (let i = 0; i < ref.u.length; i++) { e = Math.max(e, Math.abs(s.u[i]! - ref.u[i]!)); big = Math.max(big, Math.abs(ref.u[i]!)); }
      assert.ok(e <= 1e-6 * big, `${name}: error ${e / big}, ${said}`);
      if (c.why) assert.match(said, c.why, name);
      if (/: solved on the graphics processor/.test(said)) { const r = /residual ([\d.e+-]+)/.exec(said); assert.ok(!r || Number(r[1]) <= 1e-5, `${name}: ${said}`); if (r) assert.ok([...said.matchAll(/([\d.]+e[+-]\d+) of the/g)].every((x) => Number(x[1]) >= Number(r[1])), `${name}: ${said}`); } else assert.deepEqual(s.u, ref.u, name);
      console.log(`${name}: ${round} rounds, ${/: solved on the graphics/.test(said) ? 'graphics processor' : 'processor'}`);
      if (name === 'nothing wrong') assert.match(said, /: solved on the graphics processor/);
    }
  } finally { setGpuSource(null); setGpuSolids({}); }
});
