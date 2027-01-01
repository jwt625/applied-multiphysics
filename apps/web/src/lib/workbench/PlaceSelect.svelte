<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A place in the model, chosen from a list by its plain name: the value a source belongs to, or what an assumption or
	// an open point is about. The list is built when the field is reached: a large model has hundreds of places.
	import type { Place } from '../state/notes';
	let { now = null, places, label, empty, tip, clear = '', onset }: {
		now?: Place | null; places: () => Place[]; label: string; /** shown while nothing is chosen */ empty: string; tip: string; /** the entry that takes the place away */ clear?: string; onset: (path: string) => void;
	} = $props();
	let reached = $state(false);
	const list = $derived(reached ? places() : []);
	const groups = $derived.by(() => { const m = new Map<string, Place[]>(); for (const p of list) m.set(p.group, [...(m.get(p.group) ?? []), p]); return [...m]; });
	const read = () => { reached = true; };
	function change(e: Event) {
		const el = e.currentTarget as HTMLSelectElement, v = el.value;
		// the model says what is chosen: a refused choice does not stay in the box
		el.value = now?.path ?? '';
		if (v !== (now?.path ?? '')) onset(v === '-' ? '' : v);
	}
</script>

<select value={now?.path ?? ''} class:none={!now} aria-label={label} data-tip={tip} onpointerdown={read} onfocus={read} onchange={change}>
	{#if !now}<option value="">{empty}</option>{/if}
	{#if now}<option value={now.path}>{now.ok ? `${now.group}: ${now.text}` : `${now.path} (not found)`}</option>{/if}
	{#if now && clear}<option value="-">{clear}</option>{/if}
	{#each groups as [g, ps] (g)}<optgroup label={g}>{#each ps.filter((p) => p.path !== now?.path) as p (p.path)}<option value={p.path}>{p.text}</option>{/each}</optgroup>{/each}
</select>

<style>
	select { min-width: 0; width: 100%; }
	.none { color: var(--ink-3); }
</style>
