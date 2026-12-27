<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One material: its properties as sections, the parameter sets of its models, sources, downloads and the simulation
	// models that use it. The values are fetched when the page opens (/data/materials/<id>.json).
	import { flushSync, onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import FoldTitle from '../ui/FoldTitle.svelte';
	import { foldInPlace } from '../ui/hold';
	import InfoPop from '../ui/InfoPop.svelte';
	import PropertySection from './PropertySection.svelte';
	import Swatch from './Swatch.svelte';
	import TreeButton from './TreeButton.svelte';
	import { labelOf } from './labels';
	import { foldKey, side } from './side.svelte';
	import { licenceUrl, slug } from './licences';
	import type { MaterialData, MaterialSummary, Row, Status } from './types';
	import { details, num, STATUS_TIP, uncText, unitOf, unitText, valueText } from './view';

	let { material: m }: { material: MaterialSummary } = $props();
	let d = $state.raw<MaterialData | null>(null);
	let failed = $state('');
	let colorBy = $state<'source' | 'process'>('source');
	let kinds = $state<string[]>([]);
	const file = (ext: string) => resolve(`/data/materials/${m.id}.${ext}` as '/');

	async function load() {
		failed = '';
		try {
			const r = await fetch(file('json'));
			if (!r.ok) throw new Error(`HTTP ${r.status}`);
			d = (await r.json()) as MaterialData;
			// a link to a property points to a section that exists only now
			const at = decodeURIComponent(location.hash.slice(1));
			if (at) requestAnimationFrame(() => { flushSync(() => side.folds.set(foldKey(m.id, at), false)); document.getElementById(at)?.scrollIntoView(); });
		} catch (e) { failed = (e as Error).message; }
	}
	onMount(() => { void load(); });

	const STATUSES: Status[] = ['measured', 'calculated', 'quoted'];
	const allKinds = $derived(d ? [...new Set(d.rows.filter((r) => !r.lib).map((r) => r.kind))].sort() : []);
	/** the value the simulations use stays visible whatever the filter */
	const keep = $derived((r: Row) => !kinds.length || r.lib === 'default' || kinds.includes(r.kind));
	const sections = $derived((d?.props ?? []).filter((p) => !p.param).map((p) => ({ p, rows: d!.rows.filter((r) => r.prop === p.id && keep(r)) })).filter((s) => s.rows.some((r) => !kinds.length || kinds.includes(r.kind))));
	const byProp = $derived(new Map((d?.props ?? []).map((p) => [p.id, p])));
	const sets = $derived((d?.sets ?? []).map((s, i) => ({ ...s, i, rows: d!.rows.filter((r) => r.set === i && keep(r)) })).filter((s) => s.rows.length));
	const families = $derived([...new Set(sets.map((s) => s.family))].map((f) => ({ f, id: `f-${slug(f)}`, sets: sets.filter((s) => s.family === f) })));
	const used = $derived.by(() => {
		const n = new Map<string, number>();
		for (const r of d?.rows ?? []) if (!r.twin) for (const s of r.source) n.set(s, (n.get(s) ?? 0) + 1);
		return Object.entries(d?.sources ?? {}).filter(([k]) => n.has(k)).map(([k, s]) => ({ ...s, k, n: n.get(k)! })).sort((a, b) => a.short.localeCompare(b.short, 'en'));
	});
	let view = $state<HTMLElement>();
	const folded = $derived((anchor: string) => side.folds.is(foldKey(m.id, anchor)));
	const fold = (anchor: string) => (title: HTMLElement) => foldInPlace(view!, title, () => side.folds.set(foldKey(m.id, anchor), !folded(anchor)));
	const setTip = (r: Row) => details(d!, byProp.get(r.prop)!, r).filter(([k]) => k !== 'Value').map(([k, v]) => `${k}: ${v}`).join('\n');
	const bare = (u: string) => u.replace(/^https?:\/\/(doi\.org\/)?/, '');
	function toggleKind(k: string) { kinds = kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k]; }
</script>

	<div class="bar">
		<TreeButton />
		<h1 class="title">{m.name}</h1>
		{#if m.about}<InfoPop label="About this material"><p class="about">{m.about}</p></InfoPop>{/if}
		<span class="gap"></span>
		<span class="dim mono cnt">{m.values} values, {m.sources} sources</span>
		{#if m.models.length}
			<span class="cnt2">{m.models.length} {m.models.length === 1 ? 'model' : 'models'}</span>
			<InfoPop label="Models that use this material">
				<h4>Models that use this material</h4>
				<ul>{#each m.models as x (x.id)}<li><a href={resolve(`/workbench?sim=${encodeURIComponent(x.id)}`)} data-sveltekit-reload>{x.title}</a>{#if x.own.length}<span class="dim">, with its own {x.own.map((o) => labelOf(o).name.toLowerCase()).join(', ')}</span>{/if}</li>{/each}</ul>
			</InfoPop>
		{/if}
		<a class="btn" href={file('csv')} download data-sveltekit-reload data-tip="All values of this material as CSV, with sources and licences">CSV</a>
		<a class="btn" href={file('yaml')} download data-sveltekit-reload data-tip="All values of this material as YAML, with sources and licences">YAML</a>
	</div>
		<div class="content" bind:this={view}>
			{#if failed}<div class="msg">The values could not be loaded ({failed}). <button onclick={load}>Try again</button></div>
			{:else if !d}<div class="msg dim">Loading {m.values} values</div>
				<!-- targets of the links in the tree until the values are here -->
				{#each [...m.props.map((x) => `p-${x.id}`), ...m.families.map((x) => x.id), 'sources'] as id (id)}<div {id}></div>{/each}
			{:else}
				<div class="opts compact">
					<span class="dim">Colour</span>
					<span class="seg"><button class:on={colorBy === 'source'} onclick={() => (colorBy = 'source')}>Source</button><button class:on={colorBy === 'process'} onclick={() => (colorBy = 'process')}>Process</button></span>
					{#if allKinds.length > 1}<span class="seg wrap">{#each allKinds as k (k)}<button class:on={kinds.includes(k)} aria-pressed={kinds.includes(k)} onclick={() => toggleKind(k)}>{k}</button>{/each}</span>{/if}
					<span class="gap"></span>
					{#each STATUSES as s (s)}<span class="st" data-tip={STATUS_TIP[s]}><Swatch color="#c3c2b7" status={s} line />{s}</span>{/each}
				</div>
				{#each sections as s (s.p.id)}<PropertySection {d} p={s.p} rows={s.rows} {colorBy} folded={folded(`p-${s.p.id}`)} onfold={fold(`p-${s.p.id}`)} />{/each}

				{#each families as x (x.id)}
					<section id={x.id}>
						<FoldTitle name={x.f} unit="model parameters" line open={!folded(x.id)} controls="v-{x.id}" onfold={fold(x.id)} />
						<div id="v-{x.id}" hidden={folded(x.id)}>
						{#each x.sets as s (s.i)}
							{@const q = d.sources[s.source]}
							<details open={x.sets.length === 1}>
								<summary>{s.title}<span class="n">{s.rows.length}</span>{#if s.formula}<span class="mono dim f">{s.formula}</span>{/if}</summary>
								<div class="scroll"><table><tbody>{#each s.rows as r (r.id)}{@const p = byProp.get(r.prop)!}
									<tr data-tip={setTip(r)}><td>{p.name}{r.comp ? `, ${r.comp}` : ''}</td><td class="num">{valueText(p, r)}</td><td class="num dim">{r.unc ? `± ${uncText(p, r)}` : ''}</td><td class="mono dim">{unitText(p, unitOf(p, r))}</td><td>{typeof r.T === 'number' ? `${num(r.T)} K` : ''}</td></tr>
								{/each}</tbody></table></div>
								{#if q}<div class="cite dim">{q.citation}{#if q.url}{' '}<a href={q.url} target="_blank" rel="noopener noreferrer">{bare(q.url)}</a>{/if}</div>{/if}
							</details>
						{/each}
						</div>
					</section>
				{/each}

				<section id="sources">
					<FoldTitle name="Sources and licences" line open={!folded('sources')} controls="v-sources" onfold={fold('sources')}><a class="all" href={resolve('/materials/sources')} data-sveltekit-reload>all materials</a></FoldTitle>
					<div id="v-sources" hidden={folded('sources')}>
					<div class="scroll"><table class="lines">
						<thead><tr><th>Source</th><th>Citation</th><th class="num">Values</th><th>Licence</th></tr></thead>
						<tbody>
							{#each used as s (s.k)}<tr><td class="nw">{#if s.url}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.short}</a>{:else}{s.short}{/if}</td><td>{s.citation}</td><td class="num">{s.n}</td><td>{#if licenceUrl(s.licence)}<a href={licenceUrl(s.licence)} target="_blank" rel="noopener noreferrer">{s.licence}</a>{:else}{s.licence || 'not stated'}{/if}</td></tr>{/each}
							{#each d.pointers as q, i (i)}{@const s = d.sources[q.source]!}<tr><td class="nw">{#if s.url}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.short}</a>{:else}{s.short}{/if}</td><td>{s.citation}</td><td colspan="2"><span class="tag">values not published here</span> {q.note}</td></tr>{/each}
						</tbody>
					</table></div>
					{#if d.missing.length}<p class="miss"><span class="dim">No value found:</span> {#each d.missing as x, i (i)}{i ? ', ' : ''}<span data-tip={x.why}>{x.name.toLowerCase()}</span>{/each}</p>{/if}
					</div>
				</section>
			{/if}
		</div>

<style>
	.bar { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; padding: 5px 12px; background: var(--surface); border-bottom: 1px solid var(--line); flex: none; }
	.about { margin: 0; }
	h4 { margin: 0 0 2px; font-size: 11px; }
	ul { margin: 0; padding-left: 14px; }
	.cnt { font-size: 11px; white-space: nowrap; }
	.cnt2 { font-size: 11px; color: var(--ink-2); margin-right: -4px; }
	.gap { flex: 1; }
	.n { font: 10px var(--mono); color: var(--ink-3); }
	.content { position: relative; flex: 1; min-width: 0; overflow-y: auto; overflow-x: hidden; }
	.msg { padding: 16px 12px; }
	.opts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 6px 12px; font-size: 11px; }
	.opts button { font-size: 11px; padding: 0 6px; }
	.st { display: inline-flex; align-items: center; gap: 4px; color: var(--ink-2); }
	section { padding: 0 12px 28px; }
	.all { font-size: 11px; font-weight: normal; color: var(--accent); }
	details { border-bottom: 1px solid rgba(255, 255, 255, 0.05); }
	summary { cursor: pointer; padding: 2px 0; font-size: 12px; }
	summary:hover { background: var(--hover); }
	summary .n { margin: 0 8px; }
	.f { font-size: 11px; overflow-wrap: anywhere; }
	table { border-collapse: collapse; font-size: 11px; }
	details table { margin: 2px 0 4px 14px; }
	.cite { margin: 0 0 6px 14px; font-size: 11px; }
	td, th { padding: 1px 12px 1px 4px; text-align: left; vertical-align: top; }
	th { background: var(--surface-3); color: var(--ink-2); font-weight: normal; }
	.num { text-align: right; font-family: var(--mono); white-space: nowrap; }
	.nw { white-space: nowrap; }
	.scroll { overflow-x: auto; }
	.lines td { border-bottom: 1px solid rgba(255, 255, 255, 0.05); }
	.miss { font-size: 11px; margin: 8px 0 0; }
	@media (max-width: 760px) {
		.bar { padding: 5px 8px; }
		h1 { order: -2; flex: 0 1 auto; max-width: calc(100% - 40px); }
		.bar > h1 + :global(button.i) { order: -2; }
		.bar::before { content: ''; order: -1; flex: 1 1 100%; height: 0; }
		.cnt { display: none; }
		.opts, section { padding-left: 8px; padding-right: 8px; }
		.content :global(.seg button) { height: 26px; padding: 0 8px; }
		.lines td:nth-child(2) { min-width: 240px; }
	}
</style>
