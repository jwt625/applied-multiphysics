// SPDX-License-Identifier: GPL-3.0-or-later
// Closed formulas behind the Play views (SI units), used as references that hold for every slider position and for the
// curves beside the solved points. Nothing here enters a solve.

const MU0 = 1.25663706127e-6; // CODATA 2022, N/A^2
const C0 = 299792458;

// ---------------------------------------------------------------- Bessel functions of the first kind
/** J_m(x) from its integral over one period; the trapezoid rule is exact to rounding for x below N - m. */
export function besselJ(m: number, x: number, N = 96): number {
	let s = 0;
	for (let i = 0; i < N; i++) { const t = (2 * Math.PI * i) / N; s += Math.cos(m * t - x * Math.sin(t)); }
	return s / N;
}
const besselJd = (m: number, x: number): number => (m === 0 ? -besselJ(1, x) : (besselJ(m - 1, x) - besselJ(m + 1, x)) / 2);
/** First `n` positive zeros of J_m (`d` false) or of its derivative (`d` true; for m = 0 without the one at x = 0). */
export function besselZeros(m: number, n: number, d: boolean): number[] {
	const f = (x: number) => (d ? besselJd(m, x) : besselJ(m, x)), out: number[] = [], h = 0.1;
	for (let a = 0.5, fa = f(a); out.length < n; a += h) {
		const b = a + h, fb = f(b);
		if (fa * fb < 0) {
			let lo = a, hi = b, flo = fa;
			for (let k = 0; k < 60; k++) { const c = (lo + hi) / 2, fc = f(c); if (flo * fc <= 0) hi = c; else { lo = c; flo = fc; } }
			out.push((lo + hi) / 2);
		}
		fa = fb;
	}
	return out;
}

// ---------------------------------------------------------------- closed cylinder
export interface CavityMode { name: string; type: 'TE' | 'TM'; m: number; n: number; p: number; f: number }
const zeros = new Map<string, number[]>();
const zeroOf = (type: 'TE' | 'TM', m: number, n: number): number => {
	const k = `${type}${m}`;
	if ((zeros.get(k)?.length ?? 0) < n) zeros.set(k, besselZeros(m, Math.max(6, n), type === 'TE'));
	return zeros.get(k)![n - 1]!;
};
/** f = c / (2 pi sqrt(eps mu)) sqrt((x_mn / a)^2 + (p pi / d)^2) of a cylinder with radius a, height d and conducting walls. */
export const cavityF = (type: 'TE' | 'TM', m: number, n: number, p: number, a: number, d: number, eps = 1, mu = 1): number =>
	(C0 / (2 * Math.PI * Math.sqrt(eps * mu))) * Math.hypot(zeroOf(type, m, n) / a, (p * Math.PI) / d);
/** Every mode with azimuthal order in `orders` up to `fmax`, lowest first. TE modes need p >= 1. */
export function cavityModes(a: number, d: number, eps: number, mu: number, orders: readonly number[], fmax: number): CavityMode[] {
	const out: CavityMode[] = [];
	for (const m of orders) for (const type of ['TM', 'TE'] as const) for (let n = 1; ; n++) {
		const p0 = type === 'TE' ? 1 : 0;
		if (cavityF(type, m, n, p0, a, d, eps, mu) > fmax) break;
		for (let p = p0; ; p++) { const f = cavityF(type, m, n, p, a, d, eps, mu); if (f > fmax) break; out.push({ name: `${type}${m}${n}${p}`, type, m, n, p, f }); }
	}
	return out.sort((x, y) => x.f - y.f || (x.name < y.name ? -1 : 1));
}

/** Mode chart: frequency (GHz) of a cavity of radius `a` over height / radius, for the modes with 0, 1 or 2 periods around the axis that reach into the window. */
export function cavityChart(a: number, eps: number, mu: number, x: [number, number]): { x: [number, number]; y: [number, number]; lines: Array<{ name: string; pts: Array<[number, number]> }> } {
	const base = cavityF('TM', 0, 1, 0, a, a, eps, mu) / 1e9, y: [number, number] = [0.6 * base, 2 * base], N = 80;
	const lines = cavityModes(a, x[1] * a, eps, mu, [0, 1, 2], 1e9 * y[1]).map((c) => ({
		name: c.name,
		// even steps in the frequency-like 1/x would crowd the right; a quadratic spacing keeps the steep left smooth
		pts: Array.from({ length: N + 1 }, (_, i): [number, number] => { const t = x[0] + (x[1] - x[0]) * (i / N) ** 2; return [t, cavityF(c.type, c.m, c.n, c.p, a, t * a, eps, mu) / 1e9]; }).filter((q) => q[1] < 1.3 * y[1])
	}));
	return { x, y, lines };
}

export interface Solved { f: number; m: number; ezFraction: number }
/**
 * Name of each solved mode. Azimuthal order and kind (TM: a share of the electric field along the axis) are read from
 * the solution, so modes of equal frequency such as TE011 and TM111 are told apart; within one order and kind the k-th
 * solved mode is the k-th of the formula. Left without a name when the two frequencies differ by more than 3 %.
 */
export function nameCavityModes(solved: readonly Solved[], a: number, d: number, eps: number, mu: number): Array<CavityMode | null> {
	const top = 1.1 * Math.max(...solved.map((s) => s.f)), all = cavityModes(a, d, eps, mu, [...new Set(solved.map((s) => s.m))], top), at = new Map<string, number>();
	const out: Array<CavityMode | null> = solved.map(() => null);
	for (const i of solved.map((_, k) => k).sort((x, y) => solved[x]!.f - solved[y]!.f)) {
		const s = solved[i]!, type = s.ezFraction > 1e-3 ? 'TM' : 'TE', k = `${type}${s.m}`, n = at.get(k) ?? 0;
		const c = all.filter((q) => q.type === type && q.m === s.m)[n];
		at.set(k, n + 1);
		if (c && Math.abs(c.f - s.f) <= 0.03 * c.f) out[i] = c;
	}
	return out;
}

// ---------------------------------------------------------------- room with rigid walls
export interface RoomMode { n: [number, number, number]; name: string; f: number }
export function roomModes(L: readonly [number, number, number], c: number, fmax: number): RoomMode[] {
	const out: RoomMode[] = [], top = L.map((l) => Math.floor((2 * fmax * l) / c));
	for (let i = 0; i <= top[0]!; i++) for (let j = 0; j <= top[1]!; j++) for (let k = 0; k <= top[2]!; k++) {
		const f = (c / 2) * Math.hypot(i / L[0], j / L[1], k / L[2]);
		if (f <= fmax) out.push({ n: [i, j, k], name: `${i} ${j} ${k}`, f });
	}
	return out.sort((x, y) => x.f - y.f || (x.name > y.name ? -1 : 1));
}
/** Names of solved modes by their place in the list; modes of equal frequency (within `equal`) share all their names, since any mix of them solves the problem. */
export function nameRoomModes(f: readonly number[], L: readonly [number, number, number], c: number, equal = 1e-6): Array<{ name: string; f: number } | null> {
	const all = roomModes(L, c, 1.2 * Math.max(...f));
	return f.map((v, i) => {
		const r = all[i];
		if (!r || Math.abs(r.f - v) > 0.05 * Math.max(r.f, 1)) return null;
		return { f: r.f, name: all.filter((q) => Math.abs(q.f - r.f) <= equal * Math.max(r.f, 1)).map((q) => q.name).join(' + ') };
	});
}

// ---------------------------------------------------------------- two coaxial loops
/** Axial flux density (T) at height z on the axis of two loops with radius R at +d/2 and -d/2 carrying I1 and I2. */
export const loopsBz = (z: number, R: number, d: number, I1: number, I2: number): number =>
	(MU0 / 2) * R * R * (I1 / Math.hypot(R, z - d / 2) ** 3 + I2 / Math.hypot(R, z + d / 2) ** 3);
/** Length around z = 0 on which B stays within `rel` of its value at z = 0 (null: no field there). */
export function uniformLength(B: (z: number) => number, rel: number, zmax: number): number | null {
	const b0 = B(0);
	if (!(Math.abs(b0) > 0)) return null;
	const off = (z: number) => Math.max(Math.abs(B(z) / b0 - 1), Math.abs(B(-z) / b0 - 1)) > rel, N = 2000;
	for (let i = 1; i <= N; i++) {
		if (!off((zmax * i) / N)) continue;
		let lo = (zmax * (i - 1)) / N, hi = (zmax * i) / N;
		for (let k = 0; k < 50; k++) { const c = (lo + hi) / 2; if (off(c)) hi = c; else lo = c; }
		return lo + hi;
	}
	return 2 * zmax;
}

// ---------------------------------------------------------------- elliptical hole in an infinite plate
/** Hoop stress on the edge of a free elliptical hole (semi-axes a along x, b along y) under remote stresses sx and sy, at the parameter t of (a cos t, b sin t) (conformal map of the circle). */
export function holeHoop(t: number, a: number, b: number, sx: number, sy: number): number {
	const m = (a - b) / (a + b), den = 1 + m * m - 2 * m * Math.cos(2 * t);
	const pull = (p: number, alpha: number) => (p * (1 - m * m + 2 * m * Math.cos(2 * alpha) - 2 * Math.cos(2 * (t - alpha)))) / den;
	return pull(sx, 0) + pull(sy, Math.PI / 2);
}
/** Largest stress along x on that edge. */
export function holePeakSxx(a: number, b: number, sx: number, sy: number): number {
	let best = -Infinity;
	for (let i = 0; i <= 3600; i++) { const t = (Math.PI / 2) * (i / 3600), tx = a * Math.sin(t), ty = b * Math.cos(t); best = Math.max(best, (holeHoop(t, a, b, sx, sy) * tx * tx) / (tx * tx + ty * ty)); }
	return best;
}

// ---------------------------------------------------------------- slab guide, effective index method
/** Index of the lowest mode (field along the layer) of a film n on a substrate ns under a cover nc; null = not guided. */
export function slabIndex(t: number, lambda: number, n: number, ns: number, nc: number): number | null {
	const k = (2 * Math.PI) / lambda;
	const g = (ne: number) => { const q = Math.sqrt(n * n - ne * ne); return k * t * q - Math.atan(Math.sqrt(Math.max(0, ne * ne - ns * ns)) / q) - Math.atan(Math.sqrt(ne * ne - nc * nc) / q); };
	if (!(g(ns) > 0)) return null;
	let lo = ns, hi = n - 1e-12;
	for (let i = 0; i < 80; i++) { const c = (lo + hi) / 2; if (g(c) > 0) lo = c; else hi = c; }
	return (lo + hi) / 2;
}
/** Largest rib width that guides one lateral mode only, by the effective index method: lambda / (2 sqrt(N1^2 - N2^2)). N2 falls back to the substrate where the slab alone guides nothing. */
export function singleModeWidth(H: number, t: number, lambda: number, n: number, ns: number, nc: number): number | null {
	const N1 = slabIndex(H, lambda, n, ns, nc);
	if (N1 === null) return null;
	const N2 = slabIndex(t, lambda, n, ns, nc) ?? ns;
	return N1 > N2 ? lambda / (2 * Math.sqrt(N1 * N1 - N2 * N2)) : null;
}
