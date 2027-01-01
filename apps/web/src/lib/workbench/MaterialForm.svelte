<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Values of a material: one of the library, own values, or both (an own value stands in place of the one of the library).
	// Rows: what the physics on the material reads and has no value for, then the own values. Each own value says where it
	// comes from, as the material files do; the row on top states it for all that have none yet.
	import { untrack } from 'svelte';
	import { onlyOpen } from '../state/open-items';
	import { classifyString } from '@amp/spec';
	import type { Library } from '@amp/materials';
	import type { Session } from './session.svelte';
	import { materialRows } from '../materials';
	import { loadPhysics } from '../engine/physics';
	import { readsOf, sharesDomain } from '../engine/props-in-use';
	import { getAt } from '../state/diff';
	import { axesOf, type Joins } from '../state/crystal-axes';
	import { ORIGINS, originMissing, originOf, setAxes, setLibrary, setOrigins, setOwnValue } from '../state/material-ops';
	import { PROPERTY_GROUPS } from '../schema/groups';
	import { quantityFromText, structureFromText, text } from '../ui/field-values';
	import { fmtExact } from '../gfx/ticks';
	import { quantityLabel, unitLabel } from '../gfx/units';
	import { own } from '../own/store.svelte';
	import OriginFields from './OriginFields.svelte';
	import TextCommit from '../ui/TextCommit.svelte';
	import TensorValue from './TensorValue.svelte';
	import { isTensor, leftOut } from '../state/tensor-value';
	import { nameSource } from '../ui/name-source';
	import Tool from '../ui/Tool.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import MaterialBox from '../ui/MaterialBox.svelte';
	import { fits, needsOf, PLAIN } from '../state/setup-recipes';
	import { usualFirst } from '../state/material-search';
	import { arr } from '../state/edit-base';

	const formula = nameSource()?.formula();
	let { s, pointer, lib, issueAt, resolve, asked = null, onsay }: { onsay?: (text: string) => void; /** a message led to this value: its row is shown, filled or not */ asked?: { at: string; prop: string } | null; s: Session; pointer: string; lib: Library | null; issueAt: (pointer: string) => string; resolve: (v: unknown) => string } = $props();
	const m = $derived((getAt(s.model.data, pointer) ?? {}) as { id?: string; ref?: string; override?: Record<string, unknown>; select?: string[] });
	const id = $derived(String(m.id ?? '')), values = $derived(m.override ?? {});
	const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
	const regs = $derived(new Map(s.model.reg.list('property').map((r) => [r.type, r])));
	const libId = $derived((m.ref ?? '').replace(/^materials\//, ''));
	const list = $derived((lib?.ids() ?? []).map((x) => ({ id: x, name: (lib!.get(x) as { name?: string } | undefined)?.name ?? x })).sort(usualFirst));
	const has = $derived(new Set(lib && m.ref ? (materialRows(lib, m.ref)?.rows.filter((r) => !(r.na && r.text === 'unavailable')).map((r) => r.prop) ?? []) : []));

	/** what the physics on this material needs and a material of the library does not have, own values aside */
	const needs = $derived.by(() => {
		const d = s.model.data as Record<string, unknown>, on = (m.select ?? []).map(String), types = (k: string) => arr(d[k]).filter(isObj).filter((x) => k !== 'physics' || !Array.isArray(x.select) || x.select.some((y) => on.includes(String(y)))).map((x) => String(x.type));
		return needsOf([...new Set(types('physics'))], types('studies').find((x) => x !== 'parametric') ?? '', types('couplings'));
	});
	function lack(x: string): string {
		const rows = lib && materialRows(lib, `materials/${x}`)?.rows, there = new Set([...Object.keys(values), ...(rows || []).filter((r) => !(r.na && /^N\/A/.test(r.tip))).map((r) => r.prop), ...Object.keys((lib?.get(x) as { models?: object } | undefined)?.models ?? {})]);
		return fits(needs, (p) => there.has(p)).flatMap((y) => y.split(', ')).map((p) => PLAIN[p] ?? p).join(', ');
	}

	/** what the physics on this material reads (null = not known yet) */
	let reads = $state.raw<Set<string> | null>(null);
	/** no physics has a body of it yet: the rows are what the physics of the model read */
	let early = $state(false);
	$effect(() => {
		const d = s.model.data as Record<string, unknown>, mesh = s.mesh, node = { ...m };
		let live = true;
		const t = setTimeout(async () => { const r = await readsOf(await loadPhysics(), d, { ...node, ref: node.ref ?? 'materials/none' }, mesh); if (live) ({ reads, early } = r); }, 150);
		return () => { live = false; clearTimeout(t); };
	});
	/** which stiffness the solid studies use, when the physics on this material reads one */
	let stiff = $state.raw<string[]>([]);
	$effect(() => {
		const d = s.model.data, name = id, tensor = has.has('C'), on = !!reads && (reads.has('E') || reads.has('C'));
		let live = true;
		if (!on) stiff = [];
		else void loadPhysics().then((p) => { let t: string[] = []; try { t = p?.stiffnessInUse?.(d as never, name, tensor) ?? []; } catch { /* said at the field */ } if (live) stiff = t; });
		return () => { live = false; };
	});
	const joins: Joins = (p, on) => !p.length || !on.length || (s.mesh ? sharesDomain(p, on, s.mesh) : p.some((x) => on.includes(x)));
	/** how it lies in the model, when a physics reads values of it that depend on the direction */
	const lies = $derived(axesOf(s.model.data, m, joins));
	/** rows opened from the list of properties, without a value yet */
	let opened = $state<{ at: string; props: string[] }>({ at: '', props: [] });
	const extra = $derived(opened.at === pointer ? opened.props : []);
	$effect(() => { const a = asked; if (a && a.at === pointer) untrack(() => { opened = { at: pointer, props: [...new Set([...extra, a.prop])] }; }); });
	const needed = $derived([...(reads ?? [])].filter((p) => regs.has(p) && !has.has(p) && !(p in values)));
	const rows = $derived([...new Set([...Object.keys(values), ...needed, ...extra])]);
	/** groups of values that stand in for each other, such as E with nu, or C */
	const instead = $derived.by(() => { const d = s.model.data as Record<string, unknown>, types = (k: string) => arr(d[k]).filter(isObj).map((x) => String(x.type)); return needsOf([...new Set(types('physics'))], types('studies').find((x) => x !== 'parametric') ?? '', types('couplings')); });
	/** read by the physics, without a value, and no other value stands in for it */
	const lacks = (p: string) => { const given = (x: string) => x in values || has.has(x); return needed.includes(p) && !instead.some((g) => g.flat().includes(p) && g.some((l) => l.every(given))); };
	const kinds = $derived(Object.entries(PROPERTY_GROUPS).map(([k, ps]) => [k, ps.filter((p) => regs.has(p) && !rows.includes(p))] as const).filter(([, ps]) => ps.length));
	const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
	const open = $derived(Object.keys(values).filter((p) => originMissing(originOf(s.model.data, id, p))));

	const what = (p: string) => `${p}: ${regs.get(p)?.description ?? ''}`;
	const edit = (build: (d: unknown) => ReturnType<typeof setLibrary>, why: string) => void s.model.edit(build, why);
	const setValue = (p: string, v: unknown) => edit((d) => setOwnValue(d, pointer, p, v), v === undefined ? `remove ${p} of ${id}` : `set ${p} of ${id}`);
	const origin = (ps: string[], o: { basis?: string; source?: string }) => edit((d) => setOrigins(d, pointer, ps, o, today()), `origin of ${ps.length === 1 ? ps[0] : `${ps.length} values`} of ${id}`);
	/** number and unit apart when the value has them, else the text of a formula or a tensor */
	function parts(p: string): { num: string; unit: string | null } {
		const v = oneNext(p) ? undefined : values[p];
		if (isObj(v) && typeof v.value === 'number') return { num: String(v.value), unit: String(v.unit ?? '') };
		if (typeof v === 'number') return { num: String(v), unit: regs.get(p)?.unit === '1' ? null : '' };
		const c = typeof v === 'string' ? classifyString(v) : null;
		return c?.kind === 'literal' ? { num: String(c.value), unit: c.unit === '1' ? '' : c.unit } : { num: text(v), unit: null };
	}
	function typed(p: string, t: string) {
		const now = parts(p), r = regs.get(p), next = oneNext(p);
		if (next && !t.trim()) return;
		if (/^\s*[{[]/.test(t) || r?.scalar === false) { setValue(p, structureFromText(t, false)); return; }
		// a bare number is in the unit it had, else in the one the empty field states
		const u = now.unit || (r?.unit && r.unit !== '1' ? r.unit : ''), v = quantityFromText(t, u ? { unit: u } : undefined);
		const gone = next ? leftOut(values[p], v) : '';
		chosen[`${pointer} ${p}`] = null;
		setValue(p, v);
		if (gone) onsay?.(`${p}: left out ${gone}; Undo brings it back`);
	}
	function unit(p: string, u: string) { const n = Number(parts(p).num); if (Number.isFinite(n)) setValue(p, u.trim() ? { value: n, unit: u.trim() } : n); }
	/** symmetries chosen for a value that has no component yet */
	let chosen = $state<Record<string, string | null>>({});
	const tensorOf = (p: string) => { const t = regs.get(p)?.tensor; return t && Object.keys(t).length ? t : null; };
	const single = (p: string) => regs.get(p)?.scalar !== false;
	/** the line has a box for one value: not where the components stand in their own table */
	const oneBox = (p: string) => !tensorOf(p) || (single(p) && !chosen[`${pointer} ${p}`] && (!isTensor(values[p]) || oneNext(p)));
	/** one value for all directions is chosen, and the components differ: the box is empty until it is typed */
	const oneNext = (p: string) => isTensor(values[p]) && chosen[`${pointer} ${p}`] === '';
	const form = (p: string) => { const r = regs.get(p); return r?.unit === '1' ? 'number' : `value ${unitLabel(r?.unit)}`; };
	/** all rows that have no origin yet get the one stated on top */
	let all = $state('');
</script>

<div class="mf">
	<div class="lib"><span class="k">Library</span>
		<MaterialBox {list} id={libId} disabled={!lib} label="Library material" empty="Search the library, or own values only" {lack} onset={(v) => edit((d) => setLibrary(d, pointer, v, joins), v ? `${id} from the library: ${v}` : `${id} without a library material`)} />
		<InfoPop label="About the values of a material">A material of the library brings published values with their sources. An own value stands in place of it, or fills what the library does not have. Empty rows are what the physics on this material reads; some have a replacement, such as E and nu for C, and what a run lacks it says. For each own value state where it comes from; "Own choice" is for a number that is not data. Nothing is filled in by itself.</InfoPop>
	</div>
	{#if stiff.length}<div class="lib st" data-prop="stiffness"><span class="k" data-tip="What the solid studies of this model take from the values of the material">Stiffness</span><span>{stiff.join('. ')}</span></div>{/if}
	{#if lies}<div class="lib st" class:open={lies.open} data-prop="axes"><span class="k" class:need={lies.open} data-tip="How the material lies in the model: its values depend on the direction">{lies.name}</span>
		<select value={lies.id} aria-label={lies.name} data-tip={lies.words} onchange={(e) => { const c = e.currentTarget.value, w = lies.choices.find((x) => x.id === c)?.label; if (c) edit((d) => setAxes(d, pointer, c, joins), `${id}: ${w}`); }}>{#if !lies.id}<option value="" disabled>{lies.words}</option>{/if}{#each lies.choices as x (x.id)}<option value={x.id}>{x.label}</option>{/each}</select></div>{/if}
	<div class="sub">Own values{#if open.length}<span class={own.mine ? 'tag warn' : 'tag'} data-tip={`Origin or source not stated: ${open.join(', ')}`}>{open.length} without origin</span>{/if}</div>
	{#if open.length > 1}
		<div class="o"><span class="k">For all</span>
			<select value={all} aria-label="Origin of all values without one" onchange={(e) => { all = e.currentTarget.value; if (all) origin(open, { basis: all }); }}><option value="">origin...</option>{#each ORIGINS as x (x.id)}<option value={x.id}>{x.label}</option>{/each}</select>
			<TextCommit value="" placeholder={all ? 'source' : 'choose the origin first'} readonly={!all} label="Source of all values without one" tip="Source of all own values that have none" oncommit={(t) => origin(open, { basis: all, source: t })} />
		</div>
	{/if}
	{#each rows as p (p)}
		{@const v = parts(p)}{@const at = `${pointer}/override/${p}`}{@const o = originOf(s.model.data, id, p)}{@const set = p in values}
		<div class="v" class:bad={!!issueAt(at)} class:open={onlyOpen(issueAt(at))} data-pointer={at} data-prop={p}>
			<span class="k mono" data-tip={`${what(p)}${set ? `\n${resolve(values[p])}` : (early ? '\nread by the physics of the model; none of them has a body of this material yet' : '\nread by the physics on this material; no value yet')}${issueAt(at) ? `\n${issueAt(at)}` : ''}`}>{p}</span>
			{#if oneBox(p)}
				<TextCommit mono names={formula} quiet value={v.num} show={Number.isFinite(Number(v.num)) && v.num !== '' ? fmtExact(Number(v.num)) : quantityLabel(v.num)} invalid={!!issueAt(at)} placeholder={form(p)} label={`Value of ${p}`} tip={`${what(p)}\na number with its unit, such as ${regs.get(p)?.unit === '1' ? '0.3' : `5 ${regs.get(p)?.unit ?? ''}`}, or a formula of parameters`} oncommit={(t) => typed(p, t)} />
				{#if set && v.unit !== null}<TextCommit mono width="70px" value={v.unit} show={unitLabel(v.unit)} placeholder="unit" label={`Unit of ${p}`} tip="Unit" oncommit={(u) => unit(p, u)} />{/if}
			{/if}
			{#if tensorOf(p)}<TensorValue prop={p} {at} value={values[p]} tensor={tensorOf(p)!} single={single(p)} unit={regs.get(p)?.unit ?? '1'} what={what(p)} names={formula} {issueAt} {resolve} need={lacks(p)} {onsay} bind:pending={() => chosen[`${pointer} ${p}`] ?? null, (x) => (chosen[`${pointer} ${p}`] = x)} onset={(x) => setValue(p, x)} />{/if}
			<Tool icon="delete" name="Remove" kind="bare" no={set || chosen[`${pointer} ${p}`] ? '' : 'has no value'} onclick={() => { opened = { at: pointer, props: extra.filter((x) => x !== p) }; chosen[`${pointer} ${p}`] = null; setValue(p, undefined); }} />
			{#if set}
				<span class="orig">
					<OriginFields {o} name={p} onset={(x) => origin([p], x)} />
				</span>
			{/if}
		</div>
	{/each}
	<select class="add" value="" aria-label="Add a value" onchange={(e) => { const p = e.currentTarget.value; e.currentTarget.value = ''; if (p) opened = { at: pointer, props: [...extra, p] }; }}>
		<option value="">add a value...</option>
		{#each kinds as [k, ps] (k)}<optgroup label={k}>{#each ps as p (p)}<option value={p}>{p}: {(regs.get(p)?.description ?? '').split(/[(;,]/)[0]}</option>{/each}</optgroup>{/each}
	</select>
</div>

<style>
	.mf { display: flex; flex-direction: column; gap: 3px; }
	.lib { display: grid; grid-template-columns: 112px minmax(0, 1fr) 16px; gap: 6px; align-items: center; }
	.st { grid-template-columns: 112px minmax(0, 1fr); align-items: start; }
	.k { color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.sub { display: flex; align-items: center; gap: 8px; margin-top: 4px; color: var(--ink-3); font-size: 11px; }
	.v { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; }
	.v > .k { flex: 0 0 60px; }
	.o { display: grid; grid-template-columns: 60px 112px minmax(0, 1fr); gap: 3px; align-items: center; }
	.orig { order: 2; flex: 0 0 100%; display: grid; grid-template-columns: 112px minmax(0, 1fr) 20px; gap: 3px; padding-left: 63px; }
	.need { color: var(--warn); }
	.open { --crit: var(--warn); }
	.bad .k { color: var(--crit); }
	.add { align-self: flex-start; max-width: 100%; color: var(--ink-2); }
	select { min-width: 0; }
</style>
