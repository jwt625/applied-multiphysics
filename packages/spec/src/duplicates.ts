// SPDX-License-Identifier: GPL-3.0-or-later
// Ids used twice. Shapes, materials, physics, conditions, couplings, studies, datasets, evaluations and their items,
// tables, plots and their items share one namespace; entries that are switched off keep their id. Reads the model as
// written, so that an unfinished entry elsewhere does not hide a duplicate.
import type { PathKey } from './registry.ts';

export interface DuplicateId { id: string; path: PathKey[]; first: PathKey[]; /** both places in words */ used: string; message: string }

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);

/** lists that hold ids: keys to the list, word for one entry, lists inside an entry */
interface Lists { keys: string[]; word: string; inner?: Lists[] }
const LISTS: Lists[] = [
  { keys: ['geometry', 'features'], word: 'shape' },
  { keys: ['materials'], word: 'material' },
  { keys: ['physics'], word: 'physics', inner: [{ keys: ['bcs'], word: 'condition' }] },
  { keys: ['couplings'], word: 'coupling' },
  { keys: ['studies'], word: 'study' },
  { keys: ['results', 'datasets'], word: 'dataset' },
  { keys: ['results', 'evaluations'], word: 'evaluation', inner: [{ keys: ['items'], word: 'item' }] },
  { keys: ['results', 'tables'], word: 'table' },
  { keys: ['results', 'plots'], word: 'plot', inner: [{ keys: ['items'], word: 'item' }] },
];

export function duplicateIds(data: unknown): DuplicateId[] { return walk(data).out; }

/** Every name of this namespace with the kind of entry that has it: "shape", "condition". A name that only an inner
 *  entry has, such as a layer of an extrusion, is not in it: an entry of the model may be called the same. */
export function namesInUse(data: unknown): Map<string, string> { return new Map([...walk(data).seen].map(([id, x]) => [id, x.word])); }

function walk(data: unknown): { out: DuplicateId[]; seen: Map<string, { path: PathKey[]; say: string; word: string }> } {
  const out: DuplicateId[] = [], seen = new Map<string, { path: PathKey[]; say: string; word: string }>();
  const visit = (at: unknown, base: PathKey[], lists: readonly Lists[], owner: string) => {
    for (const l of lists) {
      const v = l.keys.reduce<unknown>((x, k) => (isObj(x) ? x[k] : undefined), at);
      if (!Array.isArray(v)) continue;
      v.forEach((e, i) => {
        if (!isObj(e)) return;
        const path = [...base, ...l.keys, i], id = typeof e.id === 'string' ? e.id : '';
        const say = `${l.word} ${i + 1}${owner}${e.enabled === false ? ' (switched off)' : ''}`;
        const first = id ? seen.get(id) : undefined;
        const used = first ? `used by ${first.say} and by ${say}; every id stands for one entry, rename one of them` : '';
        if (first) out.push({ id, path, first: first.path, used, message: `duplicate id '${id}': ${used}` });
        else if (id) seen.set(id, { path, say, word: l.word });
        if (l.inner) visit(e, path, l.inner, ` of ${l.word} ${id ? `'${id}'` : i + 1}`);
      });
    }
  };
  visit(data, [], LISTS, '');
  return { out, seen };
}
