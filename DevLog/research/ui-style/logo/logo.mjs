// SPDX-License-Identifier: GPL-3.0-or-later
// Logo proposals. Every field, mesh and matrix here is computed. Marks live in a 64 x 64 box; tones 1 (strong) to 3 (faint).
const r = (v) => +v.toFixed(2);
const P = (pts) => 'M' + pts.map(([x, y]) => `${r(x)} ${r(y)}`).join('L') + 'Z';
const T = { 1: '#7fb6f5', 2: '#3987e5', 3: '#1f4f8c', 4: '#2462b5', w: '#f2f1ec' };
/** Kirsch 1898: stress along the load in an infinite plate with a round hole, load 1 along x, hole radius 1 */
function sxx(q, t) {
	const u = 1 / (q * q), c2 = Math.cos(2 * t), s2 = Math.sin(2 * t), c = Math.cos(t), s = Math.sin(t);
	const rr = (1 - u) / 2 + (1 - 4 * u + 3 * u * u) / 2 * c2, tt = (1 + u) / 2 - (1 + 3 * u * u) / 2 * c2, rt = -(1 + 2 * u - 3 * u * u) / 2 * s2;
	return rr * c * c - 2 * rt * s * c + tt * s * s;
}
const LOGOS = {};
{ // 1 quarter of a plate with a round hole, load along x: the two symmetry planes cut the model to one quarter
	const a = 27, O = [2, 62], H = Math.PI / 2, clip = (level, sign, t0) => {
		const inside = (q, t) => sign * (sxx(q, t) - level) > 0, out = [], back = [];
		for (let i = 0; i <= 90; i += 1.5) {
			const t = Math.abs(t0 - i * Math.PI / 180), c = Math.cos(t), s = Math.sin(t); const edge = Math.min(60 / a / Math.max(c, 1e-9), 60 / a / Math.max(s, 1e-9));
			let q0 = 1.0001; while (q0 < edge && !inside(q0, t)) q0 += 0.002; if (q0 >= edge) continue;
			let q = q0; while (q < edge && inside(q, t)) q += 0.002; q = Math.min(q, edge);
			out.push([O[0] + a * q * c, O[1] - a * q * s]); back.unshift([O[0] + a * q0 * c, O[1] - a * q0 * s]);
		}
		return P([...out, ...back]);
	};
	const plate = `M2 ${62 - a}A${a} ${a} 0 0 1 ${2 + a} 62H62V2H2Z`, high = clip(1.3, 1, H), low = clip(0.5, -1, 0);
	LOGOS.plate = { name: 'Quarter plate', parts: [[2, plate], [3, low], [1, high]], mono: [[plate + low, 1], [low, 0.36]] };
}
{ // 2 coupled system matrix: two fields on two nodes each, every node couples both fields
	// 1D chain of 4 unknowns (u1 u2 | T1 T2): K_uu and K_TT from the two-node bar element, coupling between the fields
	const n = 4, s = 12, g = 4, at = (i) => 2 + i * (s + g); let d = '', o = '', c = '';
	for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const sq = `M${r(at(j))} ${r(at(i))}h${s}v${s}h-${s}z`; if (i === j) d += sq; else if (Math.abs(i - j) === 1 && i + j !== 3) o += sq; else if (Math.abs(i - j) === 1) c += sq; }
	LOGOS.matrix = { name: 'System matrix', parts: [[2, d], [4, o], [1, c]], mono: [[d + o + c, 1]] };
}
{ // the same idea with three unknowns: each coupled to its neighbour; 4 px squares with 1 px gaps at 16 px
	let d = '', c = '';
	for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const sq = `M${4 + 20 * j} ${4 + 20 * i}h16v16h-16z`; if (i === j) d += sq; else if (Math.abs(i - j) === 1) c += sq; }
	LOGOS.matrix3 = { name: 'System matrix, 3 x 3', parts: [[2, d], [1, c]], mono: [[d + c, 1]] };
}
{ // 3 two elements with a shared edge
	const k = 3.2;
	LOGOS.edge = { name: 'Shared edge', parts: [[2, P([[2, 2 + 2 * k], [2, 62], [62 - 2 * k, 62]])], [1, P([[2 + 2 * k, 2], [62, 2], [62, 62 - 2 * k]])]], mono: [[P([[2, 2 + 2 * k], [2, 62], [62 - 2 * k, 62]]) + P([[2 + 2 * k, 2], [62, 2], [62, 62 - 2 * k]]), 1]] };
}
{ // 4 hat function: 1 at the centre node, 0 at the six nodes around it, seen from 30 degrees above
	const R0 = 30, h = 41, e = 0.5, cx = 32, cy = 46, ring = Array.from({ length: 6 }, (_, i) => { const t = i * Math.PI / 3; return [cx + R0 * Math.cos(t), cy + R0 * Math.sin(t) * e]; }), top = [cx, cy - h * Math.sqrt(1 - e * e)];
	const f = (i) => P([ring[i], ring[(i + 1) % 6], top]);
	LOGOS.hat = { name: 'Hat function', parts: [[1, f(2)], [2, f(1)], [3, f(0)]], stroke: 'M' + ring.slice(3).concat([ring[0]]).map((p) => p.map(r).join(' ')).join('L'), mono: [[f(2), 1], [f(1), 0.66], [f(0), 0.36]] };
}
{ // 5 mesh to field: upper half of a quarter disc as elements, lower half its solution in equal steps
	const O = [2, 62], Q = (q, t) => [O[0] + q * Math.cos(t), O[1] - q * Math.sin(t)], rs = [0, 30, 60], H = Math.PI / 2; let tri = '';
	for (const [i0, i1] of [[0, 1], [1, 2]]) { const t0 = Math.PI / 4, m = i0 + 1; for (let k = 0; k < m; k++) { const a = t0 + k * (H - t0) / m, b = t0 + (k + 1) * (H - t0) / m; if (i0 === 0) tri += P([O, Q(rs[1], a), Q(rs[1], b)]); else tri += P([Q(rs[i0], a), Q(rs[i1], a), Q(rs[i1], b)]) + P([Q(rs[i0], a), Q(rs[i1], b), Q(rs[i0], b)]); } }
	// steady radial heat flow between radius 6 and 60: T ~ ln(60 / q); equal steps of T at q = 6, 12.9, 27.9, 60
	const band = (a, b) => { const A = Q(a, 0), B = Q(b, 0), C = Q(b, Math.PI / 4), D = Q(a, Math.PI / 4); return `M${A.map(r).join(' ')}L${B.map(r).join(' ')}A${r(b)} ${r(b)} 0 0 0 ${C.map(r).join(' ')}L${D.map(r).join(' ')}A${r(a)} ${r(a)} 0 0 1 ${A.map(r).join(' ')}Z`; };
	const q = [0.01, 60 * 10 ** (-2 / 3), 60 * 10 ** (-1 / 3), 60];
	LOGOS.meshfield = { name: 'Mesh to field', parts: [[1, band(q[0], q[1])], [2, band(q[1], q[2])], [3, band(q[2], q[3])]], line: tri, mono: [[band(q[0], q[1]), 1], [band(q[1], q[2]), 0.62], [band(q[2], q[3]), 0.32]] };
}
export { LOGOS, T };
export function mark(k, { mono = null, size = 64, bg = null, pad = 0, lw = 3 } = {}) {
	const L = LOGOS[k], body = mono ? L.mono.map(([d, o]) => `<path d="${d}" fill="${mono}"${o < 1 ? ` fill-opacity="${o}"` : ''} fill-rule="evenodd"/>`).join('') : L.parts.map(([t, d]) => `<path d="${d}" fill="${T[t]}" fill-rule="evenodd"/>`).join('');
	const line = L.line ? `<path d="${L.line}" fill="none" stroke="${mono ?? T[1]}" stroke-width="${lw}" stroke-linejoin="miter"/>` : '';
	const v = `${-pad} ${-pad} ${64 + 2 * pad} ${64 + 2 * pad}`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${v}" width="${size}" height="${size}">${bg ? `<rect x="${-pad}" y="${-pad}" width="${64 + 2 * pad}" height="${64 + 2 * pad}" fill="${bg}"/>` : ''}${body}${line}</svg>`;
}
