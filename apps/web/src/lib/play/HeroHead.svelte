<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The headline of a Play view: the one number of the model (play/setup.ts) or the frequency of the chosen mode under
	// its name, large, at the top of the side panel (phones: above the picture), so that it never covers what is shown; a
	// short highlight when a new value arrives. Below it two separate statements: the mesh error estimate of this number
	// (post/accuracy.ts) and its difference from the reference that holds for the present settings, or why there is none.
	import type { Session } from '../workbench/session.svelte';
	import { headlines, type Headline } from '../post/headline';
	import { series, verdict } from '../post/accuracy';
	import { units } from '@amp/spec';
	import { fmt, fmtEng, fmtMs } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import type { Now, Setup } from './setup';
	import type { Snippet } from 'svelte';

	let { s, step = 0, setup, now, accNote = '', float = false, info }: { /** the description icon, beside the name (phones) */ info?: Snippet; s: Session; step?: number; setup: Setup; now: Now; accNote?: string; /** over the picture (phones) */ float?: boolean } = $props();
	let list = $state.raw<Headline[]>([]);
	let hTok = 0;
	$effect(() => {
		// the displayed dataset (a sweep point has its own params and label); the full spec so the item's root study is honoured
		const sol = s.solution, mesh = s.mesh, params = s.activeParams, data = s.model.data, label = s.activeLabel, study = s.solvedStudy;
		const results = (data as { results?: unknown } | null)?.results;
		if (!sol || !mesh || !params) { list = []; return; }
		// between a new mesh and its solution the last value stays, so that nothing jumps during a drag
		if (sol.meshHash !== mesh.hash) return;
		// latest request wins (requests resolve out of order in the worker, audit 8)
		const my = ++hTok;
		void headlines(results, sol, mesh, params, s.post, { spec: data, label, study }).then((h) => { if (my === hTok && s.solution === sol) list = h.filter((x) => x.value !== null && x.nth === undefined); }).catch(() => { if (my === hTok && s.solution === sol) list = []; });
	});
	/** SI value of a quantity in the given unit (affine units such as degC included) */
	const toSI = (v: number, u: string) => { try { const q = units.parseUnit(u || '1'); return v * q.factor + q.offset; } catch { return v; } };
	const eig = $derived(s.solution?.steps?.kind === 'eigen' ? s.solution.steps : null);
	const mode = $derived(now.modes[step] ?? null);
	type Head = { name: string; num: string; unit: string; tip: string; si: number };
	const head = $derived.by((): Head | null => {
		const o = setup.other?.(now);
		if (o) return o;
		const ne = s.solution?.scalars[`neff_${step}`]?.value;
		if (ne !== undefined) return { name: `${setup.headline}${mode ? `, ${mode.name}` : ''}`, num: fmt(ne, 6), unit: '', tip: setup.read, si: ne };
		if (eig) {
			const f = eig.values[step];
			if (f === undefined) return null;
			return { name: mode ? `Mode ${mode.name}` : `Mode ${step + 1}, not named`, ...(({ num, unit }) => ({ num, unit: unitLabel(unit) }))(fmtEng(f, eig.unit || 'Hz', 4)), tip: `${fmt(f, 7)} ${eig.unit}; ${setup.read}`, si: f };
		}
		const h = list[0];
		if (!h) return null;
		// 0 degC solved in kelvin comes back as 1e-11
		const v = Math.abs(h.value!) < 1e-9 * Math.abs(toSI(h.value!, h.unit)) ? 0 : h.value!;
		return { name: setup.headline, num: fmt(v, 4), unit: unitLabel(h.unit), tip: `${setup.read}\n${h.tip}`, si: toSI(h.value!, h.unit) };
	});
	// highlight on a new value (it encodes "changed")
	let flash = $state(false);
	let lastKey = '';
	$effect(() => {
		const k = head?.num ?? '';
		if (k && lastKey && k !== lastKey) { flash = true; setTimeout(() => (flash = false), 450); }
		lastKey = k;
	});
	/** verdict -> colour of the tag */
	const CLS: Record<string, string> = { within: 'pass', above: 'warn', na: '' };
	const mark = $derived(s.staleSolution ? 'computing' : s.solutionCoarse ? 'coarse preview' : '');
	const acc = $derived(s.acc);
	const eigenLike = $derived(!!acc && 'eigen' in acc.def.quantity);
	const idx = $derived(eigenLike ? step : 0);
	const ref = $derived(head ? setup.reference(now) : null);
	const limitOf = (metric: string | undefined) => (metric ? (acc?.conv.refs.find((r) => r.metric === metric)?.tol ?? null) : null);
	// mesh error against the limit of the paired case where that case has this quantity
	const tol = $derived(limitOf(ref && 'metric' in ref ? ref.metric : undefined) ?? (acc && !eigenLike ? acc.conv.tol : null));
	/** the estimate belongs to one scalar of the model: of several modes in a waveguide only the first */
	const covered = $derived(eigenLike || (step === 0 && !setup.other?.(now) && head?.num !== '0'));
	const v = $derived(acc && covered ? verdict(acc, idx, s.solutionLevel, tol) : null);
	const ser = $derived(acc ? series(acc, s.solutionLevel, idx) : null);
	const pct = (x: number) => { const p = Number((100 * x).toPrecision(2)); return `${p !== 0 && p < 1e-3 ? p.toExponential() : p} %`; };
	const amount = (d: number, rel: boolean, u: string) => (rel ? pct(d) : `${fmt(d, 2)} ${unitLabel(u)}`.trim());
	const cmp = $derived.by(() => {
		if (!ref || !('value' in ref) || !head) return null;
		const lim = limitOf(ref.metric), dim = '';
		const rel = lim?.abs === undefined && Math.abs(ref.value) > 1e-6 * Math.abs(head.si);
		const d = rel ? Math.abs(head.si - ref.value) / Math.abs(ref.value) : Math.abs(head.si - ref.value), limit = rel ? lim?.rel : lim?.abs;
		const e = fmtEng(d, dim, 2);
		return { text: rel ? pct(d) : `${e.num} ${unitLabel(e.unit)}`.trim(), limit, limitText: limit === undefined ? '' : rel ? pct(limit) : fmt(limit, 2), kind: limit === undefined ? 'na' : d <= limit ? 'within' : 'above', from: ref.from };
	});
	const refText = $derived.by(() => {
		if (!ref || !('value' in ref)) return '';
		if (eig) { const e = fmtEng(ref.value, eig.unit || 'Hz', 7); return `${e.num} ${unitLabel(e.unit)}`; }
		const u = setup.other?.(now) ? '' : (list[0]?.unit ?? '');
		try { const q = units.parseUnit(u || '1'); return `${fmt((ref.value - q.offset) / q.factor, 6)} ${unitLabel(u)}`.trim(); } catch { return fmt(ref.value, 6); }
	});
	const accTip = $derived.by(() => {
		if (!acc || !v) return '';
		const L = acc.levels.map((l, k) => `size x ${l.h}: ${l.dof} unknowns, ${fmtMs(l.ms)}, ${v.s.values[k] !== undefined ? `${fmt(v.s.values[k]!, 7)} ${unitLabel(v.s.unit)}` : 'N/A'}`).join('\n');
		const r = v.rich;
		return `How far this number still is from that of an infinitely fine mesh, from the same model on finer meshes (${acc.conv.hNote}):\n${L}\n` +
			(r ? `observed order ${r.p_obs === null ? 'N/A' : r.p_obs.toPrecision(3)}${acc.conv.order ? ` (expected ${acc.conv.order})` : ''}; extrapolated ${r.f_ext === null ? 'N/A' : fmt(r.f_ext, 7)}; grid convergence index of the finest mesh ${r.gci_fine === null ? 'N/A' : r.gci_fine.toExponential(2)} (Celik et al. 2008)\n` : '') +
			(v.text ? `${v.text}\n` : '') + `It says how well this model is solved, not whether it matches the reference.` + (acc.reason ? `\n${acc.reason}` : '');
	});
</script>

{#if !head}<div class="hh" class:float data-headline></div>
{:else}
	<div class="hh" class:float class:flash class:dim={!!mark} data-headline>
		<div class="k"><span data-tip={head.tip}>{head.name}</span>{@render info?.()}</div>
		<div class="row" data-tip={head.tip}><span class="v mono">{head.num}</span>{#if head.unit}<span class="u">{head.unit}</span>{/if}{#if mark}<span class="tag warn">{mark}</span>{/if}</div>
		{#if !mark}
			{#if !acc && accNote}<div class="tag" data-tip={accNote}>mesh error N/A</div>
			{:else if acc && v}
				<div class="tag {acc.status === 'done' ? CLS[v.kind] : ''}" data-tip={accTip}>
					{#if acc.status === 'running'}refining the mesh ({acc.levels.length}/{acc.conv.hFactors.length})
					{:else if acc.status === 'unavailable'}mesh error N/A
					{:else if v.err !== null}mesh error about {amount(v.err, v.errBasis === 'rel', v.s.unit)}{#if v.limit !== null}{' '}(limit {amount(v.limit, v.errBasis === 'rel', v.s.unit)}){/if}
					{:else if v.lastChange !== null && !v.s.reason}mesh error N/A, last change {amount(v.lastChange, v.errBasis === 'rel', v.s.unit)}
					{:else}mesh error N/A{/if}
				</div>
			{/if}
			{#if cmp && acc?.status !== 'running'}<div class="tag {CLS[cmp.kind]}" data-tip={`Reference ${refText}: ${cmp.from}`}>{cmp.text} from the reference{cmp.limitText ? ` (limit ${cmp.limitText})` : ''}</div>
			{:else if ref && 'none' in ref}<div class="none" data-tip={`No reference: ${ref.none}`}>No reference: {ref.none}</div>{/if}
		{/if}
	</div>
{/if}

<style>
	.hh { display: flex; flex-direction: column; gap: 3px; padding: 2px 0 6px; transition: background-color 0.45s; min-height: 82px; }
	.hh.flash { background: color-mix(in srgb, var(--accent) 28%, transparent); transition: none; }
	.hh.float { min-height: 0; padding: 2px 6px; background: color-mix(in srgb, var(--bg) 88%, transparent); }
	.row { display: flex; align-items: baseline; gap: 6px; white-space: nowrap; }
	.k { display: flex; justify-content: space-between; gap: 6px; font-size: 11px; color: var(--ink-2); }
	.v { font-size: 22px; line-height: 1.1; color: var(--ink); font-weight: 500; }
	.u { font-size: 12px; color: var(--ink-2); }
	.dim .v { color: var(--ink-3); }
	.row .tag { align-self: center; }
	.hh > .tag { align-self: flex-start; }
	.none { font-size: 11px; line-height: 14px; color: var(--ink-2); }
</style>
