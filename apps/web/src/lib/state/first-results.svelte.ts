// SPDX-License-Identifier: GPL-3.0-or-later
// "Keep as plot and table" on the open model (results/first-results.ts): what stands in the picture and in the solution
// now. The values are tried first (`prepare`), then the tree operation asks for the patch. The workbench and the agent
// each hold one.
import type { Solution } from '@amp/spec/types';
import { loadPhysics } from '../engine/physics';
import { firstResults, hasPlots, NOT_COMPUTED, refused, type FirstAnswer, type FirstCtx } from '../results/first-results.ts';
import { ownStudy, resultsClient, runOf } from '../results/api.ts';
import type { QuickView } from '../results/plot-ops.ts';
import type { EditResult, TreeOp } from './edit-ops.ts';
import type { Session } from '../workbench/session.svelte';
import { viewHooks } from './nav.svelte';

export class FirstKeep {
	private s: () => Session | null;
	private tried: { sol: Solution; quick: QuickView | null; drop: ReadonlySet<string> } | null = null;
	/** model and study whose offer was put away, until the page is loaded again */
	private away = $state.raw<ReadonlySet<string>>(new Set());
	constructor(s: () => Session | null) { this.s = s; }

	/** plain words of the results, there from the first `prepare` on */
	private word: FirstCtx['word'] = null;
	private ctx(data?: unknown): FirstCtx {
		const s = this.s(), sol = s?.solution && s.mesh && s.solution.meshHash === s.mesh.hash ? s.solution : null;
		return { data: data ?? s?.model.data ?? null, mesh: s?.mesh ?? null, sol, study: s?.sweep ? s.sweep.studyId : (s?.solvedStudy ?? null), params: s?.activeParams ?? null, word: this.word, ...(s?.sweep ? { points: s.sweep.points.flatMap((p) => (p.status === 'solved' && p.scalars ? [p.scalars] : [])) } : {}) };
	}
	private answer(data?: unknown): FirstAnswer {
		const c = this.ctx(data), t = this.tried && this.tried.sol === c.sol ? this.tried : null;
		return firstResults(c, t ? t.quick : (viewHooks()?.quick?.() ?? null), t?.drop);
	}
	/** why it does nothing now ('' = it works) */
	no(): string {
		const s = this.s();
		if (!s?.solution) return NOT_COMPUTED;
		if (s.sweep && s.status === 'solving') return 'the sweep still runs';
		const r = this.answer();
		return r.ok ? '' : r.reason;
	}
	/** tries every value on the shown solution; what has none is left out of the patch */
	async prepare(): Promise<void> {
		this.word = (await loadPhysics())?.resultWord ?? null;
		const s = this.s(), c = this.ctx();
		this.tried = null;
		if (!s || !c.sol) return;
		const run = await runOf(s);
		if (!run) return;
		const quick = viewHooks()?.quick?.() ?? null, drop = await refused(c, quick, resultsClient(s.post), run);
		this.tried = { sol: c.sol, quick, drop };
	}
	/** the edit, for the tree operation (`results` of treeOpPatch) */
	patch = (data: unknown): EditResult => { const r = this.answer(data); return r.ok ? { ok: true, patch: r.patch, id: r.id, pointer: r.pointer } : r; };
	/** what the tree operation needs when it is this one */
	static is(op: TreeOp): boolean { return op.op === 'add' && op.parent === '/results'; }

	private get key(): string { const s = this.s(); return `${s?.model.id ?? ''}\n${this.ctx().study ?? ''}`; }
	/** offered beside the result: a finished solve of a study without plots */
	get offered(): boolean {
		const s = this.s();
		return !!s?.solution && s.fresh && s.status === 'solved' && !this.away.has(this.key) && !hasPlots(s.model.data, ownStudy(this.ctx().study)) && this.no() === '';
	}
	dismiss(): void { this.away = new Set([...this.away, this.key]); }
}
