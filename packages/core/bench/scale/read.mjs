// SPDX-License-Identifier: GPL-3.0-or-later
// Matrix files of the solver studies: 4 bytes length, a JSON head {meta, arrays: [name, type, length]}, then the arrays,
// each from a multiple of 8 bytes. Patterns are full and symmetric (both triangles), rows in increasing order.
import { openSync, writeSync, readSync, closeSync, fstatSync } from 'node:fs';

const TYPES = { Int32Array, Float64Array, Float32Array };
export function writeMatrix(file, meta, arrays) {
  const list = Object.entries(arrays).map(([k, a]) => [k, a.constructor.name, a.length]);
  let head = Buffer.from(JSON.stringify({ meta, arrays: list })); while ((head.length + 4) % 8) head = Buffer.concat([head, Buffer.from(' ')]);
  const fd = openSync(file, 'w'), len = Buffer.alloc(4); len.writeUInt32LE(head.length); writeSync(fd, len); writeSync(fd, head);
  for (const a of Object.values(arrays)) { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); for (let o = 0; o < b.length; o += 2 ** 28) writeSync(fd, b.subarray(o, o + 2 ** 28)); if (b.length % 8) writeSync(fd, Buffer.alloc(8 - (b.length % 8))); }
  closeSync(fd);
}
/** {meta, pat: {n, nnz, rowptr, colidx}, re?, im?, b?, bi?, xyz?, perm} */
export function readMatrix(file) {
  const fd = openSync(file, 'r'), len = Buffer.alloc(4); readSync(fd, len); const head = Buffer.alloc(len.readUInt32LE()); readSync(fd, head);
  const { meta, arrays } = JSON.parse(String(head)), out = { meta }; let at = 4 + head.length;
  for (const [k, t, n] of arrays) { const a = new TYPES[t](n), b = Buffer.from(a.buffer); for (let o = 0; o < b.length; o += 2 ** 28) readSync(fd, b, o, Math.min(2 ** 28, b.length - o), at + o); at += Math.ceil(a.byteLength / 8) * 8; out[k] = a; }
  if (at > fstatSync(fd).size) throw new Error(`${file} is cut short`);
  closeSync(fd); out.pat = { n: meta.n, nnz: meta.nnz, rowptr: out.rowptr, colidx: out.colidx }; return out;
}
