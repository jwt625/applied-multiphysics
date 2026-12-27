// SPDX-License-Identifier: GPL-3.0-or-later
// kittlaus2020: solves the stack with grounded and with floating fingers on one mesh, pairs the modes by shape, and applies
// the written rule: phase speed below the vertical shear speed of the wafer, at least half of the kinetic energy above the
// wafer, the N modes with the largest coupling K2 = (fo^2 - fs^2)/fo^2, sorted by frequency.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { compileFieldExpr, domainQuad } from '../../../../../packages/post/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

/** number of measured dips per pitch in nm (blind file, compute_at) */
const DIPS: Record<string, number> = { 1500: 2, 1250: 2, 1000: 3, 900: 2, 750: 3, 500: 3 };
const V_SHEAR = Math.sqrt(79.51e9 / 2329);              // C44 and density of silicon, materials/silicon.yaml

let model: Record<string, unknown> | null = null;
export const edit: Hook['edit'] = (m) => { model = structuredClone(m); };   // kept for the second solve; the model is not changed

interface Mode { k: number; f_short: number; speed: number; share_above_wafer: number; f_open: number; overlap: number; K2: number; K2_by_number: number }
let kept: { mesh: unknown; modes: Mode[]; picked: Mode[] } | null = null;

const MISSED = /some modes may be missing/, SKIPPED = /check that no mode was missed did not run/;
export const extract: Hook['extract'] = async (sol, c) => {
  const m = c.mesh, p = Number(c.params.p), n = DIPS[p]!;
  if (kept?.mesh !== m) {
    const prep = await prepareRun(model!, { physicsId: 'solid', studyId: 'open', hFactor: 1 });
    const open = await runStudy({ ...prep, mesh: m });
    for (const s of [sol, open]) for (const x of (s as { notes?: string[] }).notes ?? []) if (MISSED.test(x)) throw new Error(`the list of modes may be incomplete: ${x}`);
    const unchecked = [sol, open].some((s) => ((s as { notes?: string[] }).notes ?? []).some((x) => SKIPPED.test(x)));
    if (unchecked && m.cells.domain.length < 7000) throw new Error('the eigenvalue count was skipped on a mesh used for results');
    const q = domainQuad(m), dom = m.entities.domains.map((d) => d.id);
    const rhoOf = (id: string): number => c.materials[id === 'dom:aln' ? 'AlN' : id === 'dom:ox' || id === 'dom:box' ? 'Ox' : id === 'dom:si' || id === 'dom:sub' ? 'Si' : 'Al']!.rho!;
    const w = q.w.map((x, i) => x * rhoOf(dom[m.cells.domain[q.points.cell[i]!]!]!)), above = Uint8Array.from(q.w, (_, i) => (dom[m.cells.domain[q.points.cell[i]!]!] === 'dom:sub' ? 0 : 1));
    const shapes = (s: typeof sol): Float64Array[][] => Array.from(s.steps!.values, (_, step) => ['solid.u.x', 'solid.u.y'].map((e) => compileFieldExpr(s, e, { mesh: m, step }).evaluate(q.points)));
    const dot = (a: Float64Array[], b: Float64Array[], on?: Uint8Array): number => { let s = 0; for (let i = 0; i < w.length; i++) if (!on || on[i]) s += w[i]! * (a[0]![i]! * b[0]![i]! + a[1]![i]! * b[1]![i]!); return s; };
    const fs = Array.from(sol.steps!.values), fo = Array.from(open.steps!.values), us = shapes(sol), uo = shapes(open as typeof sol), top = V_SHEAR / (2 * p * 1e-9);
    if (fs.at(-1)! < 1.05 * top || fo.at(-1)! < 1.05 * top) throw new Error(`too few modes: highest ${(Math.min(fs.at(-1)!, fo.at(-1)!) / 1e9).toFixed(3)} GHz, the speed limit is at ${(top / 1e9).toFixed(3)} GHz`);
    const modes: Mode[] = [];
    fs.forEach((f, k) => {
      if (f > top) return;
      const all = dot(us[k]!, us[k]!);
      let best = -1, ov = 0;
      uo.forEach((u, j) => { const x = dot(us[k]!, u) ** 2 / (all * dot(u, u)); if (x > ov) { ov = x; best = j; } });
      modes.push({ k, f_short: f, speed: 2 * p * 1e-9 * f, share_above_wafer: dot(us[k]!, us[k]!, above) / all, f_open: fo[best]!, overlap: ov, K2: 1 - (f / fo[best]!) ** 2, K2_by_number: 1 - (f / fo[k]!) ** 2 });
    });
    const ok = modes.filter((x) => x.share_above_wafer >= 0.5), picked = [...ok].sort((a, b) => b.K2 - a.K2).slice(0, n).sort((a, b) => a.f_short - b.f_short);
    kept = { mesh: m, modes, picked };
    const dir = join(dirname(fileURLToPath(import.meta.url)), 'details'); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `p${p}-${(c.change ?? 'main').replace(/[^\w.=-]+/g, '_')}-${m.cells.domain.length}cells.json`), JSON.stringify({ pitch_nm: p, change: c.change, dips: n, speed_limit_m_s: V_SHEAR, computed: fs.length, eigenvalue_count: unchecked ? 'skipped by the solver, mesh too large' : 'confirmed for both solves', passed: ok.length, picked: picked.map((x) => x.k), modes }, null, 1) + '\n');
  }
  if (c.id === 'k2') return 100 * Math.max(...kept!.modes.filter((x) => x.share_above_wafer >= 0.5).map((x) => x.K2));
  const x = kept!.picked[Number(c.id.split('_')[1]) - 1];
  return x ? x.f_short / 1e9 : 0;                        // 0 = no mode left for this dip: counts as failed
};
