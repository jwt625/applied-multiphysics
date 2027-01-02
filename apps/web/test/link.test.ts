// SPDX-License-Identifier: GPL-3.0-or-later
// Links with edits over an example (src/lib/state/link.ts): entries by id, over an example that has changed since, and
// the cases in which none of the edits is made because it cannot be known where one belongs. Links of old releases:
// old-links.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { applyPatch, parseYaml, schemaId, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { diffPatch, encodeShare, jsonEq } from '../src/lib/state/diff.ts';
import { encodeLink, formOf, linkEdits, linkSays, readLink, sumOf, type History, type Read, type Today } from '../src/lib/state/link.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SIMS = new URL('../../../sims/', import.meta.url), sim = (id: string): any => parseYaml(readFileSync(new URL(`${id}.yaml`, SIMS), 'utf8')).data;
const reg = physicsRegistry(), faults = (d: unknown): number => validateSpec(d, reg).issues.filter((i) => i.severity !== 'notice').length;
const over = (data: unknown, more: Partial<Today> = {}): Today => ({ data, base: async () => null, history: async () => null, faults, ...more });
const change = (d: any, f: (x: any) => void): any => { const x = structuredClone(d); f(x); return x; };
const made = async (was: unknown, now: unknown): Promise<string> => encodeLink(linkEdits(was, now), await sumOf(was));
const got = (r: Read, today: unknown): any => { assert.ok(!('no' in r), 'no' in r ? r.why : ''); return applyPatch(today, r.patch).doc; };
const plate = sim('heat-plate-fin');

test('a link over the same example gives exactly the model that was sent, for every example', async () => {
  for (const f of readdirSync(SIMS).filter((x) => x.endsWith('.yaml'))) {
    const was = sim(f.slice(0, -5)), now = change(was, (x) => {
      x.title = 'Mine'; x.params = { ...x.params, of_visitor: { value: 1, unit: 'mm' } }; delete x.description;
      for (const l of [x.geometry.features, x.materials, x.physics, x.physics[0].bcs, x.studies, x.results?.plots, x.results?.evaluations]) if (l?.length) l.at(-1).label = 'Mine';
      x.physics[0].bcs?.unshift({ ...x.physics[0].bcs[0], id: 'first_of_visitor' });
      if (x.results?.plots?.length > 1) { x.results.plots.splice(0, 1); x.results.plots.push({ ...x.results.plots[0], id: 'of_visitor' }); }
      if (x.mesh?.refine) x.mesh.refine[0].h = '1 um';
      x.materials?.reverse();
    });
    const r = await readLink(await made(was, now), over(was));
    assert.ok(!('no' in r) && r.changed === '', f);
    assert.ok(jsonEq(got(r, was), now), f);
  }
});

test('the example got other entries since: an edit stays at its entry, and the page says that the example has changed', async () => {
  const code = await made(plate, change(plate, (x) => { x.physics[0].bcs.at(-1).label = 'Mine'; x.results.plots.push({ ...x.results.plots.at(-1), id: 'of_visitor' }); }));
  const id = plate.physics[0].bcs.at(-1).id, last = plate.results.plots.at(-1).id;
  const today = change(plate, (x) => { x.physics[0].bcs.reverse(); x.results.plots = x.results.plots.filter((p: any) => p.id !== last); });
  const r = await readLink(code, over(today)), now = got(r, today);
  assert.equal((r as any).changed, 'since');
  assert.deepEqual(now.physics[0].bcs.filter((b: any) => b.label === 'Mine').map((b: any) => b.id), [id]);
  assert.equal(now.results.plots.at(-1).id, 'of_visitor', 'its neighbour is gone: at the end');
  assert.match(linkSays(r, 'link')!.text, /^This example has changed since the link was made\. The changes of the link are in place/);
});

test('no edit of a link is made when one of them cannot be placed', async () => {
  const two = (f: (x: any) => void): Promise<string> => made(plate, change(plate, (x) => { x.title = 'Mine'; f(x); }));
  const no = async (code: string, today: unknown, why: RegExp) => { const r = await readLink(code, over(today)); assert.ok('no' in r); assert.equal(r.no, 'unclear'); assert.match(r.why, why); assert.match(linkSays(r, 'link')!.text, /it is not certain where the changes of the link belong\. This is the example without its changes/); };
  const label = await two((x) => { x.physics[0].bcs[0].label = 'Mine'; }), id = plate.physics[0].bcs[0].id;
  await no(label, change(plate, (x) => { x.physics[0].bcs.splice(0, 1); }), new RegExp(`no element with id '${id}'`));
  // the id was given to an entry of another type
  await no(label, change(plate, (x) => { x.physics[0].bcs[0].type = 'insulation'; }), /test .* failed/);
  // entries without an id
  const refined = change(plate, (x) => { x.mesh.refine = [{ select: 'bnd:a', h: '1 mm' }, { select: 'bnd:b', h: '2 mm' }]; });
  const h = encodeLink(linkEdits(refined, change(refined, (x) => { x.mesh.refine[1].h = '3 mm'; })), await sumOf(refined));
  await no(h, change(refined, (x) => { x.mesh.refine.reverse(); }), /test .* failed/);
  // the result has faults that the example of today has not
  await no(await two((x) => { x.params.of_visitor = { value: 1, unit: 'mm' }; x.params.more = { expr: `of_visitor + ${Object.keys(plate.params)[0]}` }; }), change(plate, (x) => { x.params = {}; }), /do not fit/);
});

test('a link with numbers: certain only when all versions that it fits agree', async () => {
  const list = (ids: string[]) => ({ schema: schemaId(0), results: { plots: ids.map((id) => ({ id, type: 'plot2d', label: id })) }, mesh: { refine: [{ h: ids[0] }] } });
  const form = (d: unknown) => ({ lists: formOf(d).lists }), a = list(['p', 'q']), b = list(['n', 'p', 'q']), none = (): number => 0;
  const h: History = { last: await sumOf(b), n: 2, forms: [form(b), { ...form(a), other: ['/mesh/refine'] }] }, o = over(b, { history: async () => h, faults: none, format: 0 });
  const old = (was: unknown, f: (x: any) => void) => encodeShare(diffPatch(was, change(was, f)));
  const both = await readLink(old(a, (x) => { x.results.plots[0].label = 'Mine'; }), o);
  assert.ok('no' in both && /other entries in other versions/.test(both.why));
  assert.match(linkSays(both, 'link')!.text, /^This is an older link, and this example has changed over time: it is not certain where the changes of the link belong\. This is the example without its changes\./);
  // the third plot is only in one of them
  const one = await readLink(old(b, (x) => { x.results.plots[2].label = 'Mine'; }), o);
  assert.equal(got(one, b).results.plots[2].label, 'Mine');
  assert.match(linkSays(one, 'link')!.text, /^This is an older link, and this example has changed over time\. The changes of the link are in place/);
  // a list that got longer replaces the whole list: what came since stays
  const more = await readLink(old(a, (x) => { x.results.plots.push({ id: 'of_visitor', type: 'plot1d' }); }), o);
  assert.deepEqual(got(more, b).results.plots.map((p: any) => p.id), ['n', 'p', 'q', 'of_visitor']);
  const plain = await readLink(old(b, (x) => { x.mesh.refine[0].h = '1'; }), o);
  assert.ok('no' in plain && /by number/.test(plain.why));
  // one version only, and the example is still that one
  assert.deepEqual(await readLink(old(b, (x) => { x.mesh.refine[0].h = '1'; }), over(b, { history: async () => ({ ...h, n: 1, forms: [form(b)] }), format: 0 })), { patch: [{ op: 'replace', path: '/mesh/refine/0/h', value: '1' }], changed: '' });
  assert.equal((await readLink(old(b, (x) => { x.mesh.refine[0].h = '1'; }), over(b, { format: 0 })) as any).no, 'unclear', 'an example that had no such links');
});

test('a link of an earlier format is laid over the example of that format, then both are brought up to date', async () => {
  const was = { ...plate, schema: schemaId(0), mesh: { ...plate.mesh, mesher: 'any' } }, today = { ...plate, schema: schemaId(1) };
  const code = encodeLink(linkEdits(was, change(was, (x) => { x.title = 'Mine'; x.mesh.mesher = 'other'; })), await sumOf(was), 0);
  const r = await readLink(code, over(today, { format: 1, base: async (n) => (n === 0 ? was : null) }));
  assert.deepEqual(r, { patch: [{ op: 'replace', path: '/title', value: 'Mine' }], changed: '' });
  assert.equal((await readLink(code, over(today, { format: 1 })) as any).no, 'unclear');
});

test('damaged and newer links are told apart', async () => {
  const good = await made(plate, change(plate, (x) => { x.title = 'Mine'; })), says = async (c: string) => { const r = await readLink(c, over(plate)); assert.ok('no' in r); return `${r.no}: ${linkSays(r, 'link')!.text}`; };
  assert.match(await says(good.slice(0, -9)), /^damaged: The link is not complete\. This is the example without its changes\./);
  assert.match(await says('***'), /^damaged/);
  assert.match(await says(encodeShare({ v: 2 })), /^newer: The link was made with a newer version of the site; reload the page to get it\./);
  assert.match(await says(encodeLink([], 'x', 99)), /^newer/);
  // brackets of the code that hold no patch
  assert.match(await says(encodeShare([{ op: 'nothing' }])), /^unclear/);
});
