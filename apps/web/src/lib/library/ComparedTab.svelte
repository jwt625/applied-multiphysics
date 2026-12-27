<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The open model against a published value or a calculation: one row per comparison, in the form of the measured cases
	// (../measured/MeasuredTab.svelte), from compared.json.
	import { CATALOG } from './catalog';
	import { REFERENCES } from './example-types';
	import { KIND, shownRow, STATUS_TEXT, statusOf, type ComparedModel } from './compared';
	let { sim, model }: { sim: string; model: ComparedModel } = $props();
	const kinds = $derived([...new Set(model.rows.map((r) => KIND[r.form] ?? r.form))].map((k) => ({ head: k, rows: model.rows.filter((r) => (KIND[r.form] ?? r.form) === k) })));
	const graded = $derived(model.rows.filter((r) => r.gated).map(statusOf));
	const n = (s: string) => graded.filter((x) => x === s).length;
	const kind = $derived(!graded.length ? 'info' : n('fail') ? 'fail' : n('mesh') ? 'warn' : 'pass');
	const source = $derived(REFERENCES[sim]);
	const title = $derived(CATALOG.find((e) => e.id === sim)?.title ?? sim);
</script>

<div class="box">
	<div class="hd"><span class="tag {kind}">{graded.length ? `${n('pass')}/${graded.length} within limits${n('mesh') ? ' on this mesh' : ''}` : 'not graded'}</span><span>{source ?? title}</span><span class="dim">run {model.date}</span></div>
	{#if n('mesh')}<div class="hd dim">{STATUS_TEXT.mesh.tip}.</div>{/if}
	<table class="pt mono" aria-label="Reference and computed values">
		<thead><tr><th>Quantity</th><th>Reference</th><th>Computed</th><th>Unit</th><th data-tip="(computed - reference) / |reference|">Error (%)</th><th data-tip="Largest accepted error">Limit</th><th>Result</th></tr></thead>
		<tbody>
			{#each kinds as k (k.head)}
				<tr class="sec"><td colspan="7">{k.head}</td></tr>
				{#each k.rows as r, i (i)}
					{@const v = shownRow(r)}
					{@const st = STATUS_TEXT[statusOf(r)]}
					<tr><td class="c">{v.label}</td><td class="num">{v.reference}</td><td class="num">{v.computed}</td><td>{v.unit}</td><td class="num">{v.error}</td><td class="num">{v.limit}</td><td><span class="tag {st.tag}" data-tip={st.tip || undefined}>{st.text}</span></td></tr>
				{/each}
			{/each}
		</tbody>
	</table>
</div>

<style>
	.box { position: absolute; inset: 0; overflow: auto; }
	.hd { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; padding: 3px 8px; font-size: 11px; }
	.c, .sec td { font-family: var(--sans); }
	.sec td { color: var(--ink-2); background: var(--surface-2); }
	/* phones: the quantity on its own line above its values, so every column is seen without scrolling */
	@media (max-width: 760px) {
		table, thead, tbody { display: block; }
		tr { display: grid; grid-template-columns: 1fr 1fr 44px 1fr 1fr; padding: 2px 0; border-bottom: 1px solid var(--line); }
		tr.sec { display: block; }
		th:nth-child(2), th:nth-child(3), th:nth-child(5), th:nth-child(6) { text-align: right; }
		th, td { height: auto; padding: 0 4px; white-space: normal; }
		th:first-child, td:first-child { grid-column: 1 / 4; padding-left: 8px; }
		th:last-child, td:last-child { grid-row: 1; grid-column: 4 / 6; text-align: right; padding-right: 8px; }
		tr.sec td { display: block; text-align: left; }
	}
</style>
