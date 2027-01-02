// SPDX-License-Identifier: GPL-3.0-or-later
// Makes links and browser records with the code of a release and adds them to the fixed set (README.md).
//   node --no-warnings packages/spec/test/old-files/add-stored.ts <tag> <folder with the installed code of that release>
// The folder is a copy of the release (`git archive`, then `pnpm install --offline --frozen-lockfile`). Everything that is
// written comes out of the functions of that copy; this script only chooses models and edits. What did not exist in a
// release (own models: before 0.2.10) is left out.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HERE, listed } from './set.ts';

const [tag, folder] = process.argv.slice(2);
if (!tag || !folder) throw new Error('give the tag and the folder with its code');
if (listed().some((f) => f.path === `stored/${tag}.json`)) throw new Error(`${tag} is in the set: files of the set are never changed`);
const R = pathToFileURL(`${folder}/`), web = (f: string): URL => new URL(`apps/web/src/lib/${f}`, R);
/* eslint-disable @typescript-eslint/no-explicit-any */
const spec = (await import(new URL('packages/spec/src/index.ts', R).href)) as any, { physicsRegistry } = (await import(new URL('packages/physics/src/index.ts', R).href)) as any;
const diff = (await import(web('state/diff.ts').href)) as any, view = (await import(web('gfx/view-link.ts').href)) as any;
const opt = async (f: string): Promise<any> => (existsSync(web(f)) ? import(web(f).href) : null);
const link = await opt('state/link.ts'), origins = await opt('state/origins.ts'), files = await opt('own/files.ts'), models = await opt('state/own-models.ts'), fresh = await opt('state/new-model.ts');
const registry = physicsRegistry(), read = (id: string): string => readFileSync(new URL(`sims/${id}.yaml`, R), 'utf8');

/** edits a visitor makes, each with what it sets, by the names of the entries */
type Sets = Array<{ at: string; value: unknown }>;
const EDITS: Record<string, (d: any) => Sets> = {
  'a number': (d) => { const k = Object.keys(d.params).find((p) => typeof d.params[p].value === 'number')!; d.params[k].value = +(d.params[k].value * 0.99).toPrecision(6); return [{ at: `params.${k}.value`, value: d.params[k].value }]; },
  'a condition': (d) => { const p = d.physics[0], b = p.bcs.at(-1); b.label = 'Renamed by a visitor'; return [{ at: `physics.${p.id}.bcs.${b.id}.label`, value: b.label }]; },
  'a plot': (d) => { const p = d.results.plots[0]; p.label = 'Changed by a visitor'; return [{ at: `results.plots.${p.id}.label`, value: p.label }]; },
  'one more evaluation': (d) => { const g = d.results.evaluations[0], it = { ...structuredClone(g.items[0]), id: 'of_a_visitor' }; g.items.push(it); return [{ at: `results.evaluations.${g.id}.items.of_a_visitor.expr`, value: it.expr }]; },
};
const edited = (id: string, names: string[]): { was: any; now: any; sets: Sets } => { const was = spec.parseYaml(read(id)).data, now = structuredClone(was); return { was, now, sets: names.flatMap((n) => EDITS[n]!(now)) }; };
const withOrigins = (data: unknown, patch: unknown[]): unknown[] => [...patch, ...(origins?.originsAfter(data, patch) ?? [])];

// links over a model of the library: #d=
const over = [];
for (const model of ['heat-plate-fin', 'kirsch-plate', 'cylinder-cavity', 'acoustic-duct', 'poisson-square']) for (const e of Object.keys(EDITS)) {
  const { was, now, sets } = edited(model, [e]), log = await spec.createOpLog(read(model), { registry });
  await log.apply(withOrigins(was, diff.diffPatch(was, now)), { actor: 'user' });
  const no = spec.parseSpecText(log.text, registry).issues.filter((i: any) => i.severity !== 'notice'); if (no.length) throw new Error(`${model}, ${e}: the release itself refuses this edit: ${no[0].message}`);
  over.push({ model, edit: e, code: link ? link.encodeLink(link.linkEdits(was, log.data), await link.sumOf(was)) : diff.encodeShare(diff.diffPatch(was, log.data)), sets });
}
// what the picture shows: v=
const views = [{ mode: 'results', plot: 'T_map', step: 2, phase: 1.5, cm: 'viridis', reverse: true, rule: 'robust', log: true, axes: 'scale' }, { mode: 'geometry', cam: 'iso' }].map((v) => { const code = view.encodeView(v) as string; return { code, view: view.decodeView(code) }; });
// links that carry a whole model (#m=) and records of the browser, with an edit undone and one in place
const carried = [], records = [];
if (files && models) for (const model of ['', 'poisson-square', 'heat-plate-fin']) {
  const text = model ? read(model) : (fresh.newModelText('2d', 'Empty model of a visitor') as string), log = await spec.createOpLog(text, { registry });
  if (model) {
    const one = edited(model, ['a number']), two = edited(model, ['a number', 'a condition']);
    await log.apply(withOrigins(log.data, diff.diffPatch(log.data, one.now)), { actor: 'user', reason: 'params' });
    await log.apply(diff.diffPatch(one.now, two.now), { actor: 'user' });
    await log.undo({ actor: 'user' });
  } else await log.apply([{ op: 'add', path: '/params', value: { w: { value: 2, unit: 'mm' } } }], { actor: 'user' });
  const map = new Map<string, string>(), store = { get length() { return map.size; }, key: (i: number) => [...map.keys()][i] ?? null, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
  const own = new models.OwnModels(store, { tab: 'tab', site: tag.slice(1), now: () => new Date().toISOString(), newId: () => `m-${model || 'empty'}` }), made = own.create({ text });
  own.save(made.id, made.rev, { text: log.text, log: log.toJSONL() });
  const [[key, raw]] = [...map] as [[string, string]];
  records.push({ key, raw, title: spec.parseYaml(log.text).data.title, operations: log.ops.length, before: createHash('sha256').update(text).digest('hex'), text: createHash('sha256').update(log.text).digest('hex') });
  if (!files.notAModel(log.text)) carried.push({ title: spec.parseYaml(log.text).data.title, code: files.encodeText(log.text), text: createHash('sha256').update(log.text).digest('hex') });
}
const out = JSON.stringify({ release: tag, made: new Date().toISOString().slice(0, 10), over, views, carried, records }, null, 1) + '\n', path = `stored/${tag}.json`;
mkdirSync(new URL('stored/', HERE), { recursive: true });
writeFileSync(new URL(path, HERE), out, { flag: 'wx' });
appendFileSync(new URL('checksums.txt', HERE), `${createHash('sha256').update(out).digest('hex')}  ${path}\n`);
process.stdout.write(`${path}: ${over.length} links over library models, ${views.length} views, ${carried.length} links with a model, ${records.length} browser records, ${out.length} bytes\n`);
