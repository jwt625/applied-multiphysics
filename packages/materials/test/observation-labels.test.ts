// SPDX-License-Identifier: GPL-3.0-or-later
// Published material values: a value is called measured only when its original was read, every source has a line in
// LICENSES.md, and remarks hold no internal row numbers. Reads the public tables and materials/*.yaml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseYaml } from '@amp/spec';
import { parseCsv } from '../src/observations.ts';
import { DEFAULT_OBSERVATIONS_DIR, readObservationFiles } from '../src/observations-node.ts';

type Column = 'obs_id' | 'process' | 'conditions' | 'method' | 'basis' | 'fitted_to' | 'uncertainty_origin' | 'source_id' | 'locator' | 'read_status' | 'note' | 'citation' | 'doi_or_url' | 'access';
type Rec = Record<Column, string>;
interface Leaf { id?: string; reading?: { kind: string; status: string; note: string; checked: string }; value?: unknown; basis?: string; source?: string | string[]; locator?: string; alternatives?: Leaf[] }
interface Material { id: string; sources: Record<string, { citation: string; doi?: string; url?: string; read?: string }>; properties: Record<string, Leaf> }
interface Entry { material: string; property: string; alternative?: string; kind: string; status: string; note: string; checked: string }
interface Origin { citation: string; link: string; used_in: string[]; kind: string; licence: string; checked: string }

const files = readObservationFiles(DEFAULT_OBSERVATIONS_DIR);
const table = (name: string): Rec[] => { const t = parseCsv(files.get(name) as string); return t.rows.map((r) => Object.fromEntries(t.header.map((h, i) => [h, r.cells[i] ?? ''])) as Rec); };
const names = [...files.keys()].filter((f) => !f.includes('/') && f.endsWith('.csv') && !f.endsWith('.sources.csv')).sort();
const rows = names.flatMap((n) => { const src = new Map(table(n.replace('.csv', '.sources.csv')).map((s) => [s.source_id, s])); return table(n).map((r) => ({ table: n, r, s: src.get(r.source_id) as Rec })); });
const licences = readFileSync(join(DEFAULT_OBSERVATIONS_DIR, 'LICENSES.md'), 'utf8');
const records = parseYaml(readFileSync(join(DEFAULT_OBSERVATIONS_DIR, 'library-sources.yaml'), 'utf8')).data as { schema: string; entries: Entry[]; sources: Origin[] };
const root = resolve(DEFAULT_OBSERVATIONS_DIR, '..');
const library = readdirSync(root).filter((f) => f.endsWith('.yaml')).map((f) => parseYaml(readFileSync(join(root, f), 'utf8')).data as Material);
const KINDS = new Set(['original', 'report', 'compilation', 'database', 'abstract', 'second_hand', 'datasheet', 'standard', 'correlation']);
const READ = new Set(['original', 'report']);
const list = (s: string | string[] | undefined): string[] => (s === undefined ? [] : Array.isArray(s) ? s : [s]);
const values = library.flatMap((m) => Object.entries(m.properties).flatMap(([property, l]) => [l, ...(l.alternatives ?? [])].map((x) => ({ m, property, x, alternative: x === l ? undefined : x.id, keys: list(x.source) })))).filter((v) => v.keys.length > 0);
const kindOf = new Map(records.sources.flatMap((s) => s.used_in.map((u) => [u, s.kind] as const)));
const name = (v: { m: Material; property: string; alternative?: string }): string => [v.m.id, v.property, v.alternative].filter(Boolean).join('/');
/** `reading` of the values themselves; entries of the record file are for values that have none. */
const entries: Entry[] = [...records.entries, ...values.filter((v) => v.x.reading).map((v) => ({ material: v.m.id, property: v.property, ...(v.alternative ? { alternative: v.alternative } : {}), ...v.x.reading! }))];
const none = (bad: string[], what: string): void => assert.deepEqual(bad, [], what);

/** 'abstract, Results' names a second place that was read and is allowed. Wording of a citation, a place or a reading note that shows the original was not read or that others' values are listed. */
const COMPILED = /recommended values|summary of physical properties|thermochemical tables|properties of metals and alloys|cryogenic technologies group|handbook|electrical resistivity of copper, gold|refractive index of silicon and germanium and its/i;
const DATABASE = /(?:primar(?:y|ies)|paper)(?: and the handbook)? not read/i;
const ABSTRACT = /^abstract\b(?!, )|abstract only|search extract/i;

test('rows: measured with the original read never rests on a compilation, a database entry or an abstract', () => {
  assert.ok(rows.length > 1000);
  const measured = rows.filter(({ r }) => r.basis === 'measured' && r.read_status === 'primary_read');
  assert.ok(measured.length > 100);
  none(measured.filter(({ r, s }) => s.read_status !== 'primary_read' || ABSTRACT.test(r.locator) || ABSTRACT.test(s.access)
    || COMPILED.test(s.citation) || /\b(?:quoted (?:by|value|from)|original not read)\b/i.test(r.note)).map(({ r }) => r.obs_id), 'labelled measured');
});

test('rows: a value from an abstract or from another paper says so', () => {
  none(rows.filter(({ r }) => r.read_status === 'primary_abstract' && !r.note.startsWith('quoted from the abstract')).map(({ r }) => r.obs_id), 'abstract not named');
  none(rows.filter(({ r }) => r.read_status !== 'secondary' && /, quoting |\bquoted value\b|original not read/i.test(`${r.locator}; ${r.note}`)).map(({ r }) => r.obs_id), 'quoted but not marked secondary');
});

test('simulation values: every source has a record, and the records name existing values', () => {
  assert.equal(records.schema, 'amp-library-sources/0');
  none(values.flatMap((v) => v.keys.map((k) => `${v.m.id}/${k}`)).filter((k) => !KINDS.has(kindOf.get(k) ?? '')), 'source without a kind');
  const known = new Set(values.map(name)), sources = new Set(library.flatMap((m) => Object.keys(m.sources).map((k) => `${m.id}/${k}`)));
  assert.ok(values.filter((v) => v.x.reading).length >= 70);
  none(entries.map((e) => [e.material, e.property, e.alternative].filter(Boolean).join('/')).filter((k, i, a) => !known.has(k) || a.indexOf(k) !== i), 'entry without a value, or listed twice');
  none(records.sources.flatMap((s) => s.used_in).filter((k, i, a) => !sources.has(k) || a.indexOf(k) !== i), 'source record without a source, or listed twice');
  none([...entries, ...records.sources].filter((e) => !KINDS.has(e.kind) || !/^\d{4}-\d\d-\d\d$/.test(e.checked)).map((e) => JSON.stringify(e)), 'kind or date');
});

test('simulation values: measured only when the original was read', () => {
  const entry = new Map(entries.map((e) => [[e.material, e.property, e.alternative].filter(Boolean).join('/'), e]));
  const bad: string[] = [];
  for (const v of values) {
    const e = entry.get(name(v)), read = v.keys.every((k) => READ.has(kindOf.get(`${v.m.id}/${k}`) ?? ''));
    if (e ? e.status === 'measured' && !READ.has(e.kind) : false) bad.push(`${name(v)}: entry says measured, kind ${e?.kind}`);
    // the record is checked against the wording of the library file, so that a wrong kind does not pass
    if (v.x.basis === 'measured' && (e ? e.status === 'measured' : read)) for (const k of v.keys) {
      const s = v.m.sources[k]!;
      const db = /^refractiveindex\.info/.test(v.x.locator ?? '') && DATABASE.test(s.read ?? '');
      if (COMPILED.test(s.citation) || db || ABSTRACT.test(s.read ?? '') || ABSTRACT.test(v.x.locator ?? '') || /recommended values/i.test(v.x.locator ?? '')) bad.push(`${name(v)}: ${k}`);
    }
  }
  none(bad, 'labelled measured');
});

test('LICENSES.md: every source of a published row and of a simulation value has a line with its terms', () => {
  const lines = licences.split('\n').filter((l) => /^\| .+ \|$/.test(l)).map((l) => l.slice(2, -2).split(' | '));
  const has = (link: string, citation: string, id: string): boolean => lines.some((c) => (/^\d+$/.test(c[3] ?? '')) && (c[2] ?? '').split(', ').includes(id)
    && ((link !== '' && link !== 'N/A' && c[1]!.toLowerCase().endsWith(link.toLowerCase())) || c[0]!.slice(0, 40) === citation.replaceAll('|', '/').slice(0, 40)));
  const bad = new Set<string>();
  for (const { table: t, s } of rows) if (!has(s.doi_or_url, s.citation, t.replace('.csv', ''))) bad.add(`${t}: ${s.source_id}`);
  for (const s of records.sources) {
    if (!s.licence.trim()) bad.add(`${s.link}: no licence text`);
    for (const u of s.used_in) if (!has(s.link, s.citation, u.split('/')[0]!)) bad.add(u);
  }
  none([...bad], 'source without a line');
  assert.match(licences, new RegExp(`hold ${rows.length} published rows`));
});

test('visible text holds no internal ids', () => {
  const ids = new Set(rows.map(({ r }) => r.obs_id));
  const internal = (text: string): boolean => {
    const rest = text.replace(/[a-z0-9]+(?:-[a-z0-9]+)*--\w+--\d{3}\b/g, (id) => (ids.has(id) ? '' : id));
    return /\w--\d{3}\b|\bid retired\b|\bstored before\b|\bthis reader\b/i.test(rest);
  };
  assert.ok(internal('see k--012') && internal('x--k--999') && !internal(`see ${rows[0]!.r.obs_id}`));
  const cells: Column[] = ['process', 'conditions', 'method', 'fitted_to', 'uncertainty_origin', 'locator', 'note'];
  none(rows.flatMap(({ r }) => cells.filter((c) => internal(r[c])).map((c) => `${r.obs_id} ${c}`)), 'row text');
  none(entries.filter((e) => internal(e.note) || /\w+(?:19|20)\d\d\b|\.yaml/.test(e.note)).map((e) => e.note), 'record notes');
  const shown = `${licences}\n${records.sources.map((s) => s.licence).join('\n')}`;
  none(shown.split('\n').filter((l) => internal(l) || /\bDecided on\b|\.yaml\b|DevLog|-private/.test(l)), 'licence text');
});
