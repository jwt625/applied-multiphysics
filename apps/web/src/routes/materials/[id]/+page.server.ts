// SPDX-License-Identifier: GPL-3.0-or-later
import { error } from '@sveltejs/kit';
import { loadAtlas } from '../../../lib/atlas/disk.server';
export const entries = () => loadAtlas().materials.map((m) => ({ id: m.summary.id }));
export const load = ({ params }: { params: { id: string } }) => {
	const m = loadAtlas().materials.find((x) => x.summary.id === params.id);
	if (!m) throw error(404, 'no such material');
	return { material: m.summary };
};
