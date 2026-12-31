// SPDX-License-Identifier: GPL-3.0-or-later
// Finds materials by what is typed: words of the name, the id, a formula, a usual name. Every word typed has to be found,
// in any order; whole words come first, then beginnings, then parts of words.

/** formulas and usual names that the names of the library do not hold; no property is told by them */
const ALSO: Readonly<Record<string, string>> = {
	vacuum: 'empty', air: 'gas', aln: 'aluminium nitride', aluminum: 'Al aluminium', 'aluminum-6061-t6': 'Al aluminium', 'bcb-cyclotene3000': 'benzocyclobutene polymer',
	borofloat33: 'glass', 'bt-hl832nx': 'bismaleimide triazine', copper: 'Cu', 'emc-cv8710u': 'EMC mold', 'fused-silica': 'SiO2 silicon dioxide quartz glass', germanium: 'Ge', gold: 'Au',
	'ito-xy15s': 'ITO', 'linbo3-congruent': 'LN CLN', litao3: 'LT', nickel: 'Ni', 'polyimide-pi2600': 'PI', ptfe: 'Teflon', 'pzt-4': 'PZT', sac305: 'SnAgCu', sapphire: 'Al2O3 aluminium aluminum oxide',
	'si3n4-lpcvd': 'SiN', 'sic-4h': 'SiC', silicon: 'Si', 'sio2-thermal-oxide': 'silicon dioxide silica', 'ta2o5-film': 'tantala', 'tan-film': 'TaN', 'tantalum-film': 'Ta', 'tin-film': 'TiN', titanium: 'Ti', tungsten: 'W', water: 'H2O'
};
export interface Named { id: string; name: string }

/** materials that are chosen often stand before equal matches, then the names in order */
const OFTEN = ['aluminum', 'copper', 'structural-steel', 'silicon', 'fused-silica'], often = (id: string) => (OFTEN.indexOf(id) + OFTEN.length + 1) % (OFTEN.length + 1);
export const usualFirst = (a: Named, b: Named): number => often(a.id) - often(b.id) || a.name.localeCompare(b.name);

const split = (s: string) => s.normalize('NFKD').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const known = new Map<string, string[]>();
const wordsOf = (m: Named): string[] => {
	const key = `${m.id}\n${m.name}`, had = known.get(key);
	if (had) return had;
	const w = [...new Set([...split(m.name), ...split(m.id), ...split(ALSO[m.id] ?? '')])];
	known.set(key, w);
	return w;
};
/** The materials that hold every typed word, best first; equal ones stay in the order of `list`. Nothing typed: all. */
export function findMaterials<T extends Named>(list: readonly T[], typed: string): T[] {
	const want = split(typed);
	if (!want.length) return typed.trim() ? [] : [...list];
	const rank = (m: T): number => {
		const have = wordsOf(m); let n = 0;
		for (const w of want) {
			const at = have.includes(w) ? 0 : have.some((x) => x.startsWith(w)) ? 1 : w.length > 1 && have.some((x) => x.includes(w)) ? 3 : Infinity;
			n += at;
		}
		return n;
	};
	return list.map((m, i) => ({ m, i, n: rank(m) })).filter((x) => x.n < Infinity).sort((a, b) => a.n - b.n || a.i - b.i).map((x) => x.m);
}
