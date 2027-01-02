// SPDX-License-Identifier: GPL-3.0-or-later
// What is typed or changed and not saved anywhere yet, kept for this tab of the browser (sessionStorage), so a reload does
// not lose it: the text of the YAML tab that is not applied, and the edits of a library model. Models of the visitor are
// kept by themselves (store.svelte.ts). Where the browser refuses to keep a draft, it asks before the page closes.
import type { ModelState } from '../state/model.svelte';
import { applyPatch } from '@amp/spec';
import { diffPatch } from '../state/diff';
import { linkSays, type LinkSays } from '../state/link';
import { browserStore } from '../state/own-models';
import { leftOf, putAside, throwAway, type Left } from '../state/left-changes';
import { nowIso } from '../engine/protocol';
import { openLink } from './open-link';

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
/** EDITS: the changes as the code of a link; TEXT: the whole model with them, in case they do not fit the example one day */
const EDITS = 'amp-draft-edits:', TEXT = 'amp-draft-text:', YAML = 'amp-draft-yaml:';

export class Drafts {
	/** text of the YAML tab that is not applied, and the short name of the model text it was typed over */
	yaml = $state.raw<{ text: string; base: string } | null>(null);
	/** edits of this library model made before in this tab: in place again after a reload, else offered */
	earlier = $state<'' | 'back' | 'offer'>('');
	/** what the page says about the link, or about edits of before the reload that do not fit */
	link = $state.raw<LinkSays>(null);
	/** changes of this example that do not fit it any more, kept until the visitor decides */
	left = $state.raw<Left[]>([]);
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

	/** Lay the changes in `code` over the example `id`; why not, when they are not made. */
	async lay(model: ModelState, id: string, code: string, from: 'link' | 'tab' = 'link'): Promise<string> {
		const r = await openLink(code, id, model.data, model.reg);
		this.link = linkSays(r, from);
		if ('no' in r) return r.why;
		try { await model.apply(r.patch, from === 'tab' ? 'edits made before the reload' : 'from share URL'); } catch (e) { this.link = linkSays({ no: 'unclear', why: '' }, from); return (e as Error).message; }
		return '';
	}
	/** Keep the edits of a library model from now on. `code`: edits that came with the address. `reload`: this page was open before. */
	async follow(model: ModelState, at: string, code: string, reload: boolean): Promise<{ stop: () => void; error?: string }> {
		this.#model = model; this.#editsAt = at; this.link = null;
		this.left = leftOf(browserStore(), model.id);
		const kept = read(EDITS + at);
		let error: string | undefined, held = false;
		if (kept && kept !== code) this.earlier = reload ? 'back' : 'offer';
		const use = this.earlier === 'back' ? kept! : code;
		if (use) error = (await this.lay(model, model.id, use, this.earlier === 'back' ? 'tab' : 'link')) || undefined;
		if (error && this.earlier === 'back') {
			held = !this.#aside(model.id, at, kept!);
			// the link of the address still counts
			if (code) await this.lay(model, model.id, code);
		}
		if (this.link && this.earlier === 'back') this.earlier = '';
		let due = false;
		const save = () => { due = false; this.#editsKept = !held && this.#keep(at, model); };
		const off = model.onEdit(() => { if (this.earlier === 'offer') this.earlier = ''; due = true; if (!model.dragging) save(); });
		// the steps of a drag are written when it is over or the page goes
		const leave = () => { if (due) save(); };
		addEventListener('pointerup', leave);
		addEventListener('pagehide', leave);
		if (held) this.#editsKept = false;
		return { stop: () => { off(); leave(); removeEventListener('pointerup', leave); removeEventListener('pagehide', leave); }, ...(error ? { error } : {}) };
	}
	#keep(at: string, model: ModelState): boolean {
		const code = model.sharePatch().length ? model.shareCode() : null, ok = write(EDITS + at, code);
		if (!write(TEXT + at, code && JSON.stringify({ code, text: model.text }))) write(TEXT + at, null);
		return ok;
	}
	/** Changes that do not fit go apart, so the next edit does not take their place. */
	#aside(id: string, at: string, code: string): boolean {
		let text: string | undefined;
		try { const v = JSON.parse(read(TEXT + at) ?? 'null') as { code?: unknown; text?: unknown } | null; if (v?.code === code && typeof v.text === 'string') text = v.text; } catch { /* not readable */ }
		const ok = putAside(browserStore(), id, { code, ...(text === undefined ? {} : { text }), date: nowIso() });
		if (ok) { write(EDITS + at, null); write(TEXT + at, null); this.link = null; }
		this.left = leftOf(browserStore(), id);
		return ok;
	}
	/** only after the visitor said so, or when they are a model of his own */
	throwAway(one: Left): void {
		if (!this.#model) return;
		throwAway(browserStore(), this.#model.id, one.code);
		this.left = leftOf(browserStore(), this.#model.id);
	}
	/** the offered edits: the example with them, as it was left */
	async bring(): Promise<void> {
		const code = read(EDITS + this.#editsAt);
		this.earlier = '';
		const m = this.#model;
		if (!code || !m) return;
		const r = await openLink(code, m.id, m.originalData, m.reg);
		this.link = linkSays(r, 'tab');
		if ('no' in r) { this.#aside(m.id, this.#editsAt, code); return; }
		await m.edit((d) => diffPatch(d, applyPatch(m.originalData, r.patch).doc), 'edits made before');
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
