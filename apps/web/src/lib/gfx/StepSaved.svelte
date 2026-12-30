<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Said while another mode, frequency or time than the one of the saved plot is shown: the way back, and the way into the model.
	let { word, now, named, onback, onsave }: { word: string; now: number; /** steps the plot names */ named: readonly number[]; onback: () => void; onsave: () => void } = $props();
	const lower = $derived(word.toLowerCase());
</script>

<span class="saved" role="status"><span data-tip="Only the view changed, not the model">{word} {now + 1} shown{named.length === 1 ? `, ${named[0]! + 1} saved` : ''}</span><button onclick={onback} data-tip={named.length === 1 ? `Show ${lower} ${named[0]! + 1} again` : 'Show the plot as it is saved'}>Go back</button><button onclick={onsave} data-tip={`Save ${lower} ${now + 1} in the plot; Undo takes it back`}>Save in plot</button></span>

<style>
	.saved { display: inline-flex; align-items: center; font-size: 11px; background: var(--surface); border: 1px solid var(--border); color: var(--ink); white-space: nowrap; }
	.saved > span { padding: 0 6px; }
	button { height: 20px; padding: 0 6px; font-size: 11px; border: 0; border-left: 1px solid var(--border); }
	@media (max-width: 760px), (pointer: coarse) { button { height: 32px; padding: 0 8px; } }
</style>
