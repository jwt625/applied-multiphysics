<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The start page of a model: space, physics, material and study, one choice per step (DevLog-089 s.10). It holds the
	// choices alone (state/setup.ts), in this tab; the step stands in the address (?setup=<step>). "Create model" writes the
	// model, keeps it as one of the visitor's own and opens it in the workbench, where everything else is set.
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { createOpLog, type Registry } from '@amp/spec';
	import type { Library } from '@amp/materials';
	import { COUPLINGS, physicsInfo, STUDIES, TREE_TYPES, type IconName } from '../icons/map';
	import { newModelText, SPACES } from '../state/new-model';
	import { couplingsFor, defaultModel, emptyModel, FIRST_PICKS, fitPicks, isStep, materialNote, physicsFor, physicsOf, readPicks, STEPS, studiesOf, type Picks, type Step, axesIn } from '../state/setup';
	import { OWN_ID, usualOf, VACUUM_ID } from '../state/setup-recipes';
	import { findMaterials, usualFirst } from '../state/material-search';
	import { shapeFor } from '../state/setup-shapes';
	import { diffPatch } from '../state/diff';
	import { appRegistry } from '../engine/registry';
	import { loadPhysics } from '../engine/physics';
	import { loadMaterials } from '../materials';
	import { encodeText } from '../own/files';
	import { own } from '../own/store.svelte';
	import Icon from '../icons/Icon.svelte';
	import TopBar from '../ui/TopBar.svelte';

	const KEY = 'amp-start', MADE = 'amp-start-made';
	const inAddress = () => new URLSearchParams(location.search).get('setup');
	const stepNow = (): Step => { const x = inAddress(); return isStep(x) ? x : 'geometry'; };
	const kept = () => { try { return inAddress() ? readPicks(sessionStorage.getItem(KEY)) : null; } catch { return null; } };
	let step = $state<Step>(stepNow()), picks = $state.raw<Picks>(kept() ?? FIRST_PICKS), note = $state('');
	let reg = $state.raw<Registry | null>(null), use = $state.raw<never>(), bad = $state(''), busy = $state(false);
	onMount(() => {
		void loadPhysics().then((p) => { use = (p as { studyUse?: never } | null)?.studyUse as never; reg = appRegistry(p).reg; picks = fitPicks(picks, reg, use).picks; });
		keep();
		own.refresh();
	});
	const here = $derived(STEPS.findIndex((x) => x.id === step)), next = $derived(STEPS[here + 1]);
	/** the choices stay with this tab, from the first moment: those of an earlier model never come back */
	const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(picks)); } catch { /* the choices last as long as the page */ } };
	function go(to: Step) {
		if (to === step) return;
		step = to; note = '';
		history.pushState(history.state, '', `?setup=${to}`);
	}
	function choose(want: Partial<Picks>) {
		if (!reg) return;
		const r = fitPicks({ ...picks, ...(want.material === undefined ? {} : { axes: '' }), ...want }, reg, use);
		picks = r.picks; note = r.note;
		keep();
		if (!inAddress()) history.replaceState(history.state, '', `?setup=${step}`);
	}
	/** a model that this browser does not keep opens all the same, and says so there */
	const open = (r: { id: string } | object, text = '') => { location.href = 'id' in r ? `?own=${encodeURIComponent(r.id)}` : `?new=${Date.now()}#m=${encodeText(text)}`; };
	async function create(empty = false) {
		if (!reg || busy) return;
		busy = true; bad = '';
		try {
			const data = empty ? emptyModel(picks, reg) : defaultModel(picks, reg), log = await createOpLog(newModelText(picks.space, String(data.title)), { registry: reg });
			const patch = diffPatch(log.data, data);
			if (patch.length) await log.apply(patch, { actor: 'user', reason: 'new model' });
			// made before, gone back and not changed since: the same model again
			let had = '';
			try { had = sessionStorage.getItem(MADE) ?? ''; } catch { /* then it is made anew */ }
			const old = had ? own.models.open(had) : null, r = old?.state === 'ok' && old.record.text === log.text ? { id: had } : own.add({ text: log.text, log: log.toJSONL() });
			if ('id' in r) try { sessionStorage.setItem(MADE, r.id); } catch { /* the same */ }
			open(r, log.text);
		} catch (e) { bad = e instanceof Error ? e.message : String(e); busy = false; }
	}
	let file = $state<HTMLInputElement>();
	async function take(e: Event) {
		const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
		el.value = '';
		if (!f) return;
		const r = await own.openFile(f);
		if ('id' in r) open(r); else if (r.text !== undefined) open({}, r.text); else bad = r.reason;
	}

	const all = $derived(reg ? physicsOf(picks, reg) : { physics: [picks.main], couplings: [] });
	const physics = $derived(reg && step === 'physics' ? physicsFor(reg, picks.space, use).map((t) => ({ type: t, ...physicsInfo(t) })) : []);
	const effects = $derived(reg && step === 'physics' ? couplingsFor(picks, reg, use) : []);
	const studies = $derived(reg && step === 'study' ? studiesOf(picks, reg, use) : []);
	/** what the chosen material does not give for the chosen study; it is typed in the workbench */
	const lacks = $derived(reg && step === 'study' && picks.material ? materialNote(picks, reg, picks.material) : '');
	const studyIcon = (t: string) => ((TREE_TYPES.study as Record<string, readonly IconName[]>)[t] ?? ['run'])[0]!;

	// ---- the library, each material with what it does not give for the choice
	const SHOWN = 8;
	let lib = $state.raw<Library | null>(null), find = $state('');
	void loadMaterials().then((r) => (lib = r.lib));
	const stock = $derived([{ id: VACUUM_ID, name: 'Vacuum', fluid: true }, ...(lib?.ids() ?? []).map((id) => { const doc = lib!.get(id) as { name?: string; class?: string } | undefined; return { id, name: doc?.name ?? id, fluid: doc?.class === 'gas' || doc?.class === 'liquid' }; })]);
	const nameOf = (id: string) => id === OWN_ID ? 'Own values' : stock.find((x) => x.id === id)?.name ?? id;
	const usual = $derived(usualOf({ space: picks.space, shape: shapeFor(picks.space, all.couplings), ...all, study: picks.study }).map((x) => (x === '' ? VACUUM_ID : x)));
	const offered = $derived.by(() => {
		if (!lib || !reg || step !== 'materials') return [];
		// the usual one stands first, as the choice '' that follows the physics
		const first = usual.length && usual[0] !== undefined ? [{ id: '', name: usual.map((x) => nameOf(x!)).join(' and '), no: '', more: '' }, { id: OWN_ID, name: 'Own values', no: '', more: 'typed in the workbench' }] : [{ id: '', name: 'Own values', no: 'no material of the library has all it needs', more: '' }];
		// solids before fluids; sound alone starts from the fluids
		return [...first, ...stock.filter((x) => usual.length !== 1 || x.id !== usual[0]).map((x) => ({ ...x, late: x.fluid !== (all.physics.join() === 'acoustics'), no: materialNote(picks, reg!, x.id), more: '' }))
			.sort((a, b) => Number(!!a.no) - Number(!!b.no) || Number(a.late) - Number(b.late) || usualFirst(a, b))];
	});
	const found = $derived(findMaterials(offered.map((x) => ({ ...x, key: x.id, id: x.id || (usual[0] ?? '') })), find));
	/** how a material with a direction lies in the model */
	const lies = $derived(reg && lib && step === 'materials' ? axesIn(picks, reg) : null);
	/** the chosen one stays in sight */
	const shown = $derived.by(() => { const l = found.slice(0, SHOWN), on = found.find((x) => x.key === picks.material); return on && !l.includes(on) ? [on, ...l.slice(0, SHOWN - 1)] : l; });
</script>

<svelte:window onpopstate={() => { step = stepNow(); note = ''; }} onpageshow={(e) => { if (e.persisted) { busy = false; own.refresh(); } }} />

{#snippet tile(name: string, on: boolean, tip: string, onclick: () => void, icon: IconName)}
	<button type="button" class="tile" class:on aria-pressed={on} data-tip={tip} {onclick}><Icon name={icon} /><span class="t">{name}</span></button>
{/snippet}

<div class="page">
	<TopBar page="workbench" />
	<main class="start" aria-label="New model">
		<h1 class="sr">New model</h1>
		<nav class="steps" aria-label="Steps">
			{#each STEPS as x, i (x.id)}<button type="button" class:on={x.id === step} aria-current={x.id === step ? 'step' : undefined} data-tip={x.id === 'physics' ? 'Example conditions are set; edit them in the workbench' : undefined} onclick={() => go(x.id)}><span class="no">{i + 1}</span>{x.name}</button>{/each}
		</nav>
		<section class="body" aria-label={STEPS[here]!.name}>
			{#if !reg}<div class="line dim">Loading</div>
			{:else if step === 'geometry'}
				<div class="grid space" role="group" aria-label="Space">{#each SPACES as x (x.id)}{@render tile(x.id === '2d-axisym' ? 'Axisymmetric' : x.name, picks.space === x.id, x.tip, () => choose({ space: x.id }), x.id === '3d' ? 'dim-3d' : x.id === '2d' ? 'dim-2d' : 'dim-axisym')}{/each}</div>
				<div class="line open">
					<span class="dim">Or open</span>
					{#if own.list.models.length}<select value="" aria-label="Your models" onchange={(e) => { const id = e.currentTarget.value; if (id) open({ id }); }}><option value="" disabled>your model</option>{#each own.list.models as m (m.id)}<option value={m.id}>{m.title}, {m.changed.slice(0, 10)}</option>{/each}</select>{/if}
					<button type="button" onclick={() => file?.click()} data-tip="A model file (YAML) from this computer">a file</button>
					<a class="btn" href={resolve('/')} data-sveltekit-reload data-tip="Solved models that can be opened and changed">an example</a>
					<input class="file" type="file" accept=".yaml,.yml" bind:this={file} onchange={take} tabindex="-1" aria-label="Model file" />
				</div>
			{:else if step === 'physics'}
				<div class="grid many" role="group" aria-label="Physics">{#each physics as x (x.type)}{@render tile(x.short, picks.main === x.type, x.full, () => { if (picks.main !== x.type) choose({ main: x.type, couplings: [] }); }, x.icon)}{/each}</div>
				{#if effects.length}<div class="effects" role="group" aria-label="Couplings">{#each effects as c (c.type)}<label><input type="checkbox" checked={c.on} onchange={() => choose({ couplings: c.on ? all.couplings.filter((x) => x !== c.type) : [...all.couplings, c.type] })} />{COUPLINGS[c.type]?.label ?? c.type}<span class="dim">with {physicsInfo(c.with).short}</span></label>{/each}</div>{/if}
			{:else if step === 'materials'}
				<input type="search" placeholder="Search materials" aria-label="Search materials" bind:value={find} oninput={() => (note = '')} onkeydown={(e) => { const x = found[0]; if (e.key === 'Enter' && find.trim() && x) choose({ material: x.key }); }} />
				<div class="list" role="group" aria-label="Materials">
					{#each shown as x (x.key)}<button type="button" class="row" class:on={picks.material === x.key} aria-pressed={picks.material === x.key} data-tip={x.no ? `${x.name}\n${x.no}` : x.name} onclick={() => choose({ material: x.key })}><span class="t">{x.name}</span>{#if x.no}<span class="lack">{x.no}</span>{:else if x.more}<span class="dim more">{x.more}</span>{/if}</button>{/each}
					{#if !lib}<div class="line dim">Loading</div>{:else if !found.length}<div class="line dim">No material found</div>{:else if found.length > shown.length}<div class="line dim">{found.length - shown.length} more, use the search</div>{/if}
				</div>
				{#if lies}<div class="line lies"><span>{nameOf(lies.material).split(',')[0]}</span><select value={lies.id} aria-label={lies.name} data-tip="Its values depend on the direction. It can be changed in the form of the material" onchange={(e) => choose({ axes: e.currentTarget.value })}>{#each lies.choices as x (x.id)}<option value={x.id}>{x.label}</option>{/each}</select></div>{/if}
			{:else}
				<div class="grid many" role="group" aria-label="Study">{#each studies as x (x)}{@render tile(STUDIES[x] ?? x, picks.study === x, STUDIES[x] ?? x, () => choose({ study: x }), studyIcon(x))}{/each}</div>
				{#if lacks}<div class="line warn" role="status">{nameOf(picks.material)}: {lacks}. Values can be typed in the workbench.</div>{/if}
			{/if}
			{#if note}<div class="line warn" role="status">{note[0]!.toUpperCase() + note.slice(1)}.</div>{/if}
			{#if bad}<div class="line crit" role="alert">{bad}</div>{/if}
		</section>
		<div class="foot">
			<button type="button" disabled={here === 0} onclick={() => go(STEPS[here - 1]!.id)}>Back</button>
			<span class="sp"></span>
			{#if step !== 'geometry'}<button type="button" disabled={!reg || busy} data-tip="The chosen space and physics alone, without example shapes, materials and values" onclick={() => void create(true)}>Empty model</button>{/if}
			<button type="button" class="go" disabled={!reg || busy} onclick={() => (next ? go(next.id) : void create())}>{next ? 'Next' : 'Create model'}</button>
		</div>
	</main>
</div>

<style>
	.page { height: 100%; display: flex; flex-direction: column; background: var(--bg); }
	.start { flex: 1; min-height: 0; overflow: auto; box-sizing: border-box; width: 100%; max-width: 760px; margin: 0 auto; padding: 32px 16px 16px; display: flex; flex-direction: column; }
	.start > * { flex: none; }
	.steps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--line); }
	.steps button { height: 36px; padding: 0 4px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 0; background: var(--surface); color: var(--ink-2); white-space: nowrap; }
	.steps button + button { border-left: 1px solid var(--line); }
	.steps button:hover { background: var(--hover-solid); }
	.steps button.on { background: var(--active); color: var(--accent-ink); }
	.no { font: 11px var(--mono); opacity: 0.8; }
	.body { min-height: 376px; padding: 16px 0; display: flex; flex-direction: column; gap: 12px; }
	.grid { display: grid; gap: 6px; }
	.space { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.many { grid-template-columns: repeat(4, minmax(0, 1fr)); }
	.tile { position: relative; min-width: 0; height: 44px; padding: 0 10px; display: inline-flex; align-items: center; gap: 8px; }
	.space .tile { height: 72px; flex-direction: column; justify-content: center; gap: 6px; }
	.space .tile :global(.ico svg) { height: 24px; }
	.tile.on, .row.on { background: var(--active); border-color: var(--active); color: var(--accent-ink); }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
	.tile :global(.ico svg) { height: 18px; width: auto; }
	.t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.line { min-height: 26px; display: flex; align-items: center; gap: 8px; }
	.line.warn { color: var(--warn); }
	.open select { max-width: 200px; min-width: 0; }
	.open > :global(*) { height: 26px; }
	.open .dim { display: inline-flex; align-items: center; }
	.file { display: none; }
	.effects { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 12px; }
	label { display: flex; align-items: center; gap: 8px; min-height: 28px; }
	input[type='search'] { height: 34px; padding: 0 10px; width: 100%; box-sizing: border-box; }
	.list { display: flex; flex-direction: column; gap: 2px; }
	.row { height: 32px; padding: 0 10px; display: flex; align-items: center; gap: 12px; text-align: left; }
	.row .t { flex: 1 1 60%; min-width: 0; }
	.lack { color: var(--warn); flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
	.lies { flex-wrap: wrap; }
	.lies select { max-width: 100%; }
	.more { font-size: 11px; white-space: nowrap; }
	.row.on .more { color: inherit; }
	.foot { display: flex; align-items: center; gap: 8px; padding-top: 12px; border-top: 1px solid var(--line); }
	.foot button { height: 32px; padding: 0 16px; }
	.sp { flex: 1; }
	.go { min-width: 130px; background: var(--good-fill); border-color: var(--good-fill); color: var(--accent-ink); }
	.go:hover:not(:disabled) { background: color-mix(in srgb, var(--good-fill) 94%, var(--ink)); color: var(--accent-ink); }
	@media (max-width: 760px) {
		.start { padding: 8px 8px 0; }
		.body { min-height: 0; flex: 1 0 auto; padding: 10px 0; }
		.steps button { gap: 4px; }
		.many { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.space .tile { padding: 0 6px; }
		.effects { grid-template-columns: minmax(0, 1fr); }
		label { min-height: 36px; }
		.row { height: 40px; }
		.open > :global(*) { height: 36px; }
		.foot { position: sticky; bottom: 0; padding: 8px 0; background: var(--bg); }
		.foot button { height: 40px; }
		.go { min-width: 110px; }
	}
</style>
