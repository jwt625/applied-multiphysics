<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// First step of the guide: what this is, in a title, a line and three short loops, and what the newest version brought in
	// one line more. The loops are parts of the site's demo video (static/previews/guide).
	import { ENTRIES } from '../news/entries';
	import Card from './Card.svelte';
	import Films from './Films.svelte';
	let { no, of, onnext, onskip }: { no: number; of: number; onnext: () => void; onskip: () => void } = $props();
	const LOOPS = [['mesh', 'Draw and mesh'], ['solve', 'Solve'], ['turn', 'See it move']] as const;
</script>

<Card name="welcome">
	{#snippet head()}<b>Simulate real devices in your browser</b><span class="line">Heat, mechanics, light, radio waves, sound. Nothing to install.</span>{/snippet}
	<Films dir="guide" files={LOOPS.map(([f]) => f)}>{#snippet text(i)}{LOOPS[i]![1]}{/snippet}</Films>
	<p class="new"><span class="tag">New</span> {ENTRIES[0]!.short}</p>
	<div class="foot"><span class="dim" aria-label="Step {no} of {of}">{no} / {of}</span><button type="button" aria-label="Skip the guide" onclick={onskip}>Skip</button><button type="button" class="next" onclick={onnext}>Next</button></div>
</Card>

<style>
	.new { margin: 0 0 10px; font-size: 12px; line-height: 16px; color: var(--ink-2); }
	.foot { display: flex; align-items: center; gap: 10px; font-size: 12px; }
	.foot .dim { margin-right: auto; color: var(--note-dim); }
	.foot button { position: relative; height: 28px; padding: 0 16px; }
	.foot .next { background: var(--active); border-color: var(--accent); color: var(--accent-ink); }
	.foot button::before { content: ''; position: absolute; inset: -8px -4px; }
</style>
