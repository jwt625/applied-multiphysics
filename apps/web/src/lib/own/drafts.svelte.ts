// SPDX-License-Identifier: GPL-3.0-or-later
// What is typed or changed and not saved anywhere yet, kept for this tab of the browser (sessionStorage), so a reload does
// not lose it: the text of the YAML tab that is not applied, and the edits of a library model. Models of the visitor are
// kept by themselves (store.svelte.ts). Where the browser refuses to keep a draft, it asks before the page closes.
import type { ModelState } from '../state/model.svelte';
import { decodeShare, diffPatch } from '../state/diff';

/** short name of a long text (a link code, a model text); not a checksum for safety */
export function shortHash(s: string): string {
	let a = 0x811c9dc5, b = 0x1000193;
	for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995) ^ (b >>> 15); }
	return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${s.length.toString(36)}`;
}
const read = (k: string): string | null => { try { return sessionStorage.getItem(k); } catch { return null; } };
/** false when the browser did not keep it */
function write(k: string, v: string | null): boolean {
	try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); return true; } catch { return v === null; }
}
const EDITS = 'amp-draft-edits:', YAML = 'amp-draft-yaml:';

export class Drafts {
	/** text of the YAML tab that is not applied, and the short name of the model text it was typed over */
	yaml = $state.raw<{ text: string; base: string } | null>(null);
	/** edits of this library model made before in this tab: in place again after a reload, else offered */
	earlier = $state<'' | 'back' | 'offer'>('');
	#yamlAt = '';
	#editsAt = '';
	#yamlKept = true;
	#editsKept = true;
	#model: ModelState | null = null;

	/** The open model is `at`; a text typed for it before the reload is there again. Its name changes when it is first kept. */
	open(at: string): void {
		if (at === this.#yamlAt) return;
		const first = !this.#yamlAt, was = this.#yamlAt;
		this.#yamlAt = at;
		if (first) {
			try { const v = JSON.parse(read(YAML + at) ?? 'null') as { text?: unknown; base?: unknown } | null; if (typeof v?.text === 'string') this.yaml = { text: v.text, base: String(v.base ?? '') }; } catch { /* not readable */ }
		} else { write(YAML + was, null); this.type(this.yaml); }
	}
	type(d: { text: string; base: string } | null): void {
		this.yaml = d;
		this.#yamlKept = write(YAML + this.#yamlAt, d && JSON.stringify(d));
	}

	/** Keep the edits of a library model from now on. `code`: edits that came with the address. `reload`: this page was open before. */
	async follow(model: ModelState, at: string, code: string, reload: boolean): Promise<{ stop: () => void; error?: string }> {
		this.#model = model; this.#editsAt = at;
		const kept = read(EDITS + at);
		let error: string | undefined;
		if (kept && kept !== code) this.earlier = reload ? 'back' : 'offer';
		const use = this.earlier === 'back' ? kept! : code;
		if (use) try { await model.apply(decodeShare(use), this.earlier === 'back' ? 'edits made before the reload' : 'from share URL'); } catch (e) { error = (e as Error).message; this.earlier = ''; }
		let due = false;
		const save = () => { due = false; this.#editsKept = write(EDITS + at, model.sharePatch().length ? model.shareCode() : null); };
		const off = model.onEdit(() => { if (this.earlier === 'offer') this.earlier = ''; due = true; if (!model.dragging) save(); });
		// the steps of a drag are written when it is over or the page goes
		const leave = () => { if (due) save(); };
		addEventListener('pointerup', leave);
		addEventListener('pagehide', leave);
		return { stop: () => { off(); leave(); removeEventListener('pointerup', leave); removeEventListener('pagehide', leave); }, ...(error ? { error } : {}) };
	}
	/** the offered edits, over the model as it stands */
	async bring(): Promise<void> {
		const code = read(EDITS + this.#editsAt);
		this.earlier = '';
		if (code) await this.#model?.edit(() => decodeShare(code), 'edits made before');
	}
	/** the model of the library as it is published; Undo brings the edits back */
	async original(): Promise<void> {
		this.earlier = '';
		await this.#model?.edit((d) => diffPatch(d, this.#model!.originalData), 'back to the original');
	}
	/** something is kept nowhere */
	get unkept(): boolean { return !this.#yamlKept || !this.#editsKept; }
}
export const drafts = new Drafts();
