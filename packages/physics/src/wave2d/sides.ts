// SPDX-License-Identifier: GPL-3.0-or-later
// Checks of a driven wave model on its geometry, before there is a mesh: what lies beside the absorbing and the open
// boundaries under a plane wave, and where the centre of an absorbing circle lies. The sentences are those of the run.

import { point, deriv, type GeomEdge, type Geometry2D } from '@amp/geom';
import { makeResolver, geometryFromSpec } from '@amp/geom/spec';
import type { Spec } from '@amp/spec/types';
import { bcsOf, physicsNode, q, specScope, type BcLike } from '../common/ctx.ts';
import { selectEntities } from '../common/mesh.ts';
import type { Kind } from './media.ts';

export const mixedBackground = (id: string) => `${id}: the background domains must hold one homogeneous medium`;

/** Boundary id -> ids of the domains beside it that hold a medium other than the background. */
export type Beside = Map<string, Set<string>>;
export const addBeside = (m: Beside, b: string, d: string) => { (m.get(b) ?? m.set(b, new Set()).get(b)!).add(d); };
const listBeside = (m: Beside) => [...m].map(([b, ds]) => `'${b}' (next to ${[...ds].map((d) => `'${d}'`).join(', ')})`).join('; ');

/** Plane wave: absorbing boundaries, else boundaries without a condition, that touch another medium; null = none. */
export function besideProblem(absorbing: Beside, open: Beside, kind: Kind): string | null {
  if (absorbing.size) return `plane wave: the scattering condition on ${listBeside(absorbing)} ${absorbing.size > 1 ? 'touch' : 'touches'} a medium other than the background; under a plane wave it absorbs only waves of the background medium. Move the boundary into the background, or use a PML domain`;
  if (!open.size) return null;
  const walls = kind === 'acoustics' ? 'sound-hard, pressure, impedance' : 'pec, pmc, impedance', many = open.size > 1;
  return `plane wave: ${many ? 'boundaries' : 'boundary'} ${listBeside(open)} ${many ? 'have' : 'has'} no condition and ${many ? 'touch' : 'touches'} a medium other than the background, so the plane-wave (scattered-field) formulation cannot treat ${many ? 'them' : 'it'} as open. Add a PML domain beyond ${many ? 'them' : 'it'}, a scattering condition, or a wall condition (${walls}) on ${many ? 'them' : 'it'}`;
}

/** The plane geometry of the model, kept for the next call: readiness is asked again after every edit. */
let last: { key: string; g: Geometry2D | null } | null = null;
function planar(spec: Spec): Geometry2D | null {
  const key = JSON.stringify([spec.geometry, spec.params]);
  if (last?.key !== key) {
    const G = geometryFromSpec(spec.geometry as Parameters<typeof geometryFromSpec>[0], makeResolver(specScope(spec)));
    last = { key, g: G.dim === 2 ? G.geometry : null };
  }
  return last.g;
}

/** The centre of an absorbing condition must lie inside: seen from it, the waves leave through every part of the boundary. */
function centres(spec: Spec, g: Geometry2D, bcs: readonly BcLike[], inside: ReadonlySet<number>): { reasons: string[]; notes: string[] } {
  const reasons: string[] = [], notes: string[] = [];
  for (const b of bcs) {
    const c = b.type === 'scattering' ? (b.settings as { center?: unknown[] } | undefined)?.center : undefined;
    if (!c) continue;
    const cx = q(spec, c[0], `${b.id}.center[0]`), cy = q(spec, c[1], `${b.id}.center[1]`);
    const bnd = new Set(selectEntities(g.entities, 'boundaries', b.select));
    let lo = Infinity, hi = 0, bad = false;
    for (const e of g.edges) {
      if (!bnd.has(e.boundary)) continue;
      const out = inside.has(e.left) ? 1 : -1;   // the left side of v0 -> v1 is inside: outward normal = (ty, -tx)
      for (let i = 0; i <= 32; i++) {
        const [x, y] = point(e.curve, i / 32), [tx, ty] = deriv(e.curve, i / 32), r = Math.hypot(x - cx, y - cy);
        lo = Math.min(lo, r); hi = Math.max(hi, r);
        if (!(out * ((x - cx) * ty - (y - cy) * tx) > 1e-9 * Math.hypot(tx, ty) * r)) bad = true;
      }
    }
    const at = `center (${cx.toPrecision(4)}, ${cy.toPrecision(4)}) m`;
    if (bad) reasons.push(`scattering '${b.id}': ${at} lies on or outside the absorbing boundary; it must be the point inside from which the outgoing waves spread`);
    else if (hi > lo * 1.001) notes.push(`scattering '${b.id}': the boundary is not a circle around ${at} (distance ${lo.toPrecision(3)} to ${hi.toPrecision(3)} m); the waves cross it at a slant and more of them comes back than from a circle around the centre`);
  }
  return { reasons, notes };
}

type Medium = { ref?: string; eps?: [number, number]; mu: number; c?: number; rho?: number };
/** What the model itself says about a material; no library is read here. */
function stated(spec: Spec, m: NonNullable<Spec['materials']>[number]): Medium {
  const o = ((m as { override?: Record<string, unknown> }).override ?? {}), v = (k: string) => { try { return o[k] === undefined ? undefined : q(spec, o[k], k); } catch { return undefined; } };
  const er = v('eps_r'), n = v('n'), kap = v('kappa') ?? 0, ref = (m as { ref?: string }).ref, c = v('c'), rho = v('rho');
  const eps: [number, number] | undefined = er !== undefined ? [er, -er * (v('tan_delta') ?? 0)] : n !== undefined ? [n * n - kap * kap, -2 * n * kap] : undefined;
  return { ...(ref ? { ref } : {}), ...(eps ? { eps } : {}), mu: v('mu_r') ?? 1, ...(c !== undefined ? { c } : {}), ...(rho !== undefined ? { rho } : {}) };
}
const isAir = (r: string) => /(^|\/)air$/.test(r);
/** True only when the two media certainly differ: stated values, two library materials, or vacuum beside a library solid. */
function differ(a: Medium, b: Medium, kind: Kind): boolean {
  if (kind === 'acoustics') return (a.c !== undefined && b.c !== undefined && a.c !== b.c) || (a.rho !== undefined && b.rho !== undefined && a.rho !== b.rho);
  if (a.mu !== b.mu && !a.ref && !b.ref) return true;
  if (a.eps && b.eps) return a.eps[0] !== b.eps[0] || (!a.ref && !b.ref && a.eps[1] !== b.eps[1]);
  if (!a.eps && !b.eps) return !!a.ref && !!b.ref && a.ref !== b.ref;
  const [x, y] = a.eps ? [a, b] : [b, a];
  return x.eps![0] === 1 && x.eps![1] === 0 && !!y.ref && !isAir(y.ref);
}

/**
 * Reasons why the run would refuse, and notes. A model whose geometry or values cannot be read gives none here: other
 * checks name that. Library values are not known here, so a library material beside stated values (other than vacuum) is
 * left to the run, which has the numbers and gives the same sentence.
 */
export function sideProblems(spec: Spec, physicsId: string, kind: Kind, only?: 'centres'): { reasons: string[]; notes: string[] } {
  const none = { reasons: [], notes: [] }, bcs = bcsOf(spec, physicsId), pw = only ? undefined : bcs.find((b) => b.type === 'plane-wave');
  if (!pw && !bcs.some((b) => b.type === 'scattering' && (b.settings as { center?: unknown } | undefined)?.center)) return none;
  try {
    const g = planar(spec);
    if (!g) return none;
    const doms = (sel: readonly string[]) => new Set(selectEntities(g.entities, 'domains', sel));
    const inside = doms(physicsNode(spec, physicsId).select as string[]);
    const out = centres(spec, g, bcs, inside);
    if (!pw) return out;
    const medium: Array<Medium | undefined> = [];
    for (const m of spec.materials ?? []) for (const d of doms(m.select as string[])) medium[d] = stated(spec, m);
    const bg = [...doms(pw.select)].filter((d) => inside.has(d)), first = medium[bg[0] ?? -1];
    if (!first) return out;
    const other = (d: number) => !!medium[d] && differ(first, medium[d]!, kind);
    if (bg.some(other)) { out.reasons.push(mixedBackground(pw.id)); return out; }
    const layer = new Set(bcs.filter((b) => b.type === 'pml').flatMap((b) => [...doms(b.select)]));
    const on = (l: readonly BcLike[]) => new Set(l.flatMap((b) => selectEntities(g.entities, 'boundaries', b.select)));
    const listed = on(bcs.filter((b) => b.type !== 'pml' && b.type !== 'plane-wave')), absorbing = on(bcs.filter((b) => b.type === 'scattering'));
    const absorbBad: Beside = new Map(), openBad: Beside = new Map();
    for (const e of g.edges) {
      const d = outerSide(e, inside);
      if (d < 0 || layer.has(d) || !other(d)) continue;
      const name = [g.entities.boundaries[e.boundary]!.id, g.entities.domains[d]!.id] as const;
      if (absorbing.has(e.boundary)) addBeside(absorbBad, ...name); else if (!listed.has(e.boundary)) addBeside(openBad, ...name);
    }
    const why = besideProblem(absorbBad, openBad, kind);
    if (why) out.reasons.push(why);
    return out;
  } catch { return none; }
}

/** The one domain of the physics beside an edge, or -1 for an edge inside the physics or outside it. */
const outerSide = (e: GeomEdge, inside: ReadonlySet<number>): number => (inside.has(e.left) === inside.has(e.right) ? -1 : inside.has(e.left) ? e.left : e.right);
