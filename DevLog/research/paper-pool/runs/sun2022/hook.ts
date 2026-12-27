// Main mode of the plate by the written rule: stretch of the nitride top under each finger (sideways displacement at the right
// edge minus that at the left edge), the six added with alternating sign, modes at equal kinetic energy (the engine scales them
// so). Among all modes from 150 to 800 MHz the largest absolute sum is the main mode; the second largest is reported.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sample } from '../../../../../packages/post/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

interface Mode { k: number; f_MHz: number; sum: number }
let kept: { mesh: unknown; ranked: Mode[] } | null = null;
export const extract: Hook['extract'] = (sol, c) => {
  if (kept?.mesh !== c.mesh) {
    const notes = (sol as { notes?: string[] }).notes ?? [];
    const bad = notes.find((x) => /may be missing|did not run/.test(x));
    if (bad && /may be missing/.test(bad)) throw new Error(`the list of modes may be incomplete: ${bad}`);
    const f = Array.from(sol.steps!.values), p = Number(c.params.p), fw = Number(c.params.fw), y = Number(c.params.t_n);
    if (f.at(-1)! < 800e6) throw new Error(`too few modes: highest ${(f.at(-1)! / 1e6).toFixed(1)} MHz, 800 MHz needed`);
    const pts = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].flatMap((i) => [[i * p - fw / 2, y], [i * p + fw / 2, y]]);
    const modes = f.map((v, k): Mode => {
      if (v < 150e6 || v > 800e6) return { k, f_MHz: v / 1e6, sum: NaN };
      const u = sample(sol, 'solid.u', pts, { mesh: c.mesh, component: 0, step: k });
      let s = 0; for (let i = 0; i < 6; i++) s += (i % 2 ? -1 : 1) * (u[2 * i + 1]! - u[2 * i]!);
      if (!Number.isFinite(s)) throw new Error('a finger edge lies outside the plate');
      return { k, f_MHz: v / 1e6, sum: Math.abs(s) };
    });
    const ranked = modes.filter((m) => Number.isFinite(m.sum)).sort((a, b) => b.sum - a.sum);
    kept = { mesh: c.mesh, ranked };
    const dir = join(dirname(fileURLToPath(import.meta.url)), 'details'); mkdirSync(dir, { recursive: true });
    const um = (n: string): string => String(+(Number(c.params[n]) * 1e6).toPrecision(6));
    writeFileSync(join(dir, `margin${um('margin')}-finger${um('fw')}-${(c.change ?? 'main').replace(/[^\w.=-]+/g, '_')}-level${c.level}.json`),
      JSON.stringify({ change: c.change, level: c.level, modes_computed: f.length, in_range: ranked.length, completeness: bad ?? 'no mode missed (eigenvalue count)', relative_sum_is: 'sum over that of the main mode', ranked: ranked.slice(0, 12).map((m) => ({ f_MHz: m.f_MHz, relative_sum: m.sum / ranked[0]!.sum })) }, null, 1) + '\n');
  }
  const r = kept!.ranked;
  if (c.id.startsWith('second_sum')) return r[1]!.sum / r[0]!.sum;
  return (c.id.startsWith('second') ? r[1]! : r[0]!).f_MHz * (c.unit === 'GHz' ? 1e-3 : 1);
};
