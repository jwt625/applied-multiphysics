<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Panel at the left edge with a hide button and a width splitter. It stays as the visitor left it: no click, scroll,
	// search or resize outside it closes it. Hidden, it is a 24 px strip. `visit`: it starts hidden each time, only its
	// width is kept, and hidden it takes no room: the page has a strip for all its panels (workbench, PanelStrip.svelte). `beside` false: it opens over the page. Phones (below 600 px) have no strip: the button
	// `opener` of the page opens it over the page, and Escape or a click beside it closes it.
	// The parent is the row of the panel and the page (position: relative).
	import { onMount, type Snippet } from 'svelte';
	import PaneHead from './PaneHead.svelte';
	import PaneSplitter from './PaneSplitter.svelte';
	import { panelWidth, refocus, type SideState } from './panes.svelte';
	let { name, side, visit = false, beside = true, room, from = 1000, opener = '', children }: {
		name: string; side: SideState; visit?: boolean; beside?: boolean;
		/** px the panel may take; without it the page keeps 320 */
		room?: number;
		/** px; in a narrower window it starts hidden until the visitor opens it once */
		from?: 761 | 1000;
		/** element id */
		opener?: string; children: Snippet;
	} = $props();
	const panes = $derived(side.panes);
	/** the built page does not know the window: CSS hides the panel in narrow ones until the choice is read */
	let live = $state(false);
	let phone = $state(false);
	let winW = $state(1440);
	const own = $derived(visit || phone);
	const shut = $derived(own ? !side.over : panes.shut.tree);
	const over = $derived(!shut && (phone || !beside));
	const max = $derived(Math.max(panes.min.tree, Math.min(side.max, room ?? winW - 320)));
	const w = $derived(panelWidth(side, max));
	onMount(() => {
		side.over = false;
		panes.restore(window.innerWidth < from ? ['tree'] : []);
		const mq = matchMedia('(max-width: 599px)'), size = () => { phone = mq.matches; if (!visit) side.over = false; };
		size();
		live = true;
		mq.addEventListener('change', size);
		return () => mq.removeEventListener('change', size);
	});
	function toggle() {
		if (!own) return panes.toggle('tree');
		side.over = !side.over;
		if (visit) refocus(name);
		else if (phone && !side.over) document.getElementById(opener)?.focus();
	}
</script>

<svelte:window bind:innerWidth={winW} onkeydown={(e) => { if (e.key === 'Escape' && phone && side.over) toggle(); }} />
{#if phone && side.over}<button class="back" tabindex="-1" aria-label="Close {name}" onclick={toggle}></button>{/if}
<div class="slot" class:visit class:gone={visit && shut} class:strip={shut || over} class:wait={!live} class:late={from === 761} style:--w="{w}px">
	<section class="pane side" class:shut class:over aria-label="{name} panel">
		<PaneHead {name} {shut} ontoggle={toggle} />
		{#if !visit || side.over}{@render children()}{/if}
	</section>
	{#if !shut && !over}<PaneSplitter dir="col" label="Resize {name}" size={w} min={panes.min.tree} {max} onsize={(px) => panes.set('tree', px, max)} onreset={() => panes.reset('tree')} onend={panes.save} />{/if}
</div>

<style>
	.slot { flex: none; display: flex; min-height: 0; }
	.slot.strip { width: 24px; }
	.slot.visit.strip { width: 0; }
	.slot.gone { display: none; }
	.side { flex: 0 0 var(--w); width: var(--w); }
	.side.shut { border-right: 1px solid var(--line); }
	.side.over { position: absolute; inset: 0 auto 0 var(--left, 0); z-index: 80; width: min(var(--w), 85vw); border-right: 1px solid var(--border); box-shadow: 6px 0 18px rgba(0, 0, 0, 0.55); }
	.slot :global(button.hide) { display: inline-flex; }
	.back, .back:hover:not(:disabled) { position: absolute; inset: 0; z-index: 79; width: 100%; height: auto; padding: 0; border: 0; background: rgba(0, 0, 0, 0.5); }
	@media (max-width: 999px) { .slot.wait:not(.late) { width: 24px; overflow: hidden; } .slot.wait:not(.late) .side { visibility: hidden; } }
	@media (max-width: 760px) { .slot.wait { width: 24px; overflow: hidden; } .slot.wait .side { visibility: hidden; } }
	/* the strip of app.css, which starts at 761 px: the panels of the workbench have none below that */
	@media (min-width: 600px) and (max-width: 760px) {
		.side.shut { flex: 0 0 24px; width: 24px; }
		.side.shut > :global(:not(.phead)) { display: none; }
		.side :global(.phead.up) { position: relative; flex: 1; flex-direction: column; border-bottom: 0; }
		.side :global(.phead.up > button) { order: -1; margin: 0; }
		.side :global(.phead.up > button)::after { content: ''; position: absolute; inset: 0; }
		.side :global(.phead.up .nm) { padding: 8px 0; writing-mode: vertical-rl; }
	}
	@media (max-width: 599px) {
		.slot, .slot.strip, .slot.wait.wait { width: 0; }
		.side { display: none; }
		.side.over { display: flex; width: min(300px, 85vw); }
	}
</style>
