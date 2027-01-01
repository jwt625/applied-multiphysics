<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Text input that commits on Enter or blur (one operation per commit), Escape restores. `show`: how the value reads
	// while it is not edited (a unit in display form); editing always starts from the value itself.
	import ExpressionList from './ExpressionList.svelte';
	import type { Names } from './name-source';
	let { value, show, oncommit, mono = false, width = '', tip = '', placeholder = '', invalid = false, readonly = false, label, names, quiet = false, stay = false }: { /** Enter leaves the box in use, for the next entry */ stay?: boolean; /** list of the names it takes (a formula, an expression) */ names?: Names; /** its button shows only while the field is used */ quiet?: boolean; /** name for screen readers */ label?: string; value: string; show?: string; oncommit: (v: string) => void; mono?: boolean; width?: string; tip?: string; placeholder?: string; invalid?: boolean; readonly?: boolean } = $props();
	let draft = $state('');
	let editing = $state(false);
	const shown = $derived(editing ? draft : (show ?? value));
	function commit() {
		if (!editing) return;
		editing = false;
		if (draft !== value) oncommit(draft);
	}
</script>

{#snippet box()}
<input class:mono class:invalid class:listed={!!names} {readonly} {placeholder} aria-label={label} style={width && !names ? `width:${width}` : ''} data-tip={tip} value={shown}
	onfocus={() => { draft = value; editing = true; }}
	oninput={(e) => (draft = (e.currentTarget as HTMLInputElement).value)}
	onblur={commit}
	onkeydown={(e) => { if (e.key === 'Enter' && stay) { commit(); draft = value; editing = true; } else if (e.key === 'Enter') { commit(); (e.currentTarget as HTMLInputElement).blur(); } else if (e.key === 'Escape') { editing = false; (e.currentTarget as HTMLInputElement).blur(); } }} />
{/snippet}
{#if names}<span class="fx" style={width ? `width:${width}` : ''}>{@render box()}<ExpressionList {names} {quiet} /></span>{:else}{@render box()}{/if}

<style>
	input { flex: 1; min-width: 0; }
	.fx { flex: 1; min-width: 0; display: flex; }
	.listed { width: 100%; }
	.invalid { border-color: var(--crit); }
	input[readonly] { color: var(--ink-3); background: transparent; }
</style>
