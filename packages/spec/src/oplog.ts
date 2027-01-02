// SPDX-License-Identifier: GPL-3.0-or-later
// Operation log (C7, DevLog-001 A4, DevLog-003 s.1.4). Every edit, from the UI or an agent, is an operation:
// RFC 6902 patch + guarded inverse, actor, reason, validation result, invalidated artifacts, spec hashes before and
// after, the exact text delta of the YAML splice, and a sha-256 hash chain. The log is append-only:
//   undo   = append the inverse of the newest undoable op, restoring the text byte for byte (inverse text delta);
//   redo   = append the undone op again (its forward text delta);
//   revert = append the inverse of any earlier op, applied by splice; its `test` guards fail on conflicting edits.
// Serialization: JSONL, a genesis line (initial text and hashes) then one canonical-JSON op per line.
// v1 (audit S1/S2): id-anchored guarded inverses (patch.ts), per-op effect (applied | undone | reverted) so only ops
// in effect can be reverted, replay that recomputes every derived field instead of trusting it, an `expectHead`
// check against a head hash stored elsewhere (RunRecord.oplogHead), and slider coalescing into the head op.
// The hash chain detects corruption, not forgery: it has no key, so anyone can reseal a modified log. Replay
// therefore re-derives inverse, invalidations, validation and the actor/reason rules from the patch and the text.

import { parseStrict } from './yaml-edit.mjs';
import { spliceSteps } from './format.ts';
import { applyPatch, invertPatch, checkPatchShape, type JsonPatchOp } from './patch.ts';
import { canonicalJson, sha256Hex, specHash, jsonEqual } from './canonical.ts';
import { invalidationsFor, type Artifact } from './invalidation.ts';
import { validateSpec, type ValidateOptions } from './validate.ts';
import { isValidActor, isAgentActor, type Actor } from './ids.ts';
import { isoNow } from './run-record.ts';
import type { Registry } from './registry.ts';

export const OPLOG_SCHEMA = 'amp-oplog/1';

export interface TextDelta { at: number; del: string; ins: string }

export type OpKind = 'edit' | 'undo' | 'redo' | 'revert';

export interface Operation {
  seq: number;
  ts: string;
  actor: Actor;
  reason?: string;
  kind: OpKind;
  /** undo/redo/revert: seq of the op acted on. */
  target?: number;
  /** Number of slider/drag edits merged into this op (absent = 1). */
  coalesced?: number;
  patch: JsonPatchOp[];
  inverse: JsonPatchOp[];
  before: string;
  after: string;
  validation: { ok: boolean; errors: string[] };
  invalidates: Artifact[];
  text: TextDelta;
  /** sha-256 of the YAML text after the op. */
  textHash: string;
  prev: string;
  hash: string;
}

export interface Genesis {
  schema: typeof OPLOG_SCHEMA;
  kind: 'genesis';
  ts: string;
  specHash: string;
  textHash: string;
  text?: string;
  hash: string;
}

export interface OpMeta { actor: Actor; reason?: string; ts?: string }

export type Effect = 'applied' | 'undone' | 'reverted';

export interface ApplyOptions {
  /** Merge into the head op when it is an edit by the same actor replacing the values at the same paths within windowMs. */
  coalesce?: { windowMs: number };
}

export interface OpLogOptions {
  /** Validation after every op (C7 `validation`); without it ops record {ok: true, errors: []} and `validated: false`. */
  registry?: Registry;
  /** Options for the registry validation (e.g. an injected materials library for ref checks). */
  validateOptions?: ValidateOptions;
  validate?: (data: unknown) => { ok: boolean; errors: string[] };
  /** Refuse (throw, append nothing) when the result does not validate. Default false: edits are ungated (D3). */
  requireValid?: boolean;
  clock?: () => string;
  /** Store the initial text in the genesis line (default true) so a JSONL log replays on its own. */
  embedText?: boolean;
}

export interface OpLog {
  readonly text: string;
  readonly data: unknown;
  readonly ops: readonly Operation[];
  readonly genesis: Genesis;
  readonly head: string;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Seq of the op the next undo reverses / the next redo re-applies. */
  readonly undoTarget: number | null;
  readonly redoTarget: number | null;
  apply(patch: JsonPatchOp[], meta: OpMeta, opts?: ApplyOptions): Promise<Operation>;
  /** Effect of an op (edit, revert, undo record); null for redo records and unknown seqs. */
  effectOf(seq: number): Effect | null;
  undo(meta: OpMeta): Promise<Operation | null>;
  redo(meta: OpMeta): Promise<Operation | null>;
  revert(seq: number, meta: OpMeta): Promise<Operation>;
  /** Take the newest op out as if it had never been: text, stacks and record are those of before. Only an edit made in
   *  this session, for a gesture that is broken off; null = it is no such edit, and nothing changes. */
  drop(seq: number): Promise<Operation | null>;
  toJSONL(): string;
}

export class OpLogError extends Error {}

const withoutHash = <T extends { hash: string }>(o: T): Omit<T, 'hash'> => { const { hash: _h, ...rest } = o; return rest; };
export const hashRecord = (o: { hash: string }): Promise<string> => sha256Hex(canonicalJson(withoutHash(o)));

export function textDelta(a: string, b: string): TextDelta {
  const n = Math.min(a.length, b.length);
  let p = 0;
  while (p < n && a.charCodeAt(p) === b.charCodeAt(p)) p++;
  let s = 0;
  while (s < n - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
  return { at: p, del: a.slice(p, a.length - s), ins: b.slice(p, b.length - s) };
}

export function applyDelta(text: string, d: TextDelta, dir: 'forward' | 'inverse'): string {
  const [out, inn] = dir === 'forward' ? [d.del, d.ins] : [d.ins, d.del];
  if (text.slice(d.at, d.at + out.length) !== out) throw new OpLogError(`text delta does not match at offset ${d.at}`);
  return text.slice(0, d.at) + inn + text.slice(d.at + out.length);
}

const parseData = (text: string): unknown => parseStrict(text).toJS();

function checkMeta(meta: OpMeta): void {
  if (!isValidActor(meta.actor)) throw new OpLogError(`invalid actor ${JSON.stringify(meta.actor)} ('user' or 'agent:<session>')`);
  if (isAgentActor(meta.actor) && !(typeof meta.reason === 'string' && meta.reason.trim())) throw new OpLogError('agent operations require a reason');
  if (meta.reason !== undefined && (typeof meta.reason !== 'string' || meta.reason.length > 2000)) throw new OpLogError('reason: string of at most 2000 characters');
}

function makeValidator(opts: OpLogOptions): (data: unknown) => { ok: boolean; errors: string[] } {
  if (opts.validate) return opts.validate;
  if (opts.registry) {
    const reg = opts.registry;
    return (data) => {
      const v = validateSpec(data, reg, opts.validateOptions ?? {});
      return { ok: v.ok, errors: v.issues.map((i) => `${i.dotted || '(root)'}: ${i.message}`) };
    };
  }
  return () => ({ ok: true, errors: [] });
}

interface Internal {
  text: string; data: unknown; specHash: string; head: string;
  ops: Operation[]; undo: number[]; redo: number[];
  effect: Map<number, Effect>;
}

/**
 * Undo/redo stacks and per-op effect, updated the same way live and during replay. Effects: an edit or revert is
 * `applied` until undone or reverted; an undo record is `applied` while its target stays undone, and reverting it
 * re-applies the target (recovers a branched-off edit). A revert R of T sets T `reverted` and puts T's own
 * target back (revert of a revert: applied again; revert of an undo: the undone op applied again); undoing R reverses
 * that.
 */
function track(st: Internal, op: Operation): void {
  const ops = st.ops;
  const at = (seq: number | undefined) => (seq === undefined ? undefined : ops[seq - 1]);
  /** Effect changes of the op T that a revert targets, when the revert takes effect (on) or is taken back (off). */
  const revertEffect = (T: Operation, on: boolean) => {
    st.effect.set(T.seq, on ? 'reverted' : 'applied');
    const inner = at(T.target);
    if (!inner) return;
    if (T.kind === 'revert') revertEffect(inner, !on);
    else if (T.kind === 'undo') st.effect.set(inner.seq, on ? 'applied' : 'undone');
  };
  /** Effect changes when an edit/revert X is undone (on = false) or redone (on = true). */
  const doEffect = (X: Operation, on: boolean) => {
    st.effect.set(X.seq, on ? 'applied' : 'undone');
    const T = at(X.target);
    if (X.kind === 'revert' && T) revertEffect(T, on);
  };
  if (op.kind === 'edit') { st.effect.set(op.seq, 'applied'); st.undo.push(op.seq); st.redo.length = 0; }
  else if (op.kind === 'revert') {
    st.effect.set(op.seq, 'applied');
    revertEffect(at(op.target) as Operation, true);
    st.undo.push(op.seq); st.redo.length = 0;
  } else if (op.kind === 'undo') {
    st.undo.pop(); st.redo.push(op.target as number);
    doEffect(at(op.target) as Operation, false);
    st.effect.set(op.seq, 'applied');
  } else {
    st.redo.pop(); st.undo.push(op.target as number);
    doEffect(at(op.target) as Operation, true);
  }
}

/** Why op `seq` cannot be reverted now, or null. */
function revertBlocker(st: Internal, seq: number): string | null {
  const T = st.ops[seq - 1];
  if (!T) return `no op ${seq}`;
  if (T.kind === 'redo') return `op ${seq} is a redo record; revert op ${T.target} instead`;
  if (st.effect.get(seq) !== 'applied') return `op ${seq} is ${st.effect.get(seq) ?? 'unknown'}; only ops in effect can be reverted`;
  if (T.kind === 'undo' && st.effect.get(T.target as number) !== 'undone') return `op ${seq} (undo of ${T.target}) is no longer in effect: op ${T.target} is ${st.effect.get(T.target as number)}`;
  return null;
}

function untrack(st: Internal, op: Operation): void {
  // only for the head edit, when coalescing or dropping it (an edit has no effect on other ops)
  st.effect.delete(op.seq);
  st.undo.pop();
}

async function makeGenesis(text: string, data: unknown, ts: string, embed: boolean): Promise<Genesis> {
  const g: Genesis = { schema: OPLOG_SCHEMA, kind: 'genesis', ts, specHash: await specHash(data), textHash: await sha256Hex(text), ...(embed ? { text } : {}), hash: '' };
  g.hash = await hashRecord(g);
  return g;
}

const newInternal = (text: string, data: unknown, specH: string, head: string): Internal => ({ text, data, specHash: specH, head, ops: [], undo: [], redo: [], effect: new Map() });

/** New operation log over a YAML spec text. */
export async function createOpLog(text: string, opts: OpLogOptions = {}): Promise<OpLog> {
  const data = parseData(text);
  const clock = opts.clock ?? (() => isoNow());
  const genesis = await makeGenesis(text, data, clock(), opts.embedText ?? true);
  return wrap(newInternal(text, data, genesis.specHash, genesis.hash), genesis, opts);
}

/** The values a patch replaces, as one key: one for a slider, two for a handle that moves in the plane or keeps the other
 *  end in place. What the patch says besides about where values come from (provenance) goes with those values. */
const replacedPaths = (p: readonly JsonPatchOp[]): string | null => {
  const rest = p.filter((o) => !(o.path === '/provenance' || o.path.startsWith('/provenance/')));
  return rest.length && p[0]!.op === 'replace' && rest.every((o) => o.op === 'replace') ? rest.map((o) => o.path).join('\n') : null;
};

/** Puts a finished change on the log as its newest operation. */
async function append(st: Internal, kind: OpKind, meta: OpMeta & { ts: string }, patch: JsonPatchOp[], inverse: JsonPatchOp[], validation: Operation['validation'], newText: string, newData: unknown, target?: number, coalesced?: number): Promise<Operation> {
  const after = await specHash(newData);
  const op: Operation = {
    seq: st.ops.length + 1,
    ts: meta.ts,
    actor: meta.actor,
    ...(meta.reason !== undefined ? { reason: meta.reason } : {}),
    kind,
    ...(target !== undefined ? { target } : {}),
    ...(coalesced !== undefined && coalesced > 1 ? { coalesced } : {}),
    patch, inverse,
    before: st.specHash, after,
    validation,
    invalidates: invalidationsFor(patch, st.data, newData),
    text: textDelta(st.text, newText),
    textHash: await sha256Hex(newText),
    prev: st.head,
    hash: '',
  };
  op.hash = await hashRecord(op);
  st.ops.push(op);
  st.text = newText; st.data = newData; st.specHash = after; st.head = op.hash;
  track(st, op);
  return op;
}

function wrap(st: Internal, genesis: Genesis, opts: OpLogOptions): OpLog {
  const validate = makeValidator(opts);
  const clock = opts.clock ?? (() => isoNow());
  let queue: Promise<unknown> = Promise.resolve();
  /** what could be redone before each edit of this session: the edit itself clears it */
  const redoOf = new Map<number, number[]>();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = queue.then(fn);
    queue = p.catch(() => undefined);
    return p;
  };

  async function commit(kind: OpKind, meta: OpMeta, patch: JsonPatchOp[], inverse: JsonPatchOp[], newText: string, newData: unknown, target?: number, coalesced?: number): Promise<Operation> {
    const validation = validate(newData);
    if (opts.requireValid && !validation.ok) throw new OpLogError(`edit refused: result does not validate:\n${validation.errors.join('\n')}`);
    return append(st, kind, { ...meta, ts: meta.ts ?? clock() }, patch, inverse, validation, newText, newData, target, coalesced);
  }

  /** Patch applied by splicing the current text; returns the new text and data (verified equal to the patch result). */
  function spliced(patch: JsonPatchOp[]): { newText: string; newData: unknown; inverse: JsonPatchOp[] } {
    const { doc: next, steps } = applyPatch(st.data, patch);
    const inverse = invertPatch(st.data, patch);
    const newText = spliceSteps(st.text, steps);
    const newData = parseData(newText);
    if (!jsonEqual(newData, next)) throw new OpLogError('internal: spliced text does not reproduce the patch result');
    return { newText, newData, inverse };
  }

  /** Can `patch` by `meta` be merged into the head op? */
  function coalescible(patch: JsonPatchOp[], meta: OpMeta, windowMs: number, ts: string): Operation | null {
    const last = st.ops.at(-1);
    if (!last || last.kind !== 'edit' || last.actor !== meta.actor || st.undo.at(-1) !== last.seq) return null;
    const p = replacedPaths(patch);
    if (!p || p !== replacedPaths(last.patch)) return null;
    const dt = Date.parse(ts) - Date.parse(last.ts);
    return Number.isFinite(dt) && dt >= 0 && dt <= windowMs ? last : null;
  }

  const log: OpLog = {
    get text() { return st.text; },
    get data() { return structuredClone(st.data); },
    get ops() { return st.ops; },
    genesis,
    get head() { return st.head; },
    get canUndo() { return st.undo.length > 0; },
    get canRedo() { return st.redo.length > 0; },
    get undoTarget() { return st.undo.at(-1) ?? null; },
    get redoTarget() { return st.redo.at(-1) ?? null; },
    effectOf: (seq) => st.effect.get(seq) ?? null,

    apply: (patch, meta, aopts = {}) => serial(async () => {
      checkMeta(meta);
      checkPatchShape(patch);
      if (!patch.length) throw new OpLogError('empty patch');
      if (patch.every((o) => o.op === 'test' || o.op === 'absent')) throw new OpLogError('a patch of only test/absent ops changes nothing; not recorded');
      const ts = meta.ts ?? clock();
      const last = aopts.coalesce ? coalescible(patch, meta, aopts.coalesce.windowMs, ts) : null;
      if (last) {
        // replace the head op: step back to its before state (exact text), then record one op for the whole drag
        const saved = { text: st.text, data: st.data, specHash: st.specHash, head: st.head };
        st.text = applyDelta(st.text, last.text, 'inverse');
        st.data = parseData(st.text);
        st.specHash = last.before; st.head = last.prev;
        st.ops.pop(); untrack(st, last);
        try {
          const { newText, newData, inverse } = spliced(patch);
          return await commit('edit', { ...meta, ts }, structuredClone(patch), inverse, newText, newData, undefined, (last.coalesced ?? 1) + 1);
        } catch (e) {
          st.ops.push(last); st.effect.set(last.seq, 'applied'); st.undo.push(last.seq);
          Object.assign(st, saved);
          throw e;
        }
      }
      const { newText, newData, inverse } = spliced(patch), redo = [...st.redo];
      const op = await commit('edit', { ...meta, ts }, structuredClone(patch), inverse, newText, newData);
      redoOf.set(op.seq, redo);
      return op;
    }),

    drop: (seq) => serial(async () => {
      const last = st.ops.at(-1), redo = redoOf.get(seq);
      if (!last || last.seq !== seq || last.kind !== 'edit' || !redo || st.undo.at(-1) !== seq) return null;
      const text = applyDelta(st.text, last.text, 'inverse');
      st.data = parseData(text); st.text = text; st.specHash = last.before; st.head = last.prev;
      st.ops.pop(); untrack(st, last); st.redo.push(...redo); redoOf.delete(seq);
      return last;
    }),

    undo: (meta) => serial(async () => {
      checkMeta(meta);
      const t = st.undo.at(-1);
      if (t === undefined) return null;
      const target = st.ops[t - 1] as Operation;
      const { doc: next } = applyPatch(st.data, target.inverse);
      const newText = applyDelta(st.text, target.text, 'inverse');
      const newData = parseData(newText);
      if (!jsonEqual(newData, next)) throw new OpLogError(`undo of op ${t}: text and patch disagree`);
      return commit('undo', meta, structuredClone(target.inverse), invertPatch(st.data, target.inverse), newText, newData, t);
    }),

    redo: (meta) => serial(async () => {
      checkMeta(meta);
      const t = st.redo.at(-1);
      if (t === undefined) return null;
      const target = st.ops[t - 1] as Operation;
      const { doc: next } = applyPatch(st.data, target.patch);
      const newText = applyDelta(st.text, target.text, 'forward');
      const newData = parseData(newText);
      if (!jsonEqual(newData, next)) throw new OpLogError(`redo of op ${t}: text and patch disagree`);
      return commit('redo', meta, structuredClone(target.patch), invertPatch(st.data, target.patch), newText, newData, t);
    }),

    revert: (seq, meta) => serial(async () => {
      checkMeta(meta);
      const blocker = revertBlocker(st, seq);
      if (blocker) throw new OpLogError(blocker);
      const target = st.ops[seq - 1] as Operation;
      let r;
      try { r = spliced(target.inverse); } catch (err) { throw new OpLogError(`revert of op ${seq} conflicts with later edits: ${(err as Error).message}`); }
      return commit('revert', meta, structuredClone(target.inverse), r.inverse, r.newText, r.newData, seq);
    }),

    toJSONL: () => [genesis, ...st.ops].map((o) => canonicalJson(o)).join('\n') + '\n',
  };
  return log;
}

/** Verify the hash chain of a genesis + ops sequence (hashes and links only, no text). */
export async function verifyChain(genesis: Genesis, ops: readonly Operation[]): Promise<{ ok: boolean; errors: string[] }> {
  const errors: string[] = [];
  if ((await hashRecord(genesis)) !== genesis.hash) errors.push('genesis: hash mismatch');
  let prev = genesis.hash;
  ops.forEach((op, i) => {
    if (op.seq !== i + 1) errors.push(`op ${i + 1}: seq ${op.seq}`);
    if (op.prev !== prev) errors.push(`op ${op.seq}: prev does not link to the previous hash`);
    prev = op.hash;
  });
  const hashes = await Promise.all(ops.map((op) => hashRecord(op)));
  hashes.forEach((h, i) => { if (h !== ops[i]!.hash) errors.push(`op ${ops[i]!.seq}: hash mismatch`); });
  return { ok: errors.length === 0, errors };
}

const same = (a: unknown, b: unknown): boolean => canonicalJson(a ?? null) === canonicalJson(b ?? null);

/**
 * Replay a JSONL log. Verifies the chain; applies every text delta and checks text and spec hashes; and re-derives,
 * instead of trusting, every recorded field: the patch must reproduce the text change, the inverse, invalidations
 * and (with a registry or validator) the validation must equal their recomputation, actors and agent reasons must
 * follow the rules, and undo/redo/revert records must match the stacks and op effects. `expectHead` (e.g. from a
 * RunRecord) detects truncation and resealing. Returns a live log positioned at the end.
 */
export async function replayJSONL(jsonl: string, opts: OpLogOptions & { text?: string; expectHead?: string } = {}): Promise<{ ok: boolean; errors: string[]; log: OpLog | null }> {
  const lines = jsonl.split('\n').filter((l) => l.trim());
  const errors: string[] = [];
  let genesis: Genesis;
  let ops: Operation[];
  try {
    genesis = JSON.parse(lines[0] ?? 'null') as Genesis;
    ops = lines.slice(1).map((l) => JSON.parse(l) as Operation);
  } catch (e) { return { ok: false, errors: [`JSONL: ${(e as Error).message}`], log: null }; }
  if (!genesis || genesis.kind !== 'genesis' || genesis.schema !== OPLOG_SCHEMA) return { ok: false, errors: [`first line is not an ${OPLOG_SCHEMA} genesis record`], log: null };
  const chain = await verifyChain(genesis, ops);
  errors.push(...chain.errors);
  const text0 = genesis.text ?? opts.text;
  if (text0 === undefined) return { ok: false, errors: [...errors, 'genesis has no text and none was given'], log: null };
  if ((await sha256Hex(text0)) !== genesis.textHash) errors.push('genesis: text hash mismatch');
  let data: unknown;
  try { data = parseData(text0); } catch (e) { return { ok: false, errors: [...errors, (e as Error).message], log: null }; }
  if ((await specHash(data)) !== genesis.specHash) errors.push('genesis: spec hash mismatch');
  const validate = opts.registry || opts.validate ? makeValidator(opts) : null;
  const st = newInternal(text0, data, genesis.specHash, genesis.hash);
  for (const op of ops) {
    try {
      checkMeta({ actor: op.actor, ...(op.reason !== undefined ? { reason: op.reason } : {}) });
      checkPatchShape(op.patch);
      if (op.before !== st.specHash) throw new Error('before hash does not match the replayed spec');
      // kind / target consistency against the stacks and effects rebuilt so far
      const target = op.target !== undefined ? st.ops[op.target - 1] : undefined;
      if (op.kind === 'edit') { if (op.target !== undefined) throw new Error('an edit has no target'); }
      else if (!target) throw new Error(`${op.kind} without a valid target`);
      else if (op.kind === 'undo') {
        if (st.undo.at(-1) !== op.target) throw new Error(`undo target ${op.target} is not the top of the undo stack`);
        if (!same(op.patch, target.inverse)) throw new Error('undo patch is not the inverse of its target');
      } else if (op.kind === 'redo') {
        if (st.redo.at(-1) !== op.target) throw new Error(`redo target ${op.target} is not the top of the redo stack`);
        if (!same(op.patch, target.patch)) throw new Error('redo patch is not the patch of its target');
      } else if (op.kind === 'revert') {
        const blocker = revertBlocker(st, target.seq);
        if (blocker) throw new Error(`revert target: ${blocker}`);
        if (!same(op.patch, target.inverse)) throw new Error('revert patch is not the inverse of its target');
      } else throw new Error(`unknown kind ${String(op.kind)}`);
      const text = applyDelta(st.text, op.text, 'forward');
      if ((await sha256Hex(text)) !== op.textHash) throw new Error('text hash mismatch');
      const next = parseData(text);
      if (!jsonEqual(applyPatch(st.data, op.patch).doc, next)) throw new Error('patch does not reproduce the text change');
      if (!same(op.inverse, invertPatch(st.data, op.patch))) throw new Error('recorded inverse differs from the recomputed inverse');
      if (!same(op.invalidates, invalidationsFor(op.patch, st.data, next))) throw new Error('recorded invalidations differ from the recomputed ones');
      if (validate && !same(op.validation, validate(next))) throw new Error('recorded validation differs from the recomputed validation');
      const h = await specHash(next);
      if (h !== op.after) throw new Error('after hash mismatch');
      st.text = text; st.data = next; st.specHash = h; st.head = op.hash;
      st.ops.push(op);
      track(st, op);
    } catch (e) {
      errors.push(`op ${op.seq}: ${(e as Error).message}`);
      break;
    }
  }
  if (opts.expectHead !== undefined && st.head !== opts.expectHead) errors.push(`head ${st.head.slice(0, 12)}... is not the expected head ${opts.expectHead.slice(0, 12)}... (truncated or rewritten log)`);
  return { ok: errors.length === 0, errors, log: errors.length ? null : wrap(st, genesis, opts) };
}

/**
 * The log of a model whose text is brought to another format: every text it passes through is converted, and each
 * operation leads from one converted text to the next, so Undo and Redo work as before. `convert` gives the same text
 * for the same text. `diff`: patch between two data, for edits whose own patch does not fit the new form. Throws when
 * the log is damaged or an operation does not fit; the model itself does not need its log.
 */
export async function convertLog(jsonl: string, convert: (text: string) => string, diff: (a: unknown, b: unknown) => JsonPatchOp[], opts: OpLogOptions = {}): Promise<OpLog> {
  const [genesis, ...ops] = jsonl.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as unknown) as [Genesis, ...Operation[]];
  if (genesis?.kind !== 'genesis' || genesis.schema !== OPLOG_SCHEMA || genesis.text === undefined) throw new OpLogError('the log does not hold the text it starts from');
  const chain = await verifyChain(genesis, ops);
  if (!chain.ok || (await sha256Hex(genesis.text)) !== genesis.textHash) throw new OpLogError(chain.errors[0] ?? 'genesis: text hash mismatch');
  // Undo and Redo come back to texts that were there before
  const done = new Map<string, { text: string; data: unknown }>();
  const made = (hash: string, text: string) => { let r = done.get(hash); if (!r) { const t = convert(text); done.set(hash, (r = { text: t, data: parseData(t) })); } return r; };
  let was = genesis.text;
  const first = made(genesis.textHash, was), start = await makeGenesis(first.text, first.data, genesis.ts, true), st = newInternal(first.text, first.data, start.specHash, start.hash), validate = makeValidator(opts);
  const leads = (patch: JsonPatchOp[], to: unknown): boolean => { try { return jsonEqual(applyPatch(st.data, patch).doc, to); } catch { return false; } };
  for (const op of ops) {
    checkMeta({ actor: op.actor, ...(op.reason !== undefined ? { reason: op.reason } : {}) });
    was = applyDelta(was, op.text, 'forward');
    if ((await sha256Hex(was)) !== op.textHash) throw new OpLogError(`op ${op.seq}: text hash mismatch`);
    const target = op.target !== undefined ? st.ops[op.target - 1] : undefined, to = made(op.textHash, was);
    if (op.kind === 'edit' ? op.target !== undefined : !target || (op.kind === 'undo' && st.undo.at(-1) !== op.target) || (op.kind === 'redo' && st.redo.at(-1) !== op.target) || (op.kind === 'revert' && revertBlocker(st, target.seq) !== null)) throw new OpLogError(`op ${op.seq}: ${op.kind} without a valid target`);
    const patch = op.kind === 'edit' ? (leads(op.patch, to.data) ? op.patch : diff(st.data, to.data)) : structuredClone(op.kind === 'redo' ? target!.patch : target!.inverse);
    if (!leads(patch, to.data)) throw new OpLogError(`op ${op.seq}: does not fit the new format`);
    await append(st, op.kind, { actor: op.actor, ...(op.reason !== undefined ? { reason: op.reason } : {}), ts: op.ts }, patch, invertPatch(st.data, patch), validate(to.data), to.text, to.data, op.target, op.coalesced);
  }
  return wrap(st, start, opts);
}
