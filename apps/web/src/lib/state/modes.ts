// SPDX-License-Identifier: GPL-3.0-or-later
// Eigenmode table data: one row per mode (solution step of an eigen solution) with the step value (frequency in Hz,
// or n_eff for mode solvers whose step unit is 1) and every per-mode scalar the physics module reports, named
// `<name>_<k>` with k the 0-based step index (`Q_k`, `neff_k`, `ng_k`, `lossDbPerM_k`, `ezFraction_k`, ...; merged
// multiphysics solutions prefix `<physics>.`, and k then counts the modes of that physics, see `rowOfMode`). Pair scalars (`g0_i_j`) are not per mode and are left out. A scalar
// column that repeats the step value is dropped. Values are shown as reported (no recomputation).
import type { Solution } from '@amp/spec/types';

export interface ModeColumn { key: string; name: string; unit: string; /** what the column holds, when the name of the scalar does not say it */ tip?: string }
export interface ModeRow { k: number; value: number; cells: Array<number | null> }
export interface ModeTable { stepName: string; stepUnit: string; columns: ModeColumn[]; rows: ModeRow[] }

/** Relative difference up to which a value with dispersion counts as the one without: it gets no column of its own. */
const SAME = 1e-4;
const PER_MODE = /^(.*[^\d_])_(\d+)$/;

/**
 * Solution step of mode k of a numbered scalar. In a coupled solution each physics numbers its own modes from 0, while the
 * steps hold the modes of all of them (optical modes 0 to 3, then the mechanical ones): `mech.f_0` belongs to the first
 * step that has a field of `mech`. A scalar without the name of a physics is a copy of the one with it. Null: no such mode.
 */
export function rowOfMode(sol: Pick<Solution, 'scalars'> & { fields?: ReadonlyArray<Pick<Solution['fields'][number], 'physics' | 'step'>> }): (base: string, k: number) => number | null {
	const own = new Map<string, Set<number>>();
	for (const f of sol.fields ?? []) if (f.physics && f.step !== undefined) (own.get(f.physics) ?? own.set(f.physics, new Set()).get(f.physics)!).add(f.step);
	const steps = new Map([...own].map(([p, s]) => [p, [...s].sort((a, b) => a - b)]));
	return (base, k) => {
		const p = base.includes('.') ? base.slice(0, base.indexOf('.')) : [...steps.keys()].find((q) => { const a = sol.scalars[`${q}.${base}_${k}`], b = sol.scalars[`${base}_${k}`]; return a && b && Object.is(a.value, b.value) && a.unit === b.unit; });
		const st = p === undefined ? undefined : steps.get(p);
		return st ? (st[k] ?? null) : k;
	};
}

/** Band diagram of a solution: the wavevectors of the path, and which of them and which band each step shows. */
interface PathShapes { k?: number[][]; fieldSteps?: Array<{ step: number; k: number }> }
/** Component c of the wavevector of every step. */
const shapeWavevectors = (b: PathShapes, c: number, n: number): Array<number | null> => {
	const v = new Array<number | null>(n).fill(null);
	for (const s of b.fieldSteps ?? []) if (s.step < n) v[s.step] = b.k?.[s.k]?.[c] ?? null;
	return v;
};

export function modeTable(sol: (Pick<Solution, 'steps' | 'scalars'> & Parameters<typeof rowOfMode>[0]) | null | undefined): ModeTable | null {
	const st = sol?.steps, along = (sol as { wave2d?: { bands?: PathShapes } } | null | undefined)?.wave2d?.bands;
	if (!st || st.kind !== 'eigen' || !st.values.length) return null;
	const n = st.values.length;
	const hz = st.unit === 'Hz';
	const rowOf = rowOfMode(sol!);
	const cols = new Map<string, { unit: string; v: Array<number | null> }>();
	for (const [key, s] of Object.entries(sol!.scalars ?? {})) {
		const m = PER_MODE.exec(key);
		if (!m) continue;
		const base = m[1]!, k = Number(m[2]);
		// along a path these are numbered by wavevector, not by mode
		if (along?.fieldSteps && /(^|\.)k[xyz]$/.test(base)) { if (!cols.has(base)) cols.set(base, { unit: s.unit, v: shapeWavevectors(along, 'xyz'.indexOf(base.at(-1)!), n) }); continue; }
		// pair scalars g0_i_j: the base itself ends in _<digits>
		if (/_\d+$/.test(base)) continue;
		const row = rowOf(base, k);
		if (row === null || row >= n) continue;
		const c = cols.get(base) ?? { unit: s.unit, v: new Array<number | null>(n).fill(null) };
		cols.set(base, c);
		c.v[row] = Number.isFinite(s.value) ? s.value : null;
	}
	// a column equal to the step value (f_k for Hz steps, neff_k for n_eff steps) repeats it
	for (const [base, c] of cols) {
		const same = c.v.every((x, k) => x === null || Math.abs(x - st.values[k]!) <= 1e-12 * Math.max(1, Math.abs(st.values[k]!)));
		if (same && c.unit === st.unit && c.v.some((x) => x !== null)) cols.delete(base);
	}
	// resonances with a library index: the values with its change with frequency come first, the ones without are named so
	const named = new Map<string, { name: string; tip: string }>(), order: string[] = [];
	for (const base of [...cols.keys()]) {
		const m = /^(.*\.)?(f|Q)Dispersive$/.exec(base), p = m?.[1] ?? '', plain = m && `${p}${m[2]}`;
		if (!m || !plain) continue;
		const held = cols.get(plain)?.v ?? (m[2] === 'f' && hz ? st.values : null), v = cols.get(base)!.v;
		if (!held || v.every((x, k) => x === null || held[k] == null || Math.abs(x - held[k]!) <= SAME * Math.abs(held[k]!))) { cols.delete(base); continue; }
		named.set(base, { name: `${p}${m[2]} with dispersion`, tip: 'with the change of the library index with frequency; use this value' });
		named.set(plain, { name: `${plain} without dispersion`, tip: 'index held at its value at the search frequency' });
		order.push(base);
	}
	// both come from the complex frequency at a fixed index, also when Q and f are given with dispersion
	for (const base of cols.keys()) if (/(^|\.)(fIm|linewidth)$/.test(base)) named.set(base, { name: base, tip: 'index held at its value at the search frequency, without its change with frequency' });
	const keys = [...order.reverse(), ...[...cols.keys()].filter((k) => !order.includes(k))];
	const columns = keys.map((key): ModeColumn => { const u = cols.get(key)!.unit, x = named.get(key); return { key, name: x?.name ?? key, unit: u === '1' ? '' : u, ...(x ? { tip: x.tip } : {}) }; });
	const rows = Array.from({ length: n }, (_, k) => ({ k, value: st.values[k]!, cells: keys.map((b) => cols.get(b)!.v[k] ?? null) }));
	const neff = st.unit === '1' && Object.keys(sol!.scalars ?? {}).some((k) => /(^|\.)neff(_\d+)?$/.test(k));
	return { stepName: hz ? ([...named.keys()].some((k) => /(^|\.)f$/.test(k)) ? 'f without dispersion' : 'f') : neff ? 'n_eff' : 'eigenvalue', stepUnit: st.unit === '1' ? '' : st.unit, columns, rows };
}
