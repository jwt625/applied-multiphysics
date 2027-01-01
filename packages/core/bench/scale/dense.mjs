// SPDX-License-Identifier: GPL-3.0-or-later
// Prototype of a cache-blocked LDL^T of a dense front (DevLog-100, job 0C), built with the encoder of the engine: packed
// panels, a tile of 4 target columns by NV vectors of rows held in registers, a recursive panel. Real or complex symmetric
// (split re / im), 64 or 32 bit, with or without fused multiply-add (relaxed SIMD). For measurements, not for the engine.
// The front is column-major with `ld` rows, ld a multiple of MR, and up to 4 spare columns; only its lower triangle
// means anything, the upper one is overwritten with rubbish.
import { Fn, buildModule, I32, V128, uleb } from '../../src/la/wasm/encoder.mjs';

const OPS = {
  64: { load: [0, 3], store: [11, 3], splat: [10, 3], add: 240, sub: 241, mul: 242, madd: 0x107, nmadd: 0x108, size: 8, lanes: 2 },
  32: { load: [0, 2], store: [11, 2], splat: [9, 2], add: 228, sub: 229, mul: 230, madd: 0x105, nmadd: 0x106, size: 4, lanes: 4 },
};
const range = (n) => Array.from({ length: n }, (_, i) => i);

function emitter(f, bits, fma) {
  const O = OPS[bits], e = {
    O,
    load: (p, off = 0) => f.get(p).op(0xfd, ...uleb(O.load[0]), O.load[1], ...uleb(off)),
    splat: (p, off = 0) => f.get(p).op(0xfd, ...uleb(O.splat[0]), O.splat[1], ...uleb(off)),
    /** the value is on the stack above the address */
    store: (off = 0) => f.op(0xfd, ...uleb(O.store[0]), O.store[1], ...uleb(off)),
    bin: (o) => f.op(0xfd, ...uleb(O[o])),
    /** c = c + a b, or c - a b */
    acc: (c, a, b, minus = false) => {
      if (fma) { f.get(a).get(b).get(c); e.bin(minus ? 'nmadd' : 'madd'); } else { f.get(c).get(a).get(b); e.bin('mul'); e.bin(minus ? 'sub' : 'add'); }
      return f.set(c);
    },
    /** n times (n > 0 is not assumed) */
    times: (n, body) => { f.block().loop(); f.get(n).op(0x45).brIf(1); body(); f.get(n).i32(1).sub().set(n); f.br(0).end().end(); },
    step: (p, by) => f.get(p).i32(by).add().set(p),
  };
  return e;
}

/** C -= A B on a tile of 4 columns and nv vectors of rows. Complex: the imaginary part of C lies dI bytes behind. */
function tile(bits, cplx, fma, nv) {
  const f = new Fn('tile', [I32, I32, I32, I32, I32, I32]), [pA, pB, pC, ldc, kc, dI] = range(6), E = emitter(f, bits, fma), np = cplx ? 2 : 1, S = E.O.size;
  const acc = range(np).map(() => range(4).map(() => range(nv).map(() => f.local(V128)))), a = range(np).map(() => range(nv).map(() => f.local(V128))), b = range(np).map(() => f.local(V128)), q = f.local(I32);
  E.times(kc, () => {
    a.flat().forEach((v, i) => { E.load(pA, 16 * i); f.set(v); });
    for (let j = 0; j < 4; j++) {
      b.forEach((v, p) => { E.splat(pB, S * (np * j + p)); f.set(v); });
      for (let v = 0; v < nv; v++) {
        E.acc(acc[0][j][v], a[0][v], b[0]);
        if (cplx) { E.acc(acc[0][j][v], a[1][v], b[1], true); E.acc(acc[1][j][v], a[0][v], b[1]); E.acc(acc[1][j][v], a[1][v], b[0]); }
      }
    }
    E.step(pA, 16 * nv * np); E.step(pB, 4 * S * np);
  });
  for (let p = 0; p < np; p++) {
    f.get(pC); if (p) f.get(dI).add(); f.set(q);
    for (let j = 0; j < 4; j++) {
      for (let v = 0; v < nv; v++) { f.get(q); E.load(q, 16 * v); f.get(acc[p][j][v]); E.bin('sub'); E.store(16 * v); }
      if (j < 3) f.get(q).get(ldc).add().set(q);
    }
  }
  return f;
}

/** n tiles below each other */
function column(nv) {
  const f = new Fn('column', [I32, I32, I32, I32, I32, I32, I32, I32]), [pA, pB, pC, ldc, kc, dI, n, strideA] = range(8);
  f.block().loop(); f.get(n).op(0x45).brIf(1);
  f.get(pA).get(pB).get(pC).get(ldc).get(kc).get(dI).op(0x10, 0);
  f.get(pA).get(strideA).add().set(pA); f.get(pC).i32(16 * nv).add().set(pC); f.get(n).i32(1).sub().set(n);
  f.br(0).end().end();
  return f;
}

/** rows of the panel in strips of nv vectors: strip after strip, in it column after column (re, then im) */
function packA(bits, cplx, nv) {
  const f = new Fn('packA', [I32, I32, I32, I32, I32, I32]), [src, ld, kc, n, dst, dI] = range(6), E = emitter(f, bits, false), p = f.local(I32), c = f.local(I32), r = f.local(I32);
  E.times(n, () => {
    f.get(src).set(p); f.get(kc).set(c);
    E.times(c, () => {
      for (let v = 0; v < nv; v++) { f.get(dst); E.load(p, 16 * v); E.store(16 * v); }
      if (cplx) { f.get(p).get(dI).add().set(r); for (let v = 0; v < nv; v++) { f.get(dst); E.load(r, 16 * v); E.store(16 * (nv + v)); } }
      E.step(dst, 16 * nv * (cplx ? 2 : 1)); f.get(p).get(ld).add().set(p);
    });
    E.step(src, 16 * nv);
  });
  return f;
}

/** D L^T of 4 target columns. Real: 4 values per source column; complex: 4 pairs. */
function packB(bits, cplx) {
  const f = new Fn('packB', [I32, I32, I32, I32, I32, I32]), [src, ld, kc, pD, dst, dI] = range(6), E = emitter(f, bits, false), S = E.O.size, nv = 4 / E.O.lanes;
  const d = f.local(V128), g = f.local(V128), x = f.local(V128), y = f.local(V128), re = f.local(V128), im = f.local(V128), r = f.local(I32);
  const shuffle = (lanes) => f.op(0xfd, 0x0d, ...lanes), zip = (hi) => range(E.O.lanes / 2).flatMap((i) => { const l = i + (hi ? E.O.lanes / 2 : 0); return [...range(S).map((b) => l * S + b), ...range(S).map((b) => 16 + l * S + b)]; });
  E.times(kc, () => {
    E.splat(pD, 0); f.set(d);
    if (!cplx) for (let v = 0; v < nv; v++) { f.get(dst); E.load(src, 16 * v); f.get(d); E.bin('mul'); E.store(16 * v); }
    else {
      E.splat(pD, S); f.set(g); f.get(src).get(dI).add().set(r);
      for (let v = 0; v < nv; v++) {
        E.load(src, 16 * v); f.set(x); E.load(r, 16 * v); f.set(y);
        f.get(x).get(d); E.bin('mul'); f.get(y).get(g); E.bin('mul'); E.bin('sub'); f.set(re);
        f.get(x).get(g); E.bin('mul'); f.get(y).get(d); E.bin('mul'); E.bin('add'); f.set(im);
        f.get(dst).get(re).get(im); shuffle(zip(false)); E.store(32 * v);
        f.get(dst).get(re).get(im); shuffle(zip(true)); E.store(32 * v + 16);
      }
    }
    E.step(dst, 4 * S * (cplx ? 2 : 1)); E.step(pD, S * (cplx ? 2 : 1)); f.get(src).get(ld).add().set(src);
  });
  return f;
}

/** x -= w y on n vectors; the weight (pair) is at pW */
function axpy(bits, cplx, fma) {
  const f = new Fn('axpy', [I32, I32, I32, I32, I32]), [pX, pY, pW, n, dI] = range(5), E = emitter(f, bits, fma), S = E.O.size;
  const w = f.local(V128), u = f.local(V128), x = f.local(V128), y = f.local(V128), z = f.local(V128), t = f.local(V128), xi = f.local(I32), yi = f.local(I32);
  E.splat(pW); f.set(w); if (cplx) { E.splat(pW, S); f.set(u); f.get(pX).get(dI).add().set(xi); f.get(pY).get(dI).add().set(yi); }
  E.times(n, () => {
    E.load(pX); f.set(x); E.load(pY); f.set(y); E.acc(x, y, w, true);
    if (cplx) { E.load(xi); f.set(t); E.load(yi); f.set(z); E.acc(x, z, u); E.acc(t, y, u, true); E.acc(t, z, w, true); f.get(xi).get(t); E.store(); E.step(xi, 16); E.step(yi, 16); }
    f.get(pX).get(x); E.store(); E.step(pX, 16); E.step(pY, 16);
  });
  return f;
}
/** x = w x on n vectors */
function scale(bits, cplx) {
  const f = new Fn('scale', [I32, I32, I32, I32]), [pX, pW, n, dI] = range(4), E = emitter(f, bits, false), w = f.local(V128), u = f.local(V128), x = f.local(V128), y = f.local(V128), xi = f.local(I32);
  E.splat(pW); f.set(w); if (cplx) { E.splat(pW, E.O.size); f.set(u); f.get(pX).get(dI).add().set(xi); }
  E.times(n, () => {
    E.load(pX); f.set(x);
    if (!cplx) { f.get(pX).get(x).get(w); E.bin('mul'); E.store(); } else {
      E.load(xi); f.set(y);
      f.get(pX).get(x).get(w); E.bin('mul'); f.get(y).get(u); E.bin('mul'); E.bin('sub'); E.store();
      f.get(xi).get(x).get(u); E.bin('mul'); f.get(y).get(w); E.bin('mul'); E.bin('add'); E.store(); E.step(xi, 16);
    }
    E.step(pX, 16);
  });
  return f;
}
/** arithmetic in registers only, 20 chains: the most one core can do through this instruction set. Flops: n * 20 * lanes, twice that with fma */
function peak(bits, fma) {
  const f = new Fn('peak', [I32, I32]), [p, n] = range(2), E = emitter(f, bits, fma), c = range(20).map(() => f.local(V128)), a = f.local(V128), b = f.local(V128);
  E.splat(p); f.set(a); E.splat(p, E.O.size); f.set(b);
  E.times(n, () => c.forEach((v, i) => { if (fma) E.acc(v, a, b); else { f.get(v).get(i % 2 ? a : b); E.bin(i % 2 ? "mul" : "add"); f.set(v); } }));
  f.get(p).get(c[0]); for (let i = 1; i < 20; i++) { f.get(c[i]); E.bin('add'); } E.store(16);
  return f;
}

const modules = new Map();
function compiled(bits, cplx, fma, nv) {
  const k = `${bits}${cplx}${fma}${nv}`; if (!modules.has(k)) modules.set(k, new WebAssembly.Module(buildModule([tile(bits, cplx, fma, nv), column(nv), packA(bits, cplx, nv), packB(bits, cplx), axpy(bits, cplx, fma), scale(bits, cplx), peak(bits, fma)])));
  return modules.get(k);
}

export class DenseFront {
  /** maxFront: rows of the largest front. nb: width of a panel. */
  constructor(maxFront, { bits = 64, cplx = false, fma = false, nb = 128, nv = cplx ? 2 : 4, base = 8, memory = null } = {}) {
    const S = bits / 8, lanes = 16 / S, MR = nv * lanes, np = cplx ? 2 : 1, ld = this.pad(maxFront, MR), T = bits === 64 ? Float64Array : Float32Array;
    Object.assign(this, { bits, cplx, fma, nb, base, S, lanes, MR, np });
    const front = ld * (maxFront + 4) * S, A = (ld + MR) * nb * S * np, B = 4 * nb * S * np, D = (maxFront + 8) * S * np;
    this.pD = front * np; this.pB = this.pD + D + 64; this.pB -= this.pB % 16; this.pA = this.pB + B + 64; this.pA -= this.pA % 16; this.pW = this.pA + A + 64; this.pW -= this.pW % 16;
    const bytes = this.pW + 128; this.bytes = bytes;
    this.memory = memory ?? new WebAssembly.Memory({ initial: Math.ceil(bytes / 65536) });
    this.ex = new WebAssembly.Instance(compiled(bits, cplx, fma, nv), { env: { memory: this.memory } }).exports;
    const b = this.memory.buffer; this.F = new T(b, 0, front / S); this.FI = cplx ? new T(b, front, front / S) : null; this.dI = cplx ? front : 0;
    this.D = new T(b, this.pD, D / S); this.W = new T(b, this.pW, 16);
  }
  pad(m, MR = this.MR) { return Math.ceil(m / MR) * MR; }

  /** targets [j0, j1) -= sources [k0, k0 + kc), rows from j0 down, lower triangle. spare: the columns behind j1 may be overwritten */
  update(ld, k0, kc, j0, j1, spare) {
    const { ex, S, MR, np, pA, pB, pD, dI, F, FI } = this, lb = ld * S, s0 = Math.floor(j0 / MR), strips = ld / MR - s0, strideA = MR * S * np * kc;
    ex.packA((k0 * ld + s0 * MR) * S, lb, kc, strips, pA, dI);
    for (let j = j0; j < j1; j += 4) {
      const live = !spare && j + 4 > j1, a = j1 * ld, b = (j + 4) * ld;
      const keep = live ? [F.slice(a, b), FI?.slice(a, b)] : null;
      ex.packB((k0 * ld + j) * S, lb, kc, pD + k0 * S * np, pB, dI);
      const s = Math.floor(j / MR);
      ex.column(pA + (s - s0) * strideA, pB, (j * ld + s * MR) * S, lb, kc, dI, ld / MR - s, strideA);
      if (keep) { F.set(keep[0], a); if (FI) FI.set(keep[1], a); }
    }
  }
  /** columns [k0, k1), all earlier ones already applied. Returns false on a pivot that is not finite. */
  panel(ld, k0, k1, tau, st) {
    if (k1 - k0 > this.base) {
      let h = this.base; while (2 * h < k1 - k0) h *= 2;
      if (!this.panel(ld, k0, k0 + h, tau, st)) return false;
      this.update(ld, k0, h, k0 + h, k1, false);
      return this.panel(ld, k0 + h, k1, tau, st);
    }
    const { ex, F, FI, D, W, S, lanes, pW, dI, cplx } = this;
    for (let c = k0; c < k1; c++) {
      const cb = c * ld, r0 = c - (c % lanes), n = (ld - r0) / lanes;
      let d = F[cb + c], e = cplx ? FI[cb + c] : 0;
      const mag = cplx ? Math.hypot(d, e) : Math.abs(d);
      if (!(mag >= tau)) { if (!Number.isFinite(mag)) return false; st.perturbed++; if (mag === 0) d = tau; else { d *= tau / mag; e *= tau / mag; } }
      if (d < 0) st.negative++;
      if (cplx) { D[2 * c] = d; D[2 * c + 1] = e; const q = d * d + e * e; W[0] = d / q; W[1] = -e / q; } else { D[c] = d; W[0] = 1 / d; }
      ex.scale((cb + r0) * S, pW, n, dI);
      F[cb + c] = 1; if (cplx) FI[cb + c] = 0;
      for (let t = c + 1; t < k1; t++) {
        const l = F[cb + t], tb = t * ld, q0 = t - (t % lanes);
        if (cplx) { const li = FI[cb + t]; W[0] = l * d - li * e; W[1] = l * e + li * d; } else W[0] = l * d;
        ex.axpy((tb + q0) * S, (cb + q0) * S, pW, (ld - q0) / lanes, dI);
      }
    }
    return true;
  }
  /** LDL^T of the first nc columns of the m x m front (ld = pad(m)) and the update of the rest. Pivots in D[0 .. nc). */
  front(m, nc, tau, st) {
    const ld = this.pad(m), { nb } = this;
    for (let k = 0; k < nc; k += nb) {
      const k1 = Math.min(nc, k + nb);
      if (!this.panel(ld, k, k1, tau, st)) return false;
      if (k1 < m) this.update(ld, k, k1 - k, k1, m, true);
    }
    return true;
  }
}
