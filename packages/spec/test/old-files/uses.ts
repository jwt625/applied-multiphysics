// SPDX-License-Identifier: GPL-3.0-or-later
// What a model file uses, as a set of short lines. Two files with the same lines are the same to the reader of the format.
//   at <path>: <form>      a field, with the types of the entries on the way, and the form of its value
//   word <path>: <word>    a word out of a fixed list (plane-stress, direct, viridis ...)
//   <physics type> <dim>   also conditions, couplings, studies, pairs of physics in one study
//   name <part>, result <name>, unit <u>, material <id>
// Names chosen by the author are left out: parts carry the type of the feature, results the type of the physics, digits are #.

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x: unknown): Obj[] => (Array.isArray(x) ? x.filter(isObj) : []);

/** Text written for a person, names chosen by the author, and references to them. */
const FREE = new Set(['id', 'title', 'description', 'label', 'text', 'source', 'note', 'name', 'case', 'unit', 'expr', 'select', 'over', 'data', 'physics', 'study', 'from', 'to', 'base', 'tools', 'ref', 'param', 'material', 'field', 'date', 'url', 'about', 'why']);
/** Groups whose keys are names chosen by the author. */
const NAMED = new Set(['params', 'values', 'override', 'missing']);
const PART = /^(dom|bnd|edg|pnt|edge|pt):(\S+)$/;
/** Names of sides, edges and corners that the program gives (numbers as #). Every other word in a part name is the author's. */
const SIDES = new Set(['left', 'right', 'top', 'bottom', 'edge', 'side', 'start', 'end', 'xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax']);

export function spaceOf(d: Obj): string {
  const g = isObj(d.geometry) ? d.geometry : {};
  return g.dim === 2 ? (g.axisym === true ? 'axisymmetric' : '2D') : `${String(g.dim)}D`;
}

export function usesOf(d: Obj): Set<string> {
  const out = new Set<string>(), space = spaceOf(d), geometry = isObj(d.geometry) ? d.geometry : {};
  const shape = new Map(list(geometry.features).map((f) => [String(f.id), String(f.type)])), phys = new Map(list(d.physics).map((p) => [String(p.id), String(p.type)]));
  const ids = new Set<string>(isObj(d.params) ? Object.keys(d.params) : []);
  const collect = (x: unknown): void => { if (Array.isArray(x)) x.forEach(collect); else if (isObj(x)) { if (typeof x.id === 'string') ids.add(x.id); Object.values(x).forEach(collect); } };
  collect(d);

  // one part name: bnd:plate.left -> name bnd:rect.left; generated numbers and joints stay visible as # and &
  const part = (s: string): void => {
    const m = PART.exec(s); if (!m) return;
    const rest = m[2]!.replace(/[A-Za-z_][\w-]*/g, (w, at: number, all: string) => (shape.has(w) && all[at - 1] !== '.' ? shape.get(w)! : SIDES.has(w) || /^[epv]\d+$/.test(w) ? w : '*')).replace(/\d+/g, '#');
    out.add(`name ${m[1]}:${rest}`);
  };
  const expression = (s: string): void => {
    for (const m of s.matchAll(/\b([A-Za-z_][\w-]*)\.([A-Za-z_]\w*)/g)) {
      const t = phys.get(m[1]!); if (!t) continue;
      const known = m[2]!.split('_').map((w) => (ids.has(w) ? '*' : w)).join('_');
      const own = [...ids].filter((i) => i.length > 2 && known.includes(i)).sort((a, b) => b.length - a.length)[0];
      out.add(`result ${t}.${(own ? known.replace(own, '*') : known).replace(/\d+/g, '#')}`);
    }
    for (const m of s.matchAll(/\b([a-z][a-z0-9]*)\(/g)) out.add(`function ${m[1]}`);
  };
  const form = (v: unknown): string => {
    if (v === null) return 'null';
    if (Array.isArray(v)) return `list of ${[...new Set(v.map(form))].sort().join(' or ') || 'nothing'}`;
    if (isObj(v)) return 'expr' in v && !('type' in v) ? 'formula with unit' : 'value' in v && !('type' in v) ? (Array.isArray(v.value) ? 'list with unit' : 'number with unit') : 'group';
    if (typeof v === 'string') return v === 'N/A' ? 'N/A' : PART.test(v) ? 'part' : /^[-+]?[\d.]+(e[-+]?\d+)?\s+\S+$/i.test(v) ? 'text with unit' : 'text';
    return typeof v === 'boolean' ? String(v) : 'number';
  };
  const walk = (v: unknown, path: string, key: string): void => {
    if (Array.isArray(v)) { for (const x of v) { if (isObj(x) || Array.isArray(x)) walk(x, `${path}[${isObj(x) && typeof x.type === 'string' ? x.type : ''}]`, key); else walk(x, path, key); } return; }
    if (isObj(v)) {
      for (const [k, x] of Object.entries(v)) {
        const named = NAMED.has(key) && key !== 'override', p = named ? `${path}.*` : `${path}.${k}`;
        out.add(`at ${p}: ${form(x)}`);
        walk(x, p, named ? '*' : k);
        if (k === 'unit' && typeof x === 'string') out.add(`unit ${x}`);
      }
      return;
    }
    if (typeof v !== 'string') return;
    if (PART.test(v)) { part(v); return; }
    if (key === 'ref' && v.startsWith('materials/')) { out.add(`material ${v.slice(10)}`); return; }
    if (!path.startsWith('.provenance') && !path.startsWith('.assumptions')) {
      if (!['title', 'description', 'label', 'text', 'note', 'source'].includes(key)) { expression(v); const u = /^[-+]?[\d.]+(?:e[-+]?\d+)?\s+(\S+)$/i.exec(v); if (u) out.add(`unit ${u[1]}`); }
    }
    if (!FREE.has(key) && !ids.has(v) && /^[A-Za-z][A-Za-z0-9+-]*$/.test(v) && !path.startsWith('.params')) out.add(`word ${path}: ${v}`);
  };
  for (const [k, v] of Object.entries(d)) { out.add(`at .${k}: ${form(v)}`); walk(v, `.${k}`, k); }

  for (const f of shape.values()) out.add(`geometry ${f} ${space}`);
  for (const p of list(d.physics)) { out.add(`physics ${String(p.type)} ${space}`); for (const b of list(p.bcs)) out.add(`condition ${String(p.type)} ${String(b.type)} ${space}`); }
  for (const c of list(d.couplings)) out.add(`coupling ${String(c.type)} ${space}`);
  for (const s of list(d.studies)) out.add(`study ${String(s.type)} of ${(Array.isArray(s.physics) ? s.physics : []).map((p) => phys.get(String(p)) ?? '?').sort().join(' and ')} ${space}`);
  return out;
}
