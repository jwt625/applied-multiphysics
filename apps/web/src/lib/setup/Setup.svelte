<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The start page of a model: geometry, physics, materials and study as four steps beside the picture (DevLog-089 s.10).
	// The model behind it is an ordinary one that is complete from the start; each choice is one operation of it
	// (state/setup.ts), each value is edited by the editors of the workbench. Nothing is applied at the end.
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import type { Library } from '@amp/materials';
	import type { Session } from '../workbench/session.svelte';
	import type { Picking } from '../workbench/picking.svelte';
	import type { OpenList } from '../workbench/open-list.svelte';
	import type { OpenItem } from '../state/open-items';
	import type { Field, SchemaWalker } from '../schema/form';
	import { COUPLINGS, physicsInfo, STUDIES, TREE_TYPES, type IconName } from '../icons/map';
	import { arr, isObj, str, type O } from '../state/edit-base';
	import { modelAddMenu, treeOpPatch, type TreeOp } from '../state/edit-ops';
	import { couplingsBetween, newModelText, SPACES, studyChoices } from '../state/new-model';
	import { changePatch, changePicks, picksOf, stepOf, STEPS, type Picks, type Step } from '../state/setup';
	import { fits, needsOf } from '../state/setup-recipes';
	import { shapeOf, SHAPES } from '../state/setup-shapes';
	import { setLibrary } from '../state/material-ops';
	import { setOp } from '../state/diff';
	import { loadPhysics } from '../engine/physics';
	import { loadMaterials, materialRows } from '../materials';
	import { unitLabel } from '../gfx/units';
	import { own } from '../own/store.svelte';
	import { parseYaml, resolveQuantity } from '@amp/spec';
	import { scopeOf } from '../engine/spec-adapter';
	import Icon from '../icons/Icon.svelte';
	import Tool from '../ui/Tool.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import TextCommit from '../ui/TextCommit.svelte';
	import SweepEditor from '../workbench/SweepEditor.svelte';
	import ExampleRow from './ExampleRow.svelte';
	import SetupFields from './SetupFields.svelte';

	let { s, walker, step = $bindable(), missing, picking, onpick, onat, onleave, oncompute, onopen }: {
		s: Session; walker: SchemaWalker; step: Step; missing: OpenList; picking: Picking;
		/** fills a selection field from the picture: the entry, its field */ onpick: (at: string, f: Field, on: boolean) => void;
		/** the entry the pointer or the focus is on: its parts light up; '' = none */ onat: (pointer: string) => void;
		/** on to the full workbench */ onleave: () => void; oncompute: () => void;
		/** another model of the visitor, or a text that could not be kept */ onopen: (at: { id: string } | { text: string }) => void;
	} = $props();

	const data = $derived(s.model.data as O), reg = $derived(s.model.reg);
	const picks = $derived(picksOf(data)), shape = $derived(shapeOf(picks.shape));
	let use = $state.raw<never>();
	void loadPhysics().then((p) => (use = (p as { studyUse?: never } | null)?.studyUse as never));
	/** what the last choice took away */
	let dropped = $state.raw<string[]>([]);
	async function choose(want: Partial<Picks>, what: string) {
		picking.stop(); onat('');
		let gone: string[] = [];
		await s.model.edit((d) => { const r = changePicks(d as O, want, reg, use); gone = r.dropped; return changePatch(d as O, r.data); }, what);
		dropped = gone;
	}
	const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
	const tree = (op: TreeOp, what: string) => s.model.edit((d) => { const r = treeOpPatch(d, op, { reg }); return r.ok ? r.patch : null; }, what);
	const set = (p: string, v: unknown) => void s.model.edit((d) => setOp(d, p, v), `set ${p}`);

	const count = $derived.by(() => { const n = { geometry: 0, physics: 0, materials: 0, study: 0 }; for (const i of missing.stops) n[stepOf(i.pointer)]++; return n; });
	const here = $derived(STEPS.findIndex((x) => x.id === step)), next = $derived(STEPS[here + 1]);
	let body = $state<HTMLDivElement>();
	async function go(to: Step) {
		picking.stop(); onat(''); dropped = [];
		step = to;
		await tick();
		if (body) body.scrollTop = 0;
	}

	// ---- geometry
	const shapes = $derived(SHAPES.filter((x) => x.spaces.includes(picks.space)));
	const issueAt = (p: string) => s.issues.filter((i) => i.pointer === p || i.pointer.startsWith(`${p}/`)).map((i) => i.message).join('\n');
	let file = $state<HTMLInputElement>(), bad = $state('');
	own.refresh();
	const mine = $derived(own.list.models.filter((m) => m.id !== own.id).slice(0, 4));
	async function take(e: Event) {
		const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
		el.value = '';
		if (!f) return;
		const r = await own.openFile(f);
		if ('id' in r) onopen(r); else if (r.text !== undefined) onopen({ text: r.text }); else bad = r.reason;
	}

	// ---- physics
	const solvable = $derived(reg.list('physics').filter((r) => !r.planned && (!r.dims || (r.dims.includes(picks.space) && !r.plannedDims?.includes(picks.space)))).map((r) => ({ type: r.type, ...physicsInfo(r.type), about: r.description ?? '' })));
	const possible = $derived(couplingsBetween(reg, picks.space, picks.physics));
	const list = (x: unknown) => arr(x).filter(isObj);
	const phys = $derived(list(data.physics)), couplings = $derived(list(data.couplings)), mats = $derived(list(data.materials));
	const bodies = $derived(s.mesh?.entities.domains.length ?? 0);
	const word = (t: string) => { const w = t.replaceAll('-', ' '); return w[0]!.toUpperCase() + w.slice(1); };

	// ---- materials
	let lib = $state.raw<Library | null>(null);
	$effect(() => { if (step === 'materials' && !lib) void loadMaterials().then((r) => (lib = r.lib)); });
	const needs = $derived(needsOf(picks.physics, picks.study, picks.couplings));
	const has = (id: string) => { const rows = lib ? (materialRows(lib, `materials/${id}`)?.rows ?? []) : []; return new Set(rows.filter((r) => !(r.na && /^N\/A/.test(r.tip))).map((r) => r.prop)); };
	const offered = $derived((lib?.ids() ?? []).map((id) => ({ id, name: (lib!.get(id) as { name?: string } | undefined)?.name ?? id, lacks: fits(needs, (p) => has(id).has(p)) })).sort((a, b) => a.name.localeCompare(b.name)));
	function used(m: O) {
		if (!lib || typeof m.ref !== 'string') return [];
		let T: number | undefined;
		try { const r = m.T === undefined ? null : resolveQuantity(m.T, scopeOf(s.model.parsed?.params ?? new Map())); if (r && !r.na) T = r.si; } catch { /* said at the field */ }
		const want = new Set(needs.flat(2));
		return materialRows(lib, m.ref, T === undefined ? {} : { T })?.rows.filter((r) => want.has(r.prop) && !r.na) ?? [];
	}

	// ---- study
	const studies = $derived(picks.physics.length ? studyChoices(parseYaml(newModelText(picks.space, '')).data, reg, { physics: picks.physics, couplings: picks.couplings }, use) : []);
	const iStudy = $derived(list(data.studies).findIndex((x) => x.type !== 'parametric')), sweep = $derived(list(data.studies).find((x) => x.type === 'parametric'));
	const studyIcon = (t: string) => ((TREE_TYPES.study as Record<string, readonly IconName[]>)[t] ?? ['run'])[0]!;
	const goTo = async (i: OpenItem) => { await go(stepOf(i.pointer)); const el = body?.querySelector<HTMLElement>(`[data-pointer^="${CSS.escape(i.pointer)}"]`) ?? body; el?.scrollIntoView({ block: 'nearest' }); el?.querySelector<HTMLElement>('input, select, button')?.focus({ preventScroll: true }); };
	export { goTo };
</script>

{#snippet tile(name: string, icon: IconName, on: boolean, tip: string, no: string, onclick: () => void)}
	<span data-tip={`${tip || name}${no ? `\nnot here: ${no}` : ''}`}><button type="button" class:on aria-pressed={on} disabled={!!no} {onclick}><Icon name={icon} /><span class="t">{name}</span></button></span>
{/snippet}
{#snippet fields(pointer: string, label: string, skip: string[] = [])}<SetupFields {s} {walker} {pointer} {label} {picking} {skip} onpick={(f, on) => onpick(pointer, f, on)} />{/snippet}

<div class="setup">
	<div class="name"><TextCommit value={str(data.title)} label="Name of the model" tip="Name of the model" oncommit={(t) => { if (t.trim()) set('/title', t.trim()); }} /><InfoPop label="About this page">Four steps make a model. Each one starts with example values that work, so Next through all of them ends in a model that solves; change what you need. Go back, jump or stop at any step: the full workbench opens with the model as it is, and every entry can be edited there. The model is kept in this browser from the first change on and is not sent anywhere.</InfoPop></div>
	<div class="steps" role="tablist" aria-label="Steps">
		{#each STEPS as x, i (x.id)}<button type="button" role="tab" class:on={x.id === step} aria-selected={x.id === step} onclick={() => void go(x.id)}><span class="no">{i + 1}</span>{x.name}{#if count[x.id]}<span class="tag warn" data-tip={missing.stops.filter((m) => stepOf(m.pointer) === x.id).map((m) => m.text).join('\n')}>{count[x.id]}</span>{/if}</button>{/each}
	</div>
	<div class="body compact" bind:this={body}>
		{#if dropped.length}<div class="gone" role="status"><span>Not kept: {dropped.join('; ')}</span><button type="button" onclick={() => { dropped = []; void s.model.undo(); }}>Undo</button><Tool icon="close" name="Close" kind="bare" onclick={() => (dropped = [])} /></div>{/if}

		{#if step === 'geometry'}
			<div class="h">Space</div>
			<div class="grid three">{#each SPACES as x (x.id)}{@render tile(x.id === '2d-axisym' ? 'Axisymmetric' : x.name, x.id === '3d' ? 'dim-3d' : x.id === '2d' ? 'dim-2d' : 'dim-axisym', picks.space === x.id, x.tip, '', () => void choose({ space: x.id }, `space ${x.name}`))}{/each}</div>
			<div class="h">Shape</div>
			<div class="grid three">
				{#each shapes as x (x.id)}{@render tile(x.name, x.icon, picks.shape === x.id, x.name, '', () => void choose({ shape: x.id }, `shape ${x.name}`))}{/each}
				{@render tile('Empty', 'close', picks.shape === 'empty', 'no shape and no values; add shapes in the full workbench', '', () => void choose({ shape: 'empty' }, 'no shape'))}
			</div>
			{#if shape}
				<div class="h">Size</div>
				{#each shape.params as p (p.name)}{#if isObj(data.params) && p.name in data.params}<ExampleRow {data} name={p.name} issue={issueAt(`/params/${p.name}`)} onset={set} />{/if}{/each}
			{:else}
				<div class="line dim">{picks.shape === 'own' ? 'Your own shapes. They are edited in the full workbench.' : 'No shape yet. Shapes are added in the full workbench.'}</div>
			{/if}
			<div class="h">Or open</div>
			<div class="open">
				{#each mine as m (m.id)}<button type="button" class="own" data-tip={`Changed ${m.changed.slice(0, 10)}`} onclick={() => onopen({ id: m.id })}><Icon name={m.space === '3d' ? 'dim-3d' : m.space === '2d-axisym' ? 'dim-axisym' : 'dim-2d'} /><span class="t">{m.title}</span><span class="dim mono">{m.changed.slice(0, 10)}</span></button>{/each}
				<div class="two"><button type="button" onclick={() => file?.click()} data-tip="A model file (YAML) from this computer"><Icon name="open-file" />File</button><a class="btn" href={resolve('/')} data-sveltekit-reload data-tip="Solved examples that can be opened and changed"><Icon name="benchmark" />Examples</a></div>
				{#if bad}<div class="crit" role="alert">{bad}</div>{/if}
				<input class="file" type="file" accept=".yaml,.yml" bind:this={file} onchange={take} tabindex="-1" aria-label="Model file" />
			</div>
		{:else if step === 'physics'}
			<div class="grid three">{#each solvable as x (x.type)}{@render tile(x.short, x.icon, picks.physics.includes(x.type), x.full, '', () => void choose({ physics: flip(picks.physics, x.type) }, `physics ${x.short}`))}{/each}</div>
			{#if possible.length}
				<div class="h">Couplings</div>
				{#each possible as c (c)}{@const i = couplings.findIndex((x) => x.type === c)}
					<label class="line"><input type="checkbox" checked={i >= 0} onchange={() => void choose({ couplings: flip(picks.couplings, c) }, `coupling ${COUPLINGS[c]?.label ?? c}`)} /> {COUPLINGS[c]?.label ?? c}</label>
					{#if i >= 0}<div class="in">{@render fields(`/couplings/${i}`, COUPLINGS[c]?.label ?? c, ['from', 'to'])}</div>{/if}
				{/each}
			{/if}
			{#each phys as p, i (p.id)}
				{@const info = physicsInfo(str(p.type))}
				<div class="h ph"><Icon name={info.icon} />{info.full}</div>
				<div class="in" role="group" aria-label={info.full} onfocusin={() => onat(`/physics/${i}`)}>{@render fields(`/physics/${i}`, info.short, bodies > 1 ? [] : ['select'])}</div>
				{#each list(p.bcs) as c, j (c.id)}{@const at = `/physics/${i}/bcs/${j}`}
					<div class="card" role="group" aria-label={`${word(str(c.type))} ${str(c.id)}`} onpointerenter={() => onat(at)} onpointerleave={() => { if (!picking.on) onat(''); }} onfocusin={() => onat(at)}>
						<div class="ch"><span>{word(str(c.type))}</span><span class="dim mono">{str(c.id)}</span><span class="sp"></span><Tool icon="delete" name="Remove" kind="bare" onclick={() => { picking.stop(); void tree({ op: 'delete', pointer: at }, `delete ${str(c.id)}`); }} /></div>
						{@render fields(at, str(c.id))}
					</div>
				{/each}
				<select class="add" value="" aria-label={`Add a condition to ${info.full}`} onchange={(e) => { const t = e.currentTarget.value; e.currentTarget.value = ''; if (t) void tree({ op: 'add', parent: `/physics/${i}`, type: t }, `add ${t}`); }}>
					<option value="">Add a condition</option>{#each modelAddMenu(data, reg, `/physics/${i}`) as e (e.type)}<option value={e.type} title={e.tip}>{word(e.type)}</option>{/each}
				</select>
			{/each}
			{#if !phys.length}<div class="line dim">Choose what to solve for.</div>{/if}
		{:else if step === 'materials'}
			{#each mats as m, i (m.id)}{@const at = `/materials/${i}`}{@const id = str(m.ref).replace(/^materials\//, '')}{@const lacks = offered.find((x) => x.id === id)?.lacks.filter((p) => !p.split(', ').every((q) => isObj(m.override) && q in m.override)) ?? []}
				<div class="card" role="group" aria-label={`Material ${str(m.id)}`} onpointerenter={() => onat(at)} onpointerleave={() => { if (!picking.on) onat(''); }} onfocusin={() => onat(at)}>
					<div class="ch"><select value={id} disabled={!lib} aria-label="Material of the library" data-pointer={`${at}/ref`} onchange={(e) => { const v = e.currentTarget.value; void s.model.edit((d) => setLibrary(d, at, v), `${str(m.id)} from the library: ${v}`); }}>
						{#if !id || !offered.some((x) => x.id === id)}<option value={id}>{id || 'Choose a material'}</option>{/if}
						<optgroup label="Has all values this model reads">{#each offered.filter((x) => !x.lacks.length) as x (x.id)}<option value={x.id}>{x.name}</option>{/each}</optgroup>
						<optgroup label="A value is missing">{#each offered.filter((x) => x.lacks.length) as x (x.id)}<option value={x.id}>{x.name}: no {x.lacks.join(', ')}</option>{/each}</optgroup>
					</select>{#if mats.length > 1}<Tool icon="delete" name="Remove" kind="bare" onclick={() => { picking.stop(); void tree({ op: 'delete', pointer: at }, `delete ${str(m.id)}`); }} />{/if}</div>
					{#if lacks.length}<div class="line warn">The library has no {lacks.join(', ')} for it. Choose another one, or give the value in the full workbench.</div>{/if}
					{@render fields(at, str(m.id), ['ref', 'override', 'alternative', ...(bodies > 1 ? [] : ['select'])])}
					{#each used(m) as r (r.prop)}<div class="val" data-tip={r.tip}><span class="k mono">{r.prop}</span><span class="mono">{r.text}</span><span class="mono dim">{unitLabel(r.unit)}</span></div>{/each}
				</div>
			{/each}
			<button type="button" class="add" onclick={() => void tree({ op: 'add', parent: '/materials', type: 'material' }, 'add a material')}>Add a material</button>
		{:else}
			<div class="grid three">{#each studies as x (x.type)}{@render tile(STUDIES[x.type] ?? x.type, studyIcon(x.type), picks.study === x.type, STUDIES[x.type] ?? x.type, x.no, () => void choose({ study: x.type }, `study ${STUDIES[x.type] ?? x.type}`))}{/each}</div>
			{#if iStudy >= 0}<div class="in">{@render fields(`/studies/${iStudy}`, 'study')}</div>{/if}
			<div class="h">Mesh</div>
			<div class="in">{@render fields('/mesh/size', 'mesh')}</div>
			{#if iStudy >= 0}<details open={!!sweep}><summary>Sweep over a parameter</summary><SweepEditor {s} id={sweep ? str(sweep.id) : null} inner={str(list(data.studies)[iStudy]!.id)} /></details>{/if}
			{#if missing.stops.length}<div class="h">Missing</div>{#each missing.stops as i (`${i.pointer} ${i.key ?? ''}`)}<button type="button" class="miss" onclick={() => void goTo(i)}>{i.text}</button>{/each}{/if}
		{/if}
	</div>
	<div class="foot">
		<button type="button" disabled={here === 0} onclick={() => void go(STEPS[here - 1]!.id)}>Back</button>
		{#if next}<button type="button" class="go" onclick={() => void go(next!.id)}>Next: {next.name}</button>
		{:else}<button type="button" class="go" onclick={oncompute}>Compute</button>{/if}
		<span class="sp"></span>
		<button type="button" onclick={onleave} data-tip="All panels, with the model as it is">Full workbench</button>
	</div>
</div>

<style>
	.setup { height: 100%; display: flex; flex-direction: column; min-height: 0; --lab: 150px; }
	.name { display: flex; align-items: center; gap: 6px; padding: 6px 8px; }
	.steps { display: grid; grid-template-columns: repeat(4, auto); flex: none; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
	.steps button { height: 30px; padding: 0 6px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 0; background: transparent; color: var(--ink-2); white-space: nowrap; }
	.steps button + button { border-left: 1px solid var(--line); }
	.steps button:hover { background: var(--hover); }
	.steps button.on { background: var(--active); color: var(--accent-ink); }
	.no { font: 11px var(--mono); opacity: 0.8; }
	.body { flex: 1; min-height: 0; overflow: auto; padding: 8px; display: flex; flex-direction: column; gap: 4px; }
	.body > :global(*) { flex: none; }
	.h { margin-top: 8px; color: var(--ink-3); font-size: 11px; }
	.h:first-child { margin-top: 0; }
	.ph { display: flex; align-items: center; gap: 6px; color: var(--ink); font-size: 12px; font-weight: 600; margin-top: 12px; }
	.setup :global(.ico svg) { height: 14px; width: auto; }
	.grid { display: grid; gap: 3px; }
	.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.grid > span { display: flex; min-width: 0; }
	.grid button { flex: 1; min-width: 0; height: 28px; display: inline-flex; align-items: center; gap: 6px; padding: 0 8px; }
	.grid button:disabled { pointer-events: none; }
	.t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.line { min-height: 22px; display: flex; align-items: center; gap: 6px; }
	.warn.line { color: var(--warn); }
	.in { display: flex; flex-direction: column; gap: 2px; }
	.card { display: flex; flex-direction: column; gap: 2px; padding: 4px 6px 6px; background: var(--surface-2); }
	.card:hover, .card:focus-within { background: var(--surface-3); }
	.ch { display: flex; align-items: center; gap: 6px; min-height: 24px; }
	.ch select { flex: 1; min-width: 0; height: 24px; }
	.sp { flex: 1; }
	.add { align-self: flex-start; color: var(--ink-2); }
	.val { display: grid; grid-template-columns: var(--lab) minmax(0, 1fr) auto; gap: 4px; min-height: 20px; align-items: center; font-size: 11px; }
	.val .k { color: var(--ink-2); }
	.open { display: flex; flex-direction: column; gap: 2px; }
	.own { display: flex; align-items: center; gap: 6px; height: 26px; text-align: left; }
	.own .t { flex: 1; }
	.two { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; }
	.two > * { height: 26px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
	.file { display: none; }
	.gone { display: flex; align-items: center; gap: 6px; padding: 3px 6px; background: color-mix(in srgb, var(--warn) 14%, var(--surface)); }
	.gone span:first-child { flex: 1; }
	details { margin-top: 8px; }
	summary { cursor: pointer; color: var(--ink-2); min-height: 22px; }
	.miss { text-align: left; height: auto; min-height: 24px; white-space: normal; color: var(--warn); }
	.foot { flex: none; display: flex; align-items: center; gap: 6px; padding: 8px; border-top: 1px solid var(--line); }
	.foot button { height: 28px; }
	.go { min-width: 130px; background: var(--good-fill); border-color: var(--good-fill); color: var(--accent-ink); }
	.go:hover:not(:disabled) { background: var(--green); color: var(--bg); }
	@media (pointer: coarse), (max-width: 760px) { .grid button, .own, .two > * { height: 34px; } .foot button { height: 36px; } .steps button { height: 36px; } .go { min-width: 120px; } }
	@media (max-width: 760px) { .setup { --lab: 130px; } }
</style>
