// SPDX-License-Identifier: GPL-3.0-or-later
// One open model: the YAML text is owned by the @amp/spec operation log (A4). Every UI edit (forms, sliders, drags,
// YAML tab, presets, share URLs) becomes an RFC 6902 patch applied with `log.apply` (comment-preserving splice); undo,
// redo and revert append operations. Nothing else writes the text.
// Actors are bound here, not taken from callers (audit S10): `apply` is always `user`; `applyAgent` binds
// `agent:<session>` for the agent panel (L9) and requires a reason. The log is a true private field (#log).
import { applyPatch, convertData, convertLog, convertText, createOpLog, formatOf, isValidActor, parseSpecText, parseYaml, replayJSONL, type OpLog, type OpMeta, type ParseResult, type Registry, tooNew } from '@amp/spec';
import type { JsonPatchOp, Operation } from '@amp/spec/types';
import { diffPatch } from './diff';
import { encodeLink, linkEdits } from './link';
import { originsAfter } from './origins';

/** steps of one gesture are one operation, also after a pause in the middle; the first step of the next one opens its own */
const GESTURE_MS = 60_000;

export type EditListener = (op: Operation) => void;

export class ModelState {
	readonly id: string;
	readonly original: string;
	readonly reg: Registry;
	#log!: OpLog;
	originalData: unknown = null;
	text = $state('');
	data = $state.raw<unknown>(null);
	parsed = $state.raw<ParseResult | null>(null);
	ops = $state.raw<readonly Operation[]>([]);
	canUndo = $state(false);
	canRedo = $state(false);
	parseMs = $state(0);
	/** Spec hash after the newest op (genesis hash before any op): results are tagged with it (audit B1). */
	specHash = $state('');
	private listeners = new Set<EditListener>();

	private constructor(id: string, text: string, reg: Registry) {
		this.id = id;
		this.original = text;
		this.reg = reg;
	}

	/** A text of an earlier format is brought up to date here. Where it was read from, it stays as it is until something is saved. */
	static async open(id: string, given: string, reg: Registry): Promise<ModelState> {
		const { text } = convertText(given);
		const m = new ModelState(id, text, reg);
		m.#log = await createOpLog(text, { registry: reg });
		m.originalData = m.#log.data;
		m.refresh();
		return m;
	}

	/** A saved model with its operations. When they do not lead to its text by the rules of this version, the text is opened alone: Undo then starts here. */
	static async reopen(id: string, given: string, log: string | undefined, reg: Registry): Promise<{ model: ModelState; undo: boolean }> {
		const { text } = convertText(given), same = log && text === given ? await replayJSONL(log, { registry: reg }).catch(() => null) : null;
		// written in an earlier format, or by a version whose check said something else about one of the steps
		const ops = same?.ok ? same.log : log ? await convertLog(log, (t) => convertText(t).text, diffPatch, { registry: reg }).catch(() => null) : null;
		if (!ops || ops.text !== text) return { model: await ModelState.open(id, text, reg), undo: false };
		const start = ops.genesis.text ?? text, m = new ModelState(id, start, reg);
		m.#log = ops;
		m.originalData = parseYaml(start).data;
		m.refresh();
		return { model: m, undo: true };
	}

	private refresh(): void {
		const t0 = performance.now();
		this.text = this.#log.text;
		this.data = this.#log.data;
		this.parsed = parseSpecText(this.#log.text, this.reg);
		this.parseMs = performance.now() - t0;
		this.ops = [...this.#log.ops];
		this.canUndo = this.#log.canUndo;
		this.canRedo = this.#log.canRedo;
		this.specHash = this.#log.ops.at(-1)?.after ?? this.#log.genesis.specHash;
	}

	/** origins taken out with the first step of the present drag */
	#also: { path: string; ops: JsonPatchOp[] } | null = null;
	/** Edits wait for one another, and each patch is built from the text the edit before it left (DevLog-089 s.8). */
	#tail: Promise<unknown> = Promise.resolve();
	/** edits under way: not in the text yet */
	waiting = 0;
	#next<T>(f: () => Promise<T>): Promise<T> {
		this.waiting++;
		const p = this.#tail.then(f, f).finally(() => { this.waiting--; });
		this.#tail = p.catch(() => undefined);
		return p;
	}

	onEdit(fn: EditListener): () => void {
		this.listeners.add(fn);
		return () => this.listeners.delete(fn);
	}

	private done(op: Operation | null): Operation | null {
		this.refresh();
		if (op) for (const f of this.listeners) f(op);
		return op;
	}

	/**
	 * The op log as seen by one agent session (L9 `mountAgent`): the same log instance (agent ops land in this
	 * timeline), with every write checked to carry exactly `agent:<session>` and a reason, and the UI refreshed after
	 * each op. No other code path receives the log.
	 */
	agentLog(session: string): OpLog {
		const actor = `agent:${session}`;
		if (!isValidActor(actor)) throw new Error(`invalid agent session id '${session}'`);
		const L = this.#log;
		// `user` is accepted for undo and revert only: the panel's "Revert turn" is a user action (L9 revertTurn)
		const check = (meta: OpMeta, userOk = false) => {
			if (userOk && meta.actor === 'user') return;
			if (meta.actor !== actor) throw new Error(`agent log for ${actor} refused actor ${String(meta.actor)}`);
			if (!meta.reason?.trim()) throw new Error('agent operations require a reason');
		};
		const self = this;
		return {
			get text() { return L.text; },
			get data() { return L.data; },
			get ops() { return L.ops; },
			get genesis() { return L.genesis; },
			get head() { return L.head; },
			get canUndo() { return L.canUndo; },
			get canRedo() { return L.canRedo; },
			get undoTarget() { return L.undoTarget; },
			get redoTarget() { return L.redoTarget; },
			effectOf: (seq: number) => L.effectOf(seq),
			toJSONL: () => L.toJSONL(),
			async apply(patch, meta, opts) { check(meta); return self.#next(async () => { const op = await L.apply([...patch, ...originsAfter(self.data, patch)], meta, opts); self.done(op); return op; }); },
			async undo(meta) { check(meta, true); return self.#next(async () => self.done(await L.undo(meta))); },
			async redo(meta) { check(meta); return self.#next(async () => self.done(await L.redo(meta))); },
			async revert(seq, meta) { check(meta, true); return self.#next(async () => { const op = await L.revert(seq, meta); self.done(op); return op; }); }
		} as OpLog;
	}

	/** Agent edit (L9 panel): the actor is bound to `agent:<session>`, a reason is required (op log rule). */
	async applyAgent(session: string, patch: JsonPatchOp[], reason: string): Promise<Operation | null> {
		const actor = `agent:${session}`;
		if (!isValidActor(actor)) throw new Error(`invalid agent session id '${session}'`);
		if (!patch.length) return null;
		return this.#next(async () => this.done(await this.#log.apply([...patch, ...originsAfter(this.data, patch)], { actor, reason })));
	}

	/** A drag or slider gesture is live: its steps coalesce into one op (amp-oplog/1 `coalesce`). */
	dragging = $state(false);
	/** Reverts refused by the op log guards, with the reason (shown in the timeline). */
	refused = $state<Record<number, string>>({});

	async apply(patch: JsonPatchOp[], reason?: string, opts: { coalesce?: boolean } = {}): Promise<Operation | null> {
		if (!patch.length) return null;
		return this.#next(() => this.#applyNow(patch, reason, opts));
	}
	async #applyNow(patch: JsonPatchOp[], reason?: string, opts: { coalesce?: boolean } = {}): Promise<Operation | null> {
		const go = (p: JsonPatchOp[]) => this.#log.apply(p, { actor: 'user', ...(reason ? { reason } : {}) }, opts.coalesce ? { coalesce: { windowMs: GESTURE_MS } } : undefined);
		const also = originsAfter(this.data, patch);
		if (!opts.coalesce) { this.#also = null; return this.done(await go([...patch, ...also])); }
		// a later step of a drag takes the place of the first one, so it carries what went with that one; when the first one
		// stands by itself after all (a pause), that is done already
		const path = patch[0]!.path;
		if (this.#also?.path !== path) this.#also = { path, ops: also };
		else if (also.length) this.#also = { path, ops: [...this.#also.ops, ...also] };
		const more = this.#also.ops;
		const op = await (more.length ? go([...patch, ...more]).catch(() => go([...patch, ...also])) : go(patch));
		return this.done(op);
	}

	/** An edit whose patch depends on the model: `build` gets the data as every edit before it left them; null or an empty patch = nothing to do. */
	edit(build: (data: unknown) => JsonPatchOp[] | null, reason: string | (() => string)): Promise<Operation | null> {
		return this.#next(async () => {
			const patch = build(this.data);
			return patch?.length ? this.#applyNow(patch, typeof reason === 'string' ? reason : reason()) : null;
		});
	}

	/** One step of a drag: every step goes through the op log and merges into the gesture's op. */
	async dragStep(patch: JsonPatchOp[], reason: string): Promise<Operation | null> {
		// the first step of a gesture opens a new op; later steps merge into it
		const first = !this.dragging;
		this.dragging = true;
		if (first) this.#dragged = new Set();
		const mine = this.#dragged;
		if (!patch.length) return null;
		return this.#next(async () => { const op = await this.#applyNow(patch, reason, { coalesce: !first }); if (op) mine.add(op.seq); return op; });
	}
	/** operations of the present drag: one, or more when another edit came between its steps */
	#dragged = new Set<number>();
	/** Break the present drag off: the model, Undo and Redo are as before it, and no operation is left. */
	async cancelDrag(): Promise<void> {
		const mine = this.#dragged;
		this.#dragged = new Set();
		this.dragging = false;
		await this.#next(async () => {
			this.#also = null;
			for (let last = this.#log.ops.at(-1); last && mine.has(last.seq); last = this.#log.ops.at(-1)) {
				const op = await this.#log.drop(last.seq);
				if (!op) break;
				mine.delete(op.seq);
				this.done({ ...op, kind: 'undo', target: op.seq, coalesced: undefined, patch: op.inverse, inverse: op.patch, before: op.after, after: op.before } as Operation);
			}
			// an agent wrote after a step: its operation stays, the step is taken back by one of its own
			for (const seq of [...mine].reverse()) if (this.#log.effectOf(seq) === 'applied') try { this.done(await this.#log.revert(seq, { actor: 'user', reason: 'drag broken off' })); } catch (e) { this.refused[seq] = (e as Error).message; }
		});
	}

	endDrag(): void {
		this.dragging = false;
	}

	effectOf(seq: number): 'applied' | 'undone' | 'reverted' | null {
		return this.#log.effectOf(seq);
	}

	async undo(): Promise<Operation | null> {
		return this.#next(async () => this.done(await this.#log.undo({ actor: 'user' })));
	}

	async redo(): Promise<Operation | null> {
		return this.#next(async () => this.done(await this.#log.redo({ actor: 'user' })));
	}

	/** Revert an op; a refusal by the guards is recorded with its reason and returns null. */
	async revert(seq: number): Promise<Operation | null> {
		try {
			const op = await this.#next(async () => this.done(await this.#log.revert(seq, { actor: 'user', reason: `revert #${seq}` })));
			delete this.refused[seq];
			return op;
		} catch (e) {
			this.refused[seq] = (e as Error).message;
			return null;
		}
	}

	/** YAML tab: diff the typed text against the current data and apply it as one op. */
	async applyYaml(newText: string): Promise<{ op: Operation | null; error?: string; reformatted: boolean }> {
		const y = parseYaml(newText);
		if (!y.doc || y.issues.length) return { op: null, error: y.issues.map((i) => `${i.line ?? ''}:${i.col ?? ''} ${i.message}`).join('\n') || 'YAML does not parse', reformatted: false };
		const newer = tooNew(formatOf(y.data) ?? 0);
		if (newer) return { op: null, error: newer, reformatted: false };
		let patch: JsonPatchOp[];
		try {
			patch = diffPatch(this.data, formatOf(y.data) === null ? y.data : convertData(y.data).data);
		} catch (e) {
			return { op: null, error: (e as Error).message, reformatted: false };
		}
		const op = await this.apply(patch, 'YAML tab edit');
		return { op, reformatted: this.text !== newText };
	}

	/** Patch from the original model to the current one (share URL). */
	sharePatch(): JsonPatchOp[] {
		return linkEdits(this.originalData, this.data);
	}

	shareCode(): string {
		return encodeLink(this.sharePatch(), this.#log.genesis.specHash);
	}

	jsonl(): string {
		return this.#log.toJSONL();
	}

	/** Data of the model with a patch applied, without logging (drag previews). */
	previewData(patch: JsonPatchOp[]): unknown {
		return applyPatch(this.data, patch).doc;
	}
}
