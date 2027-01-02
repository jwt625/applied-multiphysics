// SPDX-License-Identifier: GPL-3.0-or-later
// Models of the visitor, kept in this browser (DevLog-089 s.8). Nothing is sent anywhere. One record per model under
// `amp-own:<id>` in localStorage, which is written at once: a page that closes gives no time for anything slower.
//   record (amp-own/1): the YAML text of the model as it is, title and space for the list, dates, `rev` (counts the
//     writes), `tab` (who wrote last), `site` (version of the site), `file` (rev of the last downloaded copy), and
//     `log`, the operations for Undo. The text alone is enough to open the model; a log that does not fit is dropped.
//   never overwritten: a record that another tab has changed since it was read here. This tab's model then goes on as a
//     copy under a new id, so both are kept.
//   storage full: written without the log, else the record of before stays and the state says so; every later edit
//     tries again. No other record is removed to make room.
//   a record of a newer site or a damaged one is not touched and not opened: the reason and the raw text are given.
import { formatOf, parseYaml, tooNew } from '@amp/spec';

export const OWN_SCHEMA = 'amp-own/1';
export const OWN_PREFIX = 'amp-own:';
/** Longest operation log kept with a model, characters (localStorage holds about 5 million in all). */
export const LOG_MAX = 400_000;

export interface OwnRecord {
	schema: string; id: string; title: string; space: string; created: string; changed: string;
	rev: number; tab: string; site: string; text: string; log?: string; file?: number;
	/** made because another tab had changed the model it was */
	copy?: true;
}
export type OwnInfo = Pick<OwnRecord, 'id' | 'title' | 'space' | 'created' | 'changed' | 'rev' | 'copy'> & { /** changed since the last downloaded copy */ unfiled: boolean };
export interface OwnBad { id: string; state: 'newer' | 'damaged'; reason: string; raw: string }
export type OwnOpen = { state: 'ok'; record: OwnRecord } | { state: 'missing' } | ({ state: 'newer' | 'damaged' } & OwnBad);
export type OwnSaved =
	| { state: 'saved'; rev: number; /** Undo starts anew after a reload: the operations did not fit */ short?: boolean }
	| { state: 'copied'; id: string; rev: number; short?: boolean }
	| { state: 'full' | 'blocked'; reason: string };

/** The part of localStorage that is used. */
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
/** What another tab did to the open model: gone and unreadable leave nothing to load, so the open state is the last one. */
export type Elsewhere = '' | 'changed' | 'deleted' | 'unreadable';
export interface OwnContent { text: string; log?: string }

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const why = (e: unknown) => (e instanceof Error ? e.message : String(e));
const FULL = 'The storage of this browser is full. The model is safe up to the last save; download it to keep the newest changes.';
const BLOCKED = 'This browser does not let the site keep data. Download the model before closing the page.';

/** localStorage of the page, or null where the browser refuses it. */
export function browserStore(): Store | null {
	try { const s = globalThis.localStorage; s.getItem(OWN_PREFIX); return s; } catch { return null; }
}

/** Title and space of a model text, for the list. */
export function describeText(text: string): { title: string; space: string } {
	const d = parseYaml(text).data, g = isObj(d) && isObj(d.geometry) ? d.geometry : {};
	return { title: isObj(d) ? String(d.title ?? d.id ?? '') : '', space: g.dim === 3 ? '3d' : g.dim === 2 ? (g.axisym === true ? '2d-axisym' : '2d') : g.dim === 1 ? '1d' : '' };
}

/** Read a record. The text is given back in every case in which there is one. */
export function readRecord(id: string, raw: string | null): OwnOpen {
	if (raw === null) return { state: 'missing' };
	const bad = (state: 'newer' | 'damaged', reason: string, text = raw): OwnOpen => ({ state, id, reason, raw: text });
	let r: unknown;
	try { r = JSON.parse(raw); } catch (e) { return bad('damaged', `the saved model cannot be read (${why(e)})`); }
	if (!isObj(r)) return bad('damaged', 'the saved model cannot be read');
	const text = typeof r.text === 'string' ? r.text : raw, v = /^amp-own\/(\d+)$/.exec(String(r.schema ?? ''));
	if (v && Number(v[1]) > 1) return bad('newer', `saved by a newer version of the site (${String(r.site ?? 'N/A')}); reload the page to get it, or save the model as a file`, text);
	if (!v || typeof r.text !== 'string' || typeof r.rev !== 'number') return bad('damaged', 'the saved model is not complete', text);
	const y = parseYaml(r.text);
	if (y.issues.length || !isObj(y.data)) return bad('damaged', `the text of the model cannot be read (${y.issues[0]?.message ?? 'not a model'})`, text);
	const newer = tooNew(formatOf(y.data) ?? 0);
	if (newer) return bad('newer', `${newer}, or save the model as a file`, text);
	const s = (k: string) => (typeof r[k] === 'string' ? (r[k] as string) : '');
	return { state: 'ok', record: { schema: OWN_SCHEMA, id, title: s('title') || id, space: s('space'), created: s('created'), changed: s('changed'), rev: r.rev, tab: s('tab'), site: s('site'), text: r.text, ...(typeof r.log === 'string' ? { log: r.log } : {}), ...(typeof r.file === 'number' ? { file: r.file } : {}), ...(r.copy === true ? { copy: true as const } : {}) } };
}

export class OwnModels {
	private store: Store | null;
	private o: { tab: string; site: string; now: () => string; newId: () => string };
	/** records as last read, by id: one is read again only when its text in the storage is another */
	private seen = new Map<string, { raw: string; open: OwnOpen }>();
	/** models read from their text so far (tests) */
	reads = 0;
	constructor(store: Store | null, o: { tab: string; site: string; now: () => string; newId: () => string }) { this.store = store; this.o = o; }

	get blocked(): boolean { return !this.store; }

	/** The models that can be opened, newest change first, and the records that cannot. */
	list(): { models: OwnInfo[]; bad: OwnBad[] } {
		const models: OwnInfo[] = [], bad: OwnBad[] = [];
		const keys: string[] = [];
		try { for (let i = 0; i < (this.store?.length ?? 0); i++) { const k = this.store!.key(i); if (k?.startsWith(OWN_PREFIX)) keys.push(k); } } catch { return { models, bad }; }
		for (const k of keys) {
			const r = this.open(k.slice(OWN_PREFIX.length));
			if (r.state === 'ok') { const { id, title, space, created, changed, rev, file, copy } = r.record; models.push({ id, title, space, created, changed, rev, ...(copy ? { copy } : {}), unfiled: file !== rev }); }
			else if (r.state !== 'missing') bad.push({ id: r.id, state: r.state, reason: r.reason, raw: r.raw });
		}
		for (const id of [...this.seen.keys()]) if (!keys.includes(OWN_PREFIX + id)) this.seen.delete(id);
		models.sort((a, b) => (a.changed < b.changed ? 1 : a.changed > b.changed ? -1 : 0));
		return { models, bad };
	}

	open(id: string): OwnOpen {
		const raw = this.raw(id), was = this.seen.get(id);
		if (raw === null) return { state: 'missing' };
		if (was?.raw === raw) return was.open;
		this.reads++;
		const open = readRecord(id, raw);
		this.seen.set(id, { raw, open });
		return open;
	}

	/** Keep a new model; `copied` with its id, or why it could not be kept. */
	create(c: OwnContent, copy = false): Extract<OwnSaved, { state: 'copied' | 'full' | 'blocked' }> {
		const now = this.o.now();
		let id = this.o.newId();
		for (let n = 0; this.raw(id) !== null && n < 100; n++) id = this.o.newId();
		const r = this.write({ schema: OWN_SCHEMA, id, ...describeText(c.text), created: now, changed: now, rev: 1, tab: this.o.tab, site: this.o.site, text: c.text, ...(copy ? { copy } : {}) }, c.log);
		return r.state === 'saved' ? { ...r, state: 'copied', id } : (r as Extract<OwnSaved, { state: 'full' | 'blocked' }>);
	}

	/** Write model `id`, last read or written here as `rev`. When it is no longer that one (another tab changed or deleted it), this one is kept as a copy. */
	save(id: string, rev: number, c: OwnContent): OwnSaved {
		if (!this.store) return { state: 'blocked', reason: BLOCKED };
		const was = this.open(id);
		if (was.state !== 'ok' || was.record.rev !== rev) return this.create(c, was.state !== 'missing');
		const { log: _log, ...head } = was.record;
		return this.write({ ...head, ...describeText(c.text), changed: this.o.now(), rev: rev + 1, tab: this.o.tab, site: this.o.site, text: c.text }, c.log);
	}

	/** The model as it is in `rev` was downloaded. */
	filed(id: string, rev: number): void {
		const r = this.open(id);
		if (r.state === 'ok' && r.record.rev === rev) this.write({ ...r.record, file: rev }, r.record.log);
	}

	/** Only at the visitor's word. */
	remove(id: string): void { this.seen.delete(id); try { this.store?.removeItem(OWN_PREFIX + id); } catch { /* blocked */ } }

	private raw(id: string): string | null { try { return this.store?.getItem(OWN_PREFIX + id) ?? null; } catch { return null; } }

	private write(r: OwnRecord, log: string | undefined): Extract<OwnSaved, { state: 'saved' | 'full' | 'blocked' }> {
		if (!this.store) return { state: 'blocked', reason: BLOCKED };
		const key = OWN_PREFIX + r.id, before = this.raw(r.id), { log: _log, ...bare } = r;
		let err: unknown = null;
		for (const x of log !== undefined && log.length <= LOG_MAX ? [{ ...bare, log }, bare] : [bare]) {
			const s = JSON.stringify(x);
			try {
				this.store.setItem(key, s);
				if (this.store.getItem(key) === s) this.seen.set(r.id, { raw: s, open: { state: 'ok', record: x } });
				if (this.seen.get(r.id)?.raw === s) return { state: 'saved', rev: r.rev, ...('log' in x || log === undefined ? {} : { short: true }) };
			} catch (e) { err = e; }
		}
		// a browser that keeps nothing at all, or a full one: what was there is still there
		const kept = this.raw(r.id) === before;
		return err && kept && /quota|exceed|full/i.test(`${(err as { name?: string }).name} ${why(err)}`) ? { state: 'full', reason: FULL } : { state: 'blocked', reason: BLOCKED };
	}
}

export type SaveState = { state: 'idle' } | OwnSaved;

/**
 * Keeps one open model saved: `changed` after each operation writes at once; the steps of a drag are written at most
 * every `every` ms, the last of them when the drag ends or the page goes away (`flush`).
 */
export class OwnSaver {
	id: string;
	rev: number;
	/** what the last write came to */
	last: SaveState = { state: 'idle' };
	private own: OwnModels;
	private read: () => OwnContent;
	private onstate: (s: SaveState, id: string) => void;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private open = false;
	private every: number;

	constructor(own: OwnModels, at: { id: string; rev: number }, read: () => OwnContent, onstate: (s: SaveState, id: string) => void = () => {}, every = 500) {
		this.own = own; this.id = at.id; this.rev = at.rev; this.read = read; this.onstate = onstate; this.every = every;
	}

	changed(dragging = false): void {
		this.open = true;
		if (!dragging) { this.flush(); return; }
		this.timer ??= setTimeout(() => { this.timer = null; this.flush(); }, this.every);
	}

	/** Write what is not written yet. Synchronous: safe while the page closes. */
	flush(): SaveState {
		if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
		if (!this.open) return this.last;
		const r = this.own.save(this.id, this.rev, this.read());
		if (r.state === 'saved' || r.state === 'copied') { this.open = false; this.rev = r.rev; if (r.state === 'copied') this.id = r.id; }
		this.last = r;
		this.onstate(r, this.id);
		return r;
	}

	/** The newest state is not in the storage (full or blocked): the page should ask before it closes. */
	get unsaved(): boolean { return this.open; }

	/** Another tab wrote or deleted this model (a `storage` event; key null: any): what became of the saved one. */
	elsewhere(key: string | null = null): Elsewhere {
		if (!this.id || (key !== null && key !== OWN_PREFIX + this.id)) return '';
		const r = this.own.open(this.id);
		if (r.state === 'missing') return 'deleted';
		if (r.state !== 'ok') return r.state === 'damaged' ? 'unreadable' : 'changed';
		return r.record.rev !== this.rev ? 'changed' : '';
	}

	/** Write what is open even without a change: the saved one is gone. */
	keep(): SaveState { this.open = true; return this.flush(); }
}
