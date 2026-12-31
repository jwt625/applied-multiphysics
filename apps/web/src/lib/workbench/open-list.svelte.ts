// SPDX-License-Identifier: GPL-3.0-or-later
// What the chosen study still needs, kept up to date after every edit without a mesh or a solve (state/open-items.ts).
import { untrack } from 'svelte';
import type { SpecIssue } from '@amp/spec';
import { loadPhysics } from '../engine/physics';
import { loadMaterials } from '../materials';
import { openItems, type OpenInput, type OpenItem } from '../state/open-items';
import { movedPieces, pieceCounts, usedNames } from '../state/pick';
import type { Session } from './session.svelte';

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
	private cost = 0;

	readonly stops = $derived.by(() => (this.items ?? []).filter((i) => i.kind === 'stop'));
	readonly notes = $derived.by(() => (this.items ?? []).filter((i) => i.kind === 'note' && !this.hidden.has(i.text)));
	/** as the model tree counts them: what the check of the model does not know */
	readonly forTree = $derived.by((): SpecIssue[] => this.stops.filter((i) => i.key !== '+').map((i) => ({ path: [], dotted: '', pointer: i.pointer, code: 'open', message: 'is missing' })));

	/** call inside a component: follows the model, the chosen study and the drawn geometry */
	follow(s: () => Session | null) {
		$effect(() => {
			const x = s();
			if (!x) return;
			void x.model.data; void x.issues; void x.runStudy; void x.mesh; void x.picture; void x.staleMesh;
			// a check that takes long waits until the edits pause
			const t = setTimeout(() => void this.look(x), untrack(() => this.items) === null ? 0 : Math.min(1500, 120 + 3 * this.cost));
			return () => clearTimeout(t);
		});
	}
	private async look(x: Session) {
		if (!this.ready) this.ready = ((await loadPhysics()) as { studyReadiness?: OpenInput['ready'] } | null)?.studyReadiness;
		if (!this.library && JSON.stringify((x.model.data as { materials?: unknown } | null)?.materials ?? '').includes('"ref"')) this.library = new Set((await loadMaterials().catch(() => null))?.lib.ids() ?? []);
		const data = x.model.data, mesh = x.mesh, whole = !!mesh && !x.staleMesh && !x.picture?.sketch && !x.picture?.left.length, t = performance.now();
		const parts = whole ? mesh.entities : null;
		let moved: string[] = [];
		if (parts) {
			const now = pieceCounts(parts), used = new Set(usedNames(data).filter((n) => /#\d+$/.test(n)));
			for (const n of this.base.keys()) if (!used.has(n)) this.base.delete(n);
			for (const n of used) if (!this.base.has(n)) this.base.set(n, now.get(n.replace(/#\d+$/, '')) ?? 0);
			moved = [...used].filter((n) => movedPieces(new Map([[n.replace(/#\d+$/, ''), this.base.get(n)!]]), now, [n]).length);
		}
		this.items = openItems({ data, reg: x.model.reg, issues: x.issues, study: x.runStudy, ...(this.ready ? { ready: this.ready } : {}), library: this.library?.size ? this.library : null, parts, left: x.picture?.left ?? [], moved });
		this.cost = performance.now() - t;
	}
	hide(i: OpenItem) { this.hidden = new Set([...this.hidden, i.text]); }
}
