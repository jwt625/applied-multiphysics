<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Said while another mode, frequency or time than the one of the saved plot is shown: the way back, and the way into the model.
	let { word, now, named, name, rename = '', items = [], onback, onsave, onsetting }: { word: string; now: number; /** steps the plot names */ named: readonly number[]; onback: () => void; onsave: () => void; /** the name of the plot */ name: string; /** the name it gets with this step, because its own tells another one */ rename?: string; /** names of curves that change for the same reason; `to` '': removed */ items?: ReadonlyArray<{ old: string; to: string }>; /** the plot draws several steps, so one cannot be saved for all: leads to where they are set */ onsetting?: (() => void) | undefined } = $props();
	const lower = $derived(word.toLowerCase());
</script>

<span class="saved" role="status"><span data-tip="Only the view changed, not the model">{word} {now + 1} shown{named.length === 1 ? `, ${named[0]! + 1} saved` : ''}</span><button onclick={onback} data-tip={named.length === 1 ? `Show ${lower} ${named[0]! + 1} again` : 'Show the plot as it is saved'}>Go back</button>{#if onsetting}<button class="lead" onclick={onsetting} aria-label={`Save in plot: several ${lower === 'frequency' ? 'frequencies' : `${lower}s`}, set in the plot's settings, click to open`} data-tip={`This plot draws several ${lower === 'frequency' ? 'frequencies' : `${lower}s`}; one saved for all would replace them. Set in the plot's settings, click to open`}>Save in plot</button>
	{:else}<button onclick={onsave} data-tip={`Save ${lower} ${now + 1} in the plot; Undo takes it back. ${rename ? `The name "${name}" tells another ${lower} and becomes "${rename}"` : `The name "${name}" stays`}${items.map((x) => `. "${x.old}" ${x.to ? `becomes "${x.to}"` : 'is removed'}`).join('')}`}>{rename || items.length ? 'Save and rename' : 'Save in plot'}</button>{/if}</span>

<style>
	.saved { display: inline-flex; align-items: center; font-size: 11px; background: var(--surface); border: 1px solid var(--border); color: var(--ink); white-space: nowrap; }
	.saved > span { padding: 0 6px; }
	button { height: 20px; padding: 0 6px; font-size: 11px; border: 0; border-left: 1px solid var(--border); }
	.lead { color: var(--ink-3); }
	@media (max-width: 760px), (pointer: coarse) { button { height: 32px; padding: 0 8px; } }
</style>
