<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Drawing of a starting shape on its tile, by id. An axisymmetric one shows the axis and the cross-section.
	let { id }: { id: string } = $props();
</script>

<svg viewBox="0 0 72 48" aria-hidden="true">
	{#if id === 'block'}
		<path class="t" d="M12 20 36 10 60 18 36 29Z" /><path class="f" d="M12 20 36 29V42L12 32Z" /><path class="s" d="M36 29 60 18V30L36 42Z" />
	{:else if id === 'cylinder'}
		<path class="f" d="M20 12V36A16 6 0 0 0 52 36V12Z" /><ellipse class="t" cx="36" cy="12" rx="16" ry="6" />
	{:else if id === 'layers'}
		<path class="t" d="M12 15 36 6 60 13 36 23Z" /><path class="f" d="M12 15 36 23V30L12 21Z" /><path class="s" d="M36 23 60 13V20L36 30Z" />
		<path class="two" d="M12 21 36 30V43L12 33Z" /><path class="two" d="M36 30 60 20V32L36 43Z" />
	{:else if id === 'plate'}
		<rect class="f" x="12" y="12" width="48" height="24" />
	{:else if id === 'ring'}
		<path class="f" fill-rule="evenodd" d="M36 5A19 19 0 1 0 36 43A19 19 0 1 0 36 5ZM36 16.5A7.5 7.5 0 1 1 36 31.5A7.5 7.5 0 1 1 36 16.5Z" />
	{:else if id === 'strips'}
		<rect class="f" x="12" y="10" width="48" height="10" /><rect class="two" x="12" y="20" width="48" height="18" />
	{:else if id === 'rod'}
		<rect class="f" x="28" y="8" width="14" height="32" /><path class="axis" d="M28 2V46" />
	{:else if id === 'tube'}
		<rect class="f" x="38" y="8" width="13" height="32" /><path class="axis" d="M26 2V46" />
	{:else}
		<rect class="none" x="14" y="10" width="44" height="28" />
	{/if}
</svg>

<style>
	svg { width: 72px; height: 48px; flex: none; stroke: var(--ink-2); stroke-width: 1; stroke-linejoin: round; }
	.t { fill: color-mix(in srgb, var(--ink-2) 34%, var(--surface-2)); }
	.f { fill: color-mix(in srgb, var(--ink-2) 20%, var(--surface-2)); }
	.s { fill: color-mix(in srgb, var(--ink-2) 10%, var(--surface-2)); }
	.two { fill: color-mix(in srgb, var(--accent) 34%, var(--surface-2)); }
	.none { fill: none; stroke-dasharray: 3 3; }
	.axis { fill: none; stroke-dasharray: 6 2 1 2; }
</style>
