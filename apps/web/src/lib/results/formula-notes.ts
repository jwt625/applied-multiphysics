// SPDX-License-Identifier: GPL-3.0-or-later
// What is said under a formula of a plot when its picture is easily read wrongly (DevLog-102). Pure; nothing for a formula
// without a wave, without a result, or with an error, which the plot itself names.
import { parseExpression, type ExprAst } from '@amp/core/expr';
import { aheadOf, compileFieldExpr, pairOf } from '@amp/post';
import type { Mesh, Solution } from '@amp/spec/types';
import { DIFFERS } from './moving.ts';

const PARTS = new Set(['real', 'imag', 'abs', 'arg', 'conj']);
const walk = (n: ExprAst, see: (n: ExprAst, part: boolean) => void, part = false): void => {
	see(n, part);
	const inner = part || (n.k === 'call' && PARTS.has(n.name as string));
	for (const x of [n.a, n.b, ...((n.args as unknown[] | undefined) ?? [])]) if (x) walk(x as ExprAst, see, inner);
};

export function formulaNotes(expr: string, sol: Solution, mesh: Mesh, o: { params?: unknown; physicsId?: string; step?: number } = {}): string[] {
	let ast: ExprAst, f: ReturnType<typeof compileFieldExpr>;
	try { ast = parseExpression(expr); f = compileFieldExpr(sol, expr, { mesh, real: true, ...o } as never); } catch { return []; }
	const out: string[] = [], waves = (name: string) => {
		const s = name.split('.'), tagged = s.length > 1 && (s[0] === o.physicsId || sol.fields.some((x) => x.physics === s[0])), [n, c] = tagged ? s.slice(1) : s;
		const p = n ? pairOf(sol.fields, n, { step: o.step, ...(tagged && sol.fields.some((x) => x.physics === s[0]) ? { physics: s[0] } : {}) }) : null;
		return p && { p, of: tagged ? `${s[0]}.${n}` : n!, c };
	};
	// a field along a guide, a quarter period ahead of those across it
	const along = (name: string): string | null => {
		const s = name.split('.'), n = s.at(-1)!, pre = s.length > 1 ? s[0]! : null;
		return s.length < 3 && sol.fields.some((x) => x.name === n && (o.step === undefined || (x.step ?? 0) === o.step) && (pre === null || x.physics === undefined || x.physics === pre) && aheadOf(sol.fields, x)) ? `${pre ? `${pre}.` : ''}Ex` : null;
	};
	// the squares of the components of one complex vector under a root
	const squares = (n: ExprAst): string[] | null => {
		if (n.k === 'bin' && n.op === '+') { const a = squares(n.a as ExprAst), b = squares(n.b as ExprAst); return a && b && [...a, ...b]; }
		const q = n.k === 'bin' && n.op === '^' && (n.a as ExprAst).k === 'ref' && (n.b as ExprAst).k === 'num' && (n.b as ExprAst).v === 2 ? waves((n.a as ExprAst).name as string) : null;
		return q?.c ? [q.of] : null;
	};
	const len = new Set<string>(), zero = new Set<string>(), ahead = new Map<string, string>();
	const sizes = new Set<ExprAst>();
	walk(ast, (n, part) => {
		if (n.k === 'call' && n.name === 'sqrt' && !part) { const of = squares((n.args as ExprAst[])[0]!); if (of && of.length > 1 && new Set(of).size === 1) len.add(of[0]!); }
		// its size alone needs no phase
		if (n.k === 'call' && n.name === 'abs' && (n.args as ExprAst[])[0]?.k === 'ref') sizes.add((n.args as ExprAst[])[0]!);
		if (n.k === 'ref' && !sizes.has(n)) { const x = along(n.name as string); if (x) ahead.set((n.name as string), x); }
		if (n.k === 'ref' && !part) { const w = waves(n.name as string); if (w && !w.p.re && w.c !== 'norm') zero.add(n.name as string); }
	});
	for (const x of len) out.push(`This is the root of a complex number. The length of the vector is ${x}.norm.`);
	for (const x of zero) out.push(`${x} is drawn as zero: this field has an imaginary part only. Write imag(${x}).`);
	for (const [x, ex] of ahead) out.push(`${x} runs a quarter period ahead of ${ex}; the plain name shows its amplitude.`);
	if (f.differs && !len.size) out.push(DIFFERS);
	return out;
}
