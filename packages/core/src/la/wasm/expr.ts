// SPDX-License-Identifier: GPL-3.0-or-later
// A small expression layer over the WebAssembly encoder (./encoder.mjs): locals, expressions and loops for the 32 bit
// kernels (./front32.ts, ./solve32.ts). An expression is a number (i32 constant), a local or a function that emits code.
// Addresses are i32, compared as unsigned numbers, so a memory may reach 4 GB.
import { Fn, I32, V128, uleb } from './encoder.mjs';

export const F32 = 0x7d;
export class Loc { readonly i: number; constructor(i: number) { this.i = i; } }
export type Ex = number | Loc | (() => void);

const SIMD = { add: 228, sub: 229, mul: 230 } as const;

export class Asm extends Fn {
  constructor(name: string, params: number, results: number[] = []) { super(name, Array.from({ length: params }, () => I32), results); }
  p(i: number): Loc { return new Loc(i); }
  e(x: Ex): this { if (typeof x === 'number') this.i32(x); else if (x instanceof Loc) this.get(x.i); else x(); return this; }
  private bin(op: number[], a: Ex, b: Ex): Ex { return () => { this.e(a).e(b).op(...op); }; }
  private one(type: number, x?: Ex): Loc { const l = new Loc(this.local(type)); if (x !== undefined) this.let(l, x); return l; }
  int(x?: Ex): Loc { return this.one(I32, x); }
  f32(x?: Ex): Loc { return this.one(F32, x); }
  v(x?: Ex): Loc { return this.one(V128, x); }
  let(l: Loc, x: Ex): void { this.e(x).set(l.i); }
  plus(a: Ex, b: Ex): Ex { return b === 0 ? a : this.bin([0x6a], a, b); }
  minus(a: Ex, b: Ex): Ex { return this.bin([0x6b], a, b); }
  times(a: Ex, b: Ex): Ex { return this.bin([0x6c], a, b); }
  shl(a: Ex, n: number): Ex { return n ? this.bin([0x74], a, n) : a; }
  and(a: Ex, n: number): Ex { return this.bin([0x71], a, n); }
  lt(a: Ex, b: Ex): Ex { return this.bin([0x49], a, b); }   // unsigned
  max(a: Ex, b: Ex): Ex { return () => { this.e(a).e(b); this.e(a).e(b).op(0x4b); this.op(0x1b); }; }   // select
  min(a: Ex, b: Ex): Ex { return () => { this.e(a).e(b); this.e(a).e(b).op(0x49); this.op(0x1b); }; }
  li(addr: Ex, off = 0): Ex { return () => { this.e(addr).op(0x28, 2, ...uleb(off)); }; }
  si(addr: Ex, x: Ex, off = 0): void { this.e(addr).e(x).op(0x36, 2, ...uleb(off)); }
  // scalar f32
  lf(addr: Ex, off = 0): Ex { return () => { this.e(addr).op(0x2a, 2, ...uleb(off)); }; }
  sf(addr: Ex, x: Ex, off = 0): void { this.e(addr).e(x).op(0x38, 2, ...uleb(off)); }
  cf(x: number): Ex { return () => { this.op(0x43, ...new Uint8Array(new Float32Array([x]).buffer)); }; }
  fa(a: Ex, b: Ex): Ex { return this.bin([0x92], a, b); }
  fs(a: Ex, b: Ex): Ex { return this.bin([0x93], a, b); }
  fm(a: Ex, b: Ex): Ex { return this.bin([0x94], a, b); }
  fd(a: Ex, b: Ex): Ex { return this.bin([0x95], a, b); }
  flt(a: Ex, b: Ex): Ex { return this.bin([0x5d], a, b); }
  fabs(a: Ex): Ex { return () => { this.e(a).op(0x8b); }; }
  fsqrt(a: Ex): Ex { return () => { this.e(a).op(0x91); }; }
  // f32x4
  lv(addr: Ex, off = 0): Ex { return () => { this.e(addr).op(0xfd, 0, 2, ...uleb(off)); }; }
  sv(addr: Ex, x: Ex, off = 0): void { this.e(addr).e(x).op(0xfd, 11, 2, ...uleb(off)); }
  /** one f32 from memory in all lanes */
  ls(addr: Ex, off = 0): Ex { return () => { this.e(addr).op(0xfd, 9, 2, ...uleb(off)); }; }
  splat(x: Ex): Ex { return () => { this.e(x).op(0xfd, 19); }; }
  lane(x: Ex, k: number): Ex { return () => { this.e(x).op(0xfd, 31, k); }; }
  zero(): Ex { return () => { this.vzero(); }; }
  va(a: Ex, b: Ex): Ex { return this.bin([0xfd, ...uleb(SIMD.add)], a, b); }
  vs(a: Ex, b: Ex): Ex { return this.bin([0xfd, ...uleb(SIMD.sub)], a, b); }
  vm(a: Ex, b: Ex): Ex { return this.bin([0xfd, ...uleb(SIMD.mul)], a, b); }
  // control
  while(cond: Ex, body: () => void): void { this.block().loop(); this.e(cond).op(0x45).brIf(1); body(); this.br(0).end().end(); }
  /** i from `from` (kept when null) while i < to */
  for(i: Loc, from: Ex | null, to: Ex, step: Ex, body: () => void): void { if (from !== null) this.let(i, from); this.while(this.lt(i, to), () => { body(); this.let(i, this.plus(i, step)); }); }
  if(cond: Ex, then: () => void, other?: () => void): void { this.e(cond).op(0x04, 0x40); then(); if (other) { this.op(0x05); other(); } this.end(); }
  call(index: number, ...args: Ex[]): void { for (const a of args) this.e(a); this.op(0x10, ...uleb(index)); }
}
