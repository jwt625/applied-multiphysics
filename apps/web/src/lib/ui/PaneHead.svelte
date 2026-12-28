<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Head of a panel: its name or tabs, and the hide button at the right. It is the first child of an element with class
	// `pane` (rules in app.css); with `shut` that element is a 24 px strip which keeps this head alone, turned upright.
	// Phones show one panel at a time: no hide button, no strip.
	import type { Snippet } from 'svelte';
	import HideButton from './HideButton.svelte';
	let { name, at = 'left', shut = false, ontoggle, tools, children }: { name: string; /** side of the window the panel is on */ at?: 'left' | 'right'; shut?: boolean; ontoggle?: () => void; /** small buttons beside the hide button */ tools?: Snippet; /** tabs in place of the name */ children?: Snippet } = $props();
</script>

<div class="phead tabrow" class:up={shut}>
	<span class="nm" class:alt={!!children}>{name}</span>
	{@render children?.()}
	{@render tools?.()}
	{#if ontoggle}<HideButton {name} {at} {shut} {ontoggle} />{/if}
</div>
