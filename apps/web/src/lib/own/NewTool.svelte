<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// New model: the space, the physics that can be solved in it, the couplings between them and one study, all without
	// values. Also a copy of the open model, and a model file. The model is kept in this browser and opened.
	import { createOpLog, parseYaml, type Registry } from '@amp/spec';
	import Tool from '../ui/Tool.svelte';
	import Icon from '../icons/Icon.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import { follow, keepOpen } from '../ui/popover.ts';
	import { COUPLINGS, physicsInfo, STUDIES, TREE_TYPES, type IconName } from '../icons/map';
	import { couplingsBetween, newModelPatch, newModelText, SPACES, studyChoices, type Space } from '../state/new-model';
	import { loadPhysics } from '../engine/physics';
	import type { ModelState } from '../state/model.svelte';
	import { own } from './store.svelte';

	let { model, open = $bindable(false), onopen }: { model: ModelState | null; open?: boolean; /** opens a model of the visitor, or a text that could not be kept */ onopen: (at: { id: string } | { text: string }) => void } = $props();
	const reg = $derived<Registry | null>(model?.reg ?? null);
	let space = $state<Space>('2d');
	let physics = $state<string[]>([]);
	/** couplings taken out by the visitor */
	let without = $state<string[]>([]);
	let picked = $state<string | null>(null);
	let title = $state('');
	let bad = $state('');
	let use = $state.raw<never>();
	let frame = $state<HTMLSpanElement>(), box = $state<HTMLDivElement>(), file = $state<HTMLInputElement>();
	let pos = $state('');
	const close = () => { open = false; };
	$effect(() => {
		if (!open || !frame || !box) return;
		bad = '';
		void loadPhysics().then((p) => (use = (p as { studyUse?: never } | null)?.studyUse as never));
		box.querySelector('input')?.focus({ preventScroll: true });
		const offPlace = follow(frame, box, (p) => (pos = p)), offKeep = keepOpen(() => [frame, box], close);
		return () => { offPlace(); offKeep(); };
	});
	const solvable = $derived((reg?.list('physics') ?? []).filter((r) => !r.planned && (!r.dims || r.dims.some((d) => d !== '1d'))).map((r) => ({ type: r.type, ...physicsInfo(r.type), no: !r.dims || (r.dims.includes(space) && !r.plannedDims?.includes(space)) ? '' : `not in ${SPACES.find((x) => x.id === space)!.name}` })).sort((a, b) => Number(!!a.no) - Number(!!b.no)));
	const chosen = $derived(physics.filter((t) => solvable.some((x) => x.type === t && !x.no)));
	const possible = $derived(reg ? couplingsBetween(reg, space, chosen) : []);
	const couplings = $derived(possible.filter((c) => !without.includes(c)));
	const empty = $derived(parseYaml(newModelText(space, title)).data);
	const studies = $derived(open && reg && chosen.length ? studyChoices(empty, reg, { physics: chosen, couplings }, use as never) : []);
	const study = $derived(studies.some((x) => x.type === picked && !x.no) ? picked! : (studies.find((x) => !x.no)?.type ?? ''));
	const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
	const studyIcon = (t: string) => ((TREE_TYPES.study as Record<string, readonly IconName[]>)[t] ?? ['run'])[0]!;

	async function create() {
		if (!reg) return;
		const log = await createOpLog(newModelText(space, title), { registry: reg });
		const patch = newModelPatch(log.data, reg, { physics: chosen, couplings, study });
		if (patch.length) await log.apply(patch, { actor: 'user', reason: `new model: ${chosen.map((t) => physicsInfo(t).short).join(', ')}` });
		keep(log.text, log.toJSONL());
	}
	/** a model that cannot be kept opens all the same, and says so */
	function keep(text: string, log?: string) {
		const r = own.add({ text, ...(log ? { log } : {}) });
		if ('id' in r) onopen(r); else onopen({ text });
		open = false;
	}
	async function take(e: Event) {
		const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
		el.value = '';
		if (!f) return;
		const r = await own.openFile(f);
		if ('id' in r) { onopen(r); open = false; } else if (r.text !== undefined) onopen({ text: r.text }); else bad = r.reason;
	}
</script>

<span class="ptool" bind:this={frame}><Tool icon="add" name="New model" word="New" tip="empty, a copy, or from a file" no={model ? '' : 'model is loading'} on={open} pressed={false} expanded={open} onclick={() => (open = !open)} /></span>
{#if open}
	<div class="popbox new" bind:this={box} style={pos} role="dialog" aria-label="New model" tabindex="-1">
		<div class="ph"><span>New model</span><InfoPop label="About new models">The model starts without sizes, materials and values. What is missing is listed in the tree and under Messages. It is kept in this browser after each change and is not sent anywhere; clearing the browser data deletes it, so download a file of what matters.</InfoPop></div>
		<input bind:value={title} placeholder="Name" aria-label="Name of the model" maxlength="200" onkeydown={(e) => { if (e.key === 'Enter') void create(); }} />
		<div class="seg space" role="group" aria-label="Space">
			{#each SPACES as x (x.id)}<button type="button" class:on={space === x.id} aria-pressed={space === x.id} data-tip={x.tip} onclick={() => (space = x.id)}><Icon name={x.id === '3d' ? 'dim-3d' : x.id === '2d' ? 'dim-2d' : 'dim-axisym'} />{x.id === '2d-axisym' ? 'Axisymmetric' : x.name}</button>{/each}
		</div>
		<div class="sub">Physics</div>
		<div class="grid">
			{#each solvable as x (x.type)}<span data-tip={`${x.full}${x.no ? `: ${x.no}` : ''}`}><button type="button" class:on={chosen.includes(x.type)} aria-pressed={chosen.includes(x.type)} disabled={!!x.no} onclick={() => (physics = flip(physics, x.type))}><Icon name={x.icon} /><span class="t">{x.short}</span></button></span>{/each}
		</div>
		{#if possible.length}
			<div class="sub">Couplings</div>
			{#each possible as c (c)}<label><input type="checkbox" checked={couplings.includes(c)} onchange={() => (without = flip(without, c))} /> {COUPLINGS[c]?.label ?? c}</label>{/each}
		{/if}
		{#if chosen.length}
			<div class="sub">Study</div>
			<div class="grid">
				{#each studies as x (x.type)}<span data-tip={x.no || STUDIES[x.type]}><button type="button" class:on={study === x.type} aria-pressed={study === x.type} disabled={!!x.no} onclick={() => (picked = x.type)}><Icon name={studyIcon(x.type)} /><span class="t">{STUDIES[x.type] ?? x.type}</span></button></span>{/each}
			</div>
			{#if !study}<div class="na">No study solves these together: add studies in the tree.</div>{/if}
		{/if}
		<button type="button" class="go" onclick={create}>Create</button>
		<div class="or">
			<button type="button" onclick={() => { if (model) keep(model.text, model.jsonl()); }} data-tip="The open model with your changes, as a model of yours"><Icon name="duplicate" />Copy of this one</button>
			<button type="button" onclick={() => file?.click()} data-tip="A model file (YAML) from this computer"><Icon name="open-file" />Open a file</button>
		</div>
		{#if bad}<div class="crit" role="alert">{bad}</div>{/if}
		<input class="file" type="file" accept=".yaml,.yml" bind:this={file} onchange={take} tabindex="-1" aria-label="Model file" />
	</div>
{/if}

<style>
	.new { width: 372px; max-width: calc(100vw - 8px); gap: 5px; }
	.space { display: flex; }
	.space > button { flex: 1; }
	button:not(:global(.i)) { display: inline-flex; align-items: center; justify-content: center; gap: 5px; padding: 0 6px; white-space: nowrap; font-size: 11px; }
	.new :global(svg) { height: 14px; width: auto; }
	.sub { color: var(--ink-3); margin-top: 3px; }
	.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; }
	.grid > span { display: flex; min-width: 0; }
	.grid button { flex: 1; min-width: 0; justify-content: flex-start; }
	.grid button:disabled { pointer-events: none; }
	.t { overflow: hidden; text-overflow: ellipsis; }
	label { display: flex; align-items: center; gap: 5px; }
	button.go { margin-top: 4px; background: var(--good-fill); border-color: var(--good-fill); color: var(--accent-ink); font-size: 12px; }
	button.go:hover { background: var(--green); border-color: var(--green); color: var(--bg); }
	.or { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; padding-top: 6px; border-top: 1px solid var(--line); }
	.file { display: none; }
</style>
