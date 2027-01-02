// SPDX-License-Identifier: GPL-3.0-or-later
// Complex results (DevLog-102). The solvers store the field f of a wave as two real fields, `f_re` and `f_im` (and often its
// size `f_abs`), a single value likewise. In a formula and in the lists there is one name, f, with a complex value. This file
// says what is stored behind a name. A stored plain field of the same name wins: the current density at 0 Hz; only values on
// the edges of the mesh, which no point has, give way. Some results keep their real part under the plain name and the imaginary
// one under a partner name (`eps_r`, `eps_r_im`; `Ex`, `ExIm`; `f_0`, `fIm_0`): there the plain name is the real part, and
// the functions real(), imag(), abs(), arg() and conj() work on the complex quantity.

import type { FieldData, Solution } from '@amp/spec/types';

type Fields = readonly FieldData[];
type Where = { step?: number | undefined; physics?: string | undefined };
const ofPhysics = (f: Pick<FieldData, 'physics'>, physics: string | undefined): boolean => physics === undefined || f.physics === undefined || f.physics === physics;

/** Both parts of the field `name` at a step (default: the last one with it). `re` is null where the solver stored no real part, because it is zero. */
export interface Pair { re: FieldData | null; im: FieldData }
export function pairOf(fields: Fields, name: string, at: Where = {}): Pair | null {
  let im: FieldData | null = null;
  for (const f of fields) {
    if (f.name !== `${name}_im` || !ofPhysics(f, at.physics)) continue;
    if (at.step !== undefined ? (f.step ?? 0) === at.step : !im || (f.step ?? -1) > (im.step ?? -1)) im = f;
  }
  if (!im) return null;
  const re = fields.find((f) => f.name === `${name}_re` && f.step === im.step && f.physics === im.physics && f.components === im.components) ?? null;
  // an imaginary part beside a plain field of several steps belongs to that field (eps_r, eps_r_im)
  if (!re && fields.some((f) => f.name === name && f.physics === im.physics && f.step === im.step && !f.space.startsWith('NED'))) return null;
  return { re, im };
}

/** The stored imaginary part of a field whose plain name holds the real one: `eps_r_im` of `eps_r`, `ExIm` of `Ex`. */
export function partnerOf(fields: Fields, f: FieldData): FieldData | null {
  return f.space.startsWith('NED') ? null : (fields.find((x) => (x.name === `${f.name}Im` || x.name === `${f.name}_im`) && x.step === f.step && x.physics === f.physics && x.space === f.space && x.components === f.components) ?? null);
}
/** The six components that the mode solver of a waveguide stores, each one number per cell. */
const SIX = ['Ex', 'Ey', 'Ez', 'Hx', 'Hy', 'Hz'];
/**
 * The field along the guide of a waveguide mode: E_z = j (Ez + j EzIm), H_z = j (Hz + j HzIm), a quarter period ahead of the
 * other four, which are stored without a factor (physics/modes/index.ts). Known by its company: all six components are there at
 * the same step of the same physics, single numbers per cell under plain names. No other solver stores them so: the 2D wave has
 * one of them, at the nodes; waves in 3D and in bodies of revolution store vectors.
 */
export function aheadOf(fields: Fields, f: FieldData): boolean {
  if (!/^[EH]z(Im)?$/.test(f.name) || f.space !== 'DG0' || f.components !== 1) return false;
  return SIX.every((n) => fields.some((x) => x.name === n && x.space === 'DG0' && x.components === 1 && x.step === f.step && x.physics === f.physics));
}
const IM = /^(.+?)(?:_im|Im)$/;
/** The same seen from the imaginary part: the field that it belongs to. */
export function ownerOf(fields: Fields, f: FieldData): FieldData | null {
  const m = IM.exec(f.name), re = m && fields.find((x) => x.name === m[1] && x.step === f.step && x.physics === f.physics);
  return re && partnerOf(fields, re) === f ? re : null;
}

const PART = /^(.+)_(re|im|abs)$/;
/** What an old name says: the field and which part of it; null when there is no such pair (`sigma_abs`). */
export function partOf(fields: Fields, f: FieldData): { base: string; part: 're' | 'im' | 'abs'; pair: Pair } | null {
  const re = ownerOf(fields, f);
  if (re) return { base: re.name, part: 'im', pair: { re, im: f } };
  const m = PART.exec(f.name);
  const pair = m ? pairOf(fields.filter((x) => x.physics === f.physics), m[1]!, { step: f.step ?? 0 }) : null;
  return pair ? { base: m![1]!, part: m![2] as 're' | 'im' | 'abs', pair } : null;
}

/** The one name of each pair of these names (fields or single values); a part without its partner, and a name whose plain form is taken, is not in the map. */
export function oneName(names: Iterable<string>): Map<string, string> {
  const all = new Set(names), out = new Map<string, string>();
  for (const n of all) {
    const m = /^(.+)_im((?:_\d+)*)$/.exec(n);
    if (!m) continue;
    const [, b, tail] = m as unknown as [string, string, string], one = b + tail;
    if (all.has(one)) continue;
    for (const p of ['re', 'im', 'abs', 'phase']) if (all.has(`${b}_${p}${tail}`)) out.set(`${b}_${p}${tail}`, one);
  }
  return out;
}

type Scalars = Solution['scalars'];
/** Imaginary part of a single value whose plain name holds the real one: `fIm_0` of the frequency `f_0`, -`kappaEff_0` of the
 *  index `neff_0` (n = neff - j kappaEff), -`alpha_1_0` of the propagation constant `beta_1_0` at a port, and of the index there. */
export function scalarPartner(scalars: Scalars, name: string): number | null {
  const m = /^(.*\.)?(f|neff|beta)((?:_\w+)?)$/.exec(name);
  if (!m) return null;
  const get = (k: string): number | null => { const n = `${m[1] ?? ''}${k}${m[3]}`; return Object.hasOwn(scalars, n) ? scalars[n]!.value : null; };
  const neg = (x: number | null) => (x === null ? null : -x);
  if (m[2] === 'f') return get('fIm');
  // the plain `neff` of the mode solver is that of its first mode
  if (m[2] === 'neff' && !m[3] && Object.hasOwn(scalars, `${m[1] ?? ''}neff_0`) && scalars[`${m[1] ?? ''}neff_0`]!.value === scalars[name]?.value) return scalarPartner(scalars, `${name}_0`);
  const a = get('alpha'), b = get('beta'), n = get('neff');
  return m[2] === 'beta' ? neg(a) : (neg(get('kappaEff')) ?? (a !== null && b && n !== null ? (-a * n) / b : null));
}
/** One of the functions that need the complex value of such a name in the whole formula, not only inside: a product with a conjugate. */
export const wantsBoth = (expr: string): boolean => /(?<![\w.])conj\s*\(/.test(expr);

/** Both parts of a single value: `S11`, at a step `S11_re_3`; the number of a mode stands behind the part too (`E_0` is `E_re_0`, `E_im_0`). */
export function scalarPair(scalars: Scalars, name: string, step?: number): { re: { value: number; unit: string }; im: { value: number; unit: string } } | null {
  const m = /^(.+)_(\d+)$/.exec(name), get = (k: string) => (Object.hasOwn(scalars, k) ? scalars[k]! : null);
  const forms = [...(step !== undefined ? [[`${name}_re_${step}`, `${name}_im_${step}`]] : []), [`${name}_re`, `${name}_im`], ...(m ? [[`${m[1]}_re_${m[2]}`, `${m[1]}_im_${m[2]}`]] : [])];
  for (const [a, b] of forms) { const re = get(a!), im = get(b!); if (re && im) return { re, im }; }
  return null;
}

const CALL: Record<string, string> = { real: '_re', imag: '_im', abs: '_abs' };
const REF = /^\s*(?:(real|imag|abs)\(\s*([A-Za-z_][\w.]*)\s*\)|([A-Za-z_][\w.]*))\s*$/;
/**
 * The stored spelling of an expression that is one name or a part of one: `solid.u.x` is `solid.u_re.x`, `imag(solid.u)` is
 * `solid.u_im`, `abs(ac.p)` is `ac.p_abs` where that is stored. Any other expression comes back as it is. The drawing code asks
 * for this first, so that both spellings are one picture.
 */
export function storedName(expr: string, fields: Fields, step?: number): string {
  const m = REF.exec(expr);
  if (!m) {
    // the length of one part of a vector, sqrt(real(solid.u.x)^2 + real(solid.u.y)^2)
    const len = /^\s*sqrt\((.*)\)\s*$/.exec(expr), to = len?.[1]!.split('+').map((t) => { const q = /^\s*((?:real|imag)\([\w.\s]*\))\^2\s*$/.exec(t), s = q && storedName(q[1]!, fields, step); return s && s !== q[1] ? `${s}^2` : null; });
    return to?.every((t) => t) ? `sqrt(${to.join(' + ')})` : expr;
  }
  const segs = (m[2] ?? m[3]!).split('.'), fn = m[1];
  for (const k of segs.length > 1 ? [1, 0] : [0]) {
    const physics = k ? segs[0] : undefined, name = segs[k]!, own = fields.filter((f) => ofPhysics(f, physics));
    const plain = own.filter((f) => f.name === name && !f.space.startsWith('NED'));
    if (plain.length && (step === undefined || plain.some((f) => f.step === undefined || f.step === step))) {
      // real() of a real field is the field, imag() the partner that holds the other part
      const here = plain.find((f) => f.step === undefined || f.step === step) ?? plain[0]!;
      // the stored number is not its real part, and no part has a name
      if (fn && aheadOf(own, here)) return expr;
      const im = fn === 'imag' ? partnerOf(own, here) : null;
      return fn === 'real' ? segs.join('.') : im ? [...segs.slice(0, k), im.name, ...segs.slice(k + 1)].join('.') : expr;
    }
    const pair = pairOf(own, name, { step }) ?? pairOf(own, name);
    if (!pair) continue;
    const to = `${name}${CALL[fn ?? 'real']}`;
    if (!own.some((f) => f.name === to)) return expr;
    // the stored size of a vector is that of the whole vector
    return [...segs.slice(0, k), to, ...segs.slice(k + 1)].join('.');
  }
  return expr;
}

/** The name for a stored field in a formula: the wave itself for its real part, imag() or abs() of it for the others; any other field keeps its name. */
export function givenName(fields: Fields, name: string, physics?: string): { name: string; fn: 'imag' | 'abs' | null } {
  const f = fields.find((x) => x.name === name && ofPhysics(x, physics)), p = f && (aheadOf(fields, f) ? null : partOf(fields, f));
  if (p?.pair.re?.name === p?.base && p) return { name: p.base, fn: 'imag' };
  return !p || fields.some((x) => x.name === p.base && x.physics === f.physics && !x.space.startsWith('NED')) ? { name, fn: null } : { name: p.base, fn: p.part === 're' ? null : p.part === 'im' ? 'imag' : 'abs' };
}
/** The same for a single value: `em.S11_abs` is abs(em.S11), `w.E_re_2` real(w.E_2). */
export function givenScalar(scalars: Scalars, name: string): string {
  const m = /^(.+)_(re|im|abs)((?:_\d+)*)$/.exec(name), one = m ? m[1]! + m[3]! : name;
  if (!m || Object.hasOwn(scalars, one) || Object.hasOwn(scalars, `${one}_0`) || !scalarPair(scalars, one, 0)) return name;
  return `${{ re: 'real', im: 'imag', abs: 'abs' }[m[2] as 're' | 'im' | 'abs']}(${one})`;
}

/** Size of something that swings: a length, von Mises. Of a real mode it goes with |cos|. */
export const SIZE = /^(norm|mises)/;
/** One name, or real(), imag(), abs() around one name: it means a stored part and moves as that one does. */
export const oneNameOnly = (expr: string): { fn: 'real' | 'imag' | 'abs' | null; name: string } | null => { const m = REF.exec(expr); return m ? { fn: (m[1] as 'real' | 'imag' | 'abs' | undefined) ?? null, name: m[2] ?? m[3]! } : null; };
/** A material: no wave, it never turns with the phase. */
export const MATERIAL = /^eps_/;
/** Stored results that are no waves: sizes, energies and heat as means over time, principal stresses, materials. */
const NO_WAVE = /^(norm|mises|We$|Wm$|Q$|s[123]$|eps_)|_abs$/;
/** A real field that is the shape of a mode: it swings with the cosine of the phase. */
export function isShape(sol: Pick<Solution, 'steps'>, f: FieldData): boolean {
  return sol.steps?.kind === 'eigen' && (f.step !== undefined || sol.steps.values.length <= 1) && !NO_WAVE.test(f.name);
}
export const isSizeOfWave = (f: FieldData): boolean => /^(norm|mises|We$|Wm$|s[123]$)|_abs$/.test(f.name);
