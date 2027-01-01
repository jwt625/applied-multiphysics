// SPDX-License-Identifier: GPL-3.0-or-later
// Triangular solves in 32 bit with the factor of ../factor32.ts, real and complex-symmetric, for 1 or 4 right-hand sides
// at once: WebAssembly (f32x4), or JavaScript without SIMD. With one vector the lanes are rows, with four they are the
// vectors, so four cost little more memory traffic than one.
//
// Memory (byte offsets in the table `Layout`): L per supernode as an m x nc block by columns (complex: real block, then
// imaginary block), the inverse pivots, y (n numbers or n groups of 4; imaginary parts behind all real ones), t (rows of
// one front), and the index arrays superStart, Sp, Si and the offsets of L in numbers.
import { buildModule } from './encoder.mjs';
import { Asm, type Ex, type Loc } from './expr.ts';
import { simd32 } from './front32.ts';

export interface Layout { L: number; dinv: number; y: number; t: number; start: number; sp: number; si: number; lp: number; n: number; nsuper: number; tIm: number; yIm: number }
type Sweep = (L: number, dinv: number, y: number, t: number, start: number, sp: number, si: number, lp: number, n: number, nsuper: number, tIm: number, yIm: number) => void;
export interface SolveKernels { fwd1: Sweep; bwd1: Sweep; fwd4: Sweep; bwd4: Sweep }

/** One sweep over all supernodes. Forward: y := L^-1 y. Backward: y := L^-T D^-1 y. */
function buildSweep(cx: boolean, q: 1 | 4, back: boolean): Asm {
  const f = new Asm(`${back ? 'bwd' : 'fwd'}${q}`, 12), [pL, pD, pY, pT, pStart, pSp, pSi, pLp, n, nsuper, tIm, yIm] = Array.from({ length: 12 }, (_, i) => f.p(i)) as Loc[] as [Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc, Loc];
  const parts = cx ? 2 : 1, yS = q === 1 ? 2 : 4, one = 1 << yS, lane = q === 1 ? 4 : 1;   // bytes of a row as a power of 2; rows per step
  // one row of y or t: a number or a group of 4
  const num = (): Loc => (q === 1 ? f.f32() : f.v()), load = (a: Ex, o = 0): Ex => (q === 1 ? f.lf(a, o) : f.lv(a, o)), store = (a: Ex, x: Ex, o = 0) => (q === 1 ? f.sf(a, x, o) : f.sv(a, x, o));
  const mul = (a: Ex, b: Ex): Ex => (q === 1 ? f.fm(a, b) : f.vm(a, b)), plus = (a: Ex, b: Ex): Ex => (q === 1 ? f.fa(a, b) : f.va(a, b)), minus = (a: Ex, b: Ex): Ex => (q === 1 ? f.fs(a, b) : f.vs(a, b));
  const el = (a: Ex, o = 0): Ex => (q === 1 ? f.lf(a, o) : f.ls(a, o));        // one entry of L for one row
  const many = (a: Ex): Ex => (q === 1 ? f.lv(a) : f.ls(a));                    // entries of L for one step over rows
  const s = f.int(), fc = f.int(), nc = f.int(), m = f.int(), rows = f.int(), L0 = f.int(), part = f.int(), c = f.int(), r = f.int(), rEnd = f.int(), a = f.int(), b = f.int(), pt = f.int(), pl = f.int(), y0 = f.int();
  const A = [0, 1, 2, 3].map(() => f.int());
  const x = [0, 1, 2, 3].map(() => Array.from({ length: parts }, num)), X = [0, 1, 2, 3].map(() => Array.from({ length: parts }, () => f.v()));
  const t = Array.from({ length: parts }, () => f.v()), l = Array.from({ length: parts }, () => f.v());
  const im = (e: Ex, k: number): Ex => (k ? f.plus(e, part) : e), tim = (e: Ex, k: number): Ex => (k ? f.plus(e, tIm) : e), yim = (e: Ex, k: number): Ex => (k ? f.plus(e, yIm) : e);
  const P = Array.from({ length: parts }, (_, k) => k);
  /** x_i -= L[row, j] x_j for two rows of the small triangle; `at` = address of the entry */
  const eliminate = (to: Loc[], at: Ex, from: Loc[]): void => {
    if (!cx) { f.let(to[0]!, minus(to[0]!, mul(el(at), from[0]!))); return; }
    f.let(to[0]!, plus(minus(to[0]!, mul(el(at), from[0]!)), mul(el(f.plus(at, part)), from[1]!)));
    f.let(to[1]!, minus(minus(to[1]!, mul(el(at), from[1]!)), mul(el(f.plus(at, part)), from[0]!)));
  };
  const setColumns = (w: number): void => { f.let(A[0]!, f.plus(L0, f.shl(f.times(c, m), 2))); for (let k = 1; k < w; k++) f.let(A[k]!, f.plus(A[k - 1]!, f.shl(m, 2))); };
  const entry = (k: number, row: number): Ex => f.plus(A[k]!, f.shl(f.plus(c, row), 2));
  /** w columns from c, all rows behind them */
  const columns = (w: number): void => {
    setColumns(w);
    const top = (i: number, k: number): Ex => tim(f.plus(pT, f.shl(f.plus(c, i), yS)), k);
    for (let i = 0; i < w; i++) for (const k of P) f.let(x[i]![k]!, load(top(i, k)));
    f.let(r, f.plus(c, w)); f.let(pt, f.plus(pT, f.shl(r, yS)));
    const span = (body: () => void): void => {
      f.let(pl, f.shl(r, 2)); f.let(rEnd, f.shl(m, 2));
      f.while(f.lt(pl, rEnd), () => { body(); f.let(pl, f.plus(pl, 4 * lane)); f.let(pt, f.plus(pt, lane * one)); });
    };
    if (!back) {
      for (let j = 0; j < w; j++) for (let i = j + 1; i < w; i++) eliminate(x[i]!, entry(j, i), x[j]!);
      for (let i = 0; i < w; i++) for (const k of P) { store(top(i, k), x[i]![k]!); f.let(X[i]![k]!, q === 1 ? f.splat(x[i]![k]!) : x[i]![k]!); }
      span(() => {
        for (const k of P) f.let(t[k]!, f.lv(tim(pt, k)));
        for (let j = 0; j < w; j++) {
          for (const k of P) f.let(l[k]!, many(im(f.plus(A[j]!, pl), k)));
          const [xr, xi] = X[j]!;
          if (!cx) f.let(t[0]!, f.vs(t[0]!, f.vm(l[0]!, xr!)));
          else { f.let(t[0]!, f.va(f.vs(t[0]!, f.vm(l[0]!, xr!)), f.vm(l[1]!, xi!))); f.let(t[1]!, f.vs(f.vs(t[1]!, f.vm(l[0]!, xi!)), f.vm(l[1]!, xr!))); }
        }
        for (const k of P) f.sv(tim(pt, k), t[k]!);
      });
      return;
    }
    for (let i = 0; i < w; i++) for (const k of P) f.let(X[i]![k]!, f.zero());
    span(() => {
      for (const k of P) f.let(t[k]!, f.lv(tim(pt, k)));
      for (let j = 0; j < w; j++) {
        for (const k of P) f.let(l[k]!, many(im(f.plus(A[j]!, pl), k)));
        const [xr, xi] = X[j]!;
        if (!cx) f.let(xr!, f.va(xr!, f.vm(l[0]!, t[0]!)));
        else { f.let(xr!, f.vs(f.va(xr!, f.vm(l[0]!, t[0]!)), f.vm(l[1]!, t[1]!))); f.let(xi!, f.va(f.va(xi!, f.vm(l[0]!, t[1]!)), f.vm(l[1]!, t[0]!))); }
      }
    });
    const sum = (v: Loc): Ex => (q === 1 ? f.fa(f.fa(f.lane(v, 0), f.lane(v, 1)), f.fa(f.lane(v, 2), f.lane(v, 3))) : v);
    for (let j = w - 1; j >= 0; j--) {
      for (const k of P) f.let(x[j]![k]!, minus(x[j]![k]!, sum(X[j]![k]!)));
      for (let i = j + 1; i < w; i++) eliminate(x[j]!, entry(j, i), x[i]!);
      for (const k of P) store(top(j, k), x[j]![k]!);
    }
  };
  const pass = (): void => {
    if (!back) {
      f.for(c, 0, f.and(nc, -4), 4, () => columns(4));
      f.for(c, f.and(nc, -4), nc, 1, () => columns(1));
    } else {
      f.let(c, nc);
      f.while(f.and(c, 3), () => { f.let(c, f.minus(c, 1)); columns(1); });
      f.while(c, () => { f.let(c, f.minus(c, 4)); columns(4); });
    }
  };
  const node = (): void => {
    f.let(fc, f.li(f.plus(pStart, f.shl(s, 2)))); f.let(nc, f.minus(f.li(f.plus(pStart, f.shl(s, 2)), 4), fc));
    f.let(a, f.li(f.plus(pSp, f.shl(s, 2)))); f.let(m, f.minus(f.li(f.plus(pSp, f.shl(s, 2)), 4), a));
    f.let(rows, f.plus(pSi, f.shl(a, 2)));
    f.let(L0, f.plus(pL, f.shl(f.li(f.plus(pLp, f.shl(s, 2))), cx ? 3 : 2))); f.let(part, f.shl(f.times(m, nc), 2));
    f.let(y0, f.plus(pY, f.shl(fc, yS)));
    f.let(rEnd, f.shl(nc, yS));
    if (!back) {
      for (const k of P) {
        f.for(r, 0, rEnd, one, () => store(tim(f.plus(pT, r), k), load(yim(f.plus(y0, r), k))));
        f.for(r, rEnd, f.shl(m, yS), 16, () => f.sv(tim(f.plus(pT, r), k), f.zero()));
      }
      pass();
      f.let(rEnd, f.shl(nc, yS));
      for (const k of P) f.for(r, 0, rEnd, one, () => store(yim(f.plus(y0, r), k), load(tim(f.plus(pT, r), k))));
      f.let(b, f.plus(pT, f.shl(nc, yS)));
      f.for(r, nc, m, 1, () => {
        f.let(a, f.plus(pY, f.shl(f.li(f.plus(rows, f.shl(r, 2))), yS)));
        for (const k of P) store(yim(a, k), plus(load(yim(a, k)), load(tim(b, k))));
        f.let(b, f.plus(b, one));
      });
    } else {
      f.let(a, f.plus(pD, f.shl(fc, 2)));
      f.for(r, 0, rEnd, one, () => {
        for (const k of P) f.let(x[0]![k]!, load(yim(f.plus(y0, r), k)));
        if (!cx) store(f.plus(pT, r), mul(x[0]![0]!, el(a)));
        else {
          const di = f.plus(a, f.shl(n, 2));
          store(f.plus(pT, r), minus(mul(x[0]![0]!, el(a)), mul(x[0]![1]!, el(di))));
          store(f.plus(f.plus(pT, r), tIm), plus(mul(x[0]![0]!, el(di)), mul(x[0]![1]!, el(a))));
        }
        f.let(a, f.plus(a, 4));
      });
      f.let(b, f.plus(pT, f.shl(nc, yS)));
      f.for(r, nc, m, 1, () => {
        f.let(a, f.plus(pY, f.shl(f.li(f.plus(rows, f.shl(r, 2))), yS)));
        for (const k of P) store(tim(b, k), load(yim(a, k)));
        f.let(b, f.plus(b, one));
      });
      if (q === 1) for (const k of P) f.sv(tim(b, k), f.zero());   // rows behind the last one count nothing
      pass();
      f.let(rEnd, f.shl(nc, yS));
      for (const k of P) f.for(r, 0, rEnd, one, () => store(yim(f.plus(y0, r), k), load(tim(f.plus(pT, r), k))));
    }
  };
  if (!back) f.for(s, 0, nsuper, 1, node);
  else { f.let(s, nsuper); f.while(s, () => { f.let(s, f.minus(s, 1)); node(); }); }
  return f;
}

const modules: Array<WebAssembly.Module | undefined> = [undefined, undefined];
const moduleOf = (cx: boolean): WebAssembly.Module => (modules[Number(cx)] ??= new WebAssembly.Module(buildModule([buildSweep(cx, 1, false), buildSweep(cx, 1, true), buildSweep(cx, 4, false), buildSweep(cx, 4, true)]) as BufferSource));

/** Solve kernels over `bytes` of memory, which also holds the factor. */
export function solveKernels(bytes: number, cx: boolean): { buf: ArrayBuffer; ex: SolveKernels } {
  if (!simd32()) { const buf = new ArrayBuffer(bytes); return { buf, ex: scalarSolve(buf, cx) }; }
  const memory = new WebAssembly.Memory({ initial: Math.ceil(bytes / 65536) });
  return { buf: memory.buffer as ArrayBuffer, ex: new WebAssembly.Instance(moduleOf(cx), { env: { memory } }).exports as unknown as SolveKernels };
}

/** The same sweeps in JavaScript. */
function scalarSolve(buf: ArrayBuffer, cx: boolean): SolveKernels {
  const H = new Float32Array(buf), I = new Int32Array(buf), U = new Uint32Array(buf);
  const sweep = (q: number, back: boolean): Sweep => (bL, bD, bY, _t, bStart, bSp, bSi, bLp, n, nsuper, _tIm, bYIm) => {
    const Y = bY >> 2, D = bD >> 2, St = bStart >> 2, Sp = bSp >> 2, Si = bSi >> 2, Lp = bLp >> 2, yi = bYIm >> 2, base = bL / 4;
    for (let z = 0; z < nsuper; z++) {
      const s = back ? nsuper - 1 - z : z, f = I[St + s]!, nc = I[St + s + 1]! - f, r0 = Si + I[Sp + s]!, m = I[Sp + s + 1]! - I[Sp + s]!, L0 = base + U[Lp + s]! * (cx ? 2 : 1), part = m * nc;
      for (let u = 0; u < nc; u++) {
        const c = back ? nc - 1 - u : u, l = L0 + c * m, j = Y + (f + c) * q;
        for (let k = 0; k < q; k++) {
          let a = H[j + k]!, b = cx ? H[j + yi + k]! : 0;
          if (!back) {
            if (a === 0 && b === 0) continue;
            for (let r = c + 1; r < m; r++) { const e = H[l + r]!, t = Y + I[r0 + r]! * q + k; if (!cx) H[t] = H[t]! - e * a; else { const g = H[l + part + r]!; H[t] = H[t]! - (e * a - g * b); H[t + yi] = H[t + yi]! - (e * b + g * a); } }
          } else {
            const d = H[D + f + c]!;
            if (!cx) a *= d; else { const g = H[D + n + f + c]!, v = a * d - b * g; b = a * g + b * d; a = v; }
            for (let r = c + 1; r < m; r++) { const e = H[l + r]!, t = Y + I[r0 + r]! * q + k; if (!cx) a -= e * H[t]!; else { const g = H[l + part + r]!, v = H[t]!, w = H[t + yi]!; a -= e * v - g * w; b -= e * w + g * v; } }
            H[j + k] = a; if (cx) H[j + yi + k] = b;
          }
        }
      }
    }
  };
  return { fwd1: sweep(1, false), bwd1: sweep(1, true), fwd4: sweep(4, false), bwd4: sweep(4, true) };
}
