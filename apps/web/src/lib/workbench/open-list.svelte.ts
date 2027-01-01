// SPDX-License-Identifier: GPL-3.0-or-later
// What the chosen study still needs, kept up to date after every edit without a mesh or a solve (state/open-items.ts).
import { overlapSays } from '../engine/overlap';
import { isLarge, meshFault } from '../engine/picture-says';
import { untrack } from 'svelte';
import type { SpecIssue } from '@amp/spec';
import { loadPhysics, type PhysicsExports } from '../engine/physics';
import { libraryGaps } from '../engine/props-in-use';
import { loadMaterials } from '../materials';
import { openItems, type OpenInput, type OpenItem } from '../state/open-items';
import { movedPieces, pieceCounts, usedNames, wholeOf } from '../state/pick';
import type { Library } from '@amp/materials';
import type { Session } from './session.svelte';

const NO_LIBRARY = { getProperty: (id: string, p: string): never => { throw new Error(`${id} has no property '${p}'`); } };

export class OpenList {
	/** null = not looked at yet */
	items = $state.raw<OpenItem[] | null>(null);
	/** the list is open */
	open = $state(false);
	private hidden = $state.raw<ReadonlySet<string>>(new Set());
	/** the check of the engine, once it is loaded */
	ready: OpenInput['ready'];
	private library: ReadonlySet<string> | null = null;
	/** number of pieces of each numbered name when it came into use */
	private base = new Map<string, number>();
	private typed: (() => ReadonlyMap<string, readonly string[]>) | undefined;
	private cost = 0;
	private turn = 0;
	private lib: Library | null = null;

	readonly stops = $derived.by(() => (this.items ?? []).filter((i) => i.kind === 'stop'));
	readonly notes = $derived.by(() => (this.items ?? []).filter((i) => i.kind === 'note' && !this.hidden.has(i.text)));
	/** as the model tree counts them: what the check of the model does not know */
	readonly forTree = $derived.by((): SpecIssue[] => this.stops.filter((i) => i.key !== '+').map((i) => ({ path: [], dotted: '', pointer: i.pointer, code: 'open', message: 'is missing' })));

	/** call inside a component: follows the model, the chosen study and the drawn geometry */
	follow(s: () => Session | null, typed?: () => ReadonlyMap<string, readonly string[]>) {
		this.typed = typed;
		$effect(() => {
			const x = s();
			if (!x) return;
			void typed?.(); void x.model.data; void x.issues; void x.runStudy; void x.mesh; void x.picture; void x.staleMesh; void x.status;
			// a check that takes long waits until the edits pause
			const t = setTimeout(() => void this.look(x), untrack(() => this.items) === null ? 0 : Math.min(1500, 120 + 3 * this.cost));
			return () => clearTimeout(t);
		});
	}
	private async look(x: Session) {
		const my = ++this.turn, engine = (await loadPhysics()) as (PhysicsExports & { studyReadiness?: OpenInput['ready'] }) | null;
		this.ready ??= engine?.studyReadiness;
		if (!this.library && JSON.stringify((x.model.data as { materials?: unknown } | null)?.materials ?? '').includes('"ref"')) { this.lib = (await loadMaterials().catch(() => null))?.lib ?? null; this.library = new Set(this.lib?.ids() ?? []); }
		const data = x.model.data, mesh = x.mesh, whole = !!mesh && !x.staleMesh && !x.picture?.sketch && !x.picture?.left.length && !x.picture?.overlap.length, t = performance.now();
		const parts = whole ? mesh.entities : null;
		let moved: string[] = [];
		if (parts) {
			const now = pieceCounts(parts), used = new Set(usedNames(data).filter((n) => wholeOf(n) !== null));
			for (const n of this.base.keys()) if (!used.has(n)) this.base.delete(n);
			for (const n of used) if (!this.base.has(n)) this.base.set(n, now.get(wholeOf(n)!) ?? 0);
			moved = [...used].filter((n) => movedPieces(new Map([[wholeOf(n)!, this.base.get(n)!]]), now, [n]).length);
		}
		// without a library material the values are all to be typed; the library is asked for none
		const gaps = await libraryGaps(engine, data as Record<string, unknown>, x.runStudy, whole ? mesh : null, this.lib ?? NO_LIBRARY);
		if (my !== this.turn) return;
		// the refusal of the last run counts as long as the model is the one it was for
		const refused = x.status === 'unavailable' && x.reasonsFor === x.model.specHash ? x.reasons.slice(0, 1) : [];
		this.items = openItems({ typed: this.typed?.(), gaps, refused, data, reg: x.model.reg, issues: x.issues, study: x.runStudy, ...(this.ready ? { ready: this.ready } : {}), library: this.library?.size ? this.library : null, parts, large: isLarge([x.picture?.auto ?? '']) ? x.picture!.auto : '', meshFault: whole ? meshFault(x.picture) : '', left: [...(x.picture?.left ?? []), ...(x.picture?.overlap ?? []).map((o) => ({ id: o.b, why: overlapSays(o, data) }))], moved });
		this.cost = performance.now() - t;
	}
	hide(i: OpenItem) { this.hidden = new Set([...this.hidden, i.text]); }
}
