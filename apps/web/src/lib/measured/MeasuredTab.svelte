<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Measured against simulated values of the open model (DevLog-082): one row per measured condition, from the result
	// records. A row click puts the model at that condition (one undoable edit, record.ts conditionEdit); the row whose
	// condition the model is at is filled. Citation, assumptions and known issues sit behind the "i".
	import type { Session } from '../workbench/session.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import { fmt } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import type { Loaded } from './files';
	import { conditionEdit, countLabel, doiUrl, modelAssumptions, outcome, paramsText, rowsOf, summarize, type MeasuredTarget } from './record';

	let { s, loaded, onrow }: { s: Session; loaded: Loaded[] | null; onrow?: (t: MeasuredTarget) => void } = $props();

	/** measured values first, then what is not a measurement, under its own heading */
	const PARTS: ReadonlyArray<{ ref: MeasuredTarget['reference']; head: string }> = [
		{ ref: 'measured', head: '' },
		{ ref: 'simulated_by_authors', head: "Not measured: compared with the authors' own simulation" },
		{ ref: 'computed', head: 'Not measured: compared with a calculated value' },
	];
	const RESULT: Record<MeasuredTarget['status'], string> = { pass: 'pass', fail: 'miss', info: 'not graded', pending: 'pending' };
	const simId = $derived(s.model.id);
	const good = $derived((loaded ?? []).flatMap((l) => (l.record ? [{ rec: l.record, rows: rowsOf(l.record, simId) }] : [])).filter((x) => x.rows.length));
	const bad = $derived((loaded ?? []).filter((l) => l.problems.length));
	const all = $derived(good.flatMap((g) => g.rows));
	const assumptions = $derived(modelAssumptions(s.model.original, s.model.originalData));
	const edits = $derived(new Map(all.map((t) => [t, conditionEdit(t, all, s.model.data, s.model.originalData)] as const)));
	const pct = (x: number | null) => (x === null ? 'N/A' : `${x > 0 ? '+' : ''}${fmt(100 * x, 3)}`);
	const isAt = (t: MeasuredTarget) => { const e = edits.get(t); return !!e && !e.reason && !e.patch.length && (!t.study || s.study === t.study || (s.study === null && firstStudy === t.study)); };
	const hasTable = $derived(!!(s.model.data as { results?: { evaluations?: unknown[] } } | null)?.results?.evaluations?.length);
	const firstStudy = $derived((s.model.data as { studies?: Array<{ id?: string }> } | null)?.studies?.[0]?.id ?? null);

	async function setRow(t: MeasuredTarget) {
		const e = edits.get(t);
		if (!e || e.reason) return;
		onrow?.(t);
		if (t.study) s.study = t.study;
		await s.model.apply(e.patch, `measured condition: ${t.label}`);
	}
	function rowTip(t: MeasuredTarget): string {
		const e = edits.get(t), p = paramsText(t);
		const act = e?.reason ? `No condition to set: ${e.reason}` : isAt(t) ? 'The model is at this condition. Compute solves it' : `Click: set the model to this condition${p ? ` (${p})` : ''}, then Compute${hasTable ? '; its results are then in the Table tab' : ''}`;
		return [...(t.note ? [t.note] : []), act].join('\n');
	}
</script>

<div class="box">
	{#if !loaded}<div class="m dim">Loading</div>
	{:else}
		{#each bad as b (b.case)}<div class="m"><span class="crit">The result record cannot be read, so no comparison is shown.</span> <span class="dim" data-tip={b.problems.join('\n')}>{b.problems[0]}{b.problems.length > 1 ? ` (+${b.problems.length - 1})` : ''}</span></div>{/each}
		{#if !good.length && !bad.length}<div class="m dim">No result record for this model yet: nothing has been compared with the measured values.</div>{/if}
		{#each good as g (g.rec.case)}
			{@const sum = summarize([g.rec])[simId]!}
			{@const url = doiUrl(g.rec.doi)}
			<div class="hd">
				<span class="tag {outcome(sum)}">{sum.graded ? countLabel(sum).replace(/^[^,]+/, '$& within limit') : countLabel(sum)}</span>
				<span class="t">{g.rec.title}</span>
				<InfoPop label="Source, assumptions and known issues">
					<h4>Measured values</h4>
					<p>{g.rec.citation}{#if url}{' '}<a href={url} target="_blank" rel="noopener noreferrer">{url.slice(8)}</a>{/if}</p>
					{#if assumptions.length}<h4>Assumptions of the model</h4><ul>{#each assumptions as a, i (i)}<li>{a}</li>{/each}</ul>{/if}
					{#if g.rec.known_issue}<h4>Known issue</h4><p>{g.rec.known_issue}</p>{/if}
					{#if g.rec.simple_formula}<h4>Simple formula</h4><p>{g.rec.simple_formula}</p>{/if}
					<h4>Simulated values</h4>
					<p>Run on {g.rec.run.date.slice(0, 10)}. The limits were fixed before the run. A solve here uses one mesh, so its last digits can differ.</p>
				</InfoPop>
			</div>
			<table class="mono" aria-label="Measured and simulated values">
				<thead><tr><th>Condition</th><th class="num">{g.rows.some((t) => t.reference === 'measured') ? 'Measured' : 'Reference'}</th><th class="num">Simulated</th><th class="un">Unit</th><th class="num" data-tip="(simulated - measured) / measured">Error (%)</th><th class="num" data-tip="Largest accepted error, fixed before the run">Limit</th><th>Result</th></tr></thead>
				<tbody>
					{#each PARTS as part (part.ref)}
				{@const rows = g.rows.filter((t) => t.reference === part.ref)}
				{#if rows.length && part.head}<tr class="sec"><td colspan="7">{part.head}</td></tr>{/if}
				{#each rows as t (t.id)}
						{@const no = edits.get(t)?.reason}
						<tr class:on={isAt(t)} class:no={!!no} tabindex="0" data-tip={rowTip(t)} aria-current={isAt(t) ? 'true' : undefined} onclick={() => setRow(t)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void setRow(t); } }}>
							<td class="c">{t.label}{#if unitLabel(t.unit)}{" "}<span class="pu dim">({unitLabel(t.unit)})</span>{/if}{#if no}{' '}<span class="tag info">{no.includes('several') ? `${no.slice(no.indexOf('several'))}, no setting` : no.startsWith('no model') ? 'no model' : 'no setting'}</span>{/if}</td>
							<td class="num">{t.measured === null ? 'N/A' : fmt(t.measured, 5)}{#if t.measured_unc !== null}{' '}<span class="dim unc">± {fmt(t.measured_unc, 2)}</span>{/if}</td>
							<td class="num" class:na={t.simulated === null}>{t.simulated === null ? 'N/A' : fmt(t.simulated, 5)}</td>
							<td class="un">{unitLabel(t.unit)}</td>
							<td class="num" class:na={t.error_rel === null}>{pct(t.error_rel)}</td>
							<td class="num">{t.limit}</td>
							<td><span class="tag {t.status}">{RESULT[t.status]}</span></td>
						</tr>
				{/each}
				{/each}
				</tbody>
			</table>
		{/each}
	{/if}
</div>

<style>
	.box { position: absolute; inset: 0; overflow: auto; }
	.m { padding: 2px 8px; font-size: 11px; }
	.hd { display: flex; align-items: center; gap: 6px; padding: 3px 8px; font-size: 11px; }
	.t { color: var(--ink-2); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	h4 { margin: 6px 0 1px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
	h4:first-child { margin-top: 0; }
	p { margin: 0; }
	ul { margin: 0; padding-left: 14px; }
	table { border-collapse: collapse; font-size: 11px; }
	th { position: sticky; top: 0; background: var(--surface-3); color: var(--ink-2); font-weight: normal; text-align: left; padding: 1px 10px 1px 8px; white-space: nowrap; }
	td { padding: 0 10px 0 8px; white-space: nowrap; height: 20px; }
	.num { text-align: right; }
	.c { font-family: var(--sans); }
	td.na { color: var(--ink-3); }
	tr { outline: none; }
	tbody tr { cursor: pointer; }
	tbody tr.no, tbody tr.sec { cursor: default; }
	tr.sec td { font-family: var(--sans); color: var(--ink-2); background: var(--surface-2); }
	tbody tr:not(.sec):hover td, tbody tr:focus-visible td { background: var(--hover); }
	tbody tr.on td { background: var(--sel); }
	.tag { display: inline-block; font: 10px/14px var(--mono); padding: 0 4px; white-space: nowrap; flex: 0 0 auto; }
	.tag.pass { background: rgba(47, 168, 79, 0.2); color: #6fd38a; }
	.tag.fail { background: rgba(216, 74, 74, 0.24); color: #f08a8a; }
	.tag.pending, .tag.info { background: rgba(143, 140, 134, 0.22); color: var(--ink-2); }
	.pu { display: none; }
	/* phones: the condition on its own line above its values, so every column (the result included) is seen without scrolling */
	@media (max-width: 760px) {
		table, thead, tbody { display: block; }
		tr { display: grid; grid-template-columns: minmax(0, 1.36fr) minmax(0, 1.36fr) minmax(0, 1fr) minmax(0, 1fr) 82px; }
		thead { position: sticky; top: 0; z-index: 1; }
		tbody tr { border-bottom: 1px solid var(--line); }
		th, td { height: auto; padding: 2px 3px; white-space: normal; }
		th:first-child, td:first-child { grid-column: 1 / -1; padding-left: 8px; }
		th:first-child { display: none; }
		td.num:not(:nth-child(6)) { white-space: nowrap; }
		.unc { display: block; }
		th:last-child, td:last-child { text-align: right; padding-right: 8px; }
		tr.sec td { text-align: left; }
		.un { display: none; }
		.pu { display: inline; }
	}
</style>
