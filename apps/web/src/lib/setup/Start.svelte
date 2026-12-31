<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The start page of a model: geometry, physics, material and study, one choice per step (DevLog-089 s.10). It holds the
	// choices alone (state/setup.ts), in this tab; the step stands in the address (?setup=<step>). "Create model" writes the
	// model, keeps it as one of the visitor's own and opens it in the workbench, where everything else is set.
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { createOpLog, type Registry } from '@amp/spec';
	import type { Library } from '@amp/materials';
	import { COUPLINGS, physicsInfo, STUDIES, TREE_TYPES, type IconName } from '../icons/map';
	import { newModelText, SPACES } from '../state/new-model';
	import { couplingsFor, defaultModel, FIRST_PICKS, fitPicks, isStep, physicsIn, physicsOf, readPicks, STEPS, studiesOf, whyNot, type Picks, type Step } from '../state/setup';
	import { fits, needsOf, PLAIN, usualOf, VACUUM, VACUUM_ID } from '../state/setup-recipes';
	import { EMPTY, shapeOf, SHAPES } from '../state/setup-shapes';
	import { diffPatch } from '../state/diff';
	import { appRegistry } from '../engine/registry';
	import { loadPhysics } from '../engine/physics';
	import { loadMaterials, materialRows } from '../materials';
	import { encodeText } from '../own/files';
	import { own } from '../own/store.svelte';
	import Icon from '../icons/Icon.svelte';
	import TopBar from '../ui/TopBar.svelte';
	import ShapePicture from './ShapePicture.svelte';

	const KEY = 'amp-start';
	const inAddress = () => new URLSearchParams(location.search).get('setup');
	const stepNow = (): Step => { const x = inAddress(); return isStep(x) ? x : 'geometry'; };
	const kept = () => { try { return inAddress() ? readPicks(sessionStorage.getItem(KEY)) : null; } catch { return null; } };
	let step = $state<Step>(stepNow()), picks = $state.raw<Picks>(kept() ?? FIRST_PICKS), note = $state('');
	let reg = $state.raw<Registry | null>(null), use = $state.raw<never>(), bad = $state(''), busy = $state(false);
	onMount(() => {
		void loadPhysics().then((p) => { use = (p as { studyUse?: never } | null)?.studyUse as never; reg = appRegistry(p).reg; picks = fitPicks(picks, reg, use).picks; });
		own.refresh();
	});
	const here = $derived(STEPS.findIndex((x) => x.id === step)), next = $derived(STEPS[here + 1]);
	function go(to: Step) {
		if (to === step) return;
		step = to; note = '';
		history.pushState(history.state, '', `?setup=${to}`);
	}
	function choose(want: Partial<Picks>) {
		if (!reg) return;
		const r = fitPicks({ ...picks, ...want }, reg, use, (id, needs) => { const m = stock.find((x) => x.id === id), miss = (n: string[][][]) => fits(n, (p) => m!.has.has(p)).length > 0; return !!m && !miss(needsHere) && miss(needs); });
		picks = r.picks; note = r.note;
		try { sessionStorage.setItem(KEY, JSON.stringify(picks)); } catch { /* the choices last as long as the page */ }
		if (!inAddress()) history.replaceState(history.state, '', `?setup=${step}`);
	}
	/** a model that this browser does not keep opens all the same, and says so there */
	const open = (r: { id: string } | object, text = '') => { location.href = 'id' in r ? `?own=${encodeURIComponent(r.id)}` : `?new=${Date.now()}#m=${encodeText(text)}`; };
	async function create() {
		if (!reg || busy) return;
		busy = true; bad = '';
		try {
			const data = defaultModel(picks, reg), log = await createOpLog(newModelText(picks.space, String(data.title)), { registry: reg });
			const patch = diffPatch(log.data, data);
			if (patch.length) await log.apply(patch, { actor: 'user', reason: 'new model' });
			open(own.add({ text: log.text, log: log.toJSONL() }), log.text);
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
	const physics = $derived(reg && step === 'physics' ? physicsIn(reg, picks.space).map((t) => ({ type: t, ...physicsInfo(t), no: whyNot({ ...picks, main: t, couplings: [] }, reg!, use) })).sort((a, b) => Number(!!a.no) - Number(!!b.no)) : []);
	const effects = $derived(reg && step === 'physics' ? couplingsFor(picks, reg, use) : []);
	const studies = $derived(reg && step === 'study' ? studiesOf(picks, reg, use) : []);
	const studyIcon = (t: string) => ((TREE_TYPES.study as Record<string, readonly IconName[]>)[t] ?? ['run'])[0]!;

	// ---- the library, each material with what this model reads and it does not have
	const SHOWN = 8;
	/** solids that are chosen often stand before the others, fluids after them; sound alone starts from the fluids */
	const OFTEN = ['aluminum', 'copper', 'structural-steel', 'silicon', 'fused-silica'], often = (id: string) => (OFTEN.indexOf(id) + OFTEN.length + 1) % (OFTEN.length + 1);
	let lib = $state.raw<Library | null>(null), find = $state('');
	$effect(() => { if (!lib && (step !== 'geometry' || picks.material)) void loadMaterials().then((r) => (lib = r.lib)); });
	const needsHere = $derived(needsOf(all.physics, picks.study, all.couplings));
	const stock = $derived([{ id: VACUUM_ID, name: 'Vacuum', fluid: true, has: new Set(Object.keys(VACUUM)) }, ...(lib?.ids() ?? []).map((id) => {
		const doc = lib!.get(id) as { name?: string; class?: string; models?: object } | undefined;
		return { id, name: doc?.name ?? id, fluid: doc?.class === 'gas' || doc?.class === 'liquid', has: new Set([...(materialRows(lib!, `materials/${id}`)?.rows ?? []).filter((r) => !(r.na && /^N\/A/.test(r.tip))).map((r) => r.prop), ...Object.keys(doc?.models ?? {})]) };
	})]);
	const usual = $derived(usualOf({ space: picks.space, shape: shapeOf(picks.shape) ?? EMPTY, ...all, study: picks.study }));
	const nameOf = (id: string | undefined) => stock.find((x) => x.id === (id || VACUUM_ID))?.name ?? '';
	const offered = $derived.by(() => {
		if (!lib) return [];
		const rest = stock.map((x) => ({ id: x.id, name: x.name, late: x.fluid !== (all.physics.join() === 'acoustics'), lacks: fits(needsHere, (p) => x.has.has(p)) })).filter((x) => usual.length !== 1 || x.id !== (usual[0] || VACUUM_ID)).sort((a, b) => Number(!!a.lacks.length) - Number(!!b.lacks.length) || Number(a.late) - Number(b.late) || often(a.id) - often(b.id) || a.name.localeCompare(b.name));
		const words = find.trim().toLowerCase().split(/\s+/);
		return [...(usual.length && usual[0] !== undefined ? [{ id: '', name: usual.map(nameOf).join(' and '), late: false, lacks: [] as string[] }] : []), ...rest].filter((x) => words.every((w) => `${x.name} ${x.id || usual.join(' ')}`.toLowerCase().includes(w)));
	});
	/** the chosen one stays in sight */
	const shown = $derived.by(() => { const l = offered.slice(0, SHOWN), on = offered.find((x) => x.id === picks.material); return on && !l.includes(on) ? [on, ...l.slice(0, SHOWN - 1)] : l; });
	const plain = (l: string[]) => l.flatMap((x) => x.split(', ')).map((n) => PLAIN[n] ?? n).join(', ');
</script>

<svelte:window onpopstate={() => { step = stepNow(); note = ''; }} onpageshow={(e) => { if (e.persisted) { busy = false; own.refresh(); } }} />

{#snippet tile(name: string, on: boolean, no: string, tip: string, onclick: () => void, icon: IconName | null, picture = '')}
	<span class="cell" data-tip={no ? `${tip}\nno example: ${no}` : tip}><button type="button" class="tile" class:pic={!icon} class:on aria-pressed={on} disabled={!!no} {onclick}>{#if icon}<Icon name={icon} />{:else}<ShapePicture id={picture} />{/if}<span class="t">{name}</span></button></span>
{/snippet}

<div class="page">
	<TopBar page="workbench" />
	<main class="start" aria-label="New model">
		<div class="steps" role="tablist" aria-label="Steps">
			{#each STEPS as x, i (x.id)}<button type="button" role="tab" class:on={x.id === step} aria-selected={x.id === step} onclick={() => go(x.id)}><span class="no">{i + 1}</span>{x.name}</button>{/each}
		</div>
		<div class="body" role="tabpanel" aria-label={STEPS[here]!.name}>
			{#if note}<div class="line warn" role="status">{note[0]!.toUpperCase() + note.slice(1)}.</div>{/if}
			{#if !reg}<div class="line dim">Loading</div>
			{:else if step === 'geometry'}
				<div class="grid space" role="group" aria-label="Space">{#each SPACES as x (x.id)}{@render tile(x.id === '2d-axisym' ? 'Axisymmetric' : x.name, picks.space === x.id, '', x.tip, () => choose({ space: x.id }), x.id === '3d' ? 'dim-3d' : x.id === '2d' ? 'dim-2d' : 'dim-axisym')}{/each}</div>
				<div class="grid many" role="group" aria-label="Shape">
					{#each SHAPES.filter((x) => x.spaces.includes(picks.space)) as x (x.id)}{@render tile(x.name, picks.shape === x.id, '', 'with example sizes, edited in the workbench', () => choose({ shape: x.id }), null, x.id)}{/each}
					{@render tile('Empty', picks.shape === 'empty', '', 'no shape and no conditions: both are added in the workbench', () => choose({ shape: 'empty' }), null, 'empty')}
				</div>
				<div class="line open">
					<span class="dim">Or open</span>
					{#if own.list.models.length}<select value="" aria-label="Your models" onchange={(e) => { const id = e.currentTarget.value; if (id) open({ id }); }}><option value="" disabled>your model</option>{#each own.list.models as m (m.id)}<option value={m.id}>{m.title}, {m.changed.slice(0, 10)}</option>{/each}</select>{/if}
					<button type="button" onclick={() => file?.click()} data-tip="A model file (YAML) from this computer">a file</button>
					<a class="btn" href={resolve('/')} data-sveltekit-reload data-tip="Solved models that can be opened and changed">an example</a>
					<input class="file" type="file" accept=".yaml,.yml" bind:this={file} onchange={take} tabindex="-1" aria-label="Model file" />
				</div>
			{:else if step === 'physics'}
				<div class="grid many" role="group" aria-label="Physics">{#each physics as x (x.type)}{@render tile(x.short, picks.main === x.type, x.no, x.full, () => { if (picks.main !== x.type) choose({ main: x.type, couplings: [] }); }, x.icon)}{/each}</div>
				{#if effects.length}<div class="effects" role="group" aria-label="Couplings">{#each effects as c (c.type)}<label><input type="checkbox" checked={c.on} onchange={() => choose({ couplings: c.on ? all.couplings.filter((x) => x !== c.type) : [...all.couplings, c.type] })} />{COUPLINGS[c.type]?.label ?? c.type}<span class="dim">with {physicsInfo(c.with).short}</span></label>{/each}</div>{/if}
				<div class="line dim">{picks.shape === 'empty' ? 'Conditions are set in the workbench.' : 'Example conditions are set; edit them in the workbench.'}</div>
			{:else if step === 'materials'}
				<input type="search" placeholder="Search materials" aria-label="Search materials" bind:value={find} onkeydown={(e) => { if (e.key === 'Enter' && find.trim() && offered[0]) choose({ material: offered[0].id }); }} />
				<div class="list" role="group" aria-label="Materials">
					{#each shown as x (x.id)}<button type="button" class="row" class:on={picks.material === x.id} aria-pressed={picks.material === x.id} data-tip={x.lacks.length ? `The library has no ${plain(x.lacks)} for it: to be given in the workbench` : x.name} onclick={() => choose({ material: x.id })}><span class="t">{x.name}</span><span class="has" class:lack={x.lacks.length}>{x.lacks.length ? `no ${plain(x.lacks)}` : 'has all values'}</span></button>{/each}
					{#if !lib}<div class="line dim">Loading</div>{:else if !offered.length}<div class="line dim">None in the library.</div>{:else if offered.length > shown.length}<div class="line dim">{offered.length - shown.length} more, use the search</div>{/if}
				</div>
			{:else}
				<div class="grid many" role="group" aria-label="Study">{#each studies as x (x.type)}{@render tile(STUDIES[x.type] ?? x.type, picks.study === x.type, x.no, STUDIES[x.type] ?? x.type, () => choose({ study: x.type }), studyIcon(x.type))}{/each}</div>
			{/if}
			{#if bad}<div class="line crit" role="alert">{bad}</div>{/if}
		</div>
		<div class="foot">
			<button type="button" disabled={here === 0} onclick={() => go(STEPS[here - 1]!.id)}>Back</button>
			<span class="sp"></span>
			{#if next}<button type="button" class="now" disabled={!reg || busy} onclick={create} data-tip="Now, with the usual choices for the steps that follow">Create model</button>{/if}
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
	.cell { display: flex; min-width: 0; }
	.tile { flex: 1; min-width: 0; height: 44px; padding: 0 10px; display: inline-flex; align-items: center; gap: 8px; }
	.tile.pic { height: 104px; flex-direction: column; justify-content: center; }
	.tile.on, .row.on { background: var(--active); border-color: var(--active); color: var(--accent-ink); }
	.tile:disabled { pointer-events: none; }
	.tile :global(.ico svg) { height: 18px; width: auto; }
	.t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.line { min-height: 26px; display: flex; align-items: center; gap: 8px; }
	.line.warn { color: var(--warn); }
	.open { margin-top: auto; }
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
	.has { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-3); font-size: 11px; }
	.has.lack { color: var(--warn); }
	.row.on .has { color: inherit; }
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
		.space .tile { padding: 0 6px; gap: 5px; }
		.effects { grid-template-columns: minmax(0, 1fr); }
		label { min-height: 36px; }
		.row { height: 40px; }
		.open > :global(*) { height: 36px; }
		.foot { position: sticky; bottom: 0; padding: 8px 0; background: var(--bg); }
		.foot button { height: 40px; }
		.go { min-width: 110px; }
	}
</style>
