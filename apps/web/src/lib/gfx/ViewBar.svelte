<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Entities of the shown picture (view-state.svelte.ts): selection level, hide and show, how left-out parts look,
	// elements left out by a condition, colour, grid, projection, and the camera saved with the picture.
	import Slider from '../ui/Slider.svelte';
	import type { ViewState } from './view-state.svelte';
	import type { Level } from '../post/entities';
	import type { Mode } from './Graphics.svelte';
	import { fmt } from './ticks';

	let { v, open, onopen, mode, is3d, parallel, onparallel, saved, onsave, onreset }: {
		v: ViewState; open: boolean; onopen: (on: boolean) => void; mode: Mode; is3d: boolean; parallel: boolean; onparallel: (on: boolean) => void;
		/** the picture has a camera of its own */
		saved: boolean; onsave: () => void; onreset: () => void;
	} = $props();
	const NAME: Record<Level, [string, string]> = { dom: ['Body', '1'], bnd: ['Face', '2'], edg: ['Edge', '3'], pnt: ['Point', '4'] };
	const flat = $derived(v.ents?.dim === 2);
	const label = (l: Level) => (flat && l === 'bnd' ? 'Edge' : NAME[l][0]);
	const view = $derived(v.view);
	const n = $derived(v.selected.length);
	const some = $derived(!!v.shown && !v.shown.all);
	const quick = $derived(v.picture ? '' : ' This plot is not saved in the model: the view lasts until the page closes');

	// ---- elements: one plane `fx < 0.5` or a corner `fx < 0.5 || fy > 0.5`, else free text
	const PLANE = /^\s*f([xyz])\s*([<>])\s*([\d.]+)\s*$/;
	const where = $derived(view?.elements?.where ?? '');
	const plane = $derived.by(() => { const m = PLANE.exec(where); return m ? { axis: m[1]!, side: m[2]!, at: Number(m[3]) } : null; });
	let text = $state(false);
	const cond = (a: string, side: string, at: number) => `f${a} ${side} ${Number(at.toFixed(3))}`;
	function elements(src: string, drag = false) { const of = view?.elements?.of; void v.set({ elements: src ? { where: src, ...(of ? { of } : {}) } : undefined } as never, src ? 'leave elements out' : 'show all elements', drag); }
	const bodies = $derived(v.selected.filter((x) => x.startsWith('dom:')));
</script>

{#if !open}
	<button data-tip="Select bodies, faces, edges and points; hide and show them; cut the mesh open; save the view" onclick={() => onopen(true)}>View</button>
{:else}
	<div class="seg">
		<button class="on" data-tip="Close the view tools; the view stays" onclick={() => onopen(false)}>View</button>
		{#each v.levels as l (l)}<button class:on={v.level === l} aria-pressed={v.level === l} data-tip={`Select by ${label(l).toLowerCase()} (${NAME[l][1]}). Click: the front one, again: the next behind. Shift: add${mode === 'results' ? '. Off: a click reads the value' : ''}`} onclick={() => { v.level = v.level === l ? 'off' : l; v.select([]); }}>{label(l)}</button>{/each}
		{#if is3d}<button class:on={v.boxing} disabled={!v.active} data-tip="Drag a box: selects what lies inside" onclick={() => (v.boxing = !v.boxing)}>Box</button>{/if}
	</div>
	<div class="seg">
		<button disabled={!n} data-tip={`Hide the selection (H).${quick}`} onclick={() => v.hide()}>Hide</button>
		<button disabled={!n} data-tip={`Show only the selection (O).${quick}`} onclick={() => v.only()}>Only</button>
		<button disabled={!some} data-tip="Show everything (A)" onclick={() => v.all()}>All</button>
		<button disabled={!v.ents} data-tip="Swap visible and hidden (I)" onclick={() => v.invert()}>Invert</button>
		<button disabled={!n} data-tip="Colour the selection, or take the colour away" onclick={() => v.mark()}>Mark</button>
	</div>
	{#if some || view?.elements}
		<select value={view?.rest ?? 'none'} aria-label="Hidden parts" data-tip="How hidden parts are drawn" onchange={(e) => void v.set({ rest: (e.currentTarget as HTMLSelectElement).value as never }, 'draw hidden parts')}>
			<option value="none">rest: hidden</option>
			<option value="outline">rest: outline</option>
			{#if is3d}<option value="faint">rest: faint</option>{/if}
		</select>
	{/if}
	<div class="seg">
		<button class:on={!!where} data-tip="Leave whole elements out, to look into the mesh" onclick={() => { if (where) { text = false; elements(''); } else elements(cond(is3d ? 'y' : 'x', is3d ? '>' : '<', 0.5)); }}>Cut</button>
		{#if where}
			<button class:on={text || !plane} disabled={!plane} data-tip="Write the condition: x, y, z (m), fx, fy, fz (0 to 1 over the model), params" onclick={() => (text = !text)}>f(x)</button>
			<button class:on={!!view?.elements?.of} disabled={!bodies.length && !view?.elements?.of} data-tip={view?.elements?.of ? `Cut only: ${view.elements.of.map((x) => v.name(x)).join(', ')}. Click: all bodies` : 'Cut only the selected bodies'} onclick={() => void v.set({ elements: { where, ...(view?.elements?.of ? {} : { of: bodies }) } }, 'bodies that are cut')}>Bodies</button>
		{/if}
	</div>
	{#if where}
		{#if text || !plane}
			<input class="cond mono" value={where} aria-label="Condition that keeps an element" data-tip={v.count?.error || 'Condition that keeps an element, e.g. fx < 0.5 || fz < 0.5'} class:bad={!!v.count?.error} onchange={(e) => { const t = (e.currentTarget as HTMLInputElement).value.trim(); elements(t); }} />
		{:else}
			{@const p = plane}
			<select value={p.axis} aria-label="Axis of the cut" onchange={(e) => elements(cond((e.currentTarget as HTMLSelectElement).value, p.side, p.at))}>{#each is3d ? ['x', 'y', 'z'] : ['x', 'y'] as a (a)}<option>{a}</option>{/each}</select>
			<button data-tip="Keep the other side" onclick={() => elements(cond(p.axis, p.side === '<' ? '>' : '<', p.at))}>{p.side}</button>
			<span class="sl"><Slider min={0} max={1} step={0.01} value={p.at} label="Position of the cut" tip={`Position over the model: ${fmt(p.at)}`} oninput={(x) => elements(cond(p.axis, p.side, x), true)} onchange={() => v.endDrag()} /></span>
		{/if}
	{/if}
	{#if mode !== 'results'}
		<select value={view?.color ?? (mode === 'mesh' ? 'quality' : 'domain')} aria-label="Colour" data-tip="Colour of the elements" onchange={(e) => { const c = (e.currentTarget as HTMLSelectElement).value; void v.set({ color: c === (mode === 'mesh' ? 'quality' : 'domain') ? undefined : c } as never, 'colour of the elements'); }}>
			{#if mode === 'mesh'}<option value="quality">quality</option>{/if}
			<option value="domain">by body</option>
			<option value="plain">plain</option>
		</select>
	{/if}
	{#if is3d}
		<div class="seg">
			<button class:on={!!view?.grid} data-tip="Grid with lengths behind the model" onclick={() => void v.set({ grid: view?.grid ? undefined : true } as never, view?.grid ? 'grid off' : 'grid on')}>Grid</button>
			<button class:on={parallel} data-tip="Parallel projection: no perspective" onclick={() => onparallel(!parallel)}>Parallel</button>
			{#if mode === 'results'}<button class:on={!!view?.undeformed} data-tip="Outline of the undeformed shape" onclick={() => void v.set({ undeformed: view?.undeformed ? undefined : true } as never, view?.undeformed ? 'undeformed outline off' : 'undeformed outline on')}>Undeformed</button>{/if}
		</div>
	{/if}
	<div class="seg">
		<button data-tip={`Save the camera with this picture: it opens like this.${quick}`} onclick={onsave}>Save camera</button>
		{#if saved}<button data-tip="Back to the saved camera" onclick={onreset}>Reset</button>{/if}
		<button class:on={v.list} data-tip="List of bodies, faces and edges, to show, hide and select" onclick={() => (v.list = !v.list)}>List</button>
	</div>
	{#if mode === 'mesh' && v.count && v.count.cells < v.count.total}<span class="cnt" data-tip="Elements drawn, of all elements">{v.count.cells.toLocaleString('en-US')} of {v.count.total.toLocaleString('en-US')}</span>{/if}
{/if}

<style>
	.sl { display: flex; width: 110px; }
	.cond { width: 170px; }
	.bad { border-color: var(--crit); }
	.cnt { font: 11px var(--mono); color: var(--ink-2); padding: 0 4px; }
</style>
