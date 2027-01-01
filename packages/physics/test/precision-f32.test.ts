// SPDX-License-Identifier: GPL-3.0-or-later
// 32 bit factors in whole studies: every solver kind gives the values of the 64 bit path, and the run says what was used.
// Sizes and loads are test inputs; the limit from which 32 bit is used is set to 0, so that small meshes take it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { setMinFlops32 } from '@amp/core/la/precision';
import { simd32 } from '@amp/core/la/wasm/front32';
import { parseSpecText } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '../src/index.ts';

type Spec = { provenance: unknown; mesh: { size: Record<string, unknown> }; studies: Array<{ id: string; settings?: Record<string, unknown> }> };
interface Record32 { bits: 32 | 64 | 'mixed'; rounds: number | null; correction: number | null; single: number; double: number; fallback: number }

async function solve(id: string, hmax: string, precision: 'auto' | 'double'): Promise<{ values: Record<string, number>; precision: Record32 }> {
  const spec = structuredClone(parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), physicsRegistry()).data) as unknown as Spec, study = spec.studies[0]!;
  spec.mesh = { size: { hmax } }; spec.provenance = { values: {} };
  study.settings = { ...study.settings, precision }; delete study.settings.solver;
  const sol = await runStudy(await prepareRun({ spec, studyId: study.id } as never));
  return { values: Object.fromEntries(Object.entries(sol.scalars).map(([k, v]) => [k, typeof v === 'number' ? v : (v as { value: number }).value])), precision: (sol.run as unknown as { precision: Record32 }).precision };
}

const CASES: Array<[name: string, id: string, hmax: string]> = [
  ['positive, real: box under load', 'nafems-le10', '0.5 m'],
  ['indefinite with a null space: modes of a cavity in 3D', 'cylinder-cavity', 'a/1.5'],
  ['modes of air in a box', 'box-acoustics', '0.3 m'],
];
for (const [name, id, hmax] of CASES) test(name, { skip: !simd32() }, async () => {
  const limit = setMinFlops32(0);
  try {
    const a = await solve(id, hmax, 'auto'), b = await solve(id, hmax, 'double');
    assert.ok(a.precision.single > 0 && a.precision.correction! <= 1e-7, JSON.stringify(a.precision));
    assert.deepEqual([b.precision.bits, b.precision.single, b.precision.fallback], [64, 0, 0]);
    assert.deepEqual(Object.keys(a.values), Object.keys(b.values));
    const top = Math.max(...Object.values(b.values).filter(Number.isFinite).map(Math.abs));
    for (const [k, v] of Object.entries(b.values)) if (Math.abs(v) > 1e-9 * top) assert.ok(Math.abs(a.values[k]! - v) <= 1e-6 * Math.abs(v), `${k}: ${a.values[k]} ${v}`);
  } finally { setMinFlops32(limit); }
});
