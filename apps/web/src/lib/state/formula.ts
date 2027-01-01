// SPDX-License-Identifier: GPL-3.0-or-later
// Sums of terms for positions and lengths of drawn shapes (DevLog-098): "X/2 - w/2" + "w" is "X/2 + w/2". A point that a
// drawing snaps to keeps the formula it has in the model, so what is drawn follows the parameters. A part that is no sum
// (a function, a quotient of parameters) stays as it was typed.
import { parseExpression, type ExprAst } from '@amp/core/expr';
import { classifyString, units } from '@amp/spec';

/** factor of each term; the key is what the factor stands before: '' a pure number, '[um]' a length in um, else a product */
export type Sum = Map<string, number>;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const tidy = (v: number) => Number(v.toPrecision(12));
const unitKey = (k: string) => (/^\[(.+)\]$/.exec(k)?.[1] ?? null);

export function plus(a: Sum, b: Sum, k = 1): Sum {
	const out = new Map(a), size = Math.max(0, ...[...a, ...b].map(([, v]) => Math.abs(v)));
	for (const [key, v] of b) {
		// lengths are kept in one unit, the first one that is not zero
		const u = unitKey(key), own = u ? [...out.keys()].find((x) => unitKey(x) && units.dimEq(units.parseUnit(unitKey(x)!).dim, units.parseUnit(u).dim)) : undefined;
		if (own && own !== key && out.get(own) === 0) { out.delete(own); out.set(key, k * v); continue; }
		if (own && own !== key && v === 0) continue;
		const to = own ?? key, f = own && u ? units.parseUnit(u).factor / units.parseUnit(unitKey(own)!).factor : 1, sum = (out.get(to) ?? 0) + k * v * f;
		// what is left of two equal numbers is rounding
		out.set(to, Math.abs(sum) < 1e-13 * size ? 0 : tidy(sum));
	}
	return clean(out);
}
/** terms that cancelled go, but for one zero with a unit */
function clean(s: Sum): Sum {
	const out = new Map([...s].filter(([, v]) => v !== 0));
	if (!out.size) { const u = [...s.keys()].find(unitKey); if (u) out.set(u, 0); }
	return out;
}
export const times = (a: Sum, k: number): Sum => clean(new Map([...a].map(([key, v]) => [key, tidy(v * k)])));

function product(a: Sum, b: Sum): Sum | null {
	if (a.size * b.size > 12) return null;
	let out: Sum = new Map();
	for (const [p, x] of a) for (const [q, y] of b) {
		if (unitKey(p) && unitKey(q)) return null;
		// a number of a length before a name: the length becomes a factor written out
		const text = (k: string) => (unitKey(k) ? `1${k}` : k), key = !p ? q : !q ? p : [...`${text(p)}*${text(q)}`.split('*')].sort().join('*');
		if (/[()]/.test(p + q) && p && q) return null;
		out = plus(out, new Map([[key, x * y]]));
	}
	return out;
}
const constant = (s: Sum): number | null => (s.size === 0 ? 0 : s.size === 1 && s.has('') ? s.get('')! : null);

const RANK: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };
function print(a: ExprAst, over = 0): string {
	const A = a as unknown as { v: number; name: string; unit: string; a: ExprAst; b: ExprAst; op: string; args: ExprAst[] };
	if (a.k === 'num') return String(A.v);
	if (a.k === 'ref') return A.name;
	if (a.k === 'unit') return `${print(A.a, 9)}[${A.unit}]`;
	if (a.k === 'call') return `${A.name}(${A.args.map((x) => print(x)).join(', ')})`;
	if (a.k === 'neg' || a.k === 'not') { const t = `${a.k === 'neg' ? '-' : '!'}${print(A.a, 3)}`; return over > 1 ? `(${t})` : t; }
	const r = RANK[A.op] ?? 0, t = `${print(A.a, A.op === '^' ? r + 1 : r)}${r === 2 || r === 4 ? A.op : ` ${A.op} `}${print(A.b, r + (A.op === '^' ? 0 : 1))}`;
	return r < over ? `(${t})` : t;
}
function sum(a: ExprAst): Sum {
	const A = a as unknown as { v: number; name: string; unit: string; a: ExprAst; b: ExprAst; op: string }, whole = (): Sum => new Map([[`(${print(a)})`, 1]]);
	if (a.k === 'num') return new Map([['', A.v]]);
	if (a.k === 'ref') return new Map([[A.name, 1]]);
	if (a.k === 'neg') return times(sum(A.a), -1);
	if (a.k === 'unit') { const c = constant(sum(A.a)); return c === null ? whole() : new Map([[`[${A.unit}]`, c]]); }
	if (a.k === 'call') return new Map([[print(a), 1]]);
	if (a.k !== 'bin') return whole();
	if (A.op === '+' || A.op === '-') return plus(sum(A.a), sum(A.b), A.op === '-' ? -1 : 1);
	if (A.op === '*') return product(sum(A.a), sum(A.b)) ?? whole();
	if (A.op === '/') { const c = constant(sum(A.b)); return c ? times(sum(A.a), 1 / c) : whole(); }
	return whole();
}

/** The terms of a value of the model; null when it cannot be read. */
export function sumOf(v: unknown): Sum | null {
	if (typeof v === 'number') return new Map([['', v]]);
	if (isObj(v)) return typeof v.value === 'number' && typeof v.unit === 'string' ? new Map([[`[${v.unit}]`, v.value]]) : null;
	if (typeof v !== 'string' || !v.trim()) return null;
	const c = classifyString(v);
	if (c.kind === 'na') return null;
	if (c.kind === 'literal') return new Map([[c.unit === '1' ? '' : `[${c.unit}]`, c.value]]);
	try { return sum(parseExpression(c.src)); } catch { return null; }
}

/** a factor as people write it: w/2, 3*w/4, 0.35*w */
function factor(v: number, key: string): string {
	if (v === 1) return key;
	for (const q of [2, 3, 4, 5, 6, 8, 10, 12, 16]) { const p = Math.round(v * q); if (p !== 0 && Math.abs(v * q - p) < 1e-10 * Math.abs(p) && !Number.isInteger(v)) return p === 1 ? `${key}/${q}` : q <= 4 || String(v).length > 6 ? `${p}*${key}/${q}` : `${v}*${key}`; }
	return `${v}*${key}`;
}
/** The sum as a value of the model: "5 um" or "X/2 + 5 um". `unit`: of a zero that has none. */
export function textOf(s: Sum, unit = 'm'): string {
	const terms = [...s].filter(([, v]) => v !== 0);
	if (!terms.length) return `0 ${[...s.keys()].map(unitKey).find(Boolean) ?? unit}`;
	if (terms.length === 1 && unitKey(terms[0]![0])) return `${terms[0]![1]} ${unitKey(terms[0]![0])}`;
	// names first, numbers behind them; a leading minus only where every term has one
	terms.sort((a, b) => Number(!a[0] || !!unitKey(a[0])) - Number(!b[0] || !!unitKey(b[0])) || Number(a[1] < 0) - Number(b[1] < 0));
	return terms.map(([k, v], i) => {
		const u = unitKey(k), t = u ? (/^[A-Za-z]+$/.test(u) ? `${Math.abs(v)} ${u}` : `${Math.abs(v)}[${u}]`) : !k ? String(Math.abs(v)) : factor(Math.abs(v), k);
		return i ? `${v < 0 ? ' - ' : ' + '}${t}` : `${v < 0 ? '-' : ''}${t}`;
	}).join('');
}
/** Is it a number with a unit, without names? */
export const isPlain = (v: unknown): boolean => { const s = sumOf(v); return !!s && [...s.keys()].every((k) => k === '' || !!unitKey(k)); };
