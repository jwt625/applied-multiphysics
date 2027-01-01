<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Help: a few lines to start with, the mouse and the keys as the code has them (gfx/Graphics.svelte, gfx/viewer3d.ts,
	// gfx/Canvas2D.svelte, results/plot-zoom.ts, workbench/Tree.svelte), links, and the guide of the first visit once more.
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import GitHubMark from '../ui/GitHubMark.svelte';
	import Tool from '../ui/Tool.svelte';
	import { guide } from './bench.svelte';
	import { writeGuide } from './store';
	let { page, onclose }: { page: string; onclose: () => void } = $props();
	let dlg = $state<HTMLDialogElement>();
	onMount(() => { dlg!.showModal(); });

	type Row = readonly [string, string];
	const MOUSE: ReadonlyArray<readonly [string, readonly Row[]]> = [
		['3D picture', [['Drag', 'turn'], ['Wheel', 'zoom'], ['Right button, drag', 'move'], ['Touch', 'one finger turns, two zoom and move']]],
		['2D picture', [['Drag', 'move'], ['Wheel', 'zoom']]],
		['Line plot', [['Drag', 'zoom into the box'], ['Wheel on an axis', 'zoom along it'], ['Shift, drag', 'move'], ['Double-click', 'show all'], ['Touch', 'two fingers zoom']]],
	];
	/** pages with a search of their own */
	const SEARCH: Record<string, string> = { examples: 'search the examples', materials: 'search the materials' };
	// svelte-ignore state_referenced_locally (a page has one name)
	const KEYS: ReadonlyArray<readonly [string, readonly Row[]]> = [
		['This page', [['?', 'this help'], ...(SEARCH[page] ? [['/', SEARCH[page]] as const] : [])]],
		['Picture', [['G M R', 'geometry, mesh, results'], ['F', 'zoom to fit'], ['W', 'wireframe'], ['[ ]', 'step back, step on'], ['Space', 'animate, pause']]],
		['Selection in the workbench', [['1 2 3 4', 'bodies, faces, edges, points'], ['H O', 'hide it, show only it'], ['A I', 'show all, swap shown and hidden']]],
		['Drawing in 2D geometry', [['L B C', 'outline, rectangle, circle'], ['Backspace', 'one point back'], ['Enter', 'close the outline'], ['Esc', 'stop']]],
		['Model tree', [['Arrows', 'move, open, close'], ['F2', 'rename'], ['Delete', 'delete'], ['Shift+F10', 'menu, as a right click']]],
		['Edits', [['Ctrl/Cmd+Z', 'undo'], ['Shift+Ctrl/Cmd+Z', 'redo'], ['Ctrl/Cmd+Enter', 'apply the YAML text']]],
	];

	/** from the first step: the page of examples. The link of the header goes there, it keeps the changes of the open model */
	function again() {
		writeGuide({ at: 'welcome' });
		dlg!.close();
		if (page !== 'examples') { document.querySelector<HTMLAnchorElement>('header .brand')?.click(); return; }
		document.querySelector('.land .view')?.scrollTo({ top: 0, behavior: 'instant' });
		guide.again++;
	}
	/** keys stay in the box: a letter is no command for the picture behind it */
	function key(e: KeyboardEvent) { e.stopPropagation(); if (e.key === '?') { e.preventDefault(); dlg!.close(); } }
</script>

{#snippet table(groups: typeof KEYS)}
	{#each groups as [name, rows] (name)}<div class="g"><h3>{name}</h3><dl>{#each rows as [k, what] (k)}<dt>{k}</dt><dd>{what}</dd>{/each}</dl></div>{/each}
{/snippet}

<dialog bind:this={dlg} aria-labelledby="help-title" {onclose} onkeydown={key} onclick={(e) => { if (e.target === dlg) dlg!.close(); }}>
	<div class="in">
		<div class="hd"><h2 id="help-title">Help</h2><button type="button" onclick={again}>Show the guide again</button><Tool icon="close" name="Close" kind="bare" onclick={() => dlg!.close()} /></div>
		<div class="bd">
			<ol>
				<li>Click an example to load its model, or start one of your own with <b>New</b> in the workbench.</li>
				<li><b>Compute</b> builds the mesh and solves the model in this browser.</li>
				<li>Pick an entry of the model tree, change a value, then Compute again.</li>
				<li><b>Play</b> has some of the models with sliders and handles.</li>
			</ol>
			<h2>Mouse and touch</h2>
			<div class="cols">{@render table(MOUSE)}</div>
			<h2>Keys</h2>
			<div class="cols">{@render table(KEYS)}</div>
		</div>
		<div class="ft"><a href={resolve('/about')} data-sveltekit-reload>About</a><a href="https://github.com/jwt625/applied-multiphysics/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer">Changelog</a><a href="https://github.com/jwt625/applied-multiphysics" target="_blank" rel="noopener noreferrer"><GitHubMark />GitHub</a></div>
	</div>
</dialog>

<style>
	dialog { width: min(760px, calc(100vw - 16px)); max-width: none; max-height: calc(100dvh - 16px); padding: 0; overflow: hidden; background: var(--surface); color: var(--ink); border: 1px solid var(--line-2); font-size: 12px; line-height: 16px; }
	dialog::backdrop { background: var(--shadow); }
	.in { display: flex; flex-direction: column; max-height: calc(100dvh - 18px); }
	.hd, .ft { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 12px; }
	.hd { border-bottom: 1px solid var(--line); }
	.ft { gap: 16px; border-top: 1px solid var(--line); min-height: 32px; }
	.ft a { display: inline-flex; align-items: center; gap: 4px; }
	h2 { margin: 12px 0 4px; font-size: 14px; line-height: 20px; font-weight: 600; }
	.hd h2 { margin: 0 auto 0 0; }
	h3 { margin: 0 0 2px; font-size: 12px; font-weight: 600; color: var(--ink-2); }
	.bd { overflow-y: auto; padding: 8px 12px 12px; }
	ol { margin: 0; padding-left: 18px; }
	li + li { margin-top: 2px; }
	.cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 20px; }
	dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1px 8px; margin: 0; }
	dt { font: 11px/16px var(--mono); color: var(--ink); white-space: nowrap; }
	dd { margin: 0; color: var(--ink-3); }
	@media (max-width: 760px) { .cols { grid-template-columns: minmax(0, 1fr); } }
</style>
