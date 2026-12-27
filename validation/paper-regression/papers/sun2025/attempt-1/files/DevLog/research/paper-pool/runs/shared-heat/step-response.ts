// SPDX-License-Identifier: GPL-3.0-or-later
// Step response of the mean temperature of one domain, with time steps that grow, and what follows from it: rise time,
// time constant, sinusoidal response. The engine steps with one fixed size and stores fields only. Here its heat solver
// is called in stretches of STEPS steps; each stretch starts from the last field and doubles the step.
import { callPrepare } from '../../../../../packages/eval/src/registry.ts';
import { loadEngine, type HookContext } from '../../../../../packages/eval/src/repro/model.ts';
import { heatProblemFromContext, solveHeat } from '../../../../../packages/physics/src/heat/index.ts';
import { assembleCells } from '../../../../../packages/physics/src/common/scalar.ts';
import { cellMask } from '../../../../../packages/physics/src/common/mesh.ts';

export const STEPS = 100;
type Json = Record<string, unknown>;
export interface Curve { t: number[]; y: number[]; final: number }   // y: share of the final rise
let model: Json | null = null;
/** Keep the model of this solve (called from the hook's `edit`), so that the same model is stepped in time. */
export const keep = (m: Json): void => { model = structuredClone(m); };

let engine: Awaited<ReturnType<typeof loadEngine>> | null = null;
export async function prepared(m: Json, study: string, physicsId: string, level: number) {
  engine ??= await loadEngine();
  const spec = engine.validate(structuredClone(m));
  const ctx = await callPrepare(engine.registry.prepare!, { case: undefined as never, spec, physicsId, studyId: study, level: 0, hFactor: level, dtFactor: 1, signal: new AbortController().signal });
  return { ctx, run: () => engine!.registry.runStudy!(ctx) };
}

/** Mean rise of `domain` above T0 after switching on, until it reaches `until` of the steady rise. */
export async function stepCurve(c: HookContext, o: { dt: number; until: number; domain?: string; study?: string; steps?: number }): Promise<Curve> {
  const { ctx } = await prepared(model!, o.study ?? 'step', 'ht', c.level!), p = heatProblemFromContext(ctx), m = ctx.mesh, N = o.steps ?? STEPS;
  const T0 = p.transient!.T0 as number;
  if (typeof T0 !== 'number') throw new Error('the initial temperature must be one number');
  const mask = cellMask(m, [o.domain ?? 'dom:core']);
  const w = assembleCells(m, { mask, weight: m.axisym ? 'r' : 'none', f: Float64Array.from(mask) }).F!, W = w.reduce((a, b) => a + b, 0);
  const mean = (T: Float64Array): number => { let s = 0; for (let i = 0; i < w.length; i++) if (w[i]) s += w[i]! * (T[i]! - T0); return s / W; };
  const { transient: _, ...still } = p, final = mean((await solveHeat(still)).T);
  const t = [0], y = [0];
  let T: Float64Array | number = T0, dt = o.dt;
  for (let k = 0; k < 40 && y.at(-1)! < o.until; k++) {
    // first stretch: BDF2 damps the jump of the heat flow; then Crank-Nicolson, which restarts without loss of order
    const s = await solveHeat({ ...p, transient: { t0: 0, t1: N * dt, dt, T0: T, method: k ? 'crank-nicolson' : 'bdf2' } });
    const t0 = t.at(-1)!;
    s.fields.slice(1).forEach((f, i) => { t.push(t0 + (i + 1) * dt); y.push(mean(f.data as Float64Array) / final); });
    T = s.T; dt *= 2;
  }
  return { t, y, final };
}
/** Time at which the curve first reaches `level`, straight line between steps. */
export function crossing(c: Curve, level: number): number {
  const i = c.y.findIndex((v) => v >= level);
  if (i < 1) throw new Error(`the curve does not reach ${level}`);
  return c.t[i - 1]! + ((level - c.y[i - 1]!) / (c.y[i]! - c.y[i - 1]!)) * (c.t[i]! - c.t[i - 1]!);
}
/** Least-squares fit of 1 - exp(-t/tau), every moment from 0 until the curve reaches `until` counted the same. */
export function timeConstant(c: Curve, until: number): number {
  const end = crossing(c, until), n = 20000, h = end / n, ys = new Float64Array(n + 1);
  for (let i = 0, k = 1; i <= n; i++) { const t = Math.min(i * h, end); while (c.t[k]! < t) k++; ys[i] = c.y[k - 1]! + ((c.y[k]! - c.y[k - 1]!) * (t - c.t[k - 1]!)) / (c.t[k]! - c.t[k - 1]!); }
  const cost = (tau: number): number => { let s = 0; for (let i = 0; i <= n; i++) s += (i && i < n ? 1 : 0.5) * (ys[i]! - 1 + Math.exp((-i * h) / tau)) ** 2; return s; };
  let a = end / 200, b = end;
  for (let i = 0; i < 100; i++) { const p = a * (b / a) ** 0.4, q = a * (b / a) ** 0.6; if (cost(p) < cost(q)) b = q; else a = p; }
  return Math.sqrt(a * b);
}
/** Answer to exp(i w t) relative to a slow drive, [real, imaginary]: Fourier transform of dy/dt, exact for straight pieces. */
export function transfer(c: Curve, w: number): [number, number] {
  let re = 0, im = 0;
  for (let i = 1; i < c.t.length; i++) {
    const a = c.t[i - 1]!, b = c.t[i]!, s = (c.y[i]! - c.y[i - 1]!) / (b - a);
    re += (s * (Math.sin(w * b) - Math.sin(w * a))) / w; im += (s * (Math.cos(w * b) - Math.cos(w * a))) / w;
  }
  return [re, im];
}
/** Index change per kelvin and group index of mode 0 of a mode model whose whole section is 1 K warmer. */
export async function modeOf(text: Json, params: Record<string, unknown>, level: number): Promise<{ slope: number; ng: number; te: number }> {
  const m = structuredClone(text) as { params: Record<string, Json> };
  for (const [k, v] of Object.entries(params)) if (m.params[k]) m.params[k] = { ...m.params[k], value: v };
  const { run } = await prepared(m, 'mode', 'ewg', level), s = (await run()).scalars as Record<string, { value: number }>;
  const g = (n: string): number => { const v = s[`${n}_0`] ?? s[`ewg.${n}_0`]; if (!v) throw new Error(`no ${n}_0 in ${Object.keys(s).join(', ')}`); return v.value; };
  return { slope: g('dneff'), ng: g('ng'), te: g('teFraction') };
}
