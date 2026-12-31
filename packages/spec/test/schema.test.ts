// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as z from 'zod';
import { parseSpecText, formatIssues } from '../src/yaml.ts';
import { validateSpec, resolveDotted } from '../src/validate.ts';
import { specJsonSchema, quantity, SpecSchema, schemaAt, type Spec } from '../src/schema.ts';
import { createRegistry } from '../src/registry.ts';
import { wave1Registry, WAVE1 } from '../src/provisional/wave1.ts';
import { HEROES, readHero, fixtureIds } from './heroes.ts';
import { resolveQuantity, classifyString } from '../src/quantity.ts';
import { checkSelections, type EntityResolver } from '../src/selection.ts';
import { parseEntityId, entityOverlaps } from '../src/ids.ts';

const reg = wave1Registry();
const read = readHero;
const KIRSCH = read('kirsch-plate');

/** Replace one exact substring (must occur once). */
function edit(text: string, from: string, to: string): string {
  const i = text.indexOf(from);
  assert.ok(i >= 0 && text.indexOf(from, i + 1) < 0, `fixture substring not unique: ${from}`);
  return text.slice(0, i) + to + text.slice(i + from.length);
}
const codes = (text: string) => parseSpecText(text, reg).issues.map((i) => `${i.code} ${i.dotted}`);

test('all six hero fixtures validate (frozen copies, test/fixtures)', () => {
  assert.deepEqual(fixtureIds(), [...HEROES].sort());
  for (const id of HEROES) {
    const r = parseSpecText(read(id), reg);
    assert.ok(r.ok, `${id}:\n${formatIssues(r.issues)}`);
    assert.equal(r.spec?.id, id);
  }
});

test('every material value in the examples is a materials/ ref or N/A covered by missing', () => {
  for (const id of HEROES) {
    const r = parseSpecText(read(id), reg);
    for (const m of r.spec!.materials ?? []) {
      for (const [k, v] of Object.entries(m.override ?? {})) {
        const na = v === 'N/A' || (typeof v === 'object' && v !== null && (v as { value: unknown }).value === 'N/A');
        assert.ok(na, `${id} materials.${m.id}.override.${k} is not N/A`);
      }
      if (m.ref) assert.ok((r.spec!.missing ?? []).some((x) => typeof x !== 'string' && x.path === `materials.${m.id}.ref`), `${id}: ref ${m.ref} without a missing entry`);
    }
  }
});

test('unknown keys are rejected at every level, with line and column', () => {
  const top = parseSpecText(edit(KIRSCH, 'title: Plate with a hole', 'title: Plate with a hole\ncolour: red'), reg);
  assert.equal(top.ok, false);
  const i0 = top.issues.find((i) => i.code === 'unknown_key');
  assert.equal(i0?.dotted, 'colour');
  assert.equal(i0?.line, 8);
  assert.equal(i0?.col, 1);
  assert.match(i0!.message, /unknown key 'colour' \(allowed: schema, id, title/);
  assert.deepEqual(codes(edit(KIRSCH, 'settings: {model: plane-stress}', 'settings: {model: plane-stress, thikness: "1 mm"}')), ['unknown_key physics.0.settings.thikness']);
  assert.deepEqual(codes(edit(KIRSCH, '{id: sym_x, type: roller,', '{id: sym_x, type: roller, value: 1,')), ['unknown_key physics.0.bcs.0.value']);
  assert.deepEqual(codes(edit(KIRSCH, 'size: {hmax: "W/40"}', 'size: {hmax: "W/40", hmn: "1 mm"}')), ['unknown_key mesh.size.hmn']);
  assert.deepEqual(codes(edit(KIRSCH, 'params.W: {basis: user,', 'params.W: {basis: user, confidence: high,')), ['unknown_key provenance.values.params.W.confidence']);
  assert.deepEqual(codes(edit(KIRSCH, '{id: steel, ref:', '{id: steel, override: {Youngs: "200 GPa"}, ref:')), ['unknown_key materials.0.override.Youngs']);
});

test('unitless dimensional values are rejected; dimensionless ones accepted', () => {
  assert.deepEqual(codes(edit(KIRSCH, 'size: {hmax: "W/40"}', 'size: {hmax: 5}')), ['quantity mesh.size.hmax']);
  const r = parseSpecText(edit(KIRSCH, 'radius: "D/2"', 'radius: 5'), reg);
  assert.match(r.issues[0]!.message, /unitless value 5 for a quantity in m/);
  assert.deepEqual(codes(edit(KIRSCH, 'traction: ["sigma_inf", "0 Pa"]', 'traction: ["sigma_inf", 0]')), ['quantity physics.0.bcs.2.settings.traction.1']);
  assert.deepEqual(codes(edit(KIRSCH, '{value: [0, 0], unit: mm}', '[0, 0]')), ['quantity geometry.features.1.settings.center.0', 'quantity geometry.features.1.settings.center.1']);
  // dimensionless quantity (refine grading) takes a bare number
  assert.deepEqual(codes(edit(KIRSCH, 'size: {hmax: "W/40"}', 'size: {hmax: "W/40", grading: 1.3}')), []);
});

test('dimension mismatches, unknown params and N/A coverage are reported', () => {
  assert.match(parseSpecText(edit(KIRSCH, 'radius: "D/2"', 'radius: "2 MPa"'), reg).issues[0]!.message, /expected a quantity in m, got Pa/);
  assert.match(parseSpecText(edit(KIRSCH, 'radius: "D/2"', 'radius: "D*D"'), reg).issues[0]!.message, /expected a quantity in m, got m\^2/);
  assert.match(parseSpecText(edit(KIRSCH, 'radius: "D/2"', 'radius: "Dx/2"'), reg).issues[0]!.message, /unknown variable 'Dx'/);
  assert.match(parseSpecText(edit(KIRSCH, 'radius: "D/2"', 'radius: "D + 1"'), reg).issues[0]!.message, /incompatible units/);
  assert.deepEqual(codes(edit(KIRSCH, 'radius: "D/2"', 'radius: N/A')), ['na_without_missing geometry.features.1.settings.radius']);
  assert.deepEqual(codes(edit(KIRSCH, 'radius: "D/2"', 'radius: N/A}}\n    # x\n    - {id: dummy, type: rect, settings: {size: ["1 mm", "1 mm"], center: ["0 mm", "0 mm"]').replace('missing:\n', 'missing:\n  - {path: geometry.features.hole.settings.radius, what: radius}\n')), []);
  assert.deepEqual(codes(edit(KIRSCH, 'sigma_inf: {value: 1, unit: MPa,', 'sigma_inf: {value: 1, unit: MPx,')), ['custom params.sigma_inf.unit'], 'no cascade into expressions that use the param');
  assert.ok(codes(edit(KIRSCH, 'D: {value: 10, unit: mm,', 'D: {value: "W/20 + D",')).some((c) => c.startsWith('param_cycle')));
  assert.ok(codes(edit(KIRSCH, 'D: {value: 10, unit: mm, range: [1, 10]', 'D: {value: 12, unit: mm, range: [1, 10]')).includes('param_range params.D.value'));
});

test('selections: entity grammar, kinds per node type, feature existence, material overlap, duplicate ids', () => {
  assert.deepEqual(codes(edit(KIRSCH, 'select: ["bnd:quarter.left"]', 'select: ["dom:quarter"]')), ['custom physics.0.bcs.0.select.0']);
  assert.deepEqual(codes(edit(KIRSCH, 'select: ["bnd:quarter.left"]', 'select: ["bnd:quater.left"]')), ['unknown_feature physics.0.bcs.0.select.0']);
  assert.deepEqual(codes(edit(KIRSCH, 'select: ["bnd:quarter.left"]', 'select: ["quarter.left"]')), ['invalid_format physics.0.bcs.0.select.0']);
  assert.deepEqual(codes(edit(KIRSCH, '{id: steel, ref: materials/structural-steel, select: ["dom:plate"]}', '{id: steel, ref: materials/structural-steel, select: ["dom:plate"]}\n  - {id: alu, ref: materials/aluminum, select: ["dom:plate#1"]}')), ['material_overlap materials.1.select.0']);
  assert.deepEqual(codes(edit(KIRSCH, '{id: sym_y,', '{id: sym_x,')), ['duplicate_id physics.0.bcs.1.id']);
  assert.deepEqual(codes(edit(KIRSCH, 'tools: [hole]', 'tools: [hole2]')), ['unknown_feature geometry.features.2.settings.tools.0']);
  assert.deepEqual(codes(edit(KIRSCH, '{id: std1, type: stationary, physics: [solid]}', '{id: std1, type: stationary, physics: [solid2]}')), ['unknown_physics studies.0.physics.0']);
  assert.deepEqual(codes(edit(KIRSCH, '{id: sol_std1, type: solution, data: std1}', '{id: sol_std1, type: solution, data: std2}')), ['unknown_study results.datasets.0.data']);
});

test('registry: unknown types are named, physics vs geometry dimension checked, new types need no core edit', () => {
  const r = parseSpecText(edit(KIRSCH, 'type: elastic', 'type: elasticity'), reg);
  assert.match(r.issues[0]!.message, /unknown physics type 'elasticity' \(registered: acoustics, elastic, em-modes/);
  assert.deepEqual(codes(edit(KIRSCH, 'type: elastic', 'type: em-modes').replace(/      - \{id: (sym_x|sym_y|tension|open).*\n/g, '').replace('    settings: {model: plane-stress}\n', '').replace('    bcs:\n', '')), []);
  const d3 = codes(edit(KIRSCH, 'dim: 2', 'dim: 3'));
  assert.deepEqual(d3.filter((c) => c.startsWith('space_dim')), ['space_dim geometry.features.0.type', 'space_dim geometry.features.1.type']);
  assert.ok(d3.includes('check physics.0.settings.model'), 'registration check hook runs');
  // a physics package registers a new physics + bc without touching core files
  const mine = wave1Registry();
  mine.register({ kind: 'physics', type: 'electrostatics', dims: ['2d'], settings: z.strictObject({ eps0Scale: quantity('1').optional() }) });
  mine.register({ kind: 'bc', type: 'potential', for: ['electrostatics'], select: ['bnd'], settings: z.strictObject({ V: quantity('V') }) });
  const es = KIRSCH.replace(/physics:\n[\s\S]*?\nmesh:/, 'physics:\n  - id: es\n    type: electrostatics\n    select: ["dom:plate"]\n    bcs:\n      - {id: v1, type: potential, select: ["bnd:hole.edge"], settings: {V: "1 kV"}}\nmesh:').replace('physics: [solid]', 'physics: [es]').replace(/solid\.sxx/g, 'es.V');
  const ok = parseSpecText(es, mine);
  assert.ok(ok.ok, formatIssues(ok.issues));
  assert.deepEqual(parseSpecText(es.replace('"1 kV"', '"1 A"'), mine).issues.map((i) => i.dotted), ['physics.0.bcs.0.settings.V']);
  assert.equal(parseSpecText(es, reg).ok, false, 'the default registry does not know electrostatics');
  assert.throws(() => mine.register({ kind: 'physics', type: 'heat' }), /already registered/);
  mine.register({ kind: 'physics', type: 'heat', dims: ['2d'] }, { replace: true });
  assert.ok(WAVE1.every((r) => r.provisional));
});

test('YAML level: syntax errors, duplicate keys, anchors and aliases carry positions', () => {
  const dup = parseSpecText(edit(KIRSCH, 'id: kirsch-plate', 'id: kirsch-plate\nid: again'), reg);
  assert.equal(dup.issues[0]?.code, 'yaml');
  assert.equal(dup.issues[0]?.line, 7);
  const alias = parseSpecText(edit(KIRSCH, 'W: {value: 200, unit: mm,', 'W: &w {value: 200, unit: mm,').replace('sigma_inf: {value: 1, unit: MPa, description: remote uniaxial tension}', 'sigma_inf: *w'), reg);
  assert.ok(alias.issues.some((i) => /anchors are not allowed/.test(i.message)));
  assert.ok(alias.issues.some((i) => /aliases are not allowed/.test(i.message)));
  const syn = parseSpecText('schema: amp-spec/0\nid: [unclosed\n', reg);
  assert.equal(syn.ok, false);
  assert.ok(syn.issues[0]?.line);
});

test('quantity forms resolve to SI', () => {
  const scope = new Map([['a', { si: 5e-3, dim: [1, 0, 0, 0, 0] }]]);
  const si = (q: unknown) => { const r = resolveQuantity(q, scope); assert.equal(r.na, false); return (r as { si: number }).si; };
  assert.equal(si('5 mm'), 5e-3);
  assert.equal(si({ value: 5, unit: 'mm' }), 5e-3);
  assert.equal(si('2*a'), 1e-2);
  assert.ok(Math.abs(si('2[mm] + a') - 7e-3) < 1e-18);
  assert.ok(Math.abs(si('100 degC') - 373.15) < 1e-9);
  assert.equal(si('2.4 GHz'), 2.4e9);
  assert.equal(resolveQuantity('N/A', scope).na, true);
  assert.equal(classifyString('2*a').kind, 'expr');
  assert.equal(classifyString('750 W/(m^2*K)').kind, 'literal');
  assert.throws(() => resolveQuantity({ value: '2*a', unit: 'mm' }, scope), /takes a number or "N\/A"/);
  assert.throws(() => resolveQuantity('2[degC]', scope), /affine units/);
});

test('provenance and dotted paths resolve by index or element id', () => {
  const r = parseSpecText(read('heat-plate-fin'), reg);
  assert.deepEqual(resolveDotted(r.data, 'physics.ht.bcs.film.settings.h'), ['physics', 0, 'bcs', 2, 'settings', 'h']);
  assert.deepEqual(resolveDotted(r.data, 'physics.0.bcs.2.settings.h'), ['physics', 0, 'bcs', 2, 'settings', 'h']);
  assert.equal(resolveDotted(r.data, 'physics.ht.bcs.nope'), null);
  assert.deepEqual(codes(edit(read('heat-plate-fin'), 'params.Lx: {basis', 'params.Lz: {basis')), ['unresolved_path provenance.values.params.Lz']);
  assert.deepEqual(codes(edit(read('heat-plate-fin'), '{path: materials.solid.override.k,', '{path: materials.solid.override.kk,')), ['unresolved_path missing.0.path', 'na_without_missing materials.0.override.k.value']);
});

test('JSON Schema export: one generated schema, dimensional quantities exclude bare numbers', () => {
  const js = specJsonSchema(reg) as { $defs?: Record<string, { $ref?: string; anyOf?: { type?: string }[]; 'x-amp-quantity'?: string }>; properties?: Record<string, unknown> };
  const text = JSON.stringify(js);
  assert.ok(text.length > 1000);
  const defs = js.$defs ?? {};
  const forms = (name: string) => defs[(defs[name]?.$ref ?? '').replace('#/$defs/', '')]?.anyOf ?? [];
  assert.equal(defs['Quantity_m']?.['x-amp-quantity'], 'm');
  assert.ok(forms('Quantity_m').length === 3 && !forms('Quantity_m').some((b) => b.type === 'number'), 'length quantity admits no bare number');
  assert.ok(forms('Quantity_1').some((b) => b.type === 'number'), 'dimensionless quantity admits a number');
  // no bound on the whole: only the browser reads it, and this registry holds a few physics only. What an agent gets, one part
  // at a time, is bounded for the complete registry in packages/agent/test/tools.test.ts
  assert.ok(text.includes('"x-amp-selection"'));
  assert.ok(text.includes('"additionalProperties":false'));
  for (const t of ['elastic', 'heat', 'magnetostatics', 'em-modes', 'emw', 'acoustics']) assert.ok(text.includes(`"const":"${t}"`), t);
  // the empty registry still exports (registered parts fail closed)
  assert.ok(JSON.stringify(specJsonSchema(createRegistry())).length > 500);
});

test('static types come from the same schema (generic form)', () => {
  const r = SpecSchema.safeParse(parseSpecText(KIRSCH, reg).data);
  assert.ok(r.success);
  const s: Spec = r.data;
  const bc = s.physics?.[0]?.bcs?.[0];
  assert.equal(bc?.type, 'roller');
  assert.equal(validateSpec(s, reg).ok, true);
});

/**
 * Test-only reference of the canonical resolver rules (the real one is exported by @amp/geom): exact id, split
 * pieces `id#k` at any depth, transitive closure over `parent`; unknown ids reported, never thrown.
 */
const refResolver: EntityResolver = (table, kind, ids) => {
  const list = table[kind] ?? [];
  const indices = new Set<number>();
  const unknown: string[] = [];
  for (const id of ids) {
    const sel = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const e of list) if (!sel.has(e.id) && ([...sel].some((x) => e.id.startsWith(`${x}#`)) || e.parent?.some((p) => sel.has(p)))) { sel.add(e.id); grew = true; }
    }
    const hit = list.map((e, i) => (sel.has(e.id) ? i : -1)).filter((i) => i >= 0);
    if (!hit.length) unknown.push(id);
    hit.forEach((i) => indices.add(i));
  }
  return { indices: [...indices].sort((a, b) => a - b), unknown };
};

test('entity ids: repeated #k split suffixes (L3 audit S1); spec checks grammar, the injected resolver expands', () => {
  assert.deepEqual(parseEntityId('dom:p#2#1'), { kind: 'dom', feature: 'p', features: ['p'], subs: [[]], sub: [], split: [2, 1] });
  // fragment overlap pieces (coordinator contract changelog 2026-11-06) and layer sub-entities .L<k>
  assert.deepEqual(parseEntityId('dom:a&b#1'), { kind: 'dom', feature: 'a&b', features: ['a', 'b'], subs: [[], []], sub: [], split: [1] });
  // a copy of an array in an overlap piece keeps its number (DevLog-097)
  assert.deepEqual(parseEntityId('dom:a.3&b.2.1&c.full'), { kind: 'dom', feature: 'a.3&b.2.1&c', features: ['a', 'b', 'c'], subs: [['3'], ['2', '1'], ['full']], sub: ['full'], split: [] });
  assert.deepEqual(parseEntityId('bnd:slab.L2.top')?.sub, ['L2', 'top']);
  for (const bad of ['dom:&a', 'dom:a&', 'dom:a&&b', 'dom:a&1b', 'dom:a@2', 'bnd:a.b&c']) assert.equal(parseEntityId(bad), null, bad);
  assert.deepEqual(codes(edit(KIRSCH, '{id: steel, ref: materials/structural-steel, select: ["dom:plate"]}', '{id: steel, ref: materials/structural-steel, select: ["dom:quarter&hole"]}')), []);
  assert.deepEqual(codes(edit(KIRSCH, '{id: steel, ref: materials/structural-steel, select: ["dom:plate"]}', '{id: steel, ref: materials/structural-steel, select: ["dom:quarter&nope"]}')), ['unknown_feature materials.0.select.0']);
  assert.deepEqual(parseEntityId('bnd:base.top#1#3')?.split, [1, 3]);
  assert.deepEqual(parseEntityId('dom:plate')?.split, []);
  for (const bad of ['dom:a#', 'dom:a##1', 'dom:a#1#', 'dom:a#x', `dom:a${'#1'.repeat(9)}`]) assert.equal(parseEntityId(bad), null, bad);
  // the schema accepts double-split ids in selections
  assert.deepEqual(codes(edit(KIRSCH, '{id: steel, ref: materials/structural-steel, select: ["dom:plate"]}', '{id: steel, ref: materials/structural-steel, select: ["dom:plate#2#1"]}')), []);
  // material overlap at any split depth
  assert.deepEqual(codes(edit(KIRSCH, '{id: steel, ref: materials/structural-steel, select: ["dom:plate"]}', '{id: steel, ref: materials/structural-steel, select: ["dom:plate"]}\n  - {id: alu, ref: materials/aluminum, select: ["dom:plate#2#1"]}').replace('missing:\n', 'missing:\n  - {path: materials.alu.ref, what: x}\n')), ['material_overlap materials.1.select.0']);
  assert.equal(entityOverlaps('dom:p#2', 'dom:p#2#1'), true);
  assert.equal(entityOverlaps('dom:p#2', 'dom:p#21'), false);
});

test('checkSelections: notice without geometry; with a built table, unknown ids through the canonical resolver', () => {
  const spec = parseSpecText(KIRSCH, reg).spec!;
  const none = checkSelections(spec);
  assert.equal(none.length, 1);
  assert.equal(none[0]!.severity, 'notice');
  assert.equal(none[0]!.message, 'selection not checked: geometry not built');
  const table = {
    domains: [{ id: 'dom:plate#1', parent: ['dom:plate'] }, { id: 'dom:plate#2#1', parent: ['dom:plate#2'] }, { id: 'dom:plate#2#2', parent: ['dom:plate#2'] }],
    boundaries: [{ id: 'bnd:quarter.left' }, { id: 'bnd:quarter.right' }, { id: 'bnd:quarter.top#1#1' }, { id: 'bnd:hole.edge' }],
  };
  assert.deepEqual(refResolver(table, 'domains', ['dom:plate']).indices, [0, 1, 2], 'parent id selects pieces at every depth');
  assert.deepEqual(refResolver(table, 'domains', ['dom:plate#2']).indices, [1, 2]);
  assert.deepEqual(refResolver(table, 'domains', ['dom:plate#2#1']).indices, [1]);
  const issues = checkSelections(spec, { table, resolve: refResolver }).map((i) => i.dotted);
  assert.deepEqual(issues, ['physics.0.bcs.1.select.0'], 'only bnd:quarter.bottom is missing from the table');
});

test('audit S3: __proto__/constructor/prototype keys are rejected in YAML records, ids and dotted paths', () => {
  for (const k of ['__proto__', 'constructor', 'prototype']) {
    const r = parseSpecText(edit(KIRSCH, 'params:\n', `params:\n  ${k}: "5 mm"\n`), reg);
    assert.equal(r.ok, false, k);
    assert.match(r.issues[0]!.message, new RegExp(`key '${k}' is not allowed`));
    assert.equal(parseSpecText(edit(KIRSCH, '    params.W: {basis', `    ${k}.x: {basis: user}\n    params.W: {basis`), reg).ok, false);
  }
  const bad = validateSpec({ ...(parseSpecText(KIRSCH, reg).data as object), params: JSON.parse('{"__proto__": "5 mm"}') }, reg);
  assert.equal(bad.ok, false, 'plain data with an own __proto__ key (JSON.parse) is rejected too');
  assert.equal(parseSpecText(edit(KIRSCH, '{id: std1,', '{id: constructor,').replace('data: std1', 'data: constructor').replace('data: std1', 'data: constructor'), reg).ok, false);
});

test('audit S4: non-finite, zero, negative and below-absolute-zero values are rejected', () => {
  for (const [from, to] of [
    ['size: {hmax: "W/40"}', 'size: {hmax: {value: 1e308, unit: km}}'],
    ['size: {hmax: "W/40"}', 'size: {hmax: "1e400 mm"}'],
    ['size: {hmax: "W/40"}', 'size: {hmax: "W*10^400"}'],
    ['size: {hmax: "W/40"}', 'size: {hmax: "W/0"}'],
    ['size: {hmax: "W/40"}', 'size: {hmax: "-1 mm"}'],
    ['size: {hmax: "W/40"}', 'size: {hmax: "0 m"}'],
    ['radius: "D/2"', 'radius: "-D/2"'],
    ['size: ["W/2", "W/2"]', 'size: ["W/2", "0 mm"]'],
  ] as [string, string][]) assert.equal(parseSpecText(edit(KIRSCH, from, to), reg).ok, false, to);
  const heat = read('heat-plate-fin');
  const cold = parseSpecText(edit(heat, 'T: "100 degC"', 'T: "-300 degC"'), reg);
  assert.match(cold.issues[0]!.message, /must be >= 0 K/);
  assert.match(parseSpecText(edit(KIRSCH, 'W: {value: 200, unit: mm,', 'W: {value: "D*10^400",'), reg).issues.map((i) => i.message).join('\n'), /not finite/);
  const js = JSON.stringify(specJsonSchema(reg));
  assert.ok(js.includes('"x-amp-exclusive-min":0') && js.includes('"x-amp-min":0'), 'bounds exported');
});

test('schemaAt: the sub-schema at a pointer, registered unions resolved by type, @id tokens', () => {
  const data = parseSpecText(KIRSCH, reg).data;
  const t = schemaAt(reg, '/physics/@solid/bcs/@tension/settings/traction', data)!;
  assert.equal(t.json['x-amp-vector'], 'Pa');
  assert.equal(t.schema.safeParse(['2 MPa', '0 Pa']).success, true);
  const settings = schemaAt(reg, '/physics/0/settings', data)!;
  assert.equal(settings.schema.safeParse({ model: 'plane-stress' }).success, true);
  assert.equal(settings.schema.safeParse({ model: 'plane-stres' }).success, false);
  assert.equal(schemaAt(reg, '/mesh/size/hmax')!.json['x-amp-quantity'], 'm');
  assert.equal(schemaAt(reg, '/nope', data), null);
});

test('inch-pound units: psi, ksi, inch and degF read as their exact SI values', () => {
  const si = (v: unknown) => (resolveQuantity(v, new Map()) as { si: number }).si;
  assert.ok(Math.abs(si('1 psi') / 6894.757293168361 - 1) < 1e-15);
  assert.ok(Math.abs(si('10 ksi') / 68.94757293168361e6 - 1) < 1e-15);
  assert.equal(si('2 inch'), 0.0508);
  assert.ok(Math.abs(si('32 degF') - 273.15) < 1e-12 && Math.abs(si({ value: 212, unit: 'degF' }) - 373.15) < 1e-12);
  assert.ok(Math.abs(si('30[inch]*2') - 1.524) < 1e-15);   // inside an expression
  assert.throws(() => si('2*70 degF'));
  assert.throws(() => si('1 kinch'));                      // no prefixes
});
