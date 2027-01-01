<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Bottom tabs: Messages (validation, readiness, missing evidence), Log (timestamp-first rows), Progress (worker
	// stages), Timeline (operation log), Table (probe points clicked in Results, DevLog-020; and since lane R3, DevLog-028,
	// one sub-tab per table / evaluation group of the spec, computed in the post worker on the displayed dataset, session
	// memory only, no export; probe rows can be pinned into a cutpoint dataset + point evaluation by one user op). Each
	// tab scrolls inside its own box. Modes (DevLog-051): the eigenmode table of the shown eigen solution (row click
	// shows the mode); Sweep: a scalar of the sweep points against the swept param. Both tabs are listed only when
	// there is something to show.
	import { OFF_NOTE, OPEN_NOTE, studiesOf, type Session } from './session.svelte';
	import { appLog, tsShort } from '../state/log.svelte';
	import Timeline from './Timeline.svelte';
	import type { OpenList } from './open-list.svelte';
	import { leadOf, placeSaid, plainWhy, type OpenItem } from '../state/open-items';
	import ModesTab from './ModesTab.svelte';
	import SweepPlot from './SweepPlot.svelte';
	import { navTrail } from '../state/nav.svelte';
	import MeasuredTab from '../measured/MeasuredTab.svelte';
	import ComparedTab from '../library/ComparedTab.svelte';
	import { comparedOf } from '../library/compared';
	import type { Loaded } from '../measured/files';
	import type { MeasuredTarget } from '../measured/record';
	import MemoryTab from '../agent/MemoryTab.svelte';
	import type { ProbeTable } from '../state/probes.svelte';
	import { columns, toTsv } from '../post/probe';
	import { fmt, fmtMs } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import { stateText } from '../state/steps';
	import Icon from '../icons/Icon.svelte';
	import type { IconName } from '../icons/map';
	import InfoPop from '../ui/InfoPop.svelte';
	import HideButton from '../ui/HideButton.svelte';
	import { resultsOf } from '@amp/spec';
	import { resultsClient, runOf, runStudies, type CellMeta, type ResultsRun, type ResultTable } from '../results/api.ts';
	import { pinPatch, PIN_GROUP } from '../results/eval-pin.ts';
	import { tableStudies } from '../state/study-results.ts';
	import { physicsOf } from '../results/chains.ts';
	import SolveStudy from '../gfx/SolveStudy.svelte';
	import { mergeTables, tableFromSweep, tableOverSweep } from './sweep-evals';
	import { isLetGo } from '../state/kept-runs';
	import { tableSource } from '../state/read-from';
	import { studyName } from './session.svelte';

	export type BottomTab = 'messages' | 'log' | 'progress' | 'timeline' | 'navigation' | 'memory' | 'table' | 'modes' | 'sweep' | 'measured' | 'compared';
	let { open = null, onlead, s, tab = $bindable('messages'), shut = false, ontoggle, onjump, probes = null, step = 0, onstep, measured = undefined, onrow }: { /** what the chosen study still needs */ open?: OpenList | null; onlead?: (i: OpenItem) => void; /** hidden: the tab row stays, a tab opens the panel again */ shut?: boolean; ontoggle?: (shut: boolean) => void; /** a measured row was clicked */ onrow?: (t: MeasuredTarget) => void; s: Session; tab?: BottomTab; onjump?: (pointer: string) => void; probes?: ProbeTable | null; /** shown solution step (Modes table) */ step?: number; onstep?: (k: number) => void; /** result records of a model checked against measured data (null while loading; undefined = other models, no tab) */ measured?: Loaded[] | null } = $props();
	/** compared with a published value or a calculation: numbers of the recorded run */
	const compared = $derived(comparedOf(s.model.id));
	const hasModes = $derived(s.solution?.steps?.kind === 'eigen');
	const hasSweep = $derived(!!s.lastSweep);
	const prow = $derived(probes?.rows ?? []);
	const pcols = $derived(columns(prow));
	const has3 = $derived(prow.some((r) => r.dim === 3));
	let copied = $state('');
	async function copyTsv() {
		const t = toTsv(prow);
		try { await navigator.clipboard.writeText(t); copied = `copied ${prow.length} row${prow.length === 1 ? '' : 's'}`; } catch { copied = 'clipboard unavailable: TSV in the Log'; appLog.info(`probe table TSV:\n${t}`); }
		setTimeout(() => (copied = ''), 2500);
	}
	let tbox = $state<HTMLDivElement>();
	$effect(() => {
		void prow.length;
		if (tab === 'table' && tbox) queueMicrotask(() => tbox && (tbox.scrollTop = tbox.scrollHeight));
	});
	// ---- evaluation tables (sub-tabs next to the probe rows) ----
	let sub = $state('probes');
	const tableList = $derived.by(() => {
		const r = resultsOf(s.model.data);
		const fromTable = new Set(r.tables.map((t) => t.from));
		return [
			...r.tables.filter((t) => typeof t.id === 'string').map((t) => ({ id: t.id, label: t.label ?? t.id, tip: `table ${t.id} of evaluation group ${t.from}${t.enabled === false ? ' (disabled)' : ''}` })),
			...r.evaluations.filter((g) => typeof g.id === 'string' && !fromTable.has(g.id)).map((g) => ({ id: g.id, label: g.label ?? g.id, tip: `evaluation group ${g.id} (${Array.isArray(g.items) ? g.items.length : 0} items)${g.enabled === false ? ' (disabled)' : ''}` })),
		];
	});
	$effect(() => { if (sub !== 'probes' && !tableList.some((t) => t.id === sub)) sub = 'probes'; });
	/** the table with what it was read from: one of an evaluation that was changed since is not shown */
	let tblRead = $state.raw<{ from: string; table: ResultTable } | null>(null);
	const tblFrom = (id: string) => `${id} ${tableSource(s.model.data, id, s.model.parsed?.params)}`;
	const tblRun = $derived(tblRead && sub !== 'probes' && tblRead.from === tblFrom(sub) ? tblRead.table : null);
	/** studies that the open table reads; those that have no results are computed from here, not stood in for by another one */
	const tblReads = $derived(sub === 'probes' ? [] : tableStudies(s.model.data, sub));
	const tblViews = $derived(tblReads.flatMap((x) => s.resultsFor(x) ?? []));
	const tblNeeds = $derived(tblReads.filter((x) => !tblViews.some((v) => v.solvedStudy === x)));
	/** none of its studies has results */
	const tblEmpty = $derived(tblNeeds.length > 0 && !tblViews.length);
	const tblGroup = $derived(resultsOf(s.model.data).tables.find((t) => t.id === sub)?.from ?? sub);
	/** the sweep that the table stands on, when it reads nothing else */
	const tblSweep = $derived(tblViews.length === 1 && tblViews[0]!.sweep ? tblViews[0]! : null);
	/** a group whose values stand on the sweep: a row per solved point */
	const tbl = $derived.by(() => {
		const v = tblSweep, t = tblRun;
		if (!v) return t;
		return t ? tableOverSweep(t, v.sweep!, v.active) : tableFromSweep(sub, tblGroup, v.sweep!);
	});
	const tblStudy = $derived.by(() => { const all = studiesOf(s.model.data); return all.length > 1 ? tblViews.map((v) => { const x = all.find((y) => y.id === v.solvedStudy)!; return `${x.label ?? x.id}${v.point ? ` over ${studyName(s.model.data, v.sweep!.studyId)}` : ''}`; }).join(', ') : ''; });
	/** its fields are not in memory and it was not read before they went */
	let tblGone = $state<string | null>(null);
	let tblErr = $state('');
	let tblBusy = $state(false);
	let tok = 0;
	$effect(() => {
		const id = sub, data = s.model.data, views = tblViews, empty = tblEmpty, live = s.resultsFor(s.solvedStudy ?? '');
		if (tab !== 'table' || id === 'probes') return;
		const my = ++tok, from0 = tblFrom(id), put = (t: ResultTable | null, err = '', gone: string | null = null) => { if (my === tok) { tblRead = t && { from: from0, table: t }; tblErr = err; tblGone = gone; tblBusy = false; } };
		if (empty) { put(null); return; }
		tblBusy = true;
		void (async () => {
			try {
				// a table without a study of its own is asked on the shown run, which says what is wrong with it
				const from = views.length ? views : live ? [live] : [], runs: ResultsRun[] = [];
				const had: ResultTable[] = [];
				let gone: string | null = null;
				for (const v of from) {
					if (v.why) { put(null, v.why); return; }
					if (isLetGo(v.solution)) { const t = v.tables?.get(id); if (t) had.push(named(t, v)); else gone = v.solvedStudy ?? null; continue; }
					const run = await runOf(v);
					if (run) runs.push(run);
				}
				// more than one study: each read alone, so that its rows have its name
				if (runs.length) had.push(...(runs.length > 1 || had.length || gone ? await Promise.all(runs.map(async (r) => named(await resultsClient(s.post).table(data, id, [r]), { solvedStudy: r.studies[0]! }))) : [await resultsClient(s.post).table(data, id, runs)]));
				if (had.length) put(mergeTables(had), '', gone);
				else put(null, gone || views.some((v) => v.sweep) ? '' : 'No solution on the shown mesh: Compute first.', gone);
			} catch (e) { put(null, (e as Error).message); }
		})();
	});
	/** a table read on one study alone, which a table over several names in its rows */
	const named = (t: ResultTable, v: { solvedStudy?: string | null }) => ({ ...t, dataset: studyName(s.model.data, v.solvedStudy ?? '') });
	const head = (c: { name: string; unit: string }) => (c.unit ? `${c.name} (${unitLabel(c.unit)})` : c.name);
	const cellText = (v: number | string | null) => (v === null ? 'N/A' : typeof v === 'number' ? fmt(v, 7) : v);
	function cellTip(t: ResultTable, ri: number, ci: number): string {
		const r = t.rows[ri]!, c = t.columns[ci]!, m: CellMeta | null = r.meta[ci] ?? null, e = r.errors[ci];
		const lines = [c.tip];
		if (c.kind === 'step' || c.kind === 'index') lines.push(`solution step ${r.step}`);
		if (e) lines.push(`not evaluated: ${e}`);
		if (m) {
			lines.push(`SI ${m.si.toPrecision(10)} ${m.siUnit}`);
			if (m.method) lines.push(`method ${m.method}${m.n !== undefined ? `, ${m.n} points` : ''}${m.continuous === false ? ', discontinuous across elements' : ''}`);
			if (m.at) lines.push(`at (${m.at.map((x) => x.toPrecision(5)).join(', ')}) m`);
			if (m.nOutside) lines.push(`${m.nOutside} points outside the mesh (skipped)`);
			if (m.nNaN) lines.push(`${m.nNaN} points without a value`);
			if (m.coverage) lines.push(`line inside the mesh: ${m.coverage.covered.toPrecision(6)} of ${m.coverage.length.toPrecision(6)} m`);
			lines.push(...(m.notes ?? []));
			if (m.measure) lines.push(`measure ${m.measure.value.toPrecision(6)} ${m.measure.unit}`);
		}
		return lines.join('\n');
	}
	// ---- pin probe rows (one user op) ----
	let pinMsg = $state('');
	/** the same from the menu of Evaluations: why it does nothing now, and the group it made */
	export const pinNo = (): string => (!s.solution ? 'not computed' : prow.length ? '' : 'click a point of the result first');
	export async function pinAll(): Promise<string> {
		await pin(prow);
		tab = 'table';
		const i = resultsOf(s.model.data).evaluations.findIndex((g) => g.id === PIN_GROUP);
		return i < 0 ? '' : `/results/evaluations/${i}`;
	}
	async function pin(rows: typeof prow) {
		const data = s.model.data, sol = s.solution, mesh = s.mesh;
		if (!rows.length || !mesh) return;
		const studies = runStudies(data, s.solvedStudy);
		const P = physicsOf(data, studies[0]), physicsId = P.length === 1 ? String(P[0]!.id) : undefined;
		// merged multiphysics solution (C11 FieldData.physics): each row's field gets the physics id of its tag
		const tagOf = (name: string) => { const t = [...new Set((sol?.fields ?? []).filter((x) => x.name === name && x.physics).map((x) => x.physics!))]; return t.length === 1 ? t[0] : undefined; };
		const rowsP = physicsId ? rows : rows.map((r) => { const b = r.field.split(' ')[0]!, t = b.includes('.') ? undefined : tagOf(b); return t ? { ...r, field: `${t}.${r.field}` } : r; });
		const { patch, items, skipped } = pinPatch(data, rowsP, {
			studies, ...(physicsId ? { physicsId } : {}), axisym: !!mesh.axisym, dim: mesh.dim, eigen: sol?.steps?.kind === 'eigen',
			components: (f) => { const i = f.indexOf('.'), ph = i > 0 ? f.slice(0, i) : undefined, nm = i > 0 ? f.slice(i + 1) : f; return sol?.fields.find((x) => x.name === nm && (ph === undefined || x.physics === undefined || x.physics === ph))?.components; },
		});
		if (!patch.length) { pinMsg = `nothing pinned: ${skipped.map((k) => `#${k.n} ${k.reason}`).join('; ')}`; return; }
		const op = await s.model.apply(patch, `pin probe ${rows.map((r) => `#${r.n}`).join(', ')} as ${items.join(', ')}`);
		pinMsg = op ? `pinned ${items.join(', ')} in ${PIN_GROUP}${skipped.length ? `; skipped ${skipped.map((k) => `#${k.n}`).join(', ')}` : ''}` : 'pin failed (see Messages)';
		if (op) sub = PIN_GROUP;
		setTimeout(() => (pinMsg = ''), 4000);
	}
	const issues = $derived(s.issues);
	const missing = $derived(((s.model.data as { missing?: unknown[] } | null)?.missing ?? []) as Array<string | { path?: string; what?: string }>);
	const left = $derived(s.solution ? s.notes.filter((n) => OPEN_NOTE.test(n)) : []);
	const offs = $derived(s.solution ? s.notes.filter((n) => OFF_NOTE.test(n)) : []);
	const nMsg = $derived((open?.items ? open.stops.length + open.notes.length + issues.filter((i) => i.severity === 'notice').length : issues.length) + left.length + offs.length + (s.status === 'unavailable' && !open?.stops.length ? s.reasons.length : 0) + (s.status === 'error' || s.failed ? 1 : 0));
	/** the state of a step never by colour alone */
	const STATE_ICON: Readonly<Record<string, IconName>> = { done: 'passed', failed: 'missed', partial: 'attention', running: 'running' };
	let logBox = $state<HTMLDivElement>();
	$effect(() => {
		void appLog.rows.length;
		if (tab === 'log' && logBox) queueMicrotask(() => logBox && (logBox.scrollTop = logBox.scrollHeight));
	});
</script>

<div class="bp">
	<div class="head">
	<div class="tabs tabrow" role="tablist">
		{#each [...(measured !== undefined ? [['measured', 'Measured']] : []), ...(compared ? [['compared', 'Compared']] : []), ['messages', `Messages${nMsg ? ` (${nMsg})` : ''}`], ['log', 'Log'], ['progress', 'Progress'], ['timeline', `Timeline (${s.model.ops.length})`], ['navigation', `Navigation (${navTrail.entries.length})`], ['memory', 'Memory'], ['table', `Table${prow.length ? ` (${prow.length})` : ''}`], ...(hasModes || tab === 'modes' ? [['modes', `Modes${s.solution?.steps ? ` (${s.solution.steps.values.length})` : ''}`]] : []), ...(hasSweep || tab === 'sweep' ? [['sweep', 'Sweep']] : [])] as [k, l]}
			<button role="tab" aria-selected={tab === k} class:on={tab === k && !shut} onclick={() => { tab = k as BottomTab; if (shut) ontoggle?.(false); }}>{l}</button>
		{/each}
	</div>
	{#if ontoggle}<HideButton name="bottom panel" at="bottom" {shut} ontoggle={() => ontoggle(!shut)} />{/if}
	</div>
	<div class="body" class:shut>
		{#if tab === 'messages'}
			<div class="scroll">
				{#if s.status === 'error'}<div class="m crit">{s.error}</div>
				{:else if s.failed}<div class="m crit">The last run failed: {s.failed}</div>{/if}
				{#each open?.stops ?? [] as i (`${i.pointer} ${i.key ?? ''}`)}
					<div class="m" role="button" tabindex="0" data-tip="Go to the field" onclick={() => onlead?.(i)} onkeydown={(e) => { if (e.key === 'Enter') onlead?.(i); }}><span class="warn">missing</span> {i.text}</div>
				{/each}
				{#each open?.items ? issues.filter((i) => i.severity === 'notice') : issues as i}
					<div class="m" role="button" tabindex="0" data-tip={`${i.pointer} (${i.code})${i.line ? `, line ${i.line}` : ''}`} onclick={() => onjump?.(i.pointer)} onkeydown={(e) => { if (e.key === 'Enter') onjump?.(i.pointer); }}><span class={i.severity === 'notice' ? 'dim' : 'crit'}>{i.severity === 'notice' ? 'note' : 'error'}</span> {placeSaid(s.model.data, i.pointer)}: {plainWhy(i.message)}</div>
				{/each}
				{#each open?.notes ?? [] as i (i.text)}
					<div class="m" role="button" tabindex="0" data-tip="Go to the field" onclick={() => onlead?.(i)} onkeydown={(e) => { if (e.key === 'Enter') onlead?.(i); }}><span class="dim">note</span> {i.text}</div>
				{/each}
				{#if s.status === 'unavailable' && !open?.stops.length}
					{#each s.reasons as r}<div class="m"><span class="na">unavailable</span> {r}</div>{/each}
				{/if}
				{#each left as n (n)}<div class="m"><span class="warn">solved, but</span> {n}</div>{/each}
				{#each offs as n (n)}<div class="m"><span class="dim">note</span> {n}</div>{/each}
				{#each missing as mi}
					<div class="m"><span class="warn">missing</span> {typeof mi === 'string' ? mi : [mi.path, mi.what].filter(Boolean).join(': ')}</div>
				{/each}
				{#if !nMsg && !missing.length}<div class="m dim">No messages.</div>{/if}
			</div>
		{:else if tab === 'log'}
			<div class="scroll mono" bind:this={logBox}>
				{#each appLog.rows as r}
					<div class="l"><span class="ts" data-tip={r.ts}>{tsShort(r.ts)}</span> <span class="lv lv-{r.level}">{r.level}</span> {r.msg}</div>
				{/each}
			</div>
		{:else if tab === 'progress'}
			<div class="scroll">
				{#each appLog.steps as p (p.key)}
					<div class="pg {p.state}"><span class="ts mono" data-tip={p.ts || undefined}>{p.ts ? tsShort(p.ts) : ''}</span><span class="nm" data-tip={p.tip || undefined}>{p.label}</span><span class="tag" class:pass={p.state === 'done'} class:fail={p.state === 'failed'} class:warn={p.state === 'partial'} class:info={p.state === 'running'}>{#if STATE_ICON[p.state]}<Icon name={STATE_ICON[p.state]!} />{/if}{stateText(p)}</span><span class="dim">{#if p.frac !== null}<span class="pb" role="progressbar" aria-label={p.label} aria-valuenow={Math.round(100 * p.frac)}><span style="width: {Math.round(100 * p.frac)}%"></span></span>{/if}{p.note}{#if p.left}<span class="left" data-tip={p.leftTip || undefined}>{#if p.note}<span class="sep">{', '}</span>{/if}{p.left}</span>{/if}</span></div>
				{/each}
				{#if s.status === 'error'}<div class="m crit" role="alert">{s.error}</div>
				{:else if s.failed && s.status === 'solved'}<div class="m crit">The last run failed: {s.failed}</div>
				{:else if s.status === 'unavailable'}{#each open?.stops.length ? open.stops : s.reasons.map((text) => ({ text, ...leadOf(text, s.model.data, s.runStudy), kind: 'stop' as const })) as r}<div class="m" role="button" tabindex="0" data-tip="Go to the field" onclick={() => onlead?.(r)} onkeydown={(e) => { if (e.key === 'Enter') onlead?.(r); }}><span class="na">unavailable</span> {r.text}</div>{/each}
				{:else if !appLog.steps.length}<div class="m dim">{s.status === 'solving' ? 'Starting' : 'No run yet.'}</div>
				{:else if s.status === 'solved' && s.fresh && !s.sweep}<div class="m">Solved in {fmtMs(s.lastOutcomeMs)}</div>{/if}
			</div>
		{:else if tab === 'table'}
			<div class="tl">
				<div class="bar compact">
					<div class="subs seg" role="tablist">
						<button role="tab" aria-selected={sub === 'probes'} class:on={sub === 'probes'} onclick={() => (sub = 'probes')} data-tip="Probe points clicked in the Results view (UI state, not in the model)">Probes{prow.length ? ` (${prow.length})` : ''}</button>
						{#each tableList as t (t.id)}<button role="tab" aria-selected={sub === t.id} class:on={sub === t.id} onclick={() => (sub = t.id)} data-tip={t.tip}>{t.label}</button>{/each}
					</div>
					{#if sub === 'probes'}
						<button disabled={!prow.length} onclick={copyTsv} data-tip="Copy the table as tab-separated values (header with units)">Copy TSV</button>
						<button disabled={!prow.length || !s.solution} onclick={() => pin(prow)} data-tip="Pin all: keep in the model">Pin all</button><InfoPop label="About pinning">Pinned points go into the model as one edit: a cut point dataset and a point evaluation for each row, in the group {PIN_GROUP}. Their values are then computed like every other evaluation, on every dataset and step.</InfoPop>
						<button disabled={!prow.length} onclick={() => probes?.clear()} data-tip="Remove every row">Clear</button>
						<span class="dim n">{pinMsg || copied || `${prow.length} point${prow.length === 1 ? '' : 's'}`}</span>
					{:else}
						<span class="dim n" data-tip={tbl ? `${tbl.cached ? 'from the session cache' : `computed in ${tbl.ms.toFixed(1)} ms`} (post worker, @amp/post kernels); node hash ${tbl.hash.slice(0, 12)}; session memory only` : ''}>
							{#if tblBusy}computing{:else if tbl}{tblStudy ? `${tblStudy}, ` : ''}{tbl.rows.length} row{tbl.rows.length === 1 ? '' : 's'}{/if}{#if tblViews.some((v) => v.stale)}<span class="warn">{' stale'}</span>{:else if tblViews.some((v) => v.coarse)}<span class="warn">{' coarse'}</span>{/if}{pinMsg ? ` ${pinMsg}` : ''}
						</span>
					{/if}
				</div>
				<div class="list" bind:this={tbox}>
					{#if sub !== 'probes'}
						{#each tblNeeds as st (st)}<div class="m need"><SolveStudy {s} study={st} /></div>{/each}
						{#if tblGone}<div class="m need"><SolveStudy {s} study={tblGone} /></div>{/if}
						{#if tblEmpty || (tblGone && !tbl)}<!-- nothing to show yet -->
						{:else if tblErr}<div class="m dim">{tblErr}</div>
						{:else if tbl}
							{#each tbl.errors as e}<div class="m"><span class="na">not evaluated</span> {e}</div>{/each}
							{#if tbl.rows.length}
								{#if tbl.orient === 'columns'}
									<table class="pt mono">
										<tbody>
											{#each tbl.columns as c, ci (c.key)}
												<tr><th data-tip={c.tip}>{head(c)}</th>{#each tbl.rows as r, ri}<td class:num={c.kind !== 'dataset'} class:na={r.cells[ci] === null} data-tip={cellTip(tbl, ri, ci)}>{cellText(r.cells[ci] ?? null)}</td>{/each}</tr>
											{/each}
										</tbody>
									</table>
								{:else}
									<table class="pt mono">
										<thead><tr>{#each tbl.columns as c (c.key)}<th data-tip={c.tip}>{head(c)}</th>{/each}</tr></thead>
										<tbody>
											{#each tbl.rows as r, ri}
												<tr>{#each tbl.columns as c, ci (c.key)}<td class:num={c.kind !== 'dataset'} class:dim={c.kind === 'index'} class:na={r.cells[ci] === null} data-tip={cellTip(tbl, ri, ci)}>{cellText(r.cells[ci] ?? null)}</td>{/each}</tr>
											{/each}
										</tbody>
									</table>
								{/if}
							{/if}
						{/if}
					{:else if !prow.length}<div class="m dim">No probe points. Click in the Results view to evaluate the shown field at a point (exact FE value).</div>
					{:else}
						<table class="pt mono">
							<thead><tr>{#each pcols as c}<th>{c}</th>{/each}<th></th><th></th></tr></thead>
							<tbody>
								{#each prow as r (r.n)}
									<tr data-tip={`${r.ts}; run ${r.run}`}>
										<td class="dim">{r.n}</td>
										<td class="num">{fmt(r.p[0] * prow[0]!.lu.f, 6)}</td><td class="num">{fmt(r.p[1] * prow[0]!.lu.f, 6)}</td>
										{#if has3}<td class="num">{r.dim === 3 ? fmt(r.p[2] * prow[0]!.lu.f, 6) : ''}</td>{/if}
										<td>{r.field}</td>
										<td class="num" class:na={r.value === null}>{r.value === null ? 'N/A' : fmt(r.value, 6)}</td>
										<td>{unitLabel(r.unit)}</td>
										<td>{r.dataset || '-'}</td>
										<td><button class="x" disabled={!s.solution} onclick={() => pin([r])} data-tip="Pin: keep in the model" aria-label="pin row">pin</button></td>
										<td><button class="x" onclick={() => probes?.remove(r.n)} data-tip="Remove this row" aria-label="remove row">x</button></td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>
			</div>
		{:else if tab === 'modes'}
			<div class="scroll"><ModesTab {s} {step} {onstep} /></div>
		{:else if tab === 'measured'}
			<MeasuredTab {s} loaded={measured ?? null} {onrow} />
		{:else if tab === 'compared' && compared}
			<ComparedTab sim={s.model.id} model={compared} />
		{:else if tab === 'sweep'}
			<SweepPlot {s} />
		{:else if tab === 'memory'}
			<MemoryTab />
		{:else if tab === 'navigation'}
			<div class="scroll mono">
				{#each navTrail.entries as e}
					<div class="l" data-tip="navigation changes UI state only; it is not in the operation log"><span class="ts" data-tip={e.ts}>{tsShort(e.ts)}</span> #{e.seq} {e.actor} {e.tool} {JSON.stringify(e.args)} <span class:crit={!e.ok}>{e.ok ? 'ok' : `failed: ${e.message ?? ''}`}</span></div>
				{/each}
				{#if !navTrail.entries.length}<div class="m dim">No navigation calls yet (agent tools focus_node, open_settings, highlight_selection, set_camera, set_view_mode, screenshot).</div>{/if}
			</div>
		{:else}
			<Timeline m={s.model} />
		{/if}
	</div>
</div>

<style>
	.bp { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--surface); }
	.head { display: flex; flex: none; height: 24px; border-bottom: 1px solid var(--line); }
	.tabs { display: flex; flex: 0 1 auto; min-width: 0; overflow-x: auto; scrollbar-width: none; }
	@media (min-width: 761px) { .body.shut { display: none; } }
	.body { position: relative; flex: 1; min-height: 0; }
	.scroll { position: absolute; inset: 0; overflow: auto; padding: 2px 0; }
	.m { padding: 1px 8px; font-size: 11px; }
	.need { display: flex; align-items: center; gap: 8px; }
	.m[role='button']:hover { background: var(--hover); cursor: pointer; }
	.l { padding: 0 8px; font-size: 11px; white-space: pre-wrap; }
	.ts { color: var(--ink-3); }
	.lv { display: inline-block; width: 36px; color: var(--ink-3); }
	.lv-warn { color: var(--warn); }
	.lv-error { color: var(--crit); }
	.tl { position: absolute; inset: 0; display: flex; flex-direction: column; }
	.bar { display: flex; gap: 4px; align-items: center; padding: 3px 6px; border-bottom: 1px solid var(--line); flex: none; }
	.n { margin-left: auto; font-size: 11px; }
	.pt tbody th { position: sticky; left: 0; background: var(--surface-3); color: var(--ink-2); font-weight: normal; text-align: left; padding: 0 10px 0 8px; white-space: nowrap; }
	.list { flex: 1; min-height: 0; overflow: auto; }
	.subs { flex: 0 1 auto; margin-right: 6px; overflow-x: auto; }
	.x { height: 16px; padding: 0 5px; font-size: 10px; }
	.pg { display: grid; grid-template-columns: 84px minmax(120px, 300px) 64px minmax(0, 1fr); gap: 8px; align-items: center; padding: 1px 8px; font-size: 11px; }
	.pg .tag { justify-self: start; display: inline-flex; align-items: center; gap: 3px; }
	.pg .tag :global(svg) { width: 9px; height: 9px; }
	.pg.waiting .nm, .pg.skipped .nm { color: var(--ink-3); }
	.pb { display: inline-block; vertical-align: middle; width: 120px; height: 6px; margin-right: 8px; background: var(--surface-3); position: relative; }
	.pb span { position: absolute; inset: 0 auto 0 0; background: var(--info); }
	/* phones: the note of a step on its own line under its name */
	@media (max-width: 760px) {
		.pg { grid-template-columns: 84px minmax(0, 1fr) auto; row-gap: 0; }
		.pg .dim { grid-column: 2 / -1; }
		.pg .dim:empty { display: none; }
		/* the time left has a line of its own, kept from the start of the step */
		.pg.running .dim:not(:empty) { min-height: 2lh; }
		.pg .left { display: block; }
		.pg .sep { display: none; }
	}
</style>
