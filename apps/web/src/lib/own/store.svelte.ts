// SPDX-License-Identifier: GPL-3.0-or-later
// The visitor's own models in the page: the list, and the open one with the state of its saving (state/own-models.ts holds
// the rules). One of each per page.
import type { Registry } from '@amp/spec';
import { version } from '../../../package.json';
import { nowIso } from '../engine/protocol';
import { ModelState } from '../state/model.svelte';
import { browserStore, OwnModels, OwnSaver, type Elsewhere, type OwnBad, type OwnContent, type OwnInfo, type SaveState } from '../state/own-models';
import { setOp } from '../state/diff';
import { modelIdOf } from '../state/new-model';
import { fileName, notAModel, saveFile } from './files';

/** the address of an own model; `setup`: the step of the start page it is at */
export const ownAddress = (id: string, setup: string | null): string => `?own=${encodeURIComponent(id)}${setup ? `&setup=${encodeURIComponent(setup)}` : ''}`;
const random = () => [...crypto.getRandomValues(new Uint8Array(5))].map((b) => (b % 36).toString(36)).join('');

class Own {
	readonly models = new OwnModels(browserStore(), { tab: `${random()}${random()}`, site: version, now: nowIso, newId: random });
	list = $state.raw<{ models: OwnInfo[]; bad: OwnBad[] }>({ models: [], bad: [] });
	/** id of the open model of the visitor ('' = none is open, or it is not kept yet) */
	id = $state('');
	/** the open model is the visitor's, kept or not */
	mine = $state(false);
	state = $state.raw<SaveState>({ state: 'idle' });
	/** the model went on under a new id because another tab had changed or deleted it */
	copied = $state<Elsewhere>('');
	/** what another tab did to the open model */
	elsewhere = $state<Elsewhere>('');
	/** the page goes on to another model by the visitor's word: the browser does not ask again */
	leaving = false;
	/** its operations could not be read, so Undo starts here */
	noUndo = $state(false);
	/** the open model has no file with its newest changes */
	unfiled = $state(false);
	#saver: OwnSaver | null = null;
	#model: ModelState | null = null;

	refresh = (): void => {
		this.list = this.models.list();
		if (this.id) this.unfiled = this.list.models.find((m) => m.id === this.id)?.unfiled ?? true;
	};

	content = (): OwnContent => ({ text: this.#model!.text, log: this.#model!.jsonl() });

	/** Keep `model` saved from now on; without an id it is kept from the first change on. Returns the clean-up. */
	attach(model: ModelState, at: { id: string; rev: number; undo?: boolean }): () => void {
		this.#model = model;
		this.id = at.id; this.mine = true; this.noUndo = at.undo === false;
		const saver = (this.#saver = new OwnSaver(this.models, { id: at.id, rev: at.rev }, this.content, (s, id) => {
			this.state = s;
			if (s.state === 'copied') { if (at.id) this.copied = this.elsewhere || 'changed'; this.elsewhere = ''; at = { ...at, id }; }
			if (id !== this.id) { this.id = id; history.replaceState(history.state, '', ownAddress(id, new URL(location.href).searchParams.get('setup'))); }
			this.refresh();
		}));
		const off = model.onEdit(() => { if (this.#saver === saver) saver.changed(model.dragging); });
		const leave = () => { if (this.#saver === saver) saver.flush(); };
		const look = (key: string | null = null) => { if (this.#saver === saver) this.elsewhere = saver.elsewhere(key) || this.elsewhere; };
		// a page that was frozen in the background got no storage event
		const hidden = () => { if (document.visibilityState === 'hidden') leave(); else look(); };
		const other = (e: StorageEvent) => { look(e.key); this.refresh(); };
		// a value still being typed is taken over first; the browser then asks while it is being written
		const ask = (e: BeforeUnloadEvent) => {
			if (this.leaving || this.#saver !== saver) return;
			const el = document.activeElement;
			if (el instanceof HTMLInputElement && el.type !== 'range') el.blur();
			leave();
			look();
			if (saver.unsaved || model.waiting || this.last) e.preventDefault();
		};
		addEventListener('pagehide', leave);
		document.addEventListener('visibilitychange', hidden);
		addEventListener('storage', other);
		addEventListener('beforeunload', ask);
		this.refresh();
		return () => {
			leave(); off();
			removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hidden); removeEventListener('storage', other); removeEventListener('beforeunload', ask);
		};
	}

	/** what is open here is saved nowhere else: another tab deleted it */
	get last(): boolean { return this.elsewhere === 'deleted' || this.elsewhere === 'unreadable'; }

	/** The open model under Yours again, after another tab deleted it. */
	keepOpen(): void { this.#saver?.keep(); }

	/** Load what another tab made of the model; when there is nothing to load any more, the open one stays. */
	showOther(): void {
		this.elsewhere = this.#saver?.elsewhere() || this.elsewhere;
		if (!this.last) location.reload();
	}

	/** Every edit under way is in the model and written as far as it can be; true when nothing would be lost by leaving. */
	async settled(): Promise<boolean> {
		if (!this.mine || !this.#model || !this.#saver) return true;
		const el = document.activeElement;
		if (el instanceof HTMLInputElement && el.type !== 'range') el.blur();
		await this.#model.edit(() => null, '');
		this.#saver.flush();
		this.elsewhere = this.#saver.elsewhere() || this.elsewhere;
		return !this.#saver.unsaved && !this.last;
	}

	/** A new record; its id, or why it was not kept. */
	add(c: OwnContent, filed = false): { id: string } | { reason: string } {
		const r = this.models.create(c);
		if (r.state !== 'copied') return { reason: r.reason };
		if (filed) this.models.filed(r.id, r.rev);
		this.refresh();
		return { id: r.id };
	}

	/** The text of a file as a new model of the visitor. */
	async openFile(f: File): Promise<{ id: string } | { reason: string; text?: string }> {
		let text: string;
		try { text = await f.text(); } catch (e) { return { reason: (e as Error).message }; }
		const no = notAModel(text);
		if (no) return { reason: `${f.name}: ${no}` };
		const r = this.add({ text }, true);
		return 'id' in r ? r : { ...r, text };
	}

	/** The open model as a file. */
	downloadOpen(model: ModelState): void {
		this.#saver?.flush();
		const d = model.data as { id?: unknown } | null;
		saveFile(fileName(String(d?.id ?? 'model')), model.text);
		if (this.#saver && this.id && !this.#saver.unsaved) this.models.filed(this.id, this.#saver.rev);
		this.refresh();
	}
	download(id: string): void {
		if (id === this.id && this.#model) { this.downloadOpen(this.#model); return; }
		const r = this.models.open(id);
		if (r.state !== 'ok') return;
		saveFile(fileName(modelIdOf(r.record.title)), r.record.text);
		this.models.filed(id, r.record.rev);
		this.refresh();
	}

	/** Another title: one operation of the model, so Undo takes it back. */
	async rename(id: string, title: string, reg: Registry): Promise<string> {
		const t = title.trim(), op = (d: unknown) => setOp(d, '/title', t);
		if (!t) return 'a model needs a name';
		try {
			if (id === this.id && this.#model) { await this.#model.edit(op, 'rename the model'); return ''; }
			const r = this.models.open(id);
			if (r.state !== 'ok') return 'the model is no longer here';
			const { model } = await ModelState.reopen(id, r.record.text, r.record.log, reg);
			await model.edit(op, 'rename the model');
			const s = this.models.save(id, r.record.rev, { text: model.text, log: model.jsonl() });
			this.refresh();
			return s.state === 'full' || s.state === 'blocked' ? s.reason : '';
		} catch (e) { return (e as Error).message; }
	}

	/** Only after the visitor said so twice. */
	remove(id: string): void {
		if (id === this.id) { this.#saver = null; this.mine = false; this.id = ''; }
		this.models.remove(id);
		this.refresh();
	}
}

export const own = new Own();
