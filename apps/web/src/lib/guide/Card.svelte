<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The box in the middle of the window, lighter than the page and in a wide shadow, with the yellow frame around it: the
	// welcome of the guide and "What is new" (../news/News.svelte). The page behind it stays in use.
	import type { Snippet } from 'svelte';
	import Pulse from './Pulse.svelte';
	let { name, head, children, corner, el = $bindable() }: { /** class of the box, for scripts */ name: string; /** title and line, read out once the box is there */ head: Snippet; children: Snippet; /** stays in its place while the box is scrolled */ corner?: Snippet; el?: HTMLDivElement } = $props();
	let said = $state(false);
	$effect(() => { said = true; });
</script>

<div class="card {name}" bind:this={el}><Pulse /><div class="in">
	<div class="head" class:cornered={!!corner} role="status">{#if said}{@render head()}{/if}</div>
	{@render children()}
</div>{#if corner}<div class="corner">{@render corner()}</div>{/if}</div>

<style>
	.card { position: fixed; inset: 0; margin: auto; width: min(700px, calc(100vw - 26px)); height: fit-content; background: var(--note); color: var(--ink); border: 1px solid var(--note-line); box-shadow: 0 0 130px 70px var(--note-shadow), 0 0 24px 6px var(--note-shadow); font-size: 14px; line-height: 20px; }
	.in { max-height: calc(100vh - 28px); overflow: auto; overscroll-behavior: contain; padding: 18px 20px 14px; }
	.head { min-height: 52px; }
	.cornered { padding-right: 34px; }
	.head :global(b) { display: block; font-size: 22px; line-height: 30px; }
	.corner { position: absolute; top: 8px; right: 8px; background: var(--note); }
	@media (max-width: 760px) { .in { padding: 14px 14px 12px; } }
</style>
