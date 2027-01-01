// SPDX-License-Identifier: GPL-3.0-or-later
// Complex LU on envelope (skyline) storage in 32 bit, for the periodic cells of 2D waves: the factor and both solves of
// EnvelopeLU (physics wave2d/lu.ts) in WebAssembly (f32x4; without SIMD the caller stays in 64 bit). Row i of L and column i of U
// hold the entries first[i] .. i - 1 from ptr[i] on.
import { buildModule } from './encoder.mjs';
import { Asm, type Ex, type Loc } from './expr.ts';

/** lim: pivots below it are set to it; returns their number. */
export interface EnvelopeKernels { factor(n: number, pL: number, e: number, pD: number, pFirst: number, pPtr: number, pLim: number): number; solve(n: number, pL: number, e: number, pD: number, pFirst: number, pPtr: number, pY: number): void }
export interface EnvelopeMemory { H: Float32Array; I: Int32Array; ex: EnvelopeKernels; /** in numbers */ L: number; e: number; D: number; first: number; ptr: number; lim: number; y: number }

// L real, L imaginary, U real, U imaginary one behind the other, each e bytes long; then D (re, im), lim, y (re, im), first, ptr
function buildFactor(): Asm {
  const f = new Asm('factor', 7, [0x7f]), [n, pL, e, pD, pFirst, pPtr, pLim] = Array.from({ length: 7 }, (_, i) => f.p(i)) as Loc[] as [Loc, Loc, Loc, Loc, Loc, Loc, Loc];
  const i = f.int(), j = f.int(), k = f.int(), end = f.int(), fi = f.int(), fj = f.int(), a = f.int(), b = f.int(), ri = f.int(), rj = f.int(), lifted = f.int(0), nb = f.int(f.shl(n, 2)), e2 = f.int(f.shl(e, 1)), e3 = f.int(f.plus(e2, e));
  const lim = f.f32(f.lf(pLim)), S = [0, 1, 2, 3].map(() => f.v()), s = [0, 1, 2, 3].map(() => f.f32()), x = [0, 1, 2, 3].map(() => f.v()), u = [0, 1, 2, 3].map(() => f.f32());
  const dr = f.f32(), di = f.f32(), g = f.f32(), vr = f.f32(), vi = f.f32();
  const part = (p: Ex, q: number): Ex => (q === 0 ? p : f.plus(p, [e, e2, e3][q - 1]!));
  /** s0 + j s1 = sum L(a) U(b), and with `both` s2 + j s3 = sum L(b) U(a); `count` entries */
  const sums = (count: Ex, both: boolean): void => {
    const m = both ? 4 : 2;
    for (let q = 0; q < m; q++) f.let(S[q]!, f.zero());
    f.let(k, 0); f.let(end, f.shl(count, 2));
    const term = (vec: boolean): void => {
      const ld = (p: Ex, q: number): Ex => (vec ? f.lv(part(f.plus(p, k), q)) : f.lf(part(f.plus(p, k), q))), T = (vec ? x : u), R = (vec ? S : s);
      const add = (p: Ex, q: Ex): Ex => (vec ? f.va(p, q) : f.fa(p, q)), sub = (p: Ex, q: Ex): Ex => (vec ? f.vs(p, q) : f.fs(p, q)), mul = (p: Ex, q: Ex): Ex => (vec ? f.vm(p, q) : f.fm(p, q));
      const pair = (p: Loc, q: Loc, o: number): void => {
        f.let(T[0]!, ld(p, 0)); f.let(T[1]!, ld(p, 1)); f.let(T[2]!, ld(q, 2)); f.let(T[3]!, ld(q, 3));
        f.let(R[o]!, sub(add(R[o]!, mul(T[0]!, T[2]!)), mul(T[1]!, T[3]!))); f.let(R[o + 1]!, add(add(R[o + 1]!, mul(T[0]!, T[3]!)), mul(T[1]!, T[2]!)));
      };
      pair(a, b, 0); if (both) pair(b, a, 2);
    };
    f.while(f.lt(f.plus(k, 12), end), () => { term(true); f.let(k, f.plus(k, 16)); });
    for (let q = 0; q < m; q++) f.let(s[q]!, f.fa(f.fa(f.lane(S[q]!, 0), f.lane(S[q]!, 1)), f.fa(f.lane(S[q]!, 2), f.lane(S[q]!, 3))));
    f.while(f.lt(k, end), () => { term(false); f.let(k, f.plus(k, 4)); });
  };
  f.for(i, 0, n, 1, () => {
    f.let(fi, f.li(f.plus(pFirst, f.shl(i, 2)))); f.let(ri, f.plus(pL, f.shl(f.li(f.plus(pPtr, f.shl(i, 2))), 2)));
    f.for(j, fi, i, 1, () => {
      f.let(fj, f.li(f.plus(pFirst, f.shl(j, 2)))); f.let(rj, f.plus(pL, f.shl(f.li(f.plus(pPtr, f.shl(j, 2))), 2)));
      const k0 = (): Ex => f.max(fi, fj);
      f.let(a, f.plus(ri, f.shl(f.minus(k0(), fi), 2))); f.let(b, f.plus(rj, f.shl(f.minus(k0(), fj), 2)));
      // L(i, j) D(j) = A(i, j) - sum L(i, k) U(k, j);  U(j, i) = A(j, i) - sum L(j, k) U(k, i)
      sums(f.minus(j, k0()), true);
      f.let(a, f.plus(ri, f.shl(f.minus(j, fi), 2)));
      f.sf(part(a, 2), f.fs(f.lf(part(a, 2)), s[2]!)); f.sf(part(a, 3), f.fs(f.lf(part(a, 3)), s[3]!));
      f.let(vr, f.fs(f.lf(a), s[0]!)); f.let(vi, f.fs(f.lf(part(a, 1)), s[1]!));
      // D holds the inverse of the pivots already done
      f.let(b, f.plus(pD, f.shl(j, 2))); f.let(dr, f.lf(b)); f.let(di, f.lf(f.plus(b, nb)));
      f.sf(a, f.fs(f.fm(vr, dr), f.fm(vi, di))); f.sf(part(a, 1), f.fa(f.fm(vr, di), f.fm(vi, dr)));
    });
    f.let(a, ri); f.let(b, ri);
    sums(f.minus(i, fi), false);
    f.let(b, f.plus(pD, f.shl(i, 2)));
    f.let(dr, f.fs(f.lf(b), s[0]!)); f.let(di, f.fs(f.lf(f.plus(b, nb)), s[1]!));
    f.let(g, f.fa(f.fm(dr, dr), f.fm(di, di)));
    f.if(f.flt(g, f.fm(lim, lim)), () => { f.let(dr, lim); f.let(di, f.cf(0)); f.let(g, f.fm(lim, lim)); f.let(lifted, f.plus(lifted, 1)); });
    f.sf(b, f.fd(dr, g)); f.sf(f.plus(b, nb), f.fd(f.fs(f.cf(0), di), g));
  });
  f.get(lifted.i);
  return f;
}
function buildSolve(): Asm {
  const f = new Asm('solve', 7), [n, pL, e, pD, pFirst, pPtr, pY] = Array.from({ length: 7 }, (_, i) => f.p(i)) as Loc[] as [Loc, Loc, Loc, Loc, Loc, Loc, Loc];
  const i = f.int(), a = f.int(), y = f.int(), end = f.int(), at = f.int(), nb = f.int(f.shl(n, 2)), fi = f.int(), e2 = f.int(f.shl(e, 1)), sr = f.f32(), si = f.f32(), dr = f.f32(), di = f.f32(), vr = f.f32(), vi = f.f32(), Sr = f.v(), Si = f.v(), lr = f.v(), li = f.v(), yr = f.v(), yi = f.v();
  const im = (p: Ex, by: Ex): Ex => f.plus(p, by);
  const row = (): void => { f.let(fi, f.li(f.plus(pFirst, f.shl(i, 2)))); f.let(a, f.plus(pL, f.shl(f.li(f.plus(pPtr, f.shl(i, 2))), 2))); f.let(y, f.plus(pY, f.shl(fi, 2))); f.let(at, f.plus(pY, f.shl(i, 2))); f.let(end, at); };
  f.for(i, 0, n, 1, () => {
    row(); f.let(Sr, f.zero()); f.let(Si, f.zero());
    f.while(f.lt(f.plus(y, 12), end), () => {
      f.let(lr, f.lv(a)); f.let(li, f.lv(im(a, e))); f.let(yr, f.lv(y)); f.let(yi, f.lv(im(y, nb)));
      f.let(Sr, f.vs(f.va(Sr, f.vm(lr, yr)), f.vm(li, yi))); f.let(Si, f.va(f.va(Si, f.vm(lr, yi)), f.vm(li, yr)));
      f.let(a, f.plus(a, 16)); f.let(y, f.plus(y, 16));
    });
    const sum = (v: Loc): Ex => f.fa(f.fa(f.lane(v, 0), f.lane(v, 1)), f.fa(f.lane(v, 2), f.lane(v, 3)));
    f.let(sr, sum(Sr)); f.let(si, sum(Si));
    f.while(f.lt(y, end), () => {
      f.let(vr, f.lf(a)); f.let(vi, f.lf(im(a, e))); f.let(dr, f.lf(y)); f.let(di, f.lf(im(y, nb)));
      f.let(sr, f.fs(f.fa(sr, f.fm(vr, dr)), f.fm(vi, di))); f.let(si, f.fa(f.fa(si, f.fm(vr, di)), f.fm(vi, dr)));
      f.let(a, f.plus(a, 4)); f.let(y, f.plus(y, 4));
    });
    f.sf(at, f.fs(f.lf(at), sr)); f.sf(im(at, nb), f.fs(f.lf(im(at, nb)), si));
  });
  f.let(i, n);
  f.while(i, () => {
    f.let(i, f.minus(i, 1)); row(); f.let(a, f.plus(a, e2));
    f.let(vr, f.lf(at)); f.let(vi, f.lf(im(at, nb))); f.let(dr, f.lf(f.plus(pD, f.shl(i, 2)))); f.let(di, f.lf(im(f.plus(pD, f.shl(i, 2)), nb)));
    f.let(sr, f.fs(f.fm(vr, dr), f.fm(vi, di))); f.let(si, f.fa(f.fm(vr, di), f.fm(vi, dr)));
    f.sf(at, sr); f.sf(im(at, nb), si); f.let(Sr, f.splat(sr)); f.let(Si, f.splat(si));
    f.while(f.lt(f.plus(y, 12), end), () => {
      f.let(lr, f.lv(a)); f.let(li, f.lv(im(a, e)));
      f.sv(y, f.va(f.vs(f.lv(y), f.vm(lr, Sr)), f.vm(li, Si))); f.sv(im(y, nb), f.vs(f.vs(f.lv(im(y, nb)), f.vm(lr, Si)), f.vm(li, Sr)));
      f.let(a, f.plus(a, 16)); f.let(y, f.plus(y, 16));
    });
    f.while(f.lt(y, end), () => {
      f.let(vr, f.lf(a)); f.let(vi, f.lf(im(a, e)));
      f.sf(y, f.fa(f.fs(f.lf(y), f.fm(vr, sr)), f.fm(vi, si))); f.sf(im(y, nb), f.fs(f.fs(f.lf(im(y, nb)), f.fm(vr, si)), f.fm(vi, sr)));
      f.let(a, f.plus(a, 4)); f.let(y, f.plus(y, 4));
    });
  });
  return f;
}

let compiled: WebAssembly.Module | null = null;
/** Memory and kernels for n unknowns with `env` entries in the envelope of L. */
export function envelopeMemory(n: number, env: number, first: Int32Array, ptr: Int32Array): EnvelopeMemory {
  const e = env + 4, D = 4 * e, lim = D + 2 * n, y = lim + 4, fi = y + 2 * n + 4, pt = fi + n, size = 4 * (pt + n + 1) + 64;
  compiled ??= new WebAssembly.Module(buildModule([buildFactor(), buildSolve()]) as BufferSource);
  const memory = new WebAssembly.Memory({ initial: Math.ceil(size / 65536) }), buf = memory.buffer as ArrayBuffer;
  const ex = new WebAssembly.Instance(compiled, { env: { memory } }).exports as unknown as EnvelopeKernels;
  const I = new Int32Array(buf); I.set(first, fi); I.set(ptr, pt);
  return { H: new Float32Array(buf), I, ex, L: 0, e, D, first: fi, ptr: pt, lim, y };
}
