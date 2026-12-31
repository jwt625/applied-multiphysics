// SPDX-License-Identifier: GPL-3.0-or-later
// Import of an outline into a polygon feature (DevLog-097): points as text from a spreadsheet, the paths of an SVG file,
// LINE and LWPOLYLINE of a DXF file. Pure and without a library: the text is untrusted data, read character by character
// once; nothing in it is run, fetched or shown as markup. The unit is never read from the file: the caller asks for it.
// Curves become straight pieces whose points lie on the curve; no piece is further from it than the stated tolerance.

import { orient2d } from 'robust-predicates';
import { dimEq, parseUnit } from '@amp/core/units';
import { distPointSegment, pointInPolygon, polygonArea } from './polygon.mjs';
import { atan2, hyp2, sinCos } from './detmath.ts';
import type { Vec2 } from './curves.ts';

export type OutlineFormat = 'points' | 'svg' | 'dxf';
export interface OutlineOptions {
  /** unit of the numbers in the text: a unit of length such as 'um'. Ask for it, do not guess it */
  unit: string;
  /** default: seen from the text (outlineFormat) */
  format?: OutlineFormat;
  /** points only: what a comma inside a number means, for texts where it can be read in two ways ('1,234') */
  comma?: 'decimal' | 'thousands';
  /** svg, dxf: largest distance between a curve and its straight pieces, in `unit`; default 1/1000 of the larger side of the outline */
  tolerance?: number;
}
export interface Outline {
  /** id of the path in the file, or 'path 2', 'path 2, part 3', 'outline' */
  name: string;
  /** corners in the order of the file, first one not repeated at the end; numbers in the unit of the caller */
  points: Vec2[];
  direction: 'counter-clockwise' | 'clockwise';
  /** what was done to it, for the person who imports: closed, double points left out, curves flattened */
  notes: string[];
  /** index of the smallest outline of this import around it (a hole: subtract it with a difference), or null */
  inside: number | null;
}
export type OutlineResult =
  | { ok: true; format: OutlineFormat; outlines: Outline[]; /** parts of the file that were not read, with the reason */ left: Array<{ name: string; reason: string }>; notes: string[] }
  | { ok: false; reason: string; /** line of the text, from 1 */ line?: number };

/** most characters of a text, and most corners of one outline */
export const MAX_OUTLINE_TEXT = 5e6, MAX_OUTLINE_POINTS = 5000;

class Refused extends Error { line: number | undefined; constructor(message: string, line?: number) { super(message); this.line = line; } }
const no = (m: string, line?: number): never => { throw new Refused(m, line); };
/** a piece of the text for a message: short, one line, printable */
const cite = (s: string) => { const t = s.replace(/[^\x20-\x7e\u00a1-\uffff]/g, ' ').trim(); return `'${t.length > 24 ? `${t.slice(0, 24)}...` : t}'`; };

export function outlineFormat(text: string): OutlineFormat {
  const head = text.slice(0, 4000);
  if (/<(?:\?xml|!--|!DOCTYPE|svg|path|g)\b|<!--/i.test(head) || /^\s*[Mm]\s*[-+.\d]/.test(head)) return 'svg';
  return /^\s*(?:999[^\n]*\n[^\n]*\n\s*)*0\s*\r?\n\s*SECTION\b/.test(head) || head.startsWith('AutoCAD Binary DXF') ? 'dxf' : 'points';
}

/** Read the outlines of a text; never throws. */
export function readOutline(text: string, o: OutlineOptions): OutlineResult {
  try {
    if (!o.unit) no('choose the unit of the numbers first; it is not taken from the text');
    let dim: ArrayLike<number> | null = null;
    try { dim = parseUnit(o.unit).dim; } catch { /* below */ }
    if (!dim || !dimEq(dim as never, [1, 0, 0, 0, 0])) no(`${cite(o.unit)} is no unit of length; use m, mm, um, nm or inch`);
    if (o.tolerance !== undefined && !(o.tolerance > 0 && Number.isFinite(o.tolerance))) no('the tolerance must be above 0');
    if (text.length > MAX_OUTLINE_TEXT) no(`the text has ${text.length} characters, at most ${MAX_OUTLINE_TEXT} are read`);
    const t = text.replace(/^\ufeff/, '');
    if (!t.trim()) no('the text is empty');
    const format = o.format ?? outlineFormat(t), left: Array<{ name: string; reason: string }> = [], notes: string[] = [], outlines: Outline[] = [];
    if (format === 'points') outlines.push(finish('outline', readPoints(t, o, notes), true, []));
    else {
      const shapes = format === 'svg' ? readSvg(t, left, notes) : readDxf(t, left, notes);
      for (const s of shapes) try { outlines.push(flat(s, o)); } catch (e) { if (!(e instanceof Refused)) throw e; left.push({ name: s.name, reason: e.message }); }
      if (!outlines.length) no(left.length ? left.slice(0, 3).map((l) => `${l.name}: ${l.reason}`).join('; ') : `no outline found: ${format === 'svg' ? 'the text has no path' : 'the file has no LWPOLYLINE and no LINE'}`);
    }
    outlines.forEach((a, i) => {
      let best = Infinity;
      outlines.forEach((b, j) => {
        if (i === j) return;
        const A = Math.abs(polygonArea(b.points));
        if (A > Math.abs(polygonArea(a.points)) && A < best && a.points.every((p) => pointInPolygon(p[0], p[1], b.points))) { best = A; a.inside = j; }
      });
    });
    return { ok: true, format, outlines, left, notes };
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    return { ok: false, reason: e.message, ...(e.line !== undefined ? { line: e.line } : {}) };
  }
}

/** Settings of a polygon feature for an outline: every coordinate as text with its unit, as typed in a table. */
export const outlineSettings = (a: Outline, unit: string): { points: Array<[string, string]> } => ({ points: a.points.map(([x, y]) => [`${x} ${unit}`, `${y} ${unit}`]) });

// ---------------------------------------------------------------- one outline

const extent = (P: readonly Vec2[]): number => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return Math.max(x1 - x0, y1 - y0);
};

/** Checks shared by all formats: double points, closing point, folds, crossings, direction. */
function finish(name: string, raw: Vec2[], closed: boolean, notes: string[]): Outline {
  if (!raw.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) no('a coordinate is not finite');
  const eps = 1e-9 * extent(raw), near = (a: Vec2, b: Vec2) => hyp2(a[0] - b[0], a[1] - b[1]) <= eps, P: Vec2[] = [];
  for (const p of raw) if (!P.length || !near(p, P.at(-1)!)) P.push(p);
  const twice = raw.length - P.length;
  let again = false;
  while (P.length > 1 && near(P[0]!, P.at(-1)!)) { P.pop(); again = true; }
  if (twice) notes.push(`${twice} double ${twice === 1 ? 'point' : 'points'} left out`);
  if (again) notes.push('the last point repeats the first and was left out');
  else if (!closed) notes.push('open in the file: closed by a straight line from the last point to the first');
  const n = P.length;
  if (n < 3) no(`an outline needs at least 3 different points, here ${n}`);
  if (n > MAX_OUTLINE_POINTS) no(`${n} points, at most ${MAX_OUTLINE_POINTS} are taken${notes.some((x) => x.startsWith('curves')) ? '; a larger tolerance gives fewer' : ''}`);
  const at = (i: number) => P[(i + n) % n]!, say = (p: Vec2) => `(${Number(p[0].toPrecision(6))}, ${Number(p[1].toPrecision(6))})`;
  for (let i = 0; i < n; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1);
    if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0 && Math.min(distPointSegment(c[0], c[1], a[0], a[1], b[0], b[1]), distPointSegment(a[0], a[1], b[0], b[1], c[0], c[1])) <= eps) no(`the outline runs back on itself at point ${i + 1} ${say(b)}`);
  }
  // sides sorted by their left end: only those that overlap in x are compared
  const S = P.map((p, i) => { const q = at(i + 1); return { i, p, q, x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), y0: Math.min(p[1], q[1]), y1: Math.max(p[1], q[1]) }; }).sort((a, b) => a.x0 - b.x0);
  for (let k = 0; k < n; k++) for (let l = k + 1; l < n && S[l]!.x0 <= S[k]!.x1 + eps; l++) {
    const [s, t] = S[k]!.i < S[l]!.i ? [S[k]!, S[l]!] : [S[l]!, S[k]!];
    if (t.i - s.i === 1 || t.i - s.i === n - 1 || s.y0 > t.y1 + eps || t.y0 > s.y1 + eps) continue;
    const o = (a: Vec2, b: Vec2, c: Vec2) => Math.sign(orient2d(a[0], a[1], b[0], b[1], c[0], c[1]));
    const cross = o(s.p, s.q, t.p) * o(s.p, s.q, t.q) < 0 && o(t.p, t.q, s.p) * o(t.p, t.q, s.q) < 0;
    const d = (p: Vec2, e: typeof s) => distPointSegment(p[0], p[1], e.p[0], e.p[1], e.q[0], e.q[1]);
    if (cross || Math.min(d(t.p, s), d(t.q, s), d(s.p, t), d(s.q, t)) <= eps) no(`the outline ${cross ? 'crosses' : 'touches'} itself: the side from point ${s.i + 1} ${say(s.p)} and the side from point ${t.i + 1} ${say(t.p)}`);
  }
  const A = polygonArea(P);
  if (Math.abs(A) <= eps * extent(P)) no('all points lie on one line');
  return { name, points: P, direction: A > 0 ? 'counter-clockwise' : 'clockwise', notes, inside: null };
}

// ---------------------------------------------------------------- points as text

const NUMBER = /^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][-+]?\d+)?$/, GROUPED = /^[-+]?[1-9]\d{0,2}(?:,\d{3})+$/;

function readPoints(text: string, o: OutlineOptions, notes: string[]): Vec2[] {
  let rows = text.split(/\r\n|\r|\n/).map((s, i) => ({ n: i + 1, s: s.replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/\u2212/g, '-') })).filter((r) => r.s.trim());
  if (!/^\s*["']?[-+]?[.,]?\d/.test(rows[0]!.s)) { notes.push(`the first line is a header and was left out: ${cite(rows[0]!.s)}`); rows = rows.slice(1); }
  if (!rows.length) no('the text has a header and no points');
  const has = (c: string) => rows.some((r) => r.s.includes(c)), sep = has('\t') ? '\t' : has(';') ? ';' : null;
  const clean = (l: string[]) => { const c = l.map((x) => x.trim().replace(/^(["'])(.*)\1$/, '$2').trim()); while (c.length > 2 && c.at(-1) === '') c.pop(); return c; };
  let cells: string[][];
  if (sep) cells = rows.map((r) => clean(r.s.split(sep)));
  else {
    // a comma is either between the two numbers of a line or inside them; both ways are tried on the whole text
    const byComma = rows.map((r) => clean(r.s.trim().split(/\s*,\s*|\s+/))), bySpace = rows.map((r) => clean(r.s.trim().split(/\s+/)));
    const fits = (l: string[][]) => l.every((c) => c.length === 2 && c.every((x) => NUMBER.test(x)));
    if (fits(byComma) || !has(',')) cells = byComma;
    else if (fits(bySpace)) cells = bySpace;
    else {
      const k = byComma.findIndex((c, i) => !fits([c]) && !fits([bySpace[i]!])), i = k < 0 ? 0 : k, c = byComma[i]!, bad = c.find((x) => !NUMBER.test(x));
      if (bad !== undefined) no(`line ${rows[i]!.n}: ${cite(bad)} is no number`, rows[i]!.n);
      return no(k < 0 ? 'the comma stands between the numbers in some lines and inside them in others; use a semicolon or a tab between x and y' : `line ${rows[i]!.n} has ${c.length} numbers: copy the two columns x and y only; if the comma is a decimal comma, use a semicolon or a tab between x and y`, rows[i]!.n);
    }
  }
  cells.forEach((c, i) => {
    const line = rows[i]!.n;
    if (c.length !== 2) no(`line ${line} has ${c.length} ${c.length === 1 ? 'column' : 'columns'}: two are needed, x and y`, line);
    for (const x of c) if (!NUMBER.test(x) && !GROUPED.test(x)) no(x === '' ? `line ${line}: a number is missing` : /^[-+]?[\d.,]+$/.test(x) ? `line ${line}: ${cite(x)} has more than one point or comma; take the thousands separators out` : `line ${line}: ${cite(x)} is no number${/^[-+]?[\d.,]+\s*[^\d\s]/.test(x) ? '; leave units out, one unit is chosen for all' : ''}`, line);
  });
  const all = cells.flat(), commas = all.filter((x) => x.includes(',')), first = (x: string) => rows[cells.findIndex((c) => c.includes(x))]!.n;
  let drop = false;
  if (commas.length) {
    const grouped = commas.every((x) => GROUPED.test(x)), twice = commas.find((x) => x.indexOf(',') !== x.lastIndexOf(','));
    if (o.comma === 'thousands') { if (!grouped) no(`${cite(commas.find((x) => !GROUPED.test(x))!)} has no thousands separator; the comma is a decimal comma here`); drop = true; }
    else if (twice !== undefined) no(`line ${first(twice)}: ${cite(twice)} has more than one point or comma; take the thousands separators out`, first(twice));
    else if (all.some((x) => x.includes('.'))) no(`some numbers have a decimal point and others a comma (${cite(all.find((x) => x.includes('.'))!)}, ${cite(commas[0]!)}); use one of them`, first(commas[0]!));
    else if (grouped && o.comma === undefined) no(`${cite(commas[0]!)} can be ${Number(commas[0]!.replace(',', '.'))} or ${Number(commas[0]!.replace(',', ''))}; say what the comma means, or take it out`, first(commas[0]!));
    else notes.push('commas read as decimal commas');
  }
  return cells.map((c) => c.map((x) => Number(drop ? x.replaceAll(',', '') : x.replace(',', '.'))) as Vec2);
}

// ---------------------------------------------------------------- curves

/** arc: c + cos(t) u + sin(t) v, t from t0 to t0 + dt */
type Seg = { k: 'line'; p: Vec2 } | { k: 'quad'; a: Vec2; p: Vec2 } | { k: 'cubic'; a: Vec2; b: Vec2; p: Vec2 } | { k: 'arc'; c: Vec2; u: Vec2; v: Vec2; t0: number; dt: number; p: Vec2 };
interface Shape { name: string; start: Vec2; segs: Seg[]; closed: boolean }

function flat(s: Shape, o: OutlineOptions): Outline {
  const box: Vec2[] = [s.start];
  for (const g of s.segs) {
    box.push(g.p);
    if (g.k !== 'line' && g.k !== 'arc') box.push(g.a);
    if (g.k === 'cubic') box.push(g.b);
    if (g.k === 'arc') { const r = [hyp2(g.u[0], g.v[0]), hyp2(g.u[1], g.v[1])] as const; if (Math.abs(g.dt) > Math.PI / 2) box.push([g.c[0] - r[0], g.c[1] - r[1]], [g.c[0] + r[0], g.c[1] + r[1]]); }
  }
  const size = extent(box);
  if (!Number.isFinite(size)) no('a coordinate is not finite');
  if (!(size > 0)) no('the outline has no size');
  const tol = o.tolerance ?? Number((size / 1000).toPrecision(2)), digits = Math.min(100, Math.max(0, 9 - Math.floor(Math.log10(size))));
  const P: Vec2[] = [s.start];
  let from = s.start, curves = 0;
  const pieces = (n: number) => { const m = Math.max(1, Math.ceil(n - 1e-9)); if (P.length + m > 10 * MAX_OUTLINE_POINTS) no(`the curves need more than ${MAX_OUTLINE_POINTS} points at a tolerance of ${tol} ${o.unit}; use a larger tolerance`); return m; };
  for (const g of s.segs) {
    if (g.k !== 'line') curves++;
    if (g.k === 'quad' || g.k === 'cubic') {
      // distance of a chord from the curve: at most (largest second derivative) / 8 per squared number of pieces
      const second = (a: Vec2, b: Vec2, c: Vec2) => hyp2(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1]);
      const most = g.k === 'quad' ? 2 * second(from, g.a, g.p) : 6 * Math.max(second(from, g.a, g.b), second(g.a, g.b, g.p)), n = pieces(Math.sqrt(most / (8 * tol)));
      for (let i = 1; i < n; i++) {
        const t = i / n, w = 1 - t, f = from;
        P.push(g.k === 'quad' ? [0, 1].map((k) => w * w * f[k]! + 2 * w * t * g.a[k]! + t * t * g.p[k]!) as Vec2 : [0, 1].map((k) => w * w * w * f[k]! + 3 * w * w * t * g.a[k]! + 3 * w * t * t * g.b[k]! + t * t * t * g.p[k]!) as Vec2);
      }
    } else if (g.k === 'arc') {
      const uu = g.u[0] ** 2 + g.u[1] ** 2, vv = g.v[0] ** 2 + g.v[1] ** 2, uv = g.u[0] * g.v[0] + g.u[1] * g.v[1], r = Math.sqrt((uu + vv) / 2 + hyp2((uu - vv) / 2, uv));
      // sagitta r (1 - cos(h / 2)) <= tol, at most an eighth of a turn per piece
      const x = Math.max(0, 1 - tol / r), h = Math.min(Math.PI / 4, 2 * atan2(Math.sqrt(1 - x * x), x)), n = pieces(Math.abs(g.dt) / h);
      for (let i = 1; i < n; i++) { const [sn, cs] = sinCos(g.t0 + (g.dt * i) / n); P.push([g.c[0] + cs * g.u[0] + sn * g.v[0], g.c[1] + cs * g.u[1] + sn * g.v[1]]); }
    }
    P.push(g.p); from = g.p;
  }
  const notes = curves ? [`curves: ${curves} became straight pieces, none further than ${tol} ${o.unit} from the curve`] : [];
  return finish(s.name, P.map((p) => p.map((x) => Number(x.toFixed(digits)) + 0) as Vec2), s.closed, notes);
}

// ---------------------------------------------------------------- SVG

/** x' = a x + c y + e, y' = b x + d y + f */
type Mat = readonly [number, number, number, number, number, number];
const mul = (m: Mat, n: Mat): Mat => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const put = (m: Mat, x: number, y: number): Vec2 => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const turn = (m: Mat, x: number, y: number): Vec2 => [m[0] * x + m[2] * y, m[1] * x + m[3] * y];

function transform(s: string): Mat {
  let m: Mat = [1, 0, 0, 1, 0, 0], at = 0;
  const item = /[\s,]*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)[\s,]*/y;
  while (at < s.length) {
    item.lastIndex = at;
    const g = item.exec(s), v = g ? g[2]!.trim().split(/[\s,]+/).filter(Boolean).map(Number) : [];
    if (!g || !v.length || !v.every(Number.isFinite)) return no(`the transform ${cite(s)} cannot be read`);
    at = item.lastIndex;
    const [a = 0, b, c = 0] = v, [sn, cs] = sinCos((a * Math.PI) / 180);
    if (g[1] === 'matrix') { if (v.length !== 6) no(`the transform ${cite(s)} cannot be read`); m = mul(m, v as unknown as Mat); }
    else if (g[1] === 'translate') m = mul(m, [1, 0, 0, 1, a, b ?? 0]);
    else if (g[1] === 'scale') m = mul(m, [a, 0, 0, b ?? a, 0, 0]);
    else if (g[1] === 'rotate') m = mul(mul(mul(m, [1, 0, 0, 1, b ?? 0, c]), [cs, sn, -sn, cs, 0, 0]), [1, 0, 0, 1, -(b ?? 0), -c]);
    else m = mul(m, g[1] === 'skewX' ? [1, 0, sn / cs, 1, 0, 0] : [1, sn / cs, 0, 1, 0, 0]);
  }
  return m;
}

/** drawn only where something else refers to them, or no drawing at all */
const HIDDEN = new Set(['defs', 'clipPath', 'mask', 'pattern', 'marker', 'symbol', 'metadata', 'title', 'desc', 'style', 'script', 'filter', 'linearGradient', 'radialGradient']);
const OTHER = new Set(['rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'image', 'use', 'foreignObject']);

function readSvg(t: string, left: Array<{ name: string; reason: string }>, notes: string[]): Shape[] {
  // y points down in SVG and up in a model
  const up: Mat = [1, 0, 0, -1, 0, 0], out: Shape[] = [];
  if (/^\s*[Mm]/.test(t)) { notes.push('y points down in SVG and was turned up, so the outline looks as drawn'); return pathShapes(t, 'path 1', up); }
  if (/<!ENTITY/i.test(t)) no('the file defines entities of its own, which are not read');
  const stack: Array<{ name: string; m: Mat; hidden: boolean }> = [], others = new Map<string, number>();
  let count = 0, i = 0, nested = 0;
  while ((i = t.indexOf('<', i)) >= 0) {
    const skip = t.startsWith('<!--', i) ? '-->' : t.startsWith('<![CDATA[', i) ? ']]>' : t.startsWith('<?', i) ? '?>' : t.startsWith('<!', i) ? '>' : null;
    if (skip) { const e = t.indexOf(skip, i); if (e < 0) no('the file ends inside a comment or a declaration'); i = e + skip.length; continue; }
    const end = t[i + 1] === '/', word = /[^\s/>]*/y;
    word.lastIndex = i + (end ? 2 : 1);
    const full = word.exec(t)![0], name = full.replace(/^svg:/, '');
    i = word.lastIndex;
    if (end) {
      const k = stack.findLastIndex((x) => x.name === name);
      if (k < 0) no(`the file is no valid SVG: </${full.slice(0, 20)}> closes nothing`);
      if (name === 'svg' && k > 0) nested--;
      stack.length = k;
      const e = t.indexOf('>', i); i = e < 0 ? t.length : e + 1;
      continue;
    }
    // attributes; a value may hold any character but its own quote
    const a = new Map<string, string>();
    let open = true;
    for (;;) {
      const sp = /[\s/]*/y; sp.lastIndex = i; const gap = sp.exec(t)![0]; i = sp.lastIndex;
      if (i >= t.length) no(`the file ends inside <${name.slice(0, 20)}>`);
      if (t[i] === '>') { open = !gap.trimEnd().endsWith('/'); i++; break; }
      const at = /([^\s=/>"']+)\s*=\s*(["'])/y; at.lastIndex = i;
      const g = at.exec(t);
      if (!g) no(`the file is no valid SVG: an attribute of <${name.slice(0, 20)}> cannot be read`);
      const e = t.indexOf(g![2]!, at.lastIndex);
      if (e < 0) no(`the file ends inside <${name.slice(0, 20)}>`);
      a.set(g![1]!, t.slice(at.lastIndex, e)); i = e + 1;
    }
    const top = stack.at(-1), style = a.get('style') ?? '', hidden = !!top?.hidden || HIDDEN.has(name) || a.get('display') === 'none' || /display\s*:\s*none/.test(style);
    const idOf = () => { const id = a.get('id'); return id && /^[A-Za-z][A-Za-z0-9_.-]{0,39}$/.test(id) ? id : `path ${count}`; };
    if (name === 'style' && open) { const e = t.indexOf('</', i); if (/transform/.test(t.slice(i, e < 0 ? t.length : e))) no('the file moves its shapes by a style sheet, which is not read; save it with plain transforms'); }
    // the text of a script or a style sheet is no markup
    if ((name === 'script' || name === 'style') && open) { const e = t.indexOf(`</${full}`, i); if (e < 0) no(`the file ends inside <${name}>`); i = e; }
    if (name === 'svg' && stack.length) nested++;
    let m: Mat = top?.m ?? up, bad = '';
    if (!hidden) try {
      if (/transform/.test(style)) no('it is moved by its style attribute, which is not read');
      if (a.has('transform')) m = mul(m, transform(a.get('transform')!));
    } catch (e) { if (!(e instanceof Refused)) throw e; bad = e.message; }
    if (bad && name !== 'path') no(bad);
    if (name === 'svg' && !stack.length && a.has('viewBox')) notes.push(`size in the file: ${cite(`width ${a.get('width') ?? 'N/A'}, height ${a.get('height') ?? 'N/A'}`.slice(0, 60))}, viewBox ${cite(a.get('viewBox')!)}; the numbers of the paths are those of the viewBox`);
    if (name === 'path' && !hidden) {
      count++;
      if (nested > 0) left.push({ name: idOf(), reason: 'it stands in an svg inside the svg, which is not read' });
      else if (bad) left.push({ name: idOf(), reason: bad });
      else if (a.get('d')?.trim()) try { out.push(...pathShapes(a.get('d')!, idOf(), m)); } catch (e) { if (!(e instanceof Refused)) throw e; left.push({ name: idOf(), reason: e.message }); }
    } else if (OTHER.has(name) && !hidden) others.set(name, (others.get(name) ?? 0) + 1);
    if (open) stack.push({ name, m, hidden });
  }
  for (const [name, n] of others) left.push({ name, reason: `${n} not read: only paths are; turn ${n === 1 ? 'it' : 'them'} into paths in the drawing program` });
  if (out.length) notes.push('y points down in SVG and was turned up, so the outlines look as drawn');
  return out;
}

/** Path data (SVG 1.1 section 8.3) -> one shape per subpath. */
function pathShapes(d: string, name: string, m: Mat): Shape[] {
  const out: Shape[] = [];
  let at = 0, cmd = '', begun = false, x = 0, y = 0, sx = 0, sy = 0, cur: Shape | null = null, last: { k: 'cubic' | 'quad' | ''; x: number; y: number } = { k: '', x: 0, y: 0 };
  const gap = /[\s,]*/y, num = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
  const skip = () => { gap.lastIndex = at; gap.exec(d); at = gap.lastIndex; };
  const n = (): number => { skip(); num.lastIndex = at; const g = num.exec(d); if (!g) return no(`the path data cannot be read at character ${at + 1}: ${at < d.length ? cite(d.slice(at, at + 12)) : 'a number is missing'}`); at = num.lastIndex; return Number(g[0]); };
  const flag = (): number => { skip(); const c = d[at]; if (c !== '0' && c !== '1') no(`the path data cannot be read at character ${at + 1}: a flag of an arc is 0 or 1`); at++; return Number(c); };
  const seg = (g: Seg) => { if (!cur) { cur = { name, start: put(m, sx, sy), segs: [], closed: false }; out.push(cur); } cur.segs.push(g); if (cur.segs.length > 1e5) no('the path has more than 100000 parts'); };
  for (skip(); at < d.length; skip()) {
    if (/[A-Za-z]/.test(d[at]!)) { cmd = d[at]!; if (!/[MmLlHhVvCcSsQqTtAaZz]/.test(cmd)) no(`the path data has an unknown command ${cite(cmd)} at character ${at + 1}`); at++; }
    else if (!cmd || /[Zz]/.test(cmd)) no(`the path data cannot be read at character ${at + 1}: a command is missing`);
    if (!begun && !/[Mm]/.test(cmd)) no('path data starts with M');
    begun = true;
    const C = cmd.toUpperCase(), rel = cmd !== C, X = (): number => n() + (rel ? x : 0), Y = (): number => n() + (rel ? y : 0);
    let keep: typeof last = { k: '', x: 0, y: 0 };
    if (C === 'M') { x = X(); y = Y(); sx = x; sy = y; cur = null; cmd = rel ? 'l' : 'L'; }
    else if (C === 'Z') { if (cur) (cur as Shape).closed = true; cur = null; x = sx; y = sy; }
    else if (C === 'L') { const a = X(), b = Y(); x = a; y = b; seg({ k: 'line', p: put(m, x, y) }); }
    else if (C === 'H') { x = X(); seg({ k: 'line', p: put(m, x, y) }); }
    else if (C === 'V') { y = Y(); seg({ k: 'line', p: put(m, x, y) }); }
    else if (C === 'C' || C === 'S') {
      const a: Vec2 = C === 'C' ? [X(), Y()] : last.k === 'cubic' ? [2 * x - last.x, 2 * y - last.y] : [x, y], b: Vec2 = [X(), Y()], p: Vec2 = [X(), Y()];
      seg({ k: 'cubic', a: put(m, ...a), b: put(m, ...b), p: put(m, ...p) }); keep = { k: 'cubic', x: b[0], y: b[1] }; [x, y] = p;
    } else if (C === 'Q' || C === 'T') {
      const a: Vec2 = C === 'Q' ? [X(), Y()] : last.k === 'quad' ? [2 * x - last.x, 2 * y - last.y] : [x, y], p: Vec2 = [X(), Y()];
      seg({ k: 'quad', a: put(m, ...a), p: put(m, ...p) }); keep = { k: 'quad', x: a[0], y: a[1] }; [x, y] = p;
    } else {
      const rx = Math.abs(n()), ry = Math.abs(n()), phi = (n() * Math.PI) / 180, large = flag(), sweep = flag(), px = X(), py = Y();
      if (px !== x || py !== y) seg(arcSeg(m, [x, y], [px, py], rx, ry, phi, large === 1, sweep === 1));
      x = px; y = py;
    }
    last = keep;
  }
  if (out.length > 1) out.forEach((s, k) => { s.name = `${name}, part ${k + 1}`; });
  return out;
}

/** Arc from its two ends to its centre (SVG 1.1 appendix F.6); radii that are too short grow until the ends fit. */
function arcSeg(m: Mat, a: Vec2, b: Vec2, rx: number, ry: number, phi: number, large: boolean, sweep: boolean): Seg {
  const p = put(m, ...b);
  if (!(rx > 0) || !(ry > 0)) return { k: 'line', p };
  const [sn, cs] = sinCos(phi), hx = (a[0] - b[0]) / 2, hy = (a[1] - b[1]) / 2, x = cs * hx + sn * hy, y = cs * hy - sn * hx;
  const grow = Math.sqrt(Math.max(1, (x / rx) ** 2 + (y / ry) ** 2)), A = rx * grow, B = ry * grow, l = (x / A) ** 2 + (y / B) ** 2;
  const f = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (1 - l) / l)), cx = (f * A * y) / B, cy = (-f * B * x) / A;
  const t0 = atan2((y - cy) / B, (x - cx) / A), t1 = atan2((-y - cy) / B, (-x - cx) / A);
  let dt = t1 - t0;
  if (sweep && dt < 0) dt += 2 * Math.PI; else if (!sweep && dt > 0) dt -= 2 * Math.PI;
  return { k: 'arc', c: put(m, cs * cx - sn * cy + (a[0] + b[0]) / 2, sn * cx + cs * cy + (a[1] + b[1]) / 2), u: turn(m, A * cs, A * sn), v: turn(m, -B * sn, B * cs), t0, dt, p };
}

// ---------------------------------------------------------------- DXF

const INSUNITS: Record<string, string> = { 1: 'inch', 2: 'feet', 4: 'mm', 5: 'cm', 6: 'm', 8: 'microinch', 9: 'mil', 12: 'nm', 13: 'um' };

function readDxf(t: string, left: Array<{ name: string; reason: string }>, notes: string[]): Shape[] {
  if (t.startsWith('AutoCAD Binary DXF')) no('this is a binary DXF; save it as ASCII DXF');
  const L = t.split(/\r\n|\r|\n/), out: Shape[] = [], lines: Array<[Vec2, Vec2]> = [], others = new Map<string, number>();
  type Entity = { type: string; v: Array<[number, string]> };
  const all: Entity[] = [];
  let section = '', cur: Entity | null = null;
  for (let i = 0; i + 1 < L.length; i += 2) {
    const code = Number(L[i]!.trim()), v = L[i + 1]!.trim();
    if (!L[i]!.trim() || !Number.isInteger(code)) no(`the file is no valid DXF: line ${i + 1} is no group code`, i + 1);
    if (code === 0) { cur = section === 'ENTITIES' && v !== 'ENDSEC' ? { type: v, v: [] } : null; if (cur) all.push(cur); if (v === 'ENDSEC') section = ''; }
    else if (code === 2 && !cur && !section) section = v;
    else if (code === 9 && v === '$INSUNITS') { const u = INSUNITS[L[i + 3]?.trim() ?? '']; if (u) notes.push(`the file says that its unit is ${u}`); }
    else cur?.v.push([code, v]);
  }
  all.forEach((e, i) => {
    const name = `${e.type} ${i + 1}`, one = (c: number, d = 0): number => { const g = e.v.find((x) => x[0] === c), y = g ? Number(g[1]) : d; if (!Number.isFinite(y)) no(`${name}: ${cite(g![1])} is no number`); return y; };
    if (e.type !== 'LINE' && e.type !== 'LWPOLYLINE') { if (e.type !== 'SEQEND' && e.type !== 'VERTEX') others.set(e.type, (others.get(e.type) ?? 0) + 1); return; }
    if (one(210) !== 0 || one(220) !== 0 || one(230, 1) !== 1) { left.push({ name, reason: 'it is drawn in a tilted plane' }); return; }
    if (e.type === 'LINE') { lines.push([[one(10), one(20)], [one(11), one(21)]]); return; }
    const P: Array<{ p: Vec2; bulge: number }> = [];
    for (const [c, s] of e.v) { const y = Number(s); if ((c === 10 || c === 20 || c === 42) && !Number.isFinite(y)) no(`${name}: ${cite(s)} is no number`); if (c === 10) P.push({ p: [y, 0], bulge: 0 }); else if (c === 20 && P.length) P.at(-1)!.p[1] = y; else if (c === 42 && P.length) P.at(-1)!.bulge = y; }
    if (P.length < 2) { left.push({ name, reason: 'it has fewer than 2 points' }); return; }
    const closed = (one(70) & 1) === 1, segs: Seg[] = [];
    P.forEach(({ p, bulge: b }, k) => {
      if (k === P.length - 1 && !closed) return;
      const q = P[(k + 1) % P.length]!.p, dx = q[0] - p[0], dy = q[1] - p[1];
      if (b === 0 || (dx === 0 && dy === 0)) { segs.push({ k: 'line', p: q }); return; }
      // bulge = tan(a quarter of the arc's angle), positive counter-clockwise
      const h = (1 - b * b) / (4 * b), c: Vec2 = [(p[0] + q[0]) / 2 - dy * h, (p[1] + q[1]) / 2 + dx * h], u: Vec2 = [p[0] - c[0], p[1] - c[1]];
      segs.push({ k: 'arc', c, u, v: [-u[1], u[0]], t0: 0, dt: 4 * atan2(b, 1), p: q });
    });
    out.push({ name, start: P[0]!.p, segs, closed });
  });
  if (lines.length) out.push(...joined(lines, left));
  for (const [type, n] of others) left.push({ name: type, reason: `${n} not read: only LINE and LWPOLYLINE are` });
  return out;
}

/** Single lines that meet end to end -> closed outlines. */
function joined(lines: Array<[Vec2, Vec2]>, left: Array<{ name: string; reason: string }>): Shape[] {
  if (lines.length > MAX_OUTLINE_POINTS) no(`${lines.length} single lines, at most ${MAX_OUTLINE_POINTS} are joined`);
  const eps = 1e-6 * extent(lines.flat()), nodes: Vec2[] = [], ends: number[][] = [];
  const node = (p: Vec2) => { let k = nodes.findIndex((q) => hyp2(p[0] - q[0], p[1] - q[1]) <= eps); if (k < 0) { k = nodes.length; nodes.push(p); ends.push([]); } return k; };
  const E = lines.map(([a, b], i) => { const e = [node(a), node(b)] as const; if (e[0] !== e[1]) e.forEach((k) => ends[k]!.push(i)); return e; });
  const seen = new Set<number>(), out: Shape[] = [];
  let name = 0;
  E.forEach((_, i0) => {
    if (seen.has(i0) || E[i0]![0] === E[i0]![1]) return;
    // all lines connected to this one
    const part = [i0]; seen.add(i0);
    for (let k = 0; k < part.length; k++) for (const v of E[part[k]!]!) for (const j of ends[v]!) if (!seen.has(j)) { seen.add(j); part.push(j); }
    const id = `lines ${++name}`, at = [...new Set(part.flatMap((k) => E[k]!))], odd = at.find((v) => ends[v]!.length !== 2);
    if (odd !== undefined) { const p = nodes[odd]!.map((x) => Number(x.toPrecision(6))).join(', '); left.push({ name: id, reason: ends[odd]!.length < 2 ? `${part.length} ${part.length === 1 ? 'line does' : 'lines do'} not close: an end is free at (${p})` : `${ends[odd]!.length} lines meet at (${p})` }); return; }
    const segs: Seg[] = [], start = E[i0]![0];
    for (let i = i0, v = E[i0]![1]; ; i = ends[v]!.find((j) => j !== i)!, v = E[i]![0] === v ? E[i]![1] : E[i]![0]) { segs.push({ k: 'line', p: nodes[v]! }); if (v === start) break; }
    out.push({ name: id, start: nodes[start]!, segs, closed: true });
  });
  return out;
}
