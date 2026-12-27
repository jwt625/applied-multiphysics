<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One property: the plot (when enough values state a position on an axis), the same rows as a table, downloads.
	import FoldTitle from '../ui/FoldTitle.svelte';
	import { SERIES_COLORS } from '../results/LinePlot.svelte';
	import { unitLabel } from '../gfx/units';
	import AtlasPlot from './AtlasPlot.svelte';
	import Swatch from './Swatch.svelte';
	import { toCsv, toYaml } from './export';
	import { TENSOR } from './labels';
	import { marksFor, SIM_COLOR, type Mark } from './marks';
	import type { Axis, MaterialData, PropMeta, Row } from './types';
	import { AXES, axesFor, axisText, commonOf, commonText, details, drawn, num, sample, STATUS_TIP, tipOf, uncText, unitText, valueText, wantsLog, type Series } from './view';

	let { d, p, rows, colorBy, folded = false, onfold }: { d: MaterialData; p: PropMeta; rows: Row[]; colorBy: 'source' | 'process'; folded?: boolean; onfold: (title: HTMLElement) => void } = $props();

	const comps = $derived.by(() => { const n = new Map<string, number>(); for (const r of rows) if (!r.twin) n.set(r.comp, (n.get(r.comp) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1]); });
	let pickedComp = $state<string | null | undefined>(undefined);
	/** a tensor opens on its most covered component, other properties on all rows */
	const comp = $derived(pickedComp !== undefined && (pickedComp === null || comps.some(([c]) => c === pickedComp)) ? pickedComp : TENSOR.has(p.id) && comps.length > 1 ? comps[0]![0] : null);
	const mine = $derived(comp === null ? rows : rows.filter((r) => r.comp === comp));

	const axes = $derived(axesFor(p, mine));
	let pickedAxis = $state<Axis | null>(null);
	const axis = $derived(pickedAxis && axes.includes(pickedAxis) ? pickedAxis : (axes[0] ?? null));
	const series = $derived(axis ? drawn(p, mine, axis) : []);
	let userX = $state<boolean | null>(null);
	let userY = $state<boolean | null>(null);
	const logX = $derived(userX ?? wantsLog(series, 'x'));
	const logY = $derived(userY ?? wantsLog(series, 'y'));

	const short = (r: Row) => r.source.map((s) => d.sources[s]?.short ?? '').join(', ') || 'no source stated';
	const keyOf = $derived(colorBy === 'source' ? short : (r: Row) => r.kind);
	const marks = $derived(marksFor(mine, keyOf, SERIES_COLORS));
	const SIM: Mark = { key: '', color: SIM_COLOR, shape: 3 };
	const mark = $derived((r: Row): Mark => (r.lib === 'default' ? SIM : (marks.get(keyOf(r)) ?? SIM)));
	const inPlot = $derived(new Set(series.map((s) => s.row.twin ?? s.row.id)));
	const legend = $derived([...marks.values()].filter((m) => mine.some((r) => r.lib !== 'default' && keyOf(r) === m.key && inPlot.has(r.id))));
	const simDrawn = $derived(series.some((s) => s.row.lib === 'default'));

	let hoverKey = $state<string | null>(null);
	let pinKey = $state<string | null>(null);
	const focus = $derived(hoverKey ?? (pinKey && marks.has(pinKey) ? pinKey : null));
	let over = $state<string | null>(null);
	let open = $state<string | null>(null);
	let table = $state<HTMLDivElement>();

	const u = $derived(unitText(p, p.unit));
	const listed = $derived(mine.filter((r) => !r.twin));
	const cols = $derived(AXES.filter((a) => a.id !== 'thickness' && mine.some((r) => axisText(r, a.id))));
	const hasComp = $derived(comp === null && comps.some(([c]) => c));
	const hasUnc = $derived(listed.some((r) => r.unc));
	const ordered = $derived([...listed].sort((a, b) => (a.lib === 'default' ? 0 : 1) - (b.lib === 'default' ? 0 : 1)));

	let plot = $state<AtlasPlot>();
	let zoomed = $state(false);
	const common = $derived(axis ? commonOf(d, series, axis) : {});
	/** said once: not the component picked above, nor a source the legend names */
	const shared = $derived(commonText(common, [comp === null ? '' : 'comp', legend.length === 1 && colorBy === 'source' ? 'source' : '']));
	const tip = (s: Series, at: [number, number] | null) => ({ ...tipOf(d, p, s, at, axis!, common), ...(legend.length ? {} : { used: false }) });
	function pick(r: Row) {
		open = r.twin ?? r.id;
		requestAnimationFrame(() => {
			const el = table?.querySelector<HTMLElement>(`[data-row="${CSS.escape(open!)}"]`);
			if (el && table) table.scrollTo({ top: el.offsetTop - 24, behavior: 'smooth' });
		});
	}
	function save(kind: 'csv' | 'yaml') {
		const text = kind === 'csv' ? toCsv(d, p.id) : toYaml(d, p.id);
		const url = URL.createObjectURL(new Blob([text], { type: kind === 'csv' ? 'text/csv' : 'text/yaml' }));
		Object.assign(document.createElement('a'), { href: url, download: `${d.id}-${p.id.replace(/_/g, '-')}.${kind}` }).click();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
	}
</script>

<section id="p-{p.id}">
	<div class="hd compact">
		<FoldTitle name={p.name} unit={u} n={rows.filter((r) => !r.twin).length} open={!folded} controls="v-{p.id}" {onfold} />
		{#if comps.length > 1 && !folded}
			<span class="seg">
				<button class:on={comp === null} onclick={() => (pickedComp = null)}>All</button>
				{#each comps as [c, n] (c)}<button class:on={comp === c} onclick={() => (pickedComp = c)} data-tip="{n} values">{c || 'not stated'}</button>{/each}
			</span>
		{/if}
		<span class="gap"></span>
		<button onclick={() => save('csv')} data-tip="This property as CSV, with sources and licences">CSV</button>
		<button onclick={() => save('yaml')} data-tip="This property as YAML, with sources and licences">YAML</button>
	</div>
	<div class="body" id="v-{p.id}" class:two={!!axis} hidden={folded}>
		{#if axis}
			{@const a = AXES.find((x) => x.id === axis)!}
			<div class="left">
				<div class="ctl compact">
					{#if axes.length > 1}<span class="seg">{#each axes as x (x)}<button class:on={x === axis} onclick={() => { pickedAxis = x; userX = null; }}>{AXES.find((y) => y.id === x)!.name}</button>{/each}</span>{/if}
					<label><input type="checkbox" checked={logX} onchange={(e) => (userX = e.currentTarget.checked)} /> log x</label>
					<label><input type="checkbox" checked={logY} onchange={(e) => (userY = e.currentTarget.checked)} /> log y</label>
					{#if shared}<span class="dim same" >All points: {shared}</span>{/if}
					<span class="gap"></span>
					<button class="reset" class:off={!zoomed} disabled={!zoomed} onclick={() => plot?.reset()} data-tip={'Show all values again, same as a double click\nDrag: zoom to a box, or along one axis\nWheel over an axis, or Ctrl and wheel: zoom\nShift and drag: move'}>Reset</button>
					{#if inPlot.size < listed.length}<span class="dim" data-tip="The other rows state no {a.name.toLowerCase()} and are only in the table">{inPlot.size} of {listed.length} drawn</span>{/if}
				</div>
				<div class="cv"><AtlasPlot bind:this={plot} bind:zoomed {series} {mark} {tip} viewKey="{d.id} {p.id} {comp} {axis}" xLabel="{a.name} ({unitLabel(a.unit)})" yLabel="{p.name}{u ? ` (${u})` : ''}" {logX} {logY} {focus} active={over ?? open} label="{p.name} of {d.name} against {a.name.toLowerCase()}, {inPlot.size} values" onpick={pick} /></div>
				<div class="legend">
					{#if simDrawn}<span class="key sim"><Swatch color={SIM_COLOR} shape={3} line />used in simulations</span>{/if}
					{#each legend as m (m.key)}<button class="key" class:sel={pinKey === m.key} aria-pressed={pinKey === m.key} onpointerenter={(e) => { if (e.pointerType === 'mouse') hoverKey = m.key; }} onpointerleave={() => (hoverKey = null)} onclick={() => (pinKey = pinKey === m.key ? null : m.key)}><Swatch color={m.color} shape={m.shape} />{m.key}</button>{/each}
				</div>
			</div>
		{/if}
		<div class="tbl" bind:this={table}>
			<table>
				<thead><tr>
					<th></th><th class="num">Value</th>{#if hasUnc}<th class="num" data-tip="Uncertainty">±</th>{/if}<th>Source</th>
					{#each cols as c (c.id)}<th class="num" data-tip={c.name}>{c.head} ({unitLabel(c.unit)})</th>{/each}
					<th class="s">Sample</th>
				</tr></thead>
				<tbody>
					{#each ordered as r (r.id)}
						{@const m = mark(r)}
						<tr data-acts data-row={r.id} class:sel={open === r.id} class:sim={r.lib === 'default'} onpointerenter={() => (over = r.id)} onpointerleave={() => (over = null)} onclick={(e) => { if (!(e.target as Element).closest('a')) open = open === r.id ? null : r.id; }}>
							<td data-tip="{r.status}: {STATUS_TIP[r.status]}"><Swatch color={m.color} shape={m.shape} status={r.status} /></td>
							<td class="num"><button class="row" aria-expanded={open === r.id}>{valueText(p, r)}</button></td>
							{#if hasUnc}<td class="num dim">{uncText(p, r)}</td>{/if}
							<td class="src">{#each r.source as s, i (s)}{@const q = d.sources[s]}{i ? ', ' : ''}{#if q?.url}<a href={q.url} target="_blank" rel="noopener noreferrer" data-tip={q.citation}>{q.short}</a>{:else}<span data-tip={q?.citation}>{q?.short}</span>{/if}{/each}</td>
							{#each cols as c (c.id)}<td class="num">{axisText(r, c.id)}</td>{/each}
							<td class="s" data-tip={[r.comp, sample(r)].filter(Boolean).join('\n')}>{#if hasComp && r.comp}<b>{r.comp}</b> {/if}{#if r.lib}<span class="tag" class:used={r.lib === 'default'}>{r.lib === 'default' ? 'used in simulations' : 'alternative'}</span>{:else}<span class="tag">{r.kind}</span> {[r.thickness === undefined ? '' : `${num(r.thickness)} µm`, r.process].filter(Boolean).join(', ')}{/if}</td>
						</tr>
						{#if open === r.id}
							<tr class="more"><td colspan="12"><dl>{#each details(d, p, r) as [k, v] (k)}<dt>{k}</dt><dd>{v}{#if k === 'Source'}{#each r.source as s (s)}{#if d.sources[s]?.url}{' '}<a href={d.sources[s].url} target="_blank" rel="noopener noreferrer">{d.sources[s].url!.replace(/^https?:\/\/(doi\.org\/)?/, '')}</a>{/if}{/each}{/if}</dd>{/each}</dl></td></tr>
						{/if}
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</section>

<style>
	section { padding: 0 12px 28px; }
	.hd { position: relative; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 4px 0; border-bottom: 1px solid var(--line); margin-bottom: 6px; }
	.hd > .seg, .hd > button { position: relative; z-index: 1; }
	.gap { flex: 1; }
	.hd button, .ctl button { font-size: 11px; padding: 0 6px; }
	.body { display: grid; gap: 10px; min-width: 0; }
	.body[hidden] { display: none; }
	.body.two { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); }
	.left { min-width: 0; }
	.ctl { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-size: 11px; color: var(--ink-3); min-height: 20px; }
	.ctl label { display: flex; align-items: center; gap: 4px; }
	.reset.off { visibility: hidden; }
	.cv { height: 300px; }
	.legend { display: flex; flex-wrap: wrap; gap: 0 4px; padding-top: 2px; max-height: 84px; overflow-y: auto; }
	.key { display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 4px; font-size: 11px; color: var(--ink-2); background: transparent; border: 0; white-space: nowrap; }
	button.key:hover:not(:disabled) { background: var(--hover); }
	.key.sel { background: var(--sel); }
	.key.sim { color: var(--ink); }
	.tbl { container-type: inline-size; position: relative; overflow: auto; max-height: 400px; min-width: 0; }
	table { border-collapse: collapse; width: 100%; font-size: 11px; }
	th { position: sticky; top: 0; z-index: 1; background: var(--surface-3); color: var(--ink-2); font-weight: normal; text-align: left; padding: 2px 6px 2px 3px; white-space: nowrap; }
	td { padding: 1px 6px 1px 3px; height: 20px; border-bottom: 1px solid rgba(255, 255, 255, 0.05); }
	.num { text-align: right; white-space: nowrap; }
	td.num { font-family: var(--mono); }
	.row { all: unset; cursor: pointer; }
	tbody tr { cursor: pointer; }
	tr.sim td { background: rgba(255, 255, 255, 0.05); }
	tbody tr:not(.more):hover td { background: var(--hover); }
	tr.sel td { background: var(--sel); }
	tr.more { cursor: default; }
	tr.more td { background: var(--surface-2); padding: 4px 8px 6px; }
	dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 1px 10px; margin: 0; max-width: min(760px, calc(100cqw - 16px)); }
	dt { color: var(--ink-3); }
	dd { margin: 0; overflow-wrap: anywhere; user-select: text; }
	/* the last column takes what is left of the width; its full text is in the tooltip */
	td.s, th.s { width: 100%; min-width: 96px; max-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.s b { font-weight: normal; margin-right: 4px; }
	.src { white-space: nowrap; }
	@media (max-width: 1100px) { .body.two { grid-template-columns: minmax(0, 1fr); } }
	@media (max-width: 760px) { section { padding: 0 8px 14px; } .hd { gap: 4px; } .cv { height: 260px; } .legend { max-height: none; } .hd button { height: 26px; padding: 0 8px; } .key { height: 24px; } td { height: 26px; } }
</style>
