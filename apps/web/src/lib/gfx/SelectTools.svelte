<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Entities of the shown picture (view-state.svelte.ts): what a click selects, hide and show, elements left out by a
	// condition, how left-out parts look, colour. Part of GfxToolbar.svelte; each control keeps its place.
	import Slider from '../ui/Slider.svelte';
	import Tool from '../ui/Tool.svelte';
	import PopTool from '../ui/PopTool.svelte';
	import type { ViewState } from './view-state.svelte';
	import type { Level } from '../post/entities';
	import type { IconName } from '../icons/map';
	import type { Mode } from './Graphics.svelte';
	import { fmt } from './ticks';

	let { v, no, active, onlevel, mode, is3d, onlist }: {
		v: ViewState; /** why entities cannot be picked here */ no: string; /** clicks select (over results only after a level was chosen) */ active: boolean;
		onlevel: (l: Level | 'off') => void; mode: Mode; is3d: boolean; onlist: () => void;
	} = $props();
	const KINDS: Array<[IconName, string, string]> = [['sel-body', 'Body', '1'], ['sel-face', 'Face', '2'], ['sel-edge', 'Edge', '3'], ['sel-point', 'Point', '4']];
	const flat = $derived(v.ents ? v.ents.dim === 2 : !is3d);
	const LEVELS: Level[] = ['dom', 'bnd', 'edg', 'pnt'];
	/** in 2D the boundaries are edges */
	const levelOf = (i: number): Level | null => (flat && i === 1 ? null : flat && i === 2 ? 'bnd' : LEVELS[i]!);
	const view = $derived(v.view);
	const n = $derived(v.selected.length);
	const none = $derived(no || (n ? '' : 'nothing selected'));
	const some = $derived(!!v.shown && !v.shown.all);

	// ---- elements: one plane `fx < 0.5` or a corner `fx < 0.5 || fy > 0.5`, else free text
	const PLANE = /^\s*f([xyz])\s*([<>])\s*([\d.]+)\s*$/;
	const where = $derived(view?.elements?.where ?? '');
	const plane = $derived.by(() => { const m = PLANE.exec(where); return m ? { axis: m[1]!, side: m[2]!, at: Number(m[3]) } : null; });
	const cond = (a: string, side: string, at: number) => `f${a} ${side} ${Number(at.toFixed(3))}`;
	const start = $derived(cond(is3d ? 'y' : 'x', is3d ? '>' : '<', 0.5));
	function elements(src: string, drag = false) { const of = view?.elements?.of; void v.set({ elements: src ? { where: src, ...(of ? { of } : {}) } : undefined } as never, src ? 'leave elements out' : 'show all elements', drag); }
	const bodies = $derived(v.selected.filter((x) => x.startsWith('dom:')));
	const colour = $derived(view?.color ?? (mode === 'mesh' ? 'quality' : 'domain'));
</script>

{#each KINDS as [icon, name, key], i (name)}
	{@const l = levelOf(i)}
	<Tool {icon} name={`Select ${name.toLowerCase()}`} {key} no={no || (l ? '' : '3D only')} on={v.pick ? v.pick.level === l : active && v.level === l} onclick={() => l && onlevel(!v.pick && active && v.level === l ? 'off' : l)} />
{/each}
<Tool icon="hide" name="Hide selection" key="H" no={none} onclick={() => v.hide()} />
<Tool icon="only" name="Show only selection" key="O" no={none} onclick={() => v.only()} />
<Tool icon="show" name="Show all" key="A" no={no || (some ? '' : 'nothing hidden')} onclick={() => v.all()} />
<PopTool icon="select" name="Selection" tip="box, invert, colours, list" no={no} on={v.boxing || v.list}
	help={`A click takes the entity in front, another click at the same place the next one behind, Shift adds. Over results a click reads the value until a kind of entity is chosen.${v.picture ? '' : ' This plot is not saved in the model: what is hidden here lasts until the page closes.'}`}>
	{#snippet children(close)}
		<div class="pr" class:off={!is3d}><span>Select</span><button disabled={!is3d} class:on={v.boxing} onclick={() => { if (!active) onlevel(v.level === 'off' ? 'dom' : v.level); v.boxing = !v.boxing; close(); }}>With a box</button></div>
		<div class="pr"><span>Visible</span><button disabled={!v.ents} onclick={() => v.invert()}>Swap with hidden (I)</button></div>
		<div class="pr" class:off={!n}><span>Selection</span><button disabled={!n} onclick={() => v.mark()}>Mark or unmark</button></div>
		<div class="pr" class:off={!some && !where}><span>Hidden parts</span>
			<select value={view?.rest ?? 'none'} disabled={!some && !where} aria-label="Hidden parts" onchange={(e) => void v.set({ rest: (e.currentTarget as HTMLSelectElement).value as never }, 'draw hidden parts')}>
				<option value="none">not drawn</option><option value="outline">outline</option><option value="faint" disabled={!is3d}>faint</option>
			</select></div>
		<div class="pr" class:off={mode === 'results'}><span>Colour</span>
			<select value={mode === 'results' ? 'domain' : colour} disabled={mode === 'results'} aria-label="Colour of the elements" onchange={(e) => { const c = (e.currentTarget as HTMLSelectElement).value; void v.set({ color: c === (mode === 'mesh' ? 'quality' : 'domain') ? undefined : c } as never, 'colour of the elements'); }}>
				<option value="quality" disabled={mode !== 'mesh'}>by quality</option><option value="domain">by body</option><option value="plain">plain</option>
			</select></div>
		<div class="pr"><span>Entities</span><button class:on={v.list} onclick={onlist}>List with a filter</button></div>
	{/snippet}
</PopTool>
<PopTool icon="cut-mesh" name="Cut mesh open" tip="leaves whole elements out" {no} on={!!where} ontoggle={() => elements(where ? '' : start)}
	help="Leaves whole elements out, to look into the mesh. The condition keeps an element where it holds: x, y, z in m, fx, fy, fz from 0 to 1 over the model, and the parameters, for example fx < 0.5 || fz < 0.5.">
	{@const p = plane}
	<div class="pr" class:off={!p}><span>Axis</span><div class="seg">{#each ['x', 'y', 'z'] as a (a)}<button class:on={p?.axis === a} disabled={!p || (a === 'z' && !is3d)} onclick={() => p && elements(cond(a, p.side, p.at))}>{a}</button>{/each}<button disabled={!p} aria-label="Keep the other side" onclick={() => p && elements(cond(p.axis, p.side === '<' ? '>' : '<', p.at))}>{p?.side ?? '<'}</button></div></div>
	<div class="pr" class:off={!p}><span>Position {p ? fmt(p.at) : ''}</span>{#if p}<Slider min={0} max={1} step={0.01} value={p.at} label="Position of the cut" oninput={(x) => elements(cond(p.axis, p.side, x), true)} onchange={() => v.endDrag()} />{/if}</div>
	<div class="pr"><span>Condition</span><input class="mono" class:bad={!!v.count?.error} value={where} aria-label="Condition that keeps an element" onchange={(e) => elements((e.currentTarget as HTMLInputElement).value.trim())} /></div>
	{#if v.count?.error}<div class="crit">{v.count.error}</div>{/if}
	<div class="pr" class:off={!where || (!bodies.length && !view?.elements?.of)}><span>Bodies</span><button class:on={!!view?.elements?.of} disabled={!where || (!bodies.length && !view?.elements?.of)} onclick={() => void v.set({ elements: { where, ...(view?.elements?.of ? {} : { of: bodies }) } }, 'bodies that are cut')}>{view?.elements?.of ? view.elements.of.map((x) => v.name(x)).join(', ') : 'Only the selected'}</button></div>
	<div class="pr"><span>Drawn</span><span class="mono">{v.count ? `${v.count.cells.toLocaleString('en-US')} of ${v.count.total.toLocaleString('en-US')}` : 'all elements'}</span></div>
</PopTool>

<style>
	.bad { border-color: var(--crit); }
	button { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
