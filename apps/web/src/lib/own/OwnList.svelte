<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The first rows of the model picker: New, a file, and the models of the visitor with download, rename and delete.
	// A record that cannot be opened stays in the list with the reason, and its text can be downloaded.
	import type { Registry } from '@amp/spec';
	import Icon from '../icons/Icon.svelte';
	import Tool from '../ui/Tool.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import { saveFile } from './files';
	import { own } from './store.svelte';
	let { query = '', reg, onopen, onnew, ongone }: { /** words of the search box */ query?: string; reg: Registry | null; onopen: (id: string) => void; onnew: () => void; /** the open model was deleted */ ongone: () => void } = $props();
	let naming = $state<string | null>(null), going = $state<string | null>(null), said = $state('');
	own.refresh();
	const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
	const shown = $derived(own.list.models.filter((m) => words.every((w) => m.title.toLowerCase().includes(w))));
	const when = (iso: string) => { const d = new Date(iso), p = (n: number) => String(n).padStart(2, '0'); return Number.isNaN(d.getTime()) ? 'N/A' : `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
	const focus = (el: HTMLInputElement) => { queueMicrotask(() => { el.focus(); el.select(); }); };
	async function rename(id: string, title: string, was: string) {
		if (naming !== id) return;
		naming = null;
		if (reg && title.trim() !== was) said = await own.rename(id, title, reg);
	}
	function remove(id: string) { const cur = id === own.id; own.remove(id); going = null; if (cur) ongone(); }
	/** keys typed here are not those of the example list */
	const stop = (e: KeyboardEvent) => { if (e.key !== 'Escape' || naming || going) e.stopPropagation(); };
</script>

<div class="own" role="group" aria-label="Your models" onkeydown={stop}>
	<div class="h"><button type="button" class="new" onclick={onnew}><Icon name="add" />New model</button>{#if own.list.models.length}<span class="gn">Yours {own.list.models.length}</span>{/if}<span class="sp"></span><InfoPop label="About your models">Your models stay in this browser and are not sent anywhere. Clearing the browser data deletes them. "no file" marks a model that was not downloaded since its last change.</InfoPop></div>
	<div class="rows">
		{#each shown as m (m.id)}
			<div class="r" class:cur={m.id === own.id}>
				{#if going === m.id}
					<span class="q">Delete "{m.title}"?{m.unfiled ? ' There is no file of its newest state.' : ''}</span>
					<button type="button" class="del" onclick={() => remove(m.id)}>Delete</button><button type="button" onclick={() => (going = null)}>Keep</button>
				{:else if naming === m.id}
					<input value={m.title} maxlength="200" aria-label="New name" {@attach focus} onblur={(e) => rename(m.id, e.currentTarget.value, m.title)}
						onkeydown={(e) => { if (e.key === 'Enter') void rename(m.id, e.currentTarget.value, m.title); else if (e.key === 'Escape') { e.stopPropagation(); naming = null; } }} />
				{:else}
					<button type="button" class="open" onclick={() => (m.id === own.id ? undefined : onopen(m.id))}>
						<Icon name={m.space === '3d' ? 'dim-3d' : m.space === '2d-axisym' ? 'dim-axisym' : 'dim-2d'} /><span class="ti">{m.title}</span>{#if m.copy}<span class="tag" data-tip="Made because two tabs changed the same model">copy</span>{/if}<span class="dt" data-tip="Last change">{when(m.changed)}</span>
						{#if m.unfiled}<span class="tag warn" data-tip="Not downloaded since the last change">no file</span>{:else}<span class="tag pass" data-tip="The newest state was downloaded">file</span>{/if}
					</button>
					<Tool icon="download" name="Download" tip="as a YAML file" kind="bare" onclick={() => own.download(m.id)} />
					<Tool icon="rename" name="Rename" kind="bare" no={reg ? '' : 'loading'} onclick={() => { said = ''; naming = m.id; }} />
					<Tool icon="delete" name="Delete" kind="bare" onclick={() => (going = m.id)} />
				{/if}
			</div>
		{/each}
		{#each own.list.bad as b (b.id)}
			<div class="r"><span class="q crit" data-tip={b.reason}>Cannot be opened: {b.reason}</span><Tool icon="download" name="Download" tip="its text" kind="bare" onclick={() => saveFile(`${b.id}.yaml`, b.raw)} /></div>
		{/each}
	</div>
	{#if said}<div class="crit msg" role="alert">{said}</div>{/if}
	{#if own.models.blocked}<div class="na msg">This browser does not let the site keep models. Download what you make.</div>{/if}
</div>

<style>
	.own { flex: none; border-bottom: 1px solid var(--line); }
	.h { display: flex; align-items: center; gap: 8px; padding: 4px; }
	.new { display: inline-flex; align-items: center; gap: 5px; }
	.own :global(svg) { height: 14px; width: auto; flex: none; }
	.gn { color: var(--ink-2); font-size: 11px; font-weight: 600; }
	.sp { flex: 1; }
	.rows { max-height: 164px; overflow-y: auto; }
	.r { display: flex; align-items: center; height: 24px; padding-right: 4px; }
	.r:hover { background: var(--hover); }
	.r.cur { background: var(--sel); }
	.open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; padding: 0 6px; border: 0; background: transparent; text-align: left; }
	.open:hover:not(:disabled) { background: transparent; }
	.ti { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.dt { font: 11px var(--mono); color: var(--ink-3); white-space: nowrap; }
	.cur .dt { color: var(--ink-2); }
	.r input { flex: 1; margin: 0 6px; }
	.q { flex: 1; min-width: 0; padding: 0 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.del { background: var(--crit-fill); color: var(--accent-ink); }
	.msg { padding: 2px 6px; font-size: 11px; }
	@media (max-width: 640px) { .dt { display: none; } }
</style>
