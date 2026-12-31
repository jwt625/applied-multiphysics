<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Measured against simulated values of the open model (DevLog-082): one row per measured condition, from the result
	// records. A row click puts the model at that condition (one undoable edit, record.ts conditionEdit); the row whose
	// condition the model is at is filled. The known issue is always in the open; citation, assumptions
	// and later findings sit behind the "i".
	import type { Session } from '../workbench/session.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import { fmt } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import type { Loaded } from './files';
	import { resolve } from '$app/paths';
	import { CATALOG } from '../library/catalog';
	import { collect, errorText, gradesOfRecord, gradeTarget, levelTags, smallReason, smallText } from '../library/grades';
	import { besideAccuracy } from '../library/accuracy-notes';
	import AccuracyInfo from '../library/AccuracyInfo.svelte';
	import { conditionEdit, counterpart, countLabel, doiUrl, isVariation, modelAssumptions, notBlind, PAIR_RULE, paramsText, rowsOf, shown, summarize, type MeasuredRecord, type MeasuredTarget } from './record';

	let { s, loaded, onrow }: { s: Session; loaded: Loaded[] | null; onrow?: (t: MeasuredTarget) => void } = $props();

	/** measured values first (blind ones before those solved with the measured values known), then what is not a measurement */
	function partsOf(rec: MeasuredRecord, rows: MeasuredTarget[]): Array<{ head: string; tip?: string; rows: MeasuredTarget[] }> {
		const two = rec.targets.some(notBlind), of = (ref: MeasuredTarget['reference'], late = false) => rows.filter((t) => t.reference === ref && notBlind(t) === late);
		return [
			{ head: two ? 'Blind: solved before the measured values were known' : '', rows: of('measured').filter((t) => !isVariation(t)) },
			{ head: 'Variation with other inputs, not the result', rows: of('measured').filter(isVariation) },
			{ head: 'Not blind: corrected model, solved with the measured values known', rows: of('measured', true) },
			{ head: "Not measured: compared with the authors' own simulation", rows: of('simulated_by_authors') },
			{ head: 'Not measured: compared with a calculated value', rows: of('computed') },
		].filter((p) => p.rows.length);
	}
	const time = $derived(CATALOG.find((e) => e.id === simId)?.time);
	const titleOf = (id: string) => CATALOG.find((e) => e.id === id)?.title ?? id;
	const RESULT: Record<MeasuredTarget['status'], string> = { pass: 'within limit', fail: 'outside limit', info: 'no limit', pending: 'pending' };
	const simId = $derived(s.model.id);
	/** a run that was not strictly blind says so in its known issue: that record comes first, so it is seen without scrolling */
	const caveat = (r: MeasuredRecord) => (/not strictly blind/i.test(r.known_issue ?? '') ? 0 : 1);
	const good = $derived((loaded ?? []).flatMap((l) => (l.record ? [{ rec: l.record, rows: rowsOf(l.record, simId) }] : [])).filter((x) => x.rows.length).sort((x, y) => caveat(x.rec) - caveat(y.rec)));
	const bad = $derived((loaded ?? []).filter((l) => l.problems.length));
	const all = $derived(good.flatMap((g) => g.rows));
	const assumptions = $derived(modelAssumptions(s.model.original, s.model.originalData));
	const edits = $derived(new Map(all.map((t) => [t, conditionEdit(t, all, s.model.data, s.model.originalData, simId)] as const)));
	const pct = (x: number | null) => (x === null ? 'N/A' : `${x > 0 ? '+' : ''}${fmt(100 * x, 3)}`);
	const isAt = (t: MeasuredTarget) => { const e = edits.get(t); return !!e && !e.reason && !e.patch.length && (!t.study || s.study === t.study || (s.study === null && firstStudy === t.study)); };
	const hasTable = $derived(!!(s.model.data as { results?: { evaluations?: unknown[] } } | null)?.results?.evaluations?.length);
	const firstStudy = $derived((s.model.data as { studies?: Array<{ id?: string }> } | null)?.studies?.[0]?.id ?? null);

	/** a click on the row changes the model, so the shown result no longer belongs to it */
	const outdates = (t: MeasuredTarget) => { const e = edits.get(t); return !!s.solution && !s.staleSolution && !!e && !e.reason && e.patch.length > 0; };
	const warns = $derived(all.some(outdates));

	async function setRow(t: MeasuredTarget) {
		const e = edits.get(t);
		if (!e || e.reason) return;
		onrow?.(t);
		if (t.study) s.study = t.study;
		await s.model.apply(e.patch, `measured condition: ${t.label}`);
	}
	function rowTip(t: MeasuredTarget): string {
		const e = edits.get(t), p = paramsText(t);
		const act = e?.reason ? `No condition to set: ${e.reason}` : isAt(t) ? 'The model is at this condition. Compute solves it' : `Click: set the model to this condition${p ? ` (${p})` : ''}, then Compute${hasTable ? '; its results are then in the Table tab' : ''}${outdates(t) ? '. The shown result is out of date until then' : ''}`;
		return [...(t.note ? [t.note] : []), act].join('\n');
	}
</script>

<div class="box">
	{#if !loaded}<div class="m dim">Loading</div>
	{:else}
		{#each bad as b (b.case)}<div class="m"><span class="crit">The result record cannot be read, so no comparison is shown.</span> <span class="dim" data-tip={b.problems.join('\n')}>{b.problems[0]}{b.problems.length > 1 ? ` (+${b.problems.length - 1})` : ''}</span></div>{/each}
		{#if !good.length && !bad.length}<div class="m dim">No result record for this model yet: nothing has been compared with the measured values.</div>{/if}
		{#if time}<div class="m"><span class="dim">Time:</span> {time}</div>{/if}
		{#if warns}<div class="m"><span class="tag warn">Before you click a row</span> It changes the model: the shown result is then out of date until the next Compute.</div>{/if}
		{#each good as g (g.rec.case)}
			{@const sum = summarize([g.rec])[simId]!}
			{@const acc = collect(gradesOfRecord(g.rec, simId))}
			{@const url = doiUrl(g.rec.doi)}
			{@const other = counterpart(g.rec, simId)}
			<div class="hd">
				{#each acc ? levelTags(acc) : [] as t (t.kind)}<span class="tag {t.kind}" data-tip={t.tip}>{t.text}</span>{/each}<AccuracyInfo />
				<span class="dim">{sum.graded ? countLabel(sum).replace(/^[^,]+/, '$& within limits') : 'no limit set'}</span>
				<span class="t">{g.rec.title}</span>
				<InfoPop label="Source, assumptions and later findings">
					<h4>Measured values</h4>
					<p>{g.rec.citation}{#if url}{' '}<a href={url} target="_blank" rel="noopener noreferrer">{url.slice(8)}</a>{/if}</p>
					{#if assumptions.length}<h4>Assumptions of the model</h4><ul>{#each assumptions as a, i (i)}<li>{a}</li>{/each}</ul>{/if}
					{#if g.rec.later_findings?.length}<h4>Found later, not blind</h4>{#each g.rec.later_findings as l (l.text)}<p><span class="dim">{l.date}</span> {l.text}</p>{/each}{/if}
					{#if g.rec.simple_formula}<h4>Simple formula</h4><p>{g.rec.simple_formula}</p>{/if}
					<h4>Simulated values</h4>
					<p>Run on {g.rec.run.date.slice(0, 10)}. The limits were fixed before the run. A solve here uses one mesh, so its last digits can differ.</p>
				</InfoPop>
				{#if g.rec.later_findings?.length}<span class="tag info" data-tip={g.rec.later_findings.map((l) => `${l.date}: ${l.text}`).join('\n\n')}>{g.rec.later_findings.at(-1)!.date}: found later, not blind</span>{/if}
			</div>
			{#if sum.pairs}<div class="m w">{sum.pass} of {sum.graded} points within limits: {PAIR_RULE}.</div>{/if}
			{#each besideAccuracy(simId) as x (x)}<div class="m w">{x}.</div>{/each}
			{#if smallText(g.rows)}<div class="m w">{smallText(g.rows)}.</div>{/if}
			{#if g.rec.known_issue}<div class="m w"><span class="dim">Known issue:</span> {g.rec.known_issue}</div>{/if}
			{#if other}<div class="m">{other.kind === 'blind' ? `Blind result: ${other.pass} of ${other.graded} within the limit, on the model` : 'Corrected model, not blind:'}{' '}<a href={resolve(`/workbench?sim=${encodeURIComponent(other.sim)}`)} data-sveltekit-reload>{titleOf(other.sim)}</a></div>{/if}
			{@const mixed = g.rows.some((t) => gradeTarget(t, g.rec.targets)?.diff)}
			<table class="mono" aria-label="Measured and simulated values">
				<thead><tr><th>Condition</th><th class="num">{g.rows.some((t) => t.reference === 'measured') ? 'Measured' : 'Reference'}</th><th class="num">Simulated</th><th class="un">Unit</th><th class="num" data-tip="(simulated - measured) / |measured|; a temperature counts from the surroundings of the model, dB are compared as power. Where the limit is an absolute difference: that difference. Colour, always from the percentage: within 0.1 %, 1 %, 10 % or worse">{mixed ? 'Error' : 'Error (%)'}</th><th class="num" data-tip="Largest accepted error, fixed before the run">Limit</th><th>Result</th></tr></thead>
				<tbody>
					{#each partsOf(g.rec, g.rows) as part (part.head)}
				{#if part.head}<tr class="sec"><td colspan="7">{part.head}</td></tr>{/if}
				{#each part.rows as t (t.id)}
						{@const no = edits.get(t)?.reason}
						{@const v = shown(t)}
						{@const a = gradeTarget(t, g.rec.targets)}
						<tr class:on={isAt(t)} class:no={!!no} tabindex="0" data-tip={rowTip(t)} aria-current={isAt(t) ? 'true' : undefined} onclick={() => setRow(t)} onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void setRow(t); } }}>
							<td class="c">{v.label}{#if unitLabel(v.unit)}{" "}<span class="pu dim">({unitLabel(v.unit)})</span>{/if}{#if t.sim && t.sim !== simId}{' '}<a class="tag info" href={resolve(`/workbench?sim=${encodeURIComponent(t.sim)}`)} data-sveltekit-reload data-tip={`Solved on another model: ${titleOf(t.sim)}. Click opens it`}>own model</a>{:else if no}{' '}<span class="tag info">{no.includes('several') ? `${no.slice(no.indexOf('several'))}, no setting` : no.startsWith('no model') ? 'no model' : 'no setting'}</span>{/if}</td>
							<td class="num">{t.measured === null ? 'N/A' : fmt(t.measured, 5)}{#if t.measured_unc !== null}{' '}<span class="dim unc">± {fmt(t.measured_unc, 2)}</span>{/if}</td>
							<td class="num" class:na={t.simulated === null}>{t.simulated === null ? 'N/A' : fmt(t.simulated, 5)}</td>
							<td class="un">{unitLabel(v.unit)}</td>
							<td class="num" class:na={!a && t.error_rel === null} data-tip={a ? a.note || undefined : smallReason(t) ? `No level: ${smallReason(t)}` : undefined}>{#if a}<span class="tag {a.level}">{a.diff ? errorText(a) : `${pct(a.error)}${mixed ? ' %' : ''}`}</span>{:else}{pct(t.error_rel)}{mixed && t.error_rel !== null ? ' %' : ''}{/if}</td>
							<td class="num" data-tip={v.limit.endsWith(" abs.") ? "Limit on the absolute difference, in the unit of the value" : undefined}>{v.limit}</td>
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
	.w { max-width: 1100px; line-height: 1.4; }
	a.tag { text-decoration: none; }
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
	tbody tr { cursor: pointer; }
	tbody tr.no, tbody tr.sec { cursor: default; }
	tr.sec td { font-family: var(--sans); color: var(--ink-2); background: var(--surface-2); }
	tbody tr:not(.sec):hover td, tbody tr:focus-visible td { background: var(--hover); }
	tbody tr.on td { background: var(--sel); }
	.pu { display: none; }
	/* phones: the condition on its own line above its values, so every column (the result included) is seen without scrolling */
	@media (max-width: 760px) {
		.hd { flex-wrap: wrap; }
		.t { flex: 1 1 140px; }
		table, thead, tbody { display: block; }
		tr { display: grid; grid-template-columns: minmax(0, 1.36fr) minmax(0, 1.36fr) minmax(0, 1fr) minmax(0, 1fr) 98px; }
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
