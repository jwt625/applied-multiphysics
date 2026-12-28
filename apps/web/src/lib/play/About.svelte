<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// What a Play view models, behind the "i" of its panel. Sizes, conditions and materials are read from the model with
	// their present values (play/conditions.ts); the short text stands in play/setup.ts. A condition under the pointer is
	// marked in the picture.
	import InfoPop from '../ui/InfoPop.svelte';
	import type { Condition } from './conditions';
	let { about, sizes, conditions, materials = [], read = '', symmetry = '', source, note = '', onmark }: {
		about: string; sizes: ReadonlyArray<{ name: string; text: string }>; conditions: ReadonlyArray<Pick<Condition, 'id' | 'where' | 'text'>>; materials?: ReadonlyArray<{ name: string; text: string }>; read?: string; symmetry?: string; source: string; note?: string; onmark?: (id: string | null) => void;
	} = $props();
</script>

<InfoPop label="What is modelled">
	<div class="ab">
		<p>{about}</p>
		<h3>Sizes and settings</h3>
		<dl>{#each sizes as z}<dt>{z.name}</dt><dd>{z.text}</dd>{/each}</dl>
		<h3>Boundary conditions</h3>
		<dl class="bc">{#each conditions as c (c.id)}
			<div class:mk={!!onmark} role="presentation" onpointerenter={() => onmark?.(c.id)} onpointerleave={() => onmark?.(null)}><dt>{c.where}</dt><dd>{c.text}</dd></div>
		{/each}</dl>
		{#if note}<p>{note}</p>{/if}
		{#if materials.length}<h3>Material</h3><dl>{#each materials as m}<dt>{m.name}</dt><dd>{m.text}</dd>{/each}</dl>{/if}
		{#if read}<h3>Headline number</h3><p>{read}</p>{/if}
		{#if symmetry}<h3>Symmetry</h3><p>{symmetry}</p>{/if}
		<h3>Reference</h3><p>{source}</p>
	</div>
</InfoPop>

<style>
	.ab { display: flex; flex-direction: column; gap: 3px; }
	p, h3, dl, dd { margin: 0; }
	h3 { margin-top: 5px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
	dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 1px 10px; }
	dl.bc > div { display: contents; }
	dt { color: var(--ink-2); max-width: 170px; }
	dl.bc > div.mk:hover > * { background: var(--hover); }
</style>
