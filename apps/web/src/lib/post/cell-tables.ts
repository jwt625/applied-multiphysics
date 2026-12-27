// SPDX-License-Identifier: GPL-3.0-or-later
// Corner tetrahedra and faces of the 3D cell types (C2 node order), shared by solid3d.ts and entities.ts.
import type { Mesh } from '@amp/spec/types';

const TETS: Record<string, number[][]> = {
	tet4: [[0, 1, 2, 3]],
	tet10: [[0, 1, 2, 3]],
	hex8: [[0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6], [0, 5, 1, 6]],
	prism6: [[0, 1, 2, 3], [1, 2, 3, 4], [2, 3, 4, 5]]
};
const FACES: Record<string, number[][]> = {
	tet4: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]],
	tet10: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]],
	hex8: [[0, 4, 7, 3], [1, 2, 6, 5], [0, 1, 5, 4], [3, 7, 6, 2], [0, 3, 2, 1], [4, 5, 6, 7]],
	prism6: [[0, 2, 1], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]]
};
const NPE: Record<string, number> = { tet4: 4, tet10: 10, hex8: 8, prism6: 6 };

export function cellInfo(m: Mesh) {
	const t = m.cells.type;
	const npe = NPE[t];
	if (!npe || m.dim !== 3) throw new Error(`3D post: cell type ${t} not supported`);
	return { npe, nC: m.cells.conn.length / npe, tets: TETS[t]!, faces: FACES[t]! };
}
