<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The open model against a published value or a calculation: one row per comparison, in the form of the measured cases
	// (../measured/MeasuredTab.svelte), from compared.json.
	import { CATALOG } from './catalog';
	import { EXAMPLE_NOTES, REFERENCES } from './example-types';
	import InfoPop from '../ui/InfoPop.svelte';
	import { kindOf, shownRow, STATUS_TEXT, statusOf, type ComparedModel } from './compared';
	import { errorText, gradeRow, gradesOf, levelTags } from './grades';
	import { levelText, NOT_PUBLISHED, pointsText, solverLevelsOf } from './solver-levels';
	import { besideAccuracy } from './accuracy-notes';
	import { fmt } from '../gfx/ticks';
	import AccuracyInfo from './AccuracyInfo.svelte';
	let { sim, model }: { sim: string; model: ComparedModel } = $props();
	const kinds = $derived([...new Set(model.rows.map(kindOf))].map((k) => ({ head: k, rows: model.rows.filter((r) => kindOf(r) === k) })));
	const graded = $derived(model.rows.filter((r) => r.gated).map(statusOf));
	const n = (s: string) => graded.filter((x) => x === s).length;
	const grades = $derived(new Map(model.rows.map((r) => [r, gradeRow(sim, r, model.rows)] as const)));
	const all = $derived(gradesOf(sim));
	const solver = $derived(solverLevelsOf(sim));
	/** a temperature difference states its error in its unit, so every error carries a unit */
	const mixed = $derived([...grades.values()].some((g) => g?.diff));
	/** the error the level rests on, as in the measured cases */
	const percent = (x: number) => `${x > 0 ? '+' : ''}${fmt(100 * x, 3)}`;
	const source = $derived(REFERENCES[sim]);
	const more = $derived(EXAMPLE_NOTES[sim]?.more);
	const title = $derived(CATALOG.find((e) => e.id === sim)?.title ?? sim);
</script>

<div class="box">
	<div class="hd">{#if all}{#each levelTags(all) as t (t.kind)}<span class="tag {t.kind}" data-tip={t.tip}>{t.text}</span>{/each}{/if}<AccuracyInfo /><span>{source ?? title}</span>{#if graded.length}<span class="dim">{n('pass')} of {graded.length} within limits{n('mesh') ? ' on this mesh' : ''}</span>{/if}<span class="dim">run {model.date}</span></div>
	{#each besideAccuracy(sim) as x (x)}<div class="hd dim row">{#if more}<InfoPop label="More on this comparison">{#each more as p (p)}<p>{p}</p>{/each}</InfoPop>{/if}<span>{x}.</span></div>{/each}
	{#if solver?.metrics.length && solver.setup}<div class="hd dim">{solver.setup}.</div>{/if}
	{#if n('mesh')}<div class="hd dim">{STATUS_TEXT.mesh.tip}.</div>{/if}
	<table class="pt mono" aria-label="Reference and computed values">
		<thead><tr><th>Quantity</th><th>Reference</th><th>Computed</th><th>Unit</th><th class="num" data-tip="(computed - reference) / |reference|; a temperature counts from the surroundings of the model, dB are compared as power. A temperature difference with an absolute limit: how far off in its unit. Colour, always from the percentage: within 0.1 %, 1 %, 10 % or worse">{mixed ? 'Error' : 'Error (%)'}</th><th data-tip="Largest accepted error">Limit</th><th>Result</th></tr></thead>
		<tbody>
			{#each kinds as k (k.head)}
				<tr class="sec"><td colspan="7">{k.head}</td></tr>
				{#each k.rows as r, i (i)}
					{@const v = shownRow(r)}
					{@const st = STATUS_TEXT[statusOf(r)]}
					{@const g = grades.get(r)}
					<tr><td class="c" data-tip={r.source}>{v.label}</td><td class="num">{v.reference}</td><td class="num">{v.computed}</td><td>{v.unit}</td><td class="num">{#if g}<span class="tag {g.level}" data-tip={g.note || undefined}>{g.diff ? errorText(g) : `${percent(g.error)}${mixed ? ' %' : ''}`}</span>{:else}{v.error}{mixed && v.error !== 'N/A' ? ' %' : ''}{/if}</td><td class="num">{r.gated ? v.limit : ''}</td><td><span class="tag {st.tag}" data-tip={st.tip || undefined}>{st.text}</span></td></tr>
				{/each}
			{/each}
			{#if solver?.metrics.length}
				<tr class="sec"><td colspan="7">{NOT_PUBLISHED}</td></tr>
				{#each solver.metrics as m (m.name)}
					<tr class="s"><td class="c">{m.name}</td><td class="c wide" colspan="3">{[pointsText(m), m.cause ?? ''].filter(Boolean).join('. ')}</td><td class="num"><span class="tag {m.level}">{levelText(m.level)}</span></td><td></td><td>{#if m.info}<span class="tag info" data-tip="Does not count for the model">for information</span>{/if}</td></tr>
				{/each}
				{#each solver.left_out ?? [] as x (x)}<tr class="sec left"><td colspan="7">Not rated: {x}</td></tr>{/each}
			{/if}
		</tbody>
	</table>
</div>

<style>
	.box { position: absolute; inset: 0; overflow: auto; }
	.hd { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; padding: 3px 8px; font-size: 11px; }
	.row { flex-wrap: nowrap; align-items: flex-start; }
	.c, .sec td { font-family: var(--sans); }
	.sec td { color: var(--ink-2); background: var(--surface-2); }
	td.wide { white-space: normal; color: var(--ink-2); }
	.left td { background: none; color: var(--ink-3); white-space: normal; }
	/* phones: the quantity on its own line above its values, so every column is seen without scrolling */
	@media (max-width: 760px) {
		table, thead, tbody { display: block; }
		tr { display: grid; grid-template-columns: 1fr 1fr 44px 1fr 1fr; padding: 2px 0; border-bottom: 1px solid var(--line); }
		tr.sec { display: block; }
		th:nth-child(2), th:nth-child(3), th:nth-child(5), th:nth-child(6) { text-align: right; }
		th, td { height: auto; padding: 0 4px; white-space: normal; }
		th:first-child, td:first-child { grid-column: 1 / 4; padding-left: 8px; }
		th:last-child, td:last-child { grid-row: 1; grid-column: 4 / 6; text-align: right; padding-right: 8px; }
		tr.s td.wide { grid-row: 2; grid-column: 1 / 5; padding-left: 8px; }
		tr.s td.num { grid-row: 2; grid-column: 5; padding-right: 8px; }
		tr.s td:nth-child(4) { display: none; }
		tr.sec td { display: block; text-align: left; }
	}
</style>
