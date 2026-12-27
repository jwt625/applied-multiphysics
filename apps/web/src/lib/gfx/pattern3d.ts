// SPDX-License-Identifier: GPL-3.0-or-later
// 3D radiation pattern (DevLog-086), pure: a quantity over the direction (theta from +z, phi from +x to +y) as a surface
// whose radius and colour are the value. Only the values of the table are drawn: straight facets between them.
import type { Drawable } from './viewer3d.ts';

/** Values over the direction, angles in rad and ascending; `v[i * phi.length + j]` at theta[i], phi[j]; NaN = no value. */
export interface AngleTable { theta: readonly number[]; phi: readonly number[]; v: ArrayLike<number>; /** the values are decibels already */ inDb?: boolean }
export interface Pattern {
	surface: Drawable;
	/** lines at round angles */
	edges: Float32Array;
	/** colour range, in dB when `db` */
	range: { min: number; max: number };
	db: boolean;
	peak: { theta: number; phi: number; v: number } | null;
	/** table row and column of each vertex */
	at: Int32Array;
	/** x, y, z axes and circles of the largest value in the xy, yz and zx planes */
	frame: Float32Array;
}

export const toDb = (v: number) => (v > 0 ? 10 * Math.log10(v) : v === 0 ? -Infinity : NaN);

/** Radius 1 = the largest value. Linear: radius in proportion to the value; dB: 0 at `floor` dB below the largest and less. */
export function patternSurface(t: AngleTable, o: { db?: boolean; floor?: number } = {}): Pattern {
	const nt = t.theta.length, np = t.phi.length, db = !!(o.db || t.inDb), floor = Math.max(1, o.floor ?? 30);
	if (nt < 2 || np < 2) throw new Error('a pattern needs at least two values of each angle');
	if (t.v.length !== nt * np) throw new Error(`${t.v.length} values for ${nt} x ${np} directions`);
	const val = Float64Array.from(t.v, (x) => (db && !t.inDb ? toDb(x) : x));
	let k0 = -1;
	for (let k = 0; k < val.length; k++) if (Number.isFinite(val[k]!) && (k0 < 0 || val[k]! > val[k0]!)) k0 = k;
	const top = k0 < 0 ? (db ? 0 : 1) : val[k0]!, low = db ? top - floor : 0;
	const rad = (x: number) => (Number.isNaN(x) ? NaN : top > low ? Math.max(0, (x - low) / (top - low)) : 0);
	const P = new Float64Array(3 * nt * np);
	for (let i = 0; i < nt; i++) for (let j = 0; j < np; j++) {
		const k = i * np + j, r = rad(val[k]!), th = t.theta[i]!, ph = t.phi[j]!;
		P[3 * k] = r * Math.sin(th) * Math.cos(ph); P[3 * k + 1] = r * Math.sin(th) * Math.sin(ph); P[3 * k + 2] = r * Math.cos(th);
	}
	// a full turn without its last sample closes on the first one
	const step = (t.phi[np - 1]! - t.phi[0]!) / (np - 1), gap = 2 * Math.PI - (t.phi[np - 1]! - t.phi[0]!), wrap = gap > 1e-6 && gap < 1.5 * step;
	const full = wrap || Math.abs(gap) <= 1e-6, last = np - 1;
	const cols = wrap ? np : np - 1, tri: number[] = [], N = new Float64Array(P.length);
	const face = (a: number, b: number, c: number) => {
		if (![a, b, c].every((k) => Number.isFinite(P[3 * k]!))) return;
		const u = [0, 1, 2].map((d) => P[3 * b + d]! - P[3 * a + d]!), w = [0, 1, 2].map((d) => P[3 * c + d]! - P[3 * a + d]!);
		const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
		if (!n.some((x) => Math.abs(x) > 1e-14)) return; // a pole or a null: no area
		tri.push(a, b, c);
		for (const k of [a, b, c]) for (let d = 0; d < 3; d++) N[3 * k + d] = N[3 * k + d]! + n[d]!;
	};
	for (let i = 0; i + 1 < nt; i++) for (let j = 0; j < cols; j++) {
		const a = i * np + j, b = a + np, c = i * np + ((j + 1) % np), d = c + np;
		face(a, b, d); face(a, d, c);
	}
	// both ends of a full turn are the same direction, and so are all samples of a pole
	const same = (L: number[]) => { for (let d = 0; d < 3; d++) { const s = L.reduce((x, k) => x + N[3 * k + d]!, 0); for (const k of L) N[3 * k + d] = s; } };
	if (full && !wrap) for (let i = 0; i < nt; i++) same([i * np, i * np + last]);
	for (const i of [0, nt - 1]) if (Math.abs(Math.sin(t.theta[i]!)) < 1e-9) same(Array.from({ length: np }, (_, j) => i * np + j));
	const pos = new Float32Array(3 * tri.length), nrm = new Float32Array(pos.length), col = new Float32Array(tri.length), at = Int32Array.from(tri);
	tri.forEach((k, m) => {
		const l = Math.hypot(N[3 * k]!, N[3 * k + 1]!, N[3 * k + 2]!) || 1;
		for (let d = 0; d < 3; d++) { pos[3 * m + d] = P[3 * k + d]!; nrm[3 * m + d] = N[3 * k + d]! / l; }
		col[m] = Math.max(low, val[k]!);
	});
	// lines about every 15 degrees, on samples of the table
	const every = (a: readonly number[]) => Math.max(1, Math.round((Math.PI / 12) / ((a[a.length - 1]! - a[0]!) / (a.length - 1))));
	const et = every(t.theta), ep = every(t.phi), seg: number[] = [];
	const line = (a: number, b: number) => { if (Number.isFinite(P[3 * a]!) && Number.isFinite(P[3 * b]!)) for (const k of [a, b]) seg.push(P[3 * k]!, P[3 * k + 1]!, P[3 * k + 2]!); };
	for (let i = 0; i < nt; i++) for (let j = 0; j < np; j++) {
		const k = i * np + j;
		if (j % ep === 0 && i + 1 < nt) line(k, k + np);
		if (i % et === 0 && j < cols) line(k, i * np + ((j + 1) % np));
	}
	const frame: number[] = [];
	for (let d = 0; d < 3; d++) {
		const e = [0, 0, 0]; e[d] = 1.2;
		frame.push(-e[0]!, -e[1]!, -e[2]!, e[0]!, e[1]!, e[2]!);
		for (let m = 0; m < 72; m++) for (const q of [m, m + 1]) { const p = [0, 0, 0], a = (q * Math.PI) / 36; p[d] = Math.cos(a); p[(d + 1) % 3] = Math.sin(a); frame.push(p[0]!, p[1]!, p[2]!); }
	}
	return {
		surface: { pos, val: col, disp: null, nrm }, edges: Float32Array.from(seg), range: { min: low, max: top }, db, at, frame: Float32Array.from(frame),
		peak: k0 < 0 ? null : { theta: t.theta[Math.floor(k0 / np)]!, phi: t.phi[k0 % np]!, v: val[k0]! }
	};
}

/** Direction of the table nearest to where a ray first meets the pattern; null beside it. */
export function patternHit(p: Pattern, o: readonly number[], d: readonly number[]): number | null {
	const X = p.surface.pos;
	let best = Infinity, out: number | null = null;
	for (let f = 0; f < X.length; f += 9) {
		const e1x = X[f + 3]! - X[f]!, e1y = X[f + 4]! - X[f + 1]!, e1z = X[f + 5]! - X[f + 2]!, e2x = X[f + 6]! - X[f]!, e2y = X[f + 7]! - X[f + 1]!, e2z = X[f + 8]! - X[f + 2]!;
		const px = d[1]! * e2z - d[2]! * e2y, py = d[2]! * e2x - d[0]! * e2z, pz = d[0]! * e2y - d[1]! * e2x, det = e1x * px + e1y * py + e1z * pz;
		if (Math.abs(det) < 1e-18) continue;
		const sx = o[0]! - X[f]!, sy = o[1]! - X[f + 1]!, sz = o[2]! - X[f + 2]!, u = (sx * px + sy * py + sz * pz) / det;
		if (u < 0 || u > 1) continue;
		const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0]! * qx + d[1]! * qy + d[2]! * qz) / det;
		if (v < 0 || u + v > 1) continue;
		const s = (e2x * qx + e2y * qy + e2z * qz) / det;
		if (s > 0 && s < best) { best = s; const w = 1 - u - v; out = p.at[f / 3 + (w >= u && w >= v ? 0 : u >= v ? 1 : 2)]!; }
	}
	return out;
}

interface Swept { x: number[]; y: number[]; v: number[]; xName: string; yName: string; xUnit: string; yUnit: string; unit: string }
/** A quantity over two swept angles as a table of directions, or why it is none. phi: the angle with phi or az in its
 *  name, else the second one. Angles without a unit are in rad. */
export function angleTable(m: Swept): AngleTable | string {
	const rad = (u: string) => (u === 'deg' ? Math.PI / 180 : u === '' || u === '1' || u === 'rad' ? 1 : NaN), phiX = /phi|az/i.test(m.xName) && !/phi|az/i.test(m.yName);
	for (const [n, u] of [[m.xName, m.xUnit], [m.yName, m.yUnit]] as const) if (!Number.isFinite(rad(u))) return `a pattern needs two angles; ${n} is in ${u}`;
	const T = phiX ? m.y : m.x, F = phiX ? m.x : m.y, ft = rad(phiX ? m.yUnit : m.xUnit), fp = rad(phiX ? m.xUnit : m.yUnit), nx = m.x.length;
	const theta = T.map((q) => q * ft), phi = F.map((q) => q * fp);
	if (theta[0]! < -1e-9 || theta[theta.length - 1]! > Math.PI + 1e-9) return `${phiX ? m.yName : m.xName}, the angle from the z axis, runs from 0 to 180 deg`;
	if (phi[phi.length - 1]! - phi[0]! > 2 * Math.PI + 1e-9) return `${phiX ? m.xName : m.yName} runs over more than a full turn`;
	return { theta, phi, v: T.flatMap((_, i) => F.map((_, j) => (phiX ? m.v[i * nx + j]! : m.v[j * nx + i]!))), ...(m.unit === 'dB' ? { inDb: true } : {}) };
}
