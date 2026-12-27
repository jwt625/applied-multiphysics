// SPDX-License-Identifier: GPL-3.0-or-later
// Reads materials/ while the site is built (prerender only) and refuses anything that is not public:
//   - every file must resolve inside materials/ (a link that leads elsewhere stops the build);
//   - materials-private/ is only looked at for the ids of its values: a value with such an id among the public tables
//     stops the build. A public row that points to it without a value is allowed.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { parseYaml } from '@amp/spec';
import { parseCsv, toRow } from '../../../../../packages/materials/src/observations.ts';
import { LISTED_ENTRIES } from '../library/catalog';
import { buildAtlas, pageRules, type Atlas, type AtlasInput } from './build';
import { parseLicences, type Licences } from './licences';
import { pageOfLib } from './pages';
import { parseRecords } from './records';
import type { ModelLink } from './types';

const inside = (root: string, file: string): string => {
	const real = realpathSync(file), base = realpathSync(root);
	if (!real.startsWith(base + sep) || /(^|[/\\])(materials|eval)-private([/\\]|$)/.test(real)) throw new Error(`not a public materials file: ${file.slice(root.length + 1)}`);
	return real;
};

export function readPublic(repo: string): Pick<AtlasInput, 'library' | 'tables' | 'records'> {
	const root = join(repo, 'materials'), obs = join(root, 'observations');
	const read = (f: string) => readFileSync(inside(root, f), 'utf8');
	const library = new Map(readdirSync(root).filter((f) => f.endsWith('.yaml')).sort().map((f) => [f.slice(0, -5), read(join(root, f))]));
	const tables = new Map<string, string>();
	if (existsSync(obs)) for (const f of readdirSync(obs, { recursive: true, encoding: 'utf8' }).sort()) if (f.endsWith('.csv')) tables.set(f.split(sep).join('/'), read(join(obs, f)));
	const rec = join(obs, 'library-sources.yaml');
	return { library, tables, ...(existsSync(rec) ? { records: parseRecords(parseYaml(read(rec)).data) } : {}) };
}

export interface PrivateIndex { ids: Set<string>; curves: Set<string> }
/** Ids of the values kept local; empty where the folder does not exist (the hosted build). */
export function privateIndex(repo: string): PrivateIndex {
	const root = join(repo, 'materials-private');
	const out: PrivateIndex = { ids: new Set(), curves: new Set() };
	if (!existsSync(root)) return out;
	for (const f of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
		if (!f.endsWith('.csv')) continue;
		if (/(^|[/\\])curves[/\\]/.test(f)) { out.curves.add(f.split(/[/\\]/).at(-1)!); continue; }
		const t = parseCsv(readFileSync(join(root, f), 'utf8'));
		if (t.header.includes('obs_id')) for (const r of t.rows) out.ids.add(toRow(t.header, r.cells).obs_id!);
	}
	return out;
}

/** Values of the public tables that are marked private: must be empty. */
export function leaks(tables: ReadonlyMap<string, string>, priv: PrivateIndex): string[] {
	const out: string[] = [];
	for (const [f, text] of tables) {
		if (f.includes('curves/')) { if (priv.curves.has(f.split('/').at(-1)!)) out.push(f); continue; }
		if (f.endsWith('.sources.csv')) continue;
		const t = parseCsv(text);
		for (const { cells } of t.rows) {
			const r = toRow(t.header, cells);
			if (r.obs_id && priv.ids.has(r.obs_id) && ((r.value && r.value !== 'N/A') || (r.curve && r.curve !== 'N/A'))) out.push(r.obs_id);
		}
	}
	return out;
}

/** Models of the library that name a library material, with the properties they set themselves. */
export function modelsByMaterial(repo: string, entries: ReadonlyArray<{ id: string; title: string }> = LISTED_ENTRIES): Map<string, ModelLink[]> {
	const out = new Map<string, ModelLink[]>();
	for (const e of entries) {
		const file = join(repo, 'sims', `${e.id}.yaml`);
		if (!existsSync(file)) continue;
		let doc: { materials?: Array<{ ref?: string; override?: Record<string, unknown> }> };
		doc = (parseYaml(readFileSync(file, 'utf8')).data ?? {}) as typeof doc;
		for (const m of Array.isArray(doc?.materials) ? doc.materials : []) {
			if (typeof m?.ref !== 'string') continue;
			const id = m.ref.replace(/^materials\//, ''), list = out.get(id) ?? [];
			const own = Object.keys(m.override ?? {}), had = list.find((x) => x.id === e.id);
			if (had) had.own = [...new Set([...had.own, ...own])]; else list.push({ id: e.id, title: e.title, own });
			out.set(id, list);
		}
	}
	return out;
}

export function loadFrom(repo: string): Atlas {
	const pub = readPublic(repo), bad = leaks(pub.tables, privateIndex(repo));
	if (bad.length) throw new Error(`${bad.length} private material values are in the public tables, for example ${bad.slice(0, 3).join(', ')}`);
	const atlas = buildAtlas({ ...pub, models: modelsByMaterial(repo) });
	for (const p of atlas.problems) console.warn(`materials: ${p}`);
	return atlas;
}

let atlas: Atlas | null = null;
/** The build runs in apps/web. */
export const loadAtlas = (): Atlas => (atlas ??= loadFrom(resolve(process.cwd(), '../..')));

/** The attribution file of the tables, with the materials its tables belong to. */
export function licences(repo = resolve(process.cwd(), '../..')): { licences: Licences | null; names: Record<string, string> } {
	const file = join(repo, 'materials', 'observations', 'LICENSES.md');
	const names = Object.fromEntries(loadAtlas().materials.map((m) => [m.summary.id, m.summary.name]));
	const tableIds = [...readPublic(repo).tables.keys()].filter((f) => !f.includes('/') && !f.endsWith('.sources.csv')).map((f) => f.slice(0, -4));
	const libIds = new Set(readPublic(repo).library.keys());
	const byTable = new Map(pageRules([], tableIds).flatMap((p) => p.tables!.map((t) => [t, p.id] as const)));
	return { licences: existsSync(file) ? parseLicences(readFileSync(inside(join(repo, 'materials'), file), 'utf8'), (t) => byTable.get(t) ?? (libIds.has(t) ? pageOfLib(t) : undefined)) : null, names };
}
