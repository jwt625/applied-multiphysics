// SPDX-License-Identifier: GPL-3.0-or-later
// Materials data as files, written while the site is built: <id>.json (read by the material page), <id>.csv and
// <id>.yaml (downloads), index.json (what exists).
import { error } from '@sveltejs/kit';
import { loadAtlas } from '../../../../lib/atlas/disk.server';
import { toCsv, toYaml } from '../../../../lib/atlas/export';

export const prerender = true;
export const entries = () => [{ file: 'index.json' }, ...loadAtlas().materials.flatMap(({ summary: m }) => ['json', 'csv', 'yaml'].map((x) => ({ file: `${m.id}.${x}` })))];

const TYPES = { json: 'application/json', csv: 'text/csv; charset=utf-8', yaml: 'text/yaml; charset=utf-8' } as const;
export function GET({ params }: { params: { file: string } }) {
	const i = params.file.lastIndexOf('.'), id = params.file.slice(0, i), ext = params.file.slice(i + 1) as keyof typeof TYPES;
	const all = loadAtlas().materials;
	const m = all.find((x) => x.summary.id === id);
	let body: string;
	if (params.file === 'index.json') body = JSON.stringify(all.map((x) => x.summary));
	else if (!m || !(ext in TYPES)) throw error(404, 'no such material');
	else body = ext === 'json' ? JSON.stringify(m.data) : ext === 'csv' ? toCsv(m.data) : toYaml(m.data);
	return new Response(body, { headers: { 'content-type': TYPES[ext] } });
}
