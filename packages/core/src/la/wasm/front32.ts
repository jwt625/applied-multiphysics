// SPDX-License-Identifier: GPL-3.0-or-later
// Kernels in 32 bit for the multifrontal LDL^T of ../factor32.ts, real and complex-symmetric, in WebAssembly (f32x4)
// and, without SIMD, in JavaScript on the same Float32Array memory. Module bytes are made at run time (./encoder.mjs).
//
// Front: column by column, `ld` rows per column (a multiple of 8, so that no loop over rows has a remainder); a complex
// front has its imaginary part `im` bytes behind the real one. Only the lower triangle has a meaning: a loop may start
// above the diagonal and leave numbers there that nobody reads. Update matrices on the stack: lower triangle only,
// packed by columns, half the memory of a square one.
//   front(pF, im, ld, m, nc, pD, pDi, tau, pW, pA)  first nc columns -> unit L, pivots to pD (and pDi); pW[0] counts pivots
//                                                   lifted to tau; the rest of the front becomes the update matrix
//   extadd(pS, pMap, mu, pF, ld)                    adds a packed update matrix (one part)
//   push(pF, ld, m, nc, pS)                         packs the update matrix (one part)
//   pack(pF, ld, m, nc)                             L (m x nc) without the gaps, in place, zeros above the diagonal
// Inside `front`: panels of NB columns, in them blocks of 4; the update of the columns behind a panel takes its sources
// from a packed copy, in row blocks that stay in the first cache.
import { buildModule, simdSupported } from './encoder.mjs';
import { Asm, type Ex, type Loc } from './expr.ts';

/** columns per panel; rows per block of the update */
export const NB = 32, MC = 128;

export interface FrontKernels {
  front(pF: number, im: number, ld: number, m: number, nc: number, pD: number, pDi: number, pTau: number, pW: number, pA: number): void;
  extadd(pS: number, pMap: number, mu: number, pF: number, ld: number): void;
  push(pF: number, ld: number, m: number, nc: number, pS: number): void;
  pack(pF: number, ld: number, m: number, nc: number): void;
}

/**
 * tile<nt>(pC, im, ld, pA, aim, as, ps, pW, K, rows): nt target columns from pC, `rows` rows (a multiple of the slab
 * height, 8 real or 4 complex), K sources. Source column c of a slab at pA + c as, imaginary part + aim; next slab + ps.
 * Weights: per source nt numbers (then nt for the imaginary part), 4 per source in any case.
 */
function buildTile(cx: boolean, nt: number): Asm {
  const f = new Asm(`tile${nt}`, 10), [pC, im, ld, pA, aim, as, ps, pW, K, rows] = Array.from({ length: 10 }, (_, i) => f.p(i)) as [Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc];
  const nv = cx ? 1 : 2, parts = cx ? 2 : 1, T = Array.from({ length: nt }, () => f.int());
  const C = T.map(() => Array.from({ length: parts }, () => Array.from({ length: nv }, () => f.v())));
  const a = Array.from({ length: parts }, () => Array.from({ length: nv }, () => f.v())), w = f.v(), wi = f.v(), q = f.int(), pa = f.int(), pw = f.int();
  T.forEach((t, j) => f.let(t, j ? f.plus(T[j - 1]!, ld) : pC));
  const at = (t: Loc, part: number): Ex => (part ? f.plus(t, im) : t);
  f.while(rows, () => {
    T.forEach((t, j) => C[j]!.forEach((c, part) => c.forEach((v, k) => f.let(v, f.lv(at(t, part), 16 * k)))));
    f.let(pa, pA); f.let(pw, pW);
    f.for(q, 0, K, 1, () => {
      a.forEach((x, part) => x.forEach((v, k) => f.let(v, f.lv(part ? f.plus(pa, aim) : pa, 16 * k))));
      C.forEach((c, j) => {
        f.let(w, f.ls(pw, 4 * j));
        if (!cx) c[0]!.forEach((v, k) => f.let(v, f.vs(v, f.vm(a[0]![k]!, w))));
        else {
          f.let(wi, f.ls(pw, 16 + 4 * j));
          const [r, i] = [c[0]![0]!, c[1]![0]!], [ar, ai] = [a[0]![0]!, a[1]![0]!];
          f.let(r, f.va(f.vs(r, f.vm(ar, w)), f.vm(ai, wi)));
          f.let(i, f.vs(f.vs(i, f.vm(ar, wi)), f.vm(ai, w)));
        }
      });
      f.let(pa, f.plus(pa, as)); f.let(pw, f.plus(pw, cx ? 32 : 16));
    });
    T.forEach((t, j) => { C[j]!.forEach((c, part) => c.forEach((v, k) => f.sv(at(t, part), v, 16 * k))); f.let(t, f.plus(t, 16 * nv)); });
    f.let(pA, f.plus(pA, ps)); f.let(rows, f.minus(rows, 4 * nv));
  });
  return f;
}

/** update(pF, im, ld, t0, t1, c0, c1, pD, pDi, pW, pA): columns t0..t1 -= L[:, c0..c1] D L[t, c0..c1]^T, rows from the diagonal. */
function buildUpdate(cx: boolean, tile4: number, tile1: number): Asm {
  const f = new Asm('update', 11), [pF, im, ld, t0, t1, c0, c1, pD, pDi, pW, pA] = Array.from({ length: 11 }, (_, i) => f.p(i)) as Loc[] as [Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc];
  const SL = cx ? 4 : 8, lb = f.int(f.shl(ld, 2)), K = f.int(f.minus(c1, c0)), pC0 = f.int(f.plus(pF, f.times(c0, lb))), ws = cx ? 5 : 4;
  const j = f.int(), c = f.int(), x = f.int(), y = f.int(), ib = f.int(), ie = f.int(), i0 = f.int(), i = f.int(), r0 = f.int(f.and(t0, -SL)), slab = f.int(f.shl(K, 5)), d = f.v(), di = f.v(), lr = f.v(), li = f.v();
  const fast = f.int(f.lt(4, K));
  // weights of all targets, 4 targets together: 16 (complex 32) bytes per source
  f.for(j, t0, t1, 4, () => {
    f.let(y, f.plus(pW, f.shl(f.times(f.minus(j, t0), K), ws - 2)));
    f.let(x, f.plus(pC0, f.shl(j, 2)));
    f.for(c, c0, c1, 1, () => {
      f.let(d, f.ls(f.plus(pD, f.shl(c, 2)))); f.let(lr, f.lv(x));
      if (!cx) f.sv(y, f.vm(lr, d));
      else {
        f.let(di, f.ls(f.plus(pDi, f.shl(c, 2)))); f.let(li, f.lv(f.plus(x, im)));
        f.sv(y, f.vs(f.vm(lr, d), f.vm(li, di))); f.sv(y, f.va(f.vm(lr, di), f.vm(li, d)), 16);
      }
      f.let(x, f.plus(x, lb)); f.let(y, f.plus(y, 1 << ws));
    });
  });
  // packed sources: slabs of SL rows, 32 bytes per source
  f.if(fast, () => {
    f.for(c, 0, K, 1, () => {
      f.let(x, f.plus(f.plus(pC0, f.times(c, lb)), f.shl(r0, 2))); f.let(y, f.plus(pA, f.shl(c, 5)));
      f.for(i, r0, ld, SL, () => {
        f.sv(y, f.lv(x)); f.sv(y, cx ? f.lv(f.plus(x, im)) : f.lv(x, 16), 16);
        f.let(x, f.plus(x, 4 * SL)); f.let(y, f.plus(y, slab));
      });
    });
  });
  f.for(ib, r0, ld, MC, () => {
    f.let(ie, f.min(f.plus(ib, MC), ld));
    const target: Ex[] = [f.plus(f.plus(pF, f.times(j, lb)), f.shl(i0, 2)), im, lb];
    f.for(j, t0, f.min(t1, ie), 4, () => {
      f.let(i0, f.max(ib, f.and(j, -SL)));
      f.let(y, f.plus(pW, f.shl(f.times(f.minus(j, t0), K), ws - 2)));
      const src = (n: number): void => f.if(fast,
        () => f.call(n, ...target, f.plus(pA, f.times(f.minus(i0, r0), f.shl(K, cx ? 3 : 2))), 16, 32, slab, y, K, f.minus(ie, i0)),
        () => f.call(n, ...target, f.plus(pC0, f.shl(i0, 2)), im, lb, 4 * SL, y, K, f.minus(ie, i0)));
      // one to three columns at the end: one at a time, each with its lane of the weights
      f.if(f.lt(f.plus(j, 3), t1), () => src(tile4), () => f.for(j, null, t1, 1, () => { src(tile1); f.let(y, f.plus(y, 4)); }));
    });
  });
  return f;
}

function buildFront(cx: boolean, update: number): Asm {
  const f = new Asm('front', 10), [pF, im, ld, m, nc, pD, pDi, pTau, pW, pA] = Array.from({ length: 10 }, (_, i) => f.p(i)) as Loc[] as [Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc];
  const lb = f.int(f.shl(ld, 2)), end = f.int(), k0 = f.int(), k1 = f.int(), j0 = f.int(), j1 = f.int(), j = f.int(), c = f.int(), T = f.int(), S = f.int(), o = f.int(), lift = f.int(0), dr = f.f32(), di = f.f32(), g = f.f32(), h = f.f32(), tau = f.f32(f.lf(pTau));
  const wr = f.v(), wi = f.v(), a = f.v(), b = f.v();
  f.for(k0, 0, nc, NB, () => {
    f.let(k1, f.min(f.plus(k0, NB), nc));
    f.for(j0, k0, k1, 4, () => {
      f.let(j1, f.min(f.plus(j0, 4), k1));
      f.for(j, j0, j1, 1, () => {
        f.let(T, f.plus(pF, f.times(j, lb))); f.let(end, f.plus(T, lb));
        const col = (body: () => void) => { f.let(o, f.plus(T, f.shl(f.and(j, -4), 2))); f.while(f.lt(o, end), () => { body(); f.let(o, f.plus(o, 16)); }); };
        f.for(c, j0, j, 1, () => {
          f.let(S, f.plus(pF, f.plus(f.times(c, lb), f.shl(j, 2))));
          f.let(g, f.lf(S)); f.let(dr, f.lf(f.plus(pD, f.shl(c, 2))));
          if (!cx) f.let(wr, f.splat(f.fm(g, dr)));
          else {
            f.let(h, f.lf(f.plus(S, im))); f.let(di, f.lf(f.plus(pDi, f.shl(c, 2))));
            f.let(wr, f.splat(f.fs(f.fm(g, dr), f.fm(h, di)))); f.let(wi, f.splat(f.fa(f.fm(g, di), f.fm(h, dr))));
          }
          f.let(S, f.times(f.minus(j, c), lb));   // distance from the source column to the target
          col(() => {
            f.let(a, f.lv(f.minus(o, S)));
            if (!cx) f.sv(o, f.vs(f.lv(o), f.vm(a, wr)));
            else {
              f.let(b, f.lv(f.plus(f.minus(o, S), im)));
              f.sv(o, f.va(f.vs(f.lv(o), f.vm(a, wr)), f.vm(b, wi)));
              f.sv(f.plus(o, im), f.vs(f.vs(f.lv(f.plus(o, im)), f.vm(a, wi)), f.vm(b, wr)));
            }
          });
        });
        // pivot
        f.let(S, f.plus(T, f.shl(j, 2))); f.let(dr, f.lf(S));
        if (!cx) {
          f.if(f.flt(f.fabs(dr), tau), () => { f.let(lift, f.plus(lift, 1)); f.if(f.flt(dr, f.cf(0)), () => f.let(dr, f.fs(f.cf(0), tau)), () => f.let(dr, tau)); });
          f.let(wr, f.splat(f.fd(f.cf(1), dr)));
        } else {
          f.let(di, f.lf(f.plus(S, im))); f.let(g, f.fsqrt(f.fa(f.fm(dr, dr), f.fm(di, di))));
          f.if(f.flt(g, tau), () => {
            f.let(lift, f.plus(lift, 1));
            f.if(f.flt(f.cf(0), g), () => { f.let(dr, f.fm(dr, f.fd(tau, g))); f.let(di, f.fm(di, f.fd(tau, g))); }, () => { f.let(dr, tau); });
          });
          f.let(g, f.fa(f.fm(dr, dr), f.fm(di, di)));
          f.let(wr, f.splat(f.fd(dr, g))); f.let(wi, f.splat(f.fd(f.fs(f.cf(0), di), g)));
        }
        col(() => {
          f.let(a, f.lv(o));
          if (!cx) f.sv(o, f.vm(a, wr));
          else { f.let(b, f.lv(f.plus(o, im))); f.sv(o, f.vs(f.vm(a, wr), f.vm(b, wi))); f.sv(f.plus(o, im), f.va(f.vm(a, wi), f.vm(b, wr))); }
        });
        f.sf(f.plus(pD, f.shl(j, 2)), dr); f.sf(S, f.cf(1));
        if (cx) { f.sf(f.plus(pDi, f.shl(j, 2)), di); f.sf(f.plus(S, im), f.cf(0)); }
      });
      f.if(f.lt(j1, k1), () => f.call(update, pF, im, ld, j1, k1, j0, j1, pD, pDi, pW, pA));
    });
    f.if(f.lt(k1, m), () => f.call(update, pF, im, ld, k1, m, k0, k1, pD, pDi, pW, pA));
  });
  f.si(pW, lift);
  return f;
}

function buildExtadd(): Asm {
  const f = new Asm('extadd', 5), [pS, pMap, mu, pF, ld] = Array.from({ length: 5 }, (_, i) => f.p(i)) as Loc[] as [Loc, Loc, Loc, Loc, Loc];
  const lb = f.int(f.shl(ld, 2)), a = f.int(), b = f.int(), col = f.int(), t = f.int(), end = f.int(f.plus(pMap, f.shl(mu, 2)));
  f.for(b, pMap, end, 4, () => {
    f.let(col, f.plus(pF, f.times(f.li(b), lb)));
    f.for(a, b, end, 4, () => { f.let(t, f.plus(col, f.shl(f.li(a), 2))); f.sf(t, f.fa(f.lf(t), f.lf(pS))); f.let(pS, f.plus(pS, 4)); });
  });
  return f;
}

function buildPush(): Asm {
  // whole vectors; what is written behind the end of a column is overwritten by the next one
  const f = new Asm('push', 5), [pF, ld, m, nc, pS] = Array.from({ length: 5 }, (_, i) => f.p(i)) as Loc[] as [Loc, Loc, Loc, Loc, Loc];
  const j = f.int(), i = f.int(), s = f.int(), n = f.int();
  f.for(j, nc, m, 1, () => {
    f.let(s, f.plus(pF, f.shl(f.plus(f.times(j, ld), j), 2))); f.let(n, f.shl(f.minus(m, j), 2));
    f.for(i, 0, n, 16, () => f.sv(f.plus(pS, i), f.lv(f.plus(s, i))));
    f.let(pS, f.plus(pS, n));
  });
  return f;
}

function buildPack(): Asm {
  const f = new Asm('pack', 4), [pF, ld, m, nc] = Array.from({ length: 4 }, (_, i) => f.p(i)) as Loc[] as [Loc, Loc, Loc, Loc];
  const c = f.int(), i = f.int(), d = f.int(pF), s = f.int(pF), cb = f.int(0), mb = f.int(f.shl(m, 2));
  f.for(c, 0, nc, 1, () => {
    f.for(i, 0, cb, 4, () => f.sf(f.plus(d, i), f.cf(0)));
    f.if(f.lt(d, s), () => f.for(i, cb, mb, 4, () => f.sf(f.plus(d, i), f.lf(f.plus(s, i)))));
    f.let(d, f.plus(d, mb)); f.let(s, f.plus(s, f.shl(ld, 2))); f.let(cb, f.plus(cb, 4));
  });
  return f;
}

const modules: Array<WebAssembly.Module | null | undefined> = [undefined, undefined];
function compiled(cx: boolean): WebAssembly.Module | null {
  const k = Number(cx);
  if (modules[k] === undefined) {
    try { modules[k] = simdSupported() ? new WebAssembly.Module(buildModule([buildTile(cx, 4), buildTile(cx, 1), buildUpdate(cx, 0, 1), buildFront(cx, 2), buildExtadd(), buildPush(), buildPack()]) as BufferSource) : null; } catch { modules[k] = null; }
  }
  return modules[k]!;
}

let scalar = false;
/** Tests: run the 32 bit kernels in JavaScript as on a browser without SIMD. Returns the setting before. */
export function setScalar32(on: boolean): boolean { const p = scalar; scalar = on; return p; }
export const simd32 = (): boolean => !scalar && !!compiled(false) && !!compiled(true);

/** Kernels over `bytes` of memory. */
export function frontKernels(bytes: number, cx: boolean): { buf: ArrayBuffer; ex: FrontKernels } {
  const mod = simd32() ? compiled(cx) : null;
  if (!mod) { const buf = new ArrayBuffer(bytes); return { buf, ex: scalarKernels(buf, cx) }; }
  const memory = new WebAssembly.Memory({ initial: Math.ceil(bytes / 65536) });
  return { buf: memory.buffer as ArrayBuffer, ex: new WebAssembly.Instance(mod, { env: { memory } }).exports as unknown as FrontKernels };
}

/** The same functions in JavaScript. */
function scalarKernels(buf: ArrayBuffer, cx: boolean): FrontKernels {
  const H = new Float32Array(buf), I = new Int32Array(buf);
  return {
    front(pF, im, ld, m, nc, pD, pDi, pTau, pW) {
      const F = pF >> 2, q = im >> 2, D = pD >> 2, Di = pDi >> 2, tau = H[pTau >> 2]!;
      let lift = 0;
      for (let j = 0; j < m; j++) {
        const t = F + j * ld, e = Math.min(j, nc);
        let c = 0;
        if (cx) for (; c < e; c++) {
          const s = F + c * ld, g = H[s + j]!, h = H[s + q + j]!, dr = H[D + c]!, di = H[Di + c]!, wr = g * dr - h * di, wi = g * di + h * dr;
          for (let i = j; i < m; i++) { const a = H[s + i]!, b = H[s + q + i]!; H[t + i] = H[t + i]! - (a * wr - b * wi); H[t + q + i] = H[t + q + i]! - (a * wi + b * wr); }
        } else {
          for (; c + 3 < e; c += 4) {
            const s0 = F + c * ld, s1 = s0 + ld, s2 = s1 + ld, s3 = s2 + ld, w0 = H[s0 + j]! * H[D + c]!, w1 = H[s1 + j]! * H[D + c + 1]!, w2 = H[s2 + j]! * H[D + c + 2]!, w3 = H[s3 + j]! * H[D + c + 3]!;
            for (let i = j; i < m; i++) H[t + i] = H[t + i]! - (H[s0 + i]! * w0 + H[s1 + i]! * w1 + H[s2 + i]! * w2 + H[s3 + i]! * w3);
          }
          for (; c < e; c++) { const s = F + c * ld, w = H[s + j]! * H[D + c]!; for (let i = j; i < m; i++) H[t + i] = H[t + i]! - H[s + i]! * w; }
        }
        if (j >= nc) continue;
        let dr = H[t + j]!;
        if (!cx) {
          if (Math.abs(dr) < tau) { lift++; dr = dr < 0 ? -tau : tau; }
          H[D + j] = dr; H[t + j] = 1;
          for (let i = j + 1, v = 1 / dr; i < m; i++) H[t + i] = H[t + i]! * v;
          continue;
        }
        let di = H[t + q + j]!;
        const g = Math.sqrt(dr * dr + di * di);
        if (g < tau) { lift++; if (g > 0) { dr *= tau / g; di *= tau / g; } else dr = tau; }
        H[D + j] = dr; H[Di + j] = di; H[t + j] = 1; H[t + q + j] = 0;
        const n = dr * dr + di * di, vr = dr / n, vi = -di / n;
        for (let i = j + 1; i < m; i++) { const a = H[t + i]!, b = H[t + q + i]!; H[t + i] = a * vr - b * vi; H[t + q + i] = a * vi + b * vr; }
      }
      I[pW >> 2] = lift;
    },
    extadd(pS, pMap, mu, pF, ld) {
      const M = pMap >> 2, F = pF >> 2;
      let s = pS >> 2;
      for (let b = 0; b < mu; b++) { const c = F + I[M + b]! * ld; for (let a = b; a < mu; a++) { const t = c + I[M + a]!; H[t] = H[t]! + H[s++]!; } }
    },
    push(pF, ld, m, nc, pS) { const F = pF >> 2; let s = pS >> 2; for (let j = nc; j < m; j++) for (let i = j; i < m; i++) H[s++] = H[F + j * ld + i]!; },
    pack(pF, ld, m, nc) { const F = pF >> 2; for (let c = 0; c < nc; c++) { const d = F + c * m, s = F + c * ld; for (let i = 0; i < m; i++) H[d + i] = i < c ? 0 : H[s + i]!; } },
  };
}
