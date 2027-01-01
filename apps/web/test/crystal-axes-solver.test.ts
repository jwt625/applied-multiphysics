// SPDX-License-Identifier: GPL-3.0-or-later
// The words for how a material lies in the model against the axes that the solver takes: every model of the library, with
// own values, entries at each place and studies that solve the physics together or alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { applyPatch, invertPatch, parseYaml } from '@amp/spec';
import { stiffnessInUse } from '@amp/physics';
import { crystalAxes, orientationMatrix } from '../../../packages/physics/src/elastic/crystal.ts';
import { eulerZXZ } from '../../../packages/physics/src/coupled/tensors.ts';
import { electrostaticsCrystals } from '../../../packages/physics/src/electrostatics/aniso.ts';
import { crystalsOf } from '../../../packages/physics/src/modes/coupled.ts';
import { axesOf, axesReads, DIRECTIONAL } from '../src/lib/state/crystal-axes.ts';
import { physicsRegistry } from '@amp/physics';
import { setAxes, setLibrary, setOwnValue, withAxes } from '../src/lib/state/material-ops.ts';
import { treeOpPatch, type TreeOp } from '../src/lib/state/edit-ops.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;
const AVERAGE = 'average over all directions', MODEL = { x: [1, 0, 0], y: [0, 1, 0] };
const TENSORS = ['C', 'e_piezo', 'eps_r', 'n', 'r_eo'];
const angles = (v: M): number[] => (Array.isArray(v) ? v.map((x) => parseFloat(x) * Math.PI / 180) : v.value);
const meets = (p: string[] = [], m: string[] = []) => !p.length || !m.length || p.some((x) => m.some((y) => x === y || x.startsWith(`${y}.`) || y.startsWith(`${x}.`) || x.startsWith(`${y}#`) || y.startsWith(`${x}#`)));
const directional = (m: M, k: string): boolean => { const v = m.override?.[k]; return v === undefined ? !!DIRECTIONAL[String(m.ref).replace(/^materials\//, '')]?.tensors.includes(k as never) : !!v?.symmetry && v.symmetry !== 'isotropic'; };
const places = (d: M): M[] => [...(d.physics ?? []), ...(d.couplings ?? [])];
const held = (d: M, id: string): M[] => places(d).flatMap((n) => n.settings?.crystals ?? []).filter((c: M) => c.material === id);

/** What the solver takes for a material, per physics and study: an entry, the axes of the model, an average, or nothing ('missing'). Throws where the solver refuses the model. */
function solved(d: M, m: M): unknown[] {
	const out: unknown[] = [], entries = held(d, m.id), cs: M[] = d.couplings ?? [], stiff = ['C', 'compliance'].some((k) => directional(m, k));
	// each entry marked by an angle of its own, which the solver hands back
	const marked = structuredClone(d); held(marked, m.id).forEach((c, i) => { for (const k of ['x', 'y', 'z']) delete c[k]; Object.assign(c, { cut: 'y', propagation: 'z', rotation: { value: entries.findIndex((e) => JSON.stringify(e) === JSON.stringify(entries[i])), unit: 'deg' } }); });
	for (const n of places(marked)) if (n.settings?.crystals) n.settings.crystals = n.settings.crystals.filter((c: M) => c.material === m.id);
	const back = (c: { rotDeg?: number } | undefined) => (c ? entries[Math.round(c.rotDeg!)] : 'missing');
	for (const st of d.studies ?? []) {
		if (st.type === 'parametric') continue;
		const runs = (id: string) => !st.physics || st.physics.includes(id), by = (p: M, type: string) => cs.find((c) => c.type === type && (c.from === p.id || c.to === p.id) && runs(c.from) && runs(c.to));
		for (const p of d.physics ?? []) {
			if (!runs(p.id) || !meets(p.select, m.select)) continue;
			const pz = by(p, 'piezoelectric');
			if (p.type === 'elastic') {
				const plate = pz && d.physics.find((x: M) => x.id === pz.to);
				if (pz ? !(stiff || directional(m, 'e_piezo') || (directional(m, 'eps_r') && meets(plate.select, m.select))) : !stiff || by(p, 'optomechanical') || by(p, 'acoustic-structure')) continue;
				if (!stiff && (p.settings?.crystals ?? []).some((c: M) => c.material === m.id)) throw new Error('has no stiffness tensor C');
				const text = stiffnessInUse({ ...d, studies: [st], physics: [p, ...d.physics.filter((x: M) => x.type !== 'elastic')] }, m.id, true)[0]!;
				if (text.startsWith('E and nu')) out.push('average');
				else { const R = pz?.settings?.euler && eulerZXZ(...(angles(pz.settings.euler) as [number, number, number])), hit = [MODEL, ...entries, ...(R ? [{ x: R[0], y: R[1] }] : [])].find((e) => text === `C of the crystal; ${crystalAxes(orientationMatrix({ material: m.id, ...e }))}`); assert.ok(hit, text); out.push(hit); }
			} else if (p.type === 'electrostatics' && !pz && directional(m, 'eps_r')) out.push(back(electrostaticsCrystals(marked, p.id).get(m.id)));
			else if (p.type === 'em-modes') {
				const inputs = (marked.couplings ?? []).filter((c: M) => c.to === p.id && ['thermo-optic', 'electro-optic'].includes(c.type)).map((c: M) => ({ kind: c.type, coupling: c.id, data: c.settings ?? {} }));
				if (directional(m, 'n') || (directional(m, 'r_eo') && inputs.some((i: M) => i.kind === 'electro-optic'))) out.push(back(crystalsOf({ spec: marked, physicsId: p.id, inputs } as M).get(m.id)));
			}
		}
	}
	return out;
}
/** an entry in words, read from a model with nothing else in it */
const inWords = (d: M, m: M, e: M): string => axesOf({ geometry: { dim: d.geometry.dim }, physics: [{ id: 'one', type: 'elastic', settings: { crystals: [{ ...e, material: m.id }] } }], studies: [] }, ['C', 'compliance'].some((k) => directional(m, k)) ? m : { ...m, override: { ...m.override, C: { symmetry: 'triclinic' } } })!.words;
function agrees(d: M, m: M, where: string): boolean {
	// a body without any value for a direction yet: the words are for the values to come
	if (![...TENSORS, 'compliance'].some((k) => directional(m, k))) return false;
	let takes: unknown[];
	try { takes = solved(d, m); } catch (e) { if (/differs between|stand both|lists the material|has no stiffness tensor|crystals or settings\.euler, not both/.test(String(e))) return false; throw e; }
	const now = axesOf(d, m);
	if (!takes.length) { assert.equal(now, null, `${where}: nothing is turned, shown: ${now?.words}`); return true; }
	assert.ok(now, `${where}: nothing shown`);
	const cubic = now.choices.some((x) => x.id.startsWith('wafer'));
	if (takes.includes('missing')) { assert.ok(now.open, `${where}: has to be chosen, shown: ${now.words}`); return true; }
	const words = [...new Set(takes.map((t) => (t === 'average' ? AVERAGE : inWords(d, m, t))))];
	if (words.length > 1) assert.ok(words.every((w) => now.words.includes(w)), `${where}: solved with ${words.join(' and ')}, shown: ${now.words}`);
	else if (words[0] === AVERAGE && !cubic) assert.ok(now.open, `${where}: an average, shown: ${now.words}`);
	else assert.equal(now.words, words[0], where);
	return true;
}
/** Every direction offered is the one that the solver takes once it is chosen, in every study. */
function chosen(d: M, i: number, where: string): void {
	const reads = new Set(axesReads(d, d.materials[i]).map((r) => r.what));
	// a pair solved together and each side alone as well: the engine has no place for an entry that all of them read
	if (['stiffness', 'permittivity', 'piezoelectric solid'].every((k) => reads.has(k as never))) return;
	// 'dom:s' for a body of several layers: by names alone the material does not meet its solid
	if (!d.physics.some((p: M) => p.type === 'elastic' && meets(p.select, d.materials[i].select)) && reads.has('permittivity') && d.couplings?.some((c: M) => c.type === 'piezoelectric')) return;
	for (const c of axesOf(d, d.materials[i])?.choices ?? []) {
		const x = applyPatch(d, setAxes(d, `/materials/${i}`, c.id)).doc as M, m = x.materials[i], takes = solved(x, m);
		assert.deepEqual([...new Set(takes.map((t) => (t === 'average' ? AVERAGE : t === 'missing' ? t : inWords(x, m, t))))], takes.length ? [c.label] : [], `${where}: ${c.label} chosen`);
	}
}

const T = (symmetry: string, components: M, unit: string) => ({ symmetry, unit, components });
const OWN: Record<string, M> = { none: {}, C: { C: T('cubic', { c11: 165.7, c12: 63.9, c44: 79.6 }, 'GPa') }, compliance: { compliance: T('cubic', { s11: 7.68, s12: -2.14, s44: 12.56 }, '1/TPa') }, eps_r: { eps_r: T('uniaxial', { perp: 40, par: 30 }, '1') }, 'eps_r number': { eps_r: 5 }, n: { n: T('uniaxial', { perp: 2.2, par: 2.1 }, '1') }, e_piezo: { e_piezo: T('hexagonal', { e31: -5, e33: 15, e15: 12 }, 'C/m^2') }, 'E and nu': { E: 1e11, nu: 0.2 } };
const E1 = { cut: 'x', propagation: 'y' };

test('the words say the axes that the solver takes: all models, own values, entries at every place, studies together and alone', () => {
	const dir = new URL('../../../sims/', import.meta.url), bad: string[] = [];
	let n = 0, refused = 0;
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const whole = parseYaml(readFileSync(new URL(f, dir), 'utf8')).data as M;
		if (whole.geometry?.axisym || !whole.physics?.some((p: M) => ['elastic', 'electrostatics', 'em-modes'].includes(p.type))) continue;
		const d: M = structuredClone({ params: whole.params, geometry: { dim: whole.geometry?.dim }, materials: whole.materials, physics: whole.physics.filter((p: M) => p.type !== 'emw'), couplings: whole.couplings, studies: whole.studies });
		for (const c of places(d).flatMap((p) => p.settings?.crystals ?? [])) delete c.rotation;
		const split = (d.studies ?? []).filter((s: M) => s.type !== 'parametric' && (s.physics ?? d.physics).length > 1).flatMap((s: M) => (s.physics ?? d.physics.map((p: M) => p.id)).map((id: string) => ({ ...s, id: `${s.id}-${id}`, physics: [id] })));
		for (const studies of [d.studies ?? [], ...(split.length ? [split, [...d.studies, ...split]] : [])]) (d.materials ?? []).forEach((m0: M, i: number) => {
			const on = places(d).filter((p) => (p.select ? ['elastic', 'electrostatics', 'em-modes'].includes(p.type) && meets(p.select, m0.select) : true));
			for (const [own, values] of Object.entries(OWN)) for (const at of [null, 'none', ...on.map((p) => p.id)]) {
				const x: M = { ...d, studies, materials: d.materials.map((m: M, j: number) => (j === i ? { ...m, override: { ...m.override, ...values } } : m)) };
				if (at !== null) for (const k of ['physics', 'couplings']) if (d[k]) x[k] = d[k].map((p: M) => { const rest = (p.settings?.crystals ?? []).filter((c: M) => c.material !== m0.id), crystals = p.id === at ? [...rest, { material: m0.id, ...E1 }] : rest; return { ...p, settings: { ...p.settings, crystals } }; });
				try { const where = `${f} ${m0.id}, own ${own}, entry ${at ?? 'as saved'}, studies ${studies.map((s: M) => s.id).join(' ')}`; if (agrees(x, x.materials[i], where)) { n++; chosen(x, i, where); } else refused++; } catch (e) { bad.push((e as Error).message.split('\n')[0]! + ((e as M).operator === 'strictEqual' ? `: solved ${(e as M).expected}, shown ${(e as M).actual}` : '')); }
			}
		});
	}
	assert.deepEqual([bad.length, bad.filter((_, i) => i % Math.ceil(bad.length / 12) === 0)], [0, []]);
	assert.ok(n > 5000, `${n} compared, ${refused} refused by the solver`);
});

const reg = physicsRegistry(), TO = { poled: 'pzt-4', uniaxial: 'linbo3-congruent', cubic: 'silicon', 'no direction': 'fused-silica' };
/** every order of the steps in which each comes after those it needs */
function orders(steps: readonly string[], needs: Record<string, readonly string[]>, done: readonly string[] = []): string[][] {
	if (!steps.length) return [[...done]];
	return steps.filter((x) => (needs[x] ?? []).every((n) => done.includes(n))).flatMap((x) => orders(steps.filter((y) => y !== x), needs, [...done, x]));
}
test('any order of steps leaves one direction that the solver takes, and Undo brings back the state before', () => {
	const op = (d: M, o: TreeOp): M[] => { const r = treeOpPatch(d, o, { reg }); assert.ok(r.ok, r.ok ? '' : r.reason); return r.patch; };
	const all = orders(['solid', 'es', 'coupling', 'material', 'own value', 'change', 'chosen', 'second solid'], { 'second solid': ['solid'], coupling: ['solid', 'es'], change: ['material'], chosen: ['material'] });
	// half of the models name what the study solves: the new physics is put on that list
	const added = (d: M, type: string): M[] => {
		const p = op(d, { op: 'add', parent: '/physics', type } as TreeOp);
		if (!d.studies[0].physics) return p;
		const x = applyPatch(d, p).doc as M;
		return [...p, ...withAxes(x, [{ op: 'replace', path: '/studies/0/physics', value: x.physics.map((y: M) => y.id) }])];
	};
	/** the directions that the solver takes of the material, in words */
	const directions = (d: M): Set<string> => { const m = d.materials[0]; return new Set([...TENSORS, 'compliance'].some((t) => directional(m, t)) ? solved(d, m).map((t) => (t === 'average' || t === 'missing' ? t : inWords(d, m, t).replace(/^((?:C axis|Polarisation) along [^ ,]+).*$/, '$1'))) : []); };
	const bad = new Map<string, string>();
	let n = 0;
	const kinds = Object.entries(TO), owns: Array<[string, unknown]> = [['C', OWN.C!.C], ['E', 1e11], ['eps_r', 5], ['e_piezo', OWN.e_piezo!.e_piezo]];
	for (const dim of [2, 3]) kinds.forEach(([kind, ref], a) => kinds.forEach(([next, to], b) => all.forEach((order, k) => {
		// of the many pairs of orders and own values each comes up, not all with all
		if ((k + a + 2 * b) % 23) return;
		const own = owns[(k + a + b) % owns.length]!;
		let d: M = { amp: 'amp-spec/0', geometry: { dim, features: [dim === 3 ? { id: 'body', type: 'box', settings: { size: ['1 mm', '1 mm', '1 mm'] } } : { id: 'body', type: 'rect', settings: { size: ['1 mm', '1 mm'] } }] }, materials: [{ id: 'm', select: ['dom:body'] }], physics: [], studies: [{ id: 'eig', type: 'eigen', ...(k % 2 ? { physics: [] } : {}) }] };
		for (const step of [...order, 'coupling away', 'solid away']) {
			const at = (l: string, t: string) => `/${l}/${d[l].findIndex((x: M) => x.type === t)}`;
			const patch: M[] = step === 'solid' || step === 'second solid' ? added(d, 'elastic') : step === 'es' ? added(d, 'electrostatics') : step === 'coupling' ? op(d, { op: 'add', parent: '/couplings', type: 'piezoelectric', from: d.physics.find((p: M) => p.type === 'elastic').id, to: d.physics.find((p: M) => p.type === 'electrostatics').id } as TreeOp) : step === 'material' ? setLibrary(d, '/materials/0', ref) : step === 'change' ? setLibrary(d, '/materials/0', to)
				: step === 'own value' ? setOwnValue(d, '/materials/0', own[0], own[1]) : step === 'chosen' ? setAxes(d, '/materials/0', axesOf(d, d.materials[0])?.choices.find((c) => c.id === 'along-x' || c.id === 'wafer-100')?.id ?? '') : step === 'coupling away' ? op(d, { op: 'delete', pointer: at('couplings', 'piezoelectric') } as TreeOp) : op(d, { op: 'delete', pointer: at('physics', 'elastic'), free: true } as TreeOp);
			const had = directions(d);
			const r = applyPatch(d, patch), x = r.doc as M, m = x.materials[0], where = `${dim}D, ${kind}, then ${next}, own ${own[0]}: ${order.join(', ')}; after ${step}`;
			try {
				assert.deepEqual(applyPatch(x, invertPatch(d, patch)).doc, d, 'Undo');
				if ([...TENSORS, 'compliance'].some((t) => directional(m, t))) { solved(x, m); agrees(x, m, 'words'); } else if (m.ref) assert.equal(held(x, 'm').length, 0, 'an entry without a tensor');
				// one entry for each physics that reads one, and the same direction in all of them
				if (x.couplings?.length) { const c = x.couplings[0]; assert.ok(x.physics.filter((p: M) => [c.from, c.to].includes(p.id) && p.settings?.crystals?.length).length <= 1, 'a pair with two entries'); }
				const now = directions(x);
				if (held(x, 'm').length) assert.ok(now.size <= 1 && !now.has('average') && !now.has('missing'), `${[...now].join(' and ')}, before ${[...had].join(' and ')}`);
				if (had.size === 1 && step.endsWith('away')) assert.ok(now.size === 0 || [...now][0] === [...had][0], `${[...had][0]} became ${[...now][0]}`);
				n++;
			} catch (e) { const why = (e as Error).message.split('\n')[0]!; if (!bad.has(why)) bad.set(why, where); }
			d = x;
		}
	})));
	assert.deepEqual([...bad].map(([why, where]) => `${where}: ${why}`), []);
	assert.ok(n > 5000, String(n));
});
