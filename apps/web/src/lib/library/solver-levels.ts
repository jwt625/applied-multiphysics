// SPDX-License-Identifier: GPL-3.0-or-later
// Models compared with another solver whose values are not published (DevLog-091, last section): name of every compared
// quantity, its level and how many of its points lie in each level. Pure.
//
// The exception to "levels are never stored" (./accuracy.ts): the values stay in a local file, so the levels cannot be
// computed here. scripts/solver-levels.ts computes them from that file with the rule of ./accuracy.ts and writes
// ./solver-levels.json. No value, no error in percent and no other number may stand in that file
// (test/solver-levels.test.ts).
import data from './solver-levels.json' with { type: 'json' };
import { countLevels, LEVELS, levelInfo, noCounts, totalOf, type Counts, type Level } from './accuracy.ts';

export interface SolverMetric {
	name: string;
	/** level of the point furthest off */
	level: Level;
	/** points in each level, for more than one point */
	points?: Partial<Counts>;
	/** what a point is: frequencies, angles and wavelengths, ... */
	of?: string;
	/** for information: does not count for the model */
	info?: true;
	/** worse than 10 %: the cause, or that it is not known */
	cause?: string;
}
export interface SolverModel { /** ISO date of the comparison */ date: string; /** what else differs from the model as it opens */ setup?: string; metrics: SolverMetric[]; /** compared quantities without a level, and why */ left_out?: string[] }
const MODELS = data as unknown as Record<string, SolverModel>;
export const SOLVER_LEVEL_IDS: readonly string[] = Object.keys(MODELS);
export const solverLevelsOf = (sim: string): SolverModel | null => MODELS[sim] ?? null;

export const NOT_PUBLISHED = 'Another solver; values are not published';
/** "27 of 31 frequencies within 0.1 %, 4 more within 1 %"; empty for one point. */
export function pointsText(m: SolverMetric): string {
	const c = { ...noCounts(), ...m.points }, n = totalOf(c);
	if (n < 2) return '';
	const [first, ...rest] = LEVELS.filter((l) => c[l.id]).map((l) => ({ n: c[l.id], text: l.id === 'off' ? 'worse than 10 %' : `within ${l.text}` }));
	return `${first!.n < n ? `${first!.n} of ${n}` : n === 2 ? 'Both' : `All ${n}`} ${m.of ?? 'points'} ${first!.text}${rest.map((r) => `, ${r.n} ${r.text}`).join('')}`;
}
export const levelText = (l: Level): string => levelInfo(l).text;
/** Counted quantities and those for information. */
export function solverCounts(sim: string): { counts: Counts; info: Counts } | null {
	const m = solverLevelsOf(sim);
	if (!m?.metrics.length) return null;
	return { counts: countLevels(m.metrics.filter((x) => !x.info).map((x) => x.level)), info: countLevels(m.metrics.filter((x) => x.info).map((x) => x.level)) };
}
