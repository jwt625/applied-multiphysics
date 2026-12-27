// SPDX-License-Identifier: GPL-3.0-or-later
// What a landing preview was made from: the sims file, the values of the library materials it uses, and the engine source.
// previews.ts stores the three in src/lib/landing/previews.json. A picture is out of date when the sims file or a material
// value changed. An engine change alone does not mark it: that would mark every picture at each change of a solver.
// Usage: node scripts/preview-inputs.ts   lists the pictures that are out of date (exit 1 when there are any) and counts
//        those made with an earlier engine. No browser, no build, about a second.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseYaml } from '@amp/spec';

export const GEN = 'previews/2';
const repo = fileURLToPath(new URL('../../..', import.meta.url));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
type O = Record<string, unknown>;

/** Keys of a material value that state where it comes from, not what it is. */
const TEXT = new Set(['accessed', 'basis', 'cte_kind', 'derivation', 'label', 'locator', 'missing', 'n_medium_note', 'na', 'note', 'reading', 'source', 'status', 'text', 'uncertainty', 'conditions', 'via']);
/** Numbers of a material file in a fixed order, without sources and remarks; the named sets only when `sets`. */
function values(v: unknown, sets: boolean): unknown {
	if (Array.isArray(v)) return v.map((x) => values(x, sets));
	if (!v || typeof v !== 'object') return v;
	return Object.fromEntries(Object.entries(v as O).filter(([k]) => !TEXT.has(k) && (sets || k !== 'alternatives')).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, values(x, sets)]));
}

/** Materials (ids in the model) whose named sets the settings of physics, couplings or studies choose; a choice under no material id counts for every one. */
function setsIn(node: unknown, ids: ReadonlySet<string>, at: string | null = null, out = new Set<string>()): Set<string> {
	if (Array.isArray(node)) for (const x of node) setsIn(x, ids, at, out);
	else if (node && typeof node === 'object') for (const [k, x] of Object.entries(node as O)) {
		if (k === 'alternative' && x !== undefined && x !== null) for (const id of at ? [at] : ids) out.add(id);
		setsIn(x, ids, ids.has(k) ? k : at, out);
	}
	return out;
}

export const simHash = (text: string): string => sha(`${GEN}\n${text}`);

/** Hash of the values of every library material the model uses; '' when it uses none. `read` gives a material file. */
export function materialsHash(simText: string, read: (id: string) => string | null): string {
	const model = parseYaml(simText).data as O, mats = (model.materials ?? []) as Array<{ id: string; ref?: string; alternative?: unknown }>;
	const named = setsIn([model.physics, model.couplings, model.studies], new Set(mats.map((m) => m.id)));
	const used = new Map<string, boolean>();
	for (const m of mats) if (m.ref) { const id = m.ref.replace(/^materials\//, ''); used.set(id, (used.get(id) ?? false) || m.alternative !== undefined || named.has(m.id)); }
	if (!used.size) return '';
	return sha([...used].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, sets]) => {
		const t = read(id), d = t === null ? null : (parseYaml(t).data as O);
		return `${id} ${JSON.stringify(d && values({ properties: d.properties, models: d.models }, sets))}`;
	}).join('\n'));
}
export const readMaterial = (id: string): string | null => { const f = join(repo, 'materials', `${id}.yaml`); return existsSync(f) ? readFileSync(f, 'utf8') : null; };

export const ENGINE_DIRS = ['core', 'geom', 'materials', 'mesh', 'physics', 'post', 'spec'].map((p) => `packages/${p}/src`);
/** Short hash of the engine source, from the git blob id of each file. */
export const engineHash = (blobs: Array<[path: string, id: string]>): string => sha(blobs.map(([p, id]) => `${p} ${id}`).sort().join('\n')).slice(0, 12);
export function engineNow(): string {
	const out: Array<[string, string]> = [];
	for (const d of ENGINE_DIRS) for (const e of readdirSync(join(repo, d), { recursive: true, withFileTypes: true })) if (e.isFile()) {
		const f = join(e.parentPath, e.name), b = readFileSync(f);
		out.push([f.slice(repo.length), createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')]);
	}
	return engineHash(out);
}

export interface PreviewInputs { hash: string; materials?: string; engine?: string }
/** Why a picture is out of date, or null. */
export function staleReason(p: PreviewInputs | undefined, simText: string, read = readMaterial): string | null {
	if (!p) return 'no picture';
	if (p.hash !== simHash(simText)) return 'model file changed';
	return p.materials !== materialsHash(simText, read) ? 'material values changed' : null;
}

export const MANIFEST = new URL('../src/lib/landing/previews.json', import.meta.url);
/** Every picture of the manifest that is out of date, with the reason. */
export function staleNow(sims = (JSON.parse(readFileSync(MANIFEST, 'utf8')) as { sims: Record<string, PreviewInputs> }).sims): Array<{ id: string; why: string }> {
	return Object.keys(sims).flatMap((id) => {
		const f = join(repo, 'sims', `${id}.yaml`), why = existsSync(f) ? staleReason(sims[id], readFileSync(f, 'utf8')) : 'model file missing';
		return why ? [{ id, why }] : [];
	});
}
export const remake = (ids: readonly string[]): string => `make them again: node --max-old-space-size=1536 scripts/previews.ts --only ${ids.join(',')}`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const sims = (JSON.parse(readFileSync(MANIFEST, 'utf8')) as { sims: Record<string, PreviewInputs> }).sims;
	const now = engineNow(), list = staleNow(sims), stale = list.map((x) => x.id);
	for (const x of list) console.log(`${x.id}: ${x.why}`);
	console.log(`${Object.keys(sims).length} models with previews, ${stale.length} out of date, ${Object.values(sims).filter((s) => s.engine !== now).length} made with an earlier engine (information only)`);
	if (stale.length) console.log(remake(stale));
	process.exitCode = stale.length ? 1 : 0;
}
