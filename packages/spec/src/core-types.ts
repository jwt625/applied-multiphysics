// SPDX-License-Identifier: GPL-3.0-or-later
// Core (non-provisional) registrations owned by @amp/spec: physics-agnostic study types (time, parametric). The parametric study is the
// spec side of the @amp/core sweep API (which no longer reads config, DevLog-002): axes are params, each with an
// explicit value list or a linear range; axes combine row-major (first axis slowest), as in the EO sweep.

import * as z from 'zod';
import { quantity, nodeId } from './schema.ts';
import { createRegistry, type CheckContext, type Registration, type Registry, type CheckIssue } from './registry.ts';

const axis = z.union([
  z.strictObject({ param: z.string(), values: z.array(quantity('*')).min(1) }),
  z.strictObject({ param: z.string(), range: z.strictObject({ start: quantity('*'), stop: quantity('*'), n: z.number().int().min(2) }) }),
]);

/** Time-stepping methods (names only; the physics package implements them). */
export const TIME_METHODS = ['bdf1', 'bdf2', 'crank-nicolson', 'generalized-alpha'] as const;

export const CORE: Registration[] = [
  { kind: 'study', type: 'time', owner: '@amp/spec',
    description: 'Transient from start to stop with step dt (method required, no default); a load change shorter than a step is not seen; output = times to store (default: every step); initial conditions are physics settings (e.g. heat T0), or for heat the solution of a stationary study (startFrom)',
    settings: z.strictObject({ start: quantity('s'), stop: quantity('s'), dt: quantity('s', { gt: 0 }), method: z.enum(TIME_METHODS), output: z.array(quantity('s')).min(1).optional(),
      growth: z.number().gt(1).lte(2).optional().meta({ description: 'growing steps from dt on, at most this factor each; a load that depends on time needs dtMax' }), dtMax: quantity('s', { gt: 0 }).optional().meta({ description: 'longest growing step; shorter than the shortest load change: the warning can miss very short or small ones' }),
      startFrom: nodeId.optional().meta({ 'x-amp-ref': 'study', description: 'heat: start from the solution of this stationary study instead of T0. It is solved first, on the same mesh, with loads that depend on time taken at t = 0' }) }),
    check: (n, ctx) => {
      const s = n.settings as { start: unknown; stop: unknown; dt: unknown; output?: unknown[]; growth?: number; dtMax?: unknown; startFrom?: string };
      const [a, b, d] = [ctx.resolve(s.start), ctx.resolve(s.stop), ctx.resolve(s.dt)];
      const out: CheckIssue[] = [];
      if (a && b && !(b.si > a.si)) out.push({ path: ['settings', 'stop'], message: 'stop must be after start' });
      if (a && b && d && b.si > a.si && d.si > b.si - a.si) out.push({ path: ['settings', 'dt'], message: 'dt is longer than the time range' });
      if (s.dtMax !== undefined && s.growth === undefined) out.push({ path: ['settings', 'dtMax'], message: 'dtMax belongs to growing steps: state growth as well' });
      const from = s.startFrom === undefined ? null : ctx.studies.get(s.startFrom);
      if (from === undefined) out.push({ path: ['settings', 'startFrom'], message: `no study '${s.startFrom}'` });
      else if (from && from.type !== 'stationary') out.push({ path: ['settings', 'startFrom'], message: `'${s.startFrom}' is a ${from.type} study; the start must be a stationary study` });
      const mx = s.dtMax !== undefined ? ctx.resolve(s.dtMax) : null;
      if (mx && d && mx.si < d.si) out.push({ path: ['settings', 'dtMax'], message: 'dtMax is shorter than dt' });
      s.output?.forEach((t, i) => { const v = ctx.resolve(t); if (v && a && b && (v.si < a.si || v.si > b.si)) out.push({ path: ['settings', 'output', i], message: 'output time outside [start, stop]' }); });
      return out;
    } },
  { kind: 'study', type: 'parametric', owner: '@amp/spec',
    description: 'Sweep params around another study; axes row-major (first slowest); range = n points from start to stop inclusive',
    settings: z.strictObject({ study: nodeId, sweep: z.array(axis).min(1).max(4) }),
    check: (n, ctx) => {
      const out: CheckIssue[] = [];
      const s = n.settings as { study: string; sweep: Array<{ param: string; values?: unknown[]; range?: { start: unknown; stop: unknown } }> };
      const inner = ctx.studies.get(s.study);
      if (!inner) out.push({ path: ['settings', 'study'], message: `no study '${s.study}'` });
      else if (inner.type === 'parametric') out.push({ path: ['settings', 'study'], message: 'nested parametric studies are not supported' });
      const seen = new Set<string>();
      s.sweep.forEach((ax, i) => {
        if (seen.has(ax.param)) out.push({ path: ['settings', 'sweep', i, 'param'], message: `param '${ax.param}' swept twice` });
        seen.add(ax.param);
        const p = ctx.params.get(ax.param);
        if (!p) { out.push({ path: ['settings', 'sweep', i, 'param'], message: `no param '${ax.param}'` }); return; }
        const items: Array<[unknown, Array<string | number>]> = ax.values
          ? ax.values.map((v, j) => [v, ['values', j]])
          : [[ax.range!.start, ['range', 'start']], [ax.range!.stop, ['range', 'stop']]];
        for (const [v, sub] of items) {
          const r = ctx.resolve(v);
          if (r && r.dim.some((d, k) => Math.abs(d - (p.dim[k] ?? 0)) > 1e-9)) out.push({ path: ['settings', 'sweep', i, ...sub], message: `value has another dimension than param '${ax.param}'` });
        }
      });
      return out;
    } },
];

/** Checks of the path of a stationary study: the parameter exists and every value has its dimension. */
export function pathIssues(path: { param: string; values: unknown[] } | undefined, ctx: CheckContext): CheckIssue[] {
  if (!path) return [];
  const p = ctx.params.get(path.param), at = ['settings', 'path'];
  if (!p) return [{ path: [...at, 'param'], message: `no param '${path.param}'` }];
  return path.values.flatMap((v, i) => { const r = ctx.resolve(v); return r && r.dim.some((d, k) => Math.abs(d - (p.dim[k] ?? 0)) > 1e-9) ? [{ path: [...at, 'values', i], message: `value has another dimension than param '${path.param}'` }] : []; });
}

/** A registry with the core types only. */
export const coreRegistry = (): Registry => createRegistry(CORE);
