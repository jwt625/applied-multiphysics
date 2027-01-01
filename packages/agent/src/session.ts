// SPDX-License-Identifier: GPL-3.0-or-later
// Agent session: the tool API over the host's operation log (DevLog-001 A4, A11; R5 s.4.2). The UI and the agent are
// two clients of the same OpLog instance, so every agent edit is an ordinary operation (actor `agent:<session>`,
// reason required) in the same timeline, undoable and revertible by the user (D3: no approval gate).
// Navigation calls go to the NavigationHost and a visible trail; runs are recorded as side effects (not undoable).
// Every string derived from the spec, the logs, results or memory is returned inside an untrusted block (S5).

import {
  keysOf, getAt, schemaAt, specHash, isoNow, parseEntityId, REG_KINDS, ENTITY_LIST,
  type OpLog, type Registry, type BuiltGeometry, type JsonPatchOp, type PathKey,
  resultNodes,
} from '@amp/spec';
import { TOOL_INPUTS, NAV_TOOLS, type ToolName, type ToolInput } from './tools/schemas.ts';
import { toolText, structuredIssues, TrustBoundaryError } from './untrusted.ts';
import { NavTrail, type NavigationHost } from './nav.ts';
import { ResultsStore, type StudyRunner, type StudyOutcome } from './runner.ts';
import type { ResultsHost, ResultsTableJson, DatasetValuesJson } from './results.ts';
import { MemoryStore } from './memory/store.ts';
import { containsSecret } from './secrets.ts';
import type { EditPatch, ModelEditor, SweepAxisDef, TreeOp } from './edits.ts';

const enc = new TextEncoder();
import type { ImageBlock, TextBlock } from './provider/types.ts';

export interface ToolOutput { content: Array<TextBlock | ImageBlock>; isError: boolean }

export interface SideEffect { seq: number; ts: string; actor: string; kind: 'run'; study: string; ok: boolean; specHash: string; turn?: number; /** spec op count when the run ended (ops after it: log.ops.slice(opSeq)) */ opSeq?: number }

export interface TimelineRow {
  ts: string;
  source: 'spec' | 'memory' | 'nav' | 'run';
  seq: number;
  actor: string;
  kind: string;
  reason?: string;
  /** spec: invalidated artifacts; memory: file; nav: tool; run: study. */
  detail?: string;
}

export interface AgentSessionOptions {
  log: OpLog;
  registry: Registry;
  memory: MemoryStore;
  nav: NavigationHost;
  runner?: StudyRunner;
  /** Results values for evaluate / get_table (lane R3); absent: those tools report no_results_host. */
  results?: ResultsHost;
  /** Built geometry (entity table + the canonical @amp/geom resolver), for list_entities and selection checks. */
  geometry?: () => BuiltGeometry | null;
  sessionId?: string;
  clock?: () => string;
  /** Secrets that must never enter the spec, the logs, memory or the trail (KeyStore.forbidden). */
  forbidden?: () => readonly string[];
  /** Largest single read (default MAX_READ_BYTES); tests lower it to exercise paging. */
  maxReadBytes?: number;
  /** Tree and sweep patch builders (edit_tree, define_sweep); absent: those tools report <tool>_unavailable. */
  editor?: ModelEditor;
}

/** Bounds on tool input before parsing (audit S5: a 2,000-deep value made zod throw RangeError). */
const MAX_INPUT_DEPTH = 64;
const MAX_INPUT_BYTES = 1_000_000;

function depthOf(x: unknown): number {
  let max = 0;
  const stack: Array<[unknown, number]> = [[x, 0]];
  while (stack.length) {
    const [v, d] = stack.pop()!;
    if (d > max) max = d;
    if (d > MAX_INPUT_DEPTH) return d;
    if (v && typeof v === 'object') for (const c of Object.values(v as Record<string, unknown>)) stack.push([c, d + 1]);
  }
  return max;
}

/** Largest read returned in one tool result (bytes); larger specs are paged, larger values refused with a hint. */
export const MAX_READ_BYTES = 60_000;
/** schema_at returns a compact summary for the root and for schemas above this size (audit S6). */
export const MAX_SCHEMA_BYTES = 8_000;

/** One-level summary of a JSON Schema: property names with short types, required keys, union variants. */
export function summarizeSchema(s: unknown): unknown {
  const short = (v: unknown): string => {
    const o = (v ?? {}) as Record<string, unknown>;
    if (typeof o.$ref === 'string') return `ref ${o.$ref.replace('#/$defs/', '')}`;
    if (o.const !== undefined) return `const ${JSON.stringify(o.const)}`;
    if (Array.isArray(o.enum)) return `enum ${o.enum.length}`;
    const u = (o.oneOf ?? o.anyOf) as unknown[] | undefined;
    if (Array.isArray(u)) return `union of ${u.length}`;
    if (o.type === 'array') return `array of ${short(o.items)}`;
    return typeof o.type === 'string' ? o.type : 'any';
  };
  const o = (s ?? {}) as Record<string, unknown>;
  const u = (o.oneOf ?? o.anyOf) as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(u)) {
    return { union: u.map((v) => {
      const t = (v.properties as Record<string, Record<string, unknown>> | undefined)?.type;
      return t?.const !== undefined ? { type: t.const } : short(v);
    }) };
  }
  const props = o.properties as Record<string, unknown> | undefined;
  return {
    type: o.type ?? null,
    ...(props ? { properties: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, short(v)])) } : {}),
    ...(Array.isArray(o.required) ? { required: o.required } : {}),
    ...(o.type === 'array' ? { items: short(o.items) } : {}),
    ...(o.additionalProperties && typeof o.additionalProperties === 'object' ? { values: short(o.additionalProperties) } : {}),
  };
}

const ok = (trusted: Record<string, unknown>, untrusted?: { data: unknown; source: string }): ToolOutput => ({ content: [{ type: 'text', text: toolText({ ok: true, ...trusted }, untrusted) }], isError: false });
const fail = (code: string, detail?: unknown, source = 'error'): ToolOutput => ({ content: [{ type: 'text', text: toolText({ ok: false, error: code }, detail === undefined ? undefined : { data: detail, source }) }], isError: true });

function newSessionId(): string {
  const b = new Uint8Array(6);
  globalThis.crypto.getRandomValues(b);
  return `s-${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export class AgentSession {
  readonly id: string;
  readonly actor: `agent:${string}`;
  readonly log: OpLog;
  readonly registry: Registry;
  readonly memory: MemoryStore;
  readonly nav: NavigationHost;
  readonly trail: NavTrail;
  readonly results = new ResultsStore();
  readonly sideEffects: SideEffect[] = [];
  /** Spec op seqs and memory op seqs made by this session, per agent turn. */
  readonly turnOps = new Map<number, { spec: number[]; memory: number[] }>();
  turn = 0;
  private runner: StudyRunner | undefined;
  private resultsHost: ResultsHost | undefined;
  private geometry: () => BuiltGeometry | null;
  private clock: () => string;
  private forbidden: () => readonly string[];
  private maxReadBytes: number;
  private editor: ModelEditor | undefined;

  constructor(o: AgentSessionOptions) {
    this.id = o.sessionId ?? newSessionId();
    this.actor = `agent:${this.id}`;
    this.log = o.log; this.registry = o.registry; this.memory = o.memory; this.nav = o.nav;
    this.runner = o.runner;
    this.resultsHost = o.results;
    this.geometry = o.geometry ?? (() => null);
    this.clock = o.clock ?? (() => isoNow());
    this.forbidden = o.forbidden ?? (() => []);
    this.maxReadBytes = o.maxReadBytes ?? MAX_READ_BYTES;
    this.editor = o.editor;
    this.trail = new NavTrail(this.clock);
  }

  private mark(kind: 'spec' | 'memory', seq: number): void {
    const t = this.turnOps.get(this.turn) ?? { spec: [], memory: [] };
    t[kind].push(seq);
    this.turnOps.set(this.turn, t);
  }

  /** Physics types in the current spec (for memory recall). */
  physicsTypes(): string[] {
    const p = (this.log.data as { physics?: Array<{ type?: unknown }> }).physics ?? [];
    return [...new Set(p.map((x) => x.type).filter((t): t is string => typeof t === 'string'))];
  }

  /** One merged, time-ordered view of spec ops, memory ops, navigation and runs (for the L5 timeline). */
  timeline(): TimelineRow[] {
    const rows: TimelineRow[] = [
      ...this.log.ops.map((o): TimelineRow => ({ ts: o.ts, source: 'spec', seq: o.seq, actor: o.actor, kind: o.kind, ...(o.reason ? { reason: o.reason } : {}), detail: o.invalidates.join(',') })),
      ...this.memory.ops.map((o): TimelineRow => ({ ts: o.ts, source: 'memory', seq: o.seq, actor: o.actor, kind: o.kind, ...(o.reason ? { reason: o.reason } : {}), detail: o.file })),
      ...this.trail.entries.map((e): TimelineRow => ({ ts: e.ts, source: 'nav', seq: e.seq, actor: e.actor, kind: e.tool })),
      ...this.sideEffects.map((s): TimelineRow => ({ ts: s.ts, source: 'run', seq: s.seq, actor: s.actor, kind: s.ok ? 'run' : 'run-failed', detail: s.study })),
    ];
    return rows.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  }

  /** Revert every spec and memory op of one agent turn, newest first (UI "revert turn"). Stops at the first conflict. */
  async revertTurn(turn: number, meta: { actor: 'user' | `agent:${string}`; reason?: string } = { actor: 'user', reason: `revert agent turn ${turn}` }): Promise<{ reverted: number; error?: string }> {
    const t = this.turnOps.get(turn);
    if (!t) return { reverted: 0 };
    let n = 0;
    try {
      // undo when the op is the top of the undo stack (restores the YAML text byte for byte, comments included);
      // revert otherwise (guarded inverse by splice; comments of removed blocks are not restored, DevLog-003 s.6)
      for (const seq of [...t.spec].reverse()) {
        if (this.log.effectOf(seq) !== 'applied') continue;
        if (this.log.undoTarget === seq) await this.log.undo(meta); else await this.log.revert(seq, meta);
        n++;
      }
      for (const seq of [...t.memory].reverse()) if (this.memory.effectOf(seq) === 'applied') { await this.memory.revert(seq, meta); n++; }
    } catch (e) { return { reverted: n, error: (e as Error).message }; }
    return { reverted: n };
  }

  /** True when a value carries the key or a credential-shaped token. */
  containsSecret(x: unknown): boolean { return containsSecret(x, this.forbidden()); }

  /** Memory files whose last view in the model context was cut (a rewrite needs a full memory_read first). */
  readonly partialMemory = new Set<string>();
  /** Set while only part of the spec YAML was read through get_spec pages (whole-spec replace refused). */
  private specPartial = false;

  /** Execute one tool call. Never throws: every failure, including an internal exception, is an error result. */
  async execute(name: string, input: unknown, signal?: AbortSignal): Promise<ToolOutput> {
    if (!Object.hasOwn(TOOL_INPUTS, name)) return fail('unknown_tool');
    const tn = name as ToolName;
    let navArgs: Record<string, unknown> | null = null;
    let navOk = false;
    try {
      // bounds first (cheap, iterative), then the secret scan, so a secret in any argument is never stored anywhere
      if (depthOf(input) > MAX_INPUT_DEPTH) return fail('input_too_deep');
      if (JSON.stringify(input ?? null).length > MAX_INPUT_BYTES) return fail('input_too_large');
      if (this.containsSecret(input)) return fail('refused_secret');
      const parsed = TOOL_INPUTS[tn].safeParse(input);
      if (!parsed.success) return fail('invalid_input', parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })), 'input-validation');
      if (NAV_TOOLS.has(tn)) navArgs = parsed.data as Record<string, unknown>;
      const out = await this.dispatch(tn, parsed.data as never, signal);
      navOk = !out.isError;
      return out;
    } catch (e) {
      if (e instanceof TrustBoundaryError) return fail('internal_trust_boundary');
      return fail('tool_failed', { message: e instanceof Error ? e.message : String(e) }, `${tn}-error`);
    } finally {
      // recorded even when the host threw (audit M3): the UI may have changed
      if (navArgs) this.trail.record({ actor: this.actor, tool: tn, args: navArgs, ok: navOk, turn: this.turn });
    }
  }

  private resolves(pointer: string): boolean {
    try { keysOf(this.log.data, pointer); return true; } catch { return false; }
  }

  private async dispatch<N extends ToolName>(name: N, a: ToolInput<N>, signal?: AbortSignal): Promise<ToolOutput> {
    const meta = (reason: string) => ({ actor: this.actor, reason });
    switch (name) {
      case 'apply_ops': {
        const x = a as ToolInput<'apply_ops'>;
        if (this.specPartial && x.ops.some((o) => o.path === '' || ('from' in o && o.from === ''))) return fail('read_full_spec_first');
        let op;
        try { op = await this.log.apply(x.ops as JsonPatchOp[], meta(x.reason)); }
        catch (e) { return fail('patch_failed', { message: (e as Error).message }, 'oplog-error'); }
        this.mark('spec', op.seq);
        const v = structuredIssues(this.log.data, this.registry);
        return ok({ seq: op.seq, valid: v.ok, issueCount: v.count, invalidates: op.invalidates }, v.count ? { data: { issues: v.issues }, source: 'validation' } : undefined);
      }
      case 'edit_tree': {
        const x = a as ToolInput<'edit_tree'>;
        if (!this.editor) return fail('edit_tree_unavailable');
        let op: TreeOp;
        if (x.op === 'add') {
          if (!x.parent || !x.type) return fail('missing_argument', { need: 'parent and type' }, 'input-validation');
          op = { op: 'add', parent: x.parent, type: x.type, ...(x.id ? { id: x.id } : {}), ...(x.from ? { from: x.from } : {}), ...(x.to ? { to: x.to } : {}), ...(x.settings ? { settings: x.settings } : {}) };
        } else {
          if (!x.pointer) return fail('missing_argument', { need: 'pointer' }, 'input-validation');
          if (x.op === 'rename') { if (!x.id) return fail('missing_argument', { need: 'id' }, 'input-validation'); op = { op: 'rename', pointer: x.pointer, id: x.id }; }
          else if (x.op === 'up' || x.op === 'down') op = { op: 'move', pointer: x.pointer, by: x.op === 'up' ? -1 : 1 };
          else if (x.op === 'select') { if (!x.ids) return fail('missing_argument', { need: 'ids' }, 'input-validation'); op = { op: 'select', pointer: x.pointer, set: x.ids }; }
          else if (x.op === 'rows') { if (!x.rows) return fail('missing_argument', { need: 'rows' }, 'input-validation'); op = { op: 'rows', pointer: x.pointer, rows: x.rows }; }
          else if (x.op === 'set') { if (!x.settings) return fail('missing_argument', { need: 'settings' }, 'input-validation'); op = { op: 'set', pointer: x.pointer, settings: x.settings }; }
          else if (x.op === 'toggle') op = { op: 'toggle', pointer: x.pointer };
          else op = x.op === 'delete' ? { op: 'delete', pointer: x.pointer } : { op: 'duplicate', pointer: x.pointer, ...(x.id ? { id: x.id } : {}) };
        }
        await this.editor.prepare?.(op);
        const r = this.editor.treeOp(this.log.data, op);
        if (!r.ok) {
          const choices = op.op === 'add' && this.editor.addChoices ? this.editor.addChoices(this.log.data, op.parent) : null;
          return fail('refused', { reason: r.reason, ...(choices ? { types: choices } : {}) }, 'edit');
        }
        return this.applyEdit(r, x.reason);
      }
      case 'define_sweep': {
        const x = a as ToolInput<'define_sweep'>;
        const ed = this.editor;
        if (!ed) return fail('define_sweep_unavailable');
        let r: EditPatch;
        if (x.remove) r = ed.sweepRemove(this.log.data, x.id);
        else {
          if (!x.study || !x.axes?.length) return fail('missing_argument', { need: 'study and axes' }, 'input-validation');
          const axes: SweepAxisDef[] = [];
          for (const [i, ax] of x.axes.entries()) {
            const values = ax.values ?? [];
            const range = ax.start !== undefined || ax.stop !== undefined || ax.n !== undefined;
            if (values.length && range) return fail('values_or_range', { axis: i + 1, hint: 'give values, or start, stop and n' }, 'input-validation');
            axes.push({ param: ax.param, mode: values.length ? 'values' : 'range', values, start: ax.start ?? '', stop: ax.stop ?? '', n: ax.n ?? 0, unit: ax.unit ?? '' });
          }
          r = ed.sweepSet(this.log.data, { id: x.id, study: x.study, axes });
        }
        if (!r.ok) return fail('refused', { reason: r.reason }, 'edit');
        const out = await this.applyEdit(r, x.reason);
        if (!out.isError) {
          if (!x.remove) ed.chooseStudy?.(x.id);
          const def = x.remove ? null : ed.sweepGet(this.log.data, x.id);
          if (def) return { ...out, content: [...out.content, { type: 'text', text: toolText({ sweep: 'stored' }, { data: { sweep: def }, source: 'spec' }) }] };
        }
        return out;
      }
      case 'revert_op': {
        const x = a as ToolInput<'revert_op'>;
        try {
          if (x.log === 'memory') { const op = await this.memory.revert(x.seq, meta(x.reason)); this.mark('memory', op.seq); return ok({ log: 'memory', seq: op.seq, target: x.seq }); }
          const op = await this.log.revert(x.seq, meta(x.reason));
          this.mark('spec', op.seq);
          const v = structuredIssues(this.log.data, this.registry);
          return ok({ log: 'spec', seq: op.seq, target: x.seq, valid: v.ok, issueCount: v.count, invalidates: op.invalidates }, v.count ? { data: { issues: v.issues }, source: 'validation' } : undefined);
        } catch (e) { return fail('revert_failed', { message: (e as Error).message }, 'oplog-error'); }
      }
      case 'undo': {
        const x = a as ToolInput<'undo'>;
        try {
          if (x.log === 'memory') {
            const c = this.memory.undoCandidate();
            if (!c) return fail('nothing_to_undo');
            if (c.actor !== this.actor && !x.allow_other_actor) return fail('top_op_not_yours', { seq: c.seq, actor: c.actor, hint: 'use list_ops (log memory) and revert_op for your own op, or allow_other_actor when the user asked' }, 'memory-log');
            const op = await this.memory.undo(meta(x.reason));
            if (!op) return fail('nothing_to_undo');
            this.mark('memory', op.seq);
            return ok({ log: 'memory', seq: op.seq, target: op.target ?? null });
          }
          const top = this.log.undoTarget;
          if (top === null) return fail('nothing_to_undo');
          const topOp = this.log.ops[top - 1];
          if (topOp && topOp.actor !== this.actor && !x.allow_other_actor) return fail('top_op_not_yours', { seq: top, actor: topOp.actor, reason: topOp.reason ?? null, hint: 'use list_ops and revert_op for your own op, or allow_other_actor when the user asked to undo this' }, 'oplog');
          const op = await this.log.undo(meta(x.reason));
          if (!op) return fail('nothing_to_undo');
          this.mark('spec', op.seq);
          const target = this.log.ops[(op.target as number) - 1];
          return ok({ log: 'spec', seq: op.seq, target: op.target ?? null, targetBySelf: target?.actor === this.actor, invalidates: op.invalidates }, { data: { targetActor: target?.actor, targetReason: target?.reason ?? null }, source: 'oplog' });
        } catch (e) { return fail('undo_failed', { message: (e as Error).message }, 'oplog-error'); }
      }
      case 'redo': {
        const x = a as ToolInput<'redo'>;
        try {
          const op = await this.log.redo(meta(x.reason));
          if (!op) return fail('nothing_to_redo');
          this.mark('spec', op.seq);
          return ok({ seq: op.seq, target: op.target ?? null, invalidates: op.invalidates });
        } catch (e) { return fail('redo_failed', { message: (e as Error).message }, 'oplog-error'); }
      }
      case 'get_spec': {
        const x = a as ToolInput<'get_spec'>;
        if (x.pointer === undefined || x.pointer === '') {
          const text = this.log.text;
          const lines = text.split('\n');
          const bytes = enc.encode(text).length;
          if (bytes <= this.maxReadBytes && x.from_line === undefined && x.to_line === undefined) {
            this.specPartial = false;
            return ok({ format: 'yaml', complete: true, total_lines: lines.length, total_bytes: bytes }, { data: { yaml: text }, source: 'spec' });
          }
          // explicit pages of whole lines, never a silent cut (audit B2)
          const from = Math.max(1, x.from_line ?? 1);
          if (from > lines.length) return fail('line_out_of_range');
          let to = Math.min(lines.length, x.to_line ?? lines.length);
          let page = lines.slice(from - 1, to).join('\n');
          while (to > from && enc.encode(page).length > this.maxReadBytes) { to = from + Math.floor((to - from) / 2); page = lines.slice(from - 1, to).join('\n'); }
          const complete = from === 1 && to === lines.length;
          this.specPartial = !complete;
          return ok({ format: 'yaml', complete, from_line: from, to_line: to, total_lines: lines.length, total_bytes: bytes, next_from_line: to < lines.length ? to + 1 : null }, { data: { yaml: page }, source: 'spec' });
        }
        let keys: PathKey[];
        try { keys = keysOf(this.log.data, x.pointer); } catch (e) { return fail('pointer_not_found', { message: (e as Error).message }, 'pointer'); }
        const value = getAt(this.log.data, keys) ?? null;
        const vb = enc.encode(JSON.stringify(value)).length;
        if (vb > this.maxReadBytes) return fail('value_too_large', { total_bytes: vb, hint: 'read a deeper pointer, or get_spec with from_line/to_line' }, 'spec');
        return ok({ format: 'json', total_bytes: vb }, { data: { value }, source: 'spec' });
      }
      case 'schema_at': {
        const x = a as ToolInput<'schema_at'>;
        let data: unknown = this.log.data;
        let ptr = x.pointer;
        if (x.type !== undefined) {
          // place a stub element of the requested type so the registered union resolves
          const toks = ptr.split('/');
          const last = toks.pop();
          const parentPtr = toks.join('/');
          try {
            const pk = keysOf(data, parentPtr);
            const parent = getAt(data, pk);
            data = structuredClone(data);
            const p2 = getAt(data, pk);
            if (Array.isArray(parent) && Array.isArray(p2) && (last === '-' || last === undefined)) { p2.push({ type: x.type }); ptr = `${parentPtr}/${p2.length - 1}`; }
            else if (p2 && typeof p2 === 'object' && last !== undefined) {
              const k = keysOf(data, ptr);
              const node = getAt(data, k);
              if (node && typeof node === 'object') (node as Record<string, unknown>).type = x.type;
            }
          } catch (e) { return fail('pointer_not_found', { message: (e as Error).message }, 'pointer'); }
        }
        const r = schemaAt(this.registry, ptr, data);
        if (!r) return fail('no_schema');
        const bytes = enc.encode(JSON.stringify(r.json)).length;
        if (ptr === '' || bytes > MAX_SCHEMA_BYTES) {
          // compact summary instead of tens of kB (audit S6); a deeper pointer gives the full schema
          return ok({ summary: true, total_bytes: bytes, hint: 'narrow the pointer for the full schema' }, { data: { schema: summarizeSchema(r.json) }, source: 'schema' });
        }
        return ok({ summary: false, total_bytes: bytes }, { data: { schema: r.json }, source: 'schema' });
      }
      case 'list_entities': {
        const x = a as ToolInput<'list_entities'>;
        const kind = x.kind ?? 'all';
        const s = this.log.data as Record<string, unknown>;
        const arr = (k: string) => (Array.isArray(s[k]) ? (s[k] as Array<Record<string, unknown>>) : []);
        const out: Record<string, unknown> = {};
        const want = (k: string) => kind === 'all' || kind === k;
        if (want('params')) out.params = Object.keys((s.params as Record<string, unknown>) ?? {});
        if (want('features')) out.features = ((s.geometry as { features?: Array<Record<string, unknown>> } | undefined)?.features ?? []).map((f) => ({ id: f.id, type: f.type }));
        if (want('materials')) out.materials = arr('materials').map((m) => ({ id: m.id, ref: m.ref ?? null, select: m.select ?? [] }));
        if (want('physics')) out.physics = arr('physics').map((p) => ({ id: p.id, type: p.type, select: p.select ?? [], bcs: (Array.isArray(p.bcs) ? (p.bcs as Array<Record<string, unknown>>) : []).map((b) => ({ id: b.id, type: b.type, select: b.select ?? [] })) }));
        if (want('studies')) out.studies = arr('studies').map((t) => ({ id: t.id, type: t.type, physics: t.physics ?? [] }));
        if (want('results')) out.results = resultNodes(s.results).map((r) => ({ id: r.id, section: r.section, type: r.type, pointer: r.idPointer, data: r.node.data ?? null, expr: r.node.expr ?? null }));
        if (want('geometry')) {
          const t = this.geometry()?.table;
          out.geometry = t ? { domains: t.domains.map((e) => e.id), boundaries: t.boundaries.map((e) => e.id), edges: (t.edges ?? []).map((e) => e.id), points: (t.points ?? []).map((e) => e.id) } : 'unavailable: geometry not built yet';
        }
        if (want('types')) out.types = Object.fromEntries(REG_KINDS.map((k) => [k, this.registry.list(k).filter((r) => !r.planned).map((r) => ({ type: r.type, ...(r.for ? { for: r.for } : {}), ...(r.select ? { select: r.select } : {}), ...(r.description ? { description: r.description } : {}) }))]));
        return ok({ kind }, { data: out, source: 'spec' });
      }
      case 'list_ops': {
        const x = a as ToolInput<'list_ops'>;
        const n = x.limit ?? 10;
        if (x.log === 'memory') {
          const ops = this.memory.ops.slice(-n).reverse().map((o) => ({ seq: o.seq, ts: o.ts, actor: o.actor, kind: o.kind, target: o.target ?? null, reason: o.reason ?? null, effect: this.memory.effectOf(o.seq), file: o.file, bySelf: o.actor === this.actor }));
          return ok({ log: 'memory', total: this.memory.ops.length, shown: ops.length }, { data: { ops }, source: 'memory-log' });
        }
        const ops = this.log.ops.slice(-n).reverse().map((o) => ({ seq: o.seq, ts: o.ts, actor: o.actor, kind: o.kind, target: o.target ?? null, reason: o.reason ?? null, effect: this.log.effectOf(o.seq), paths: o.patch.filter((p) => p.op !== 'test' && p.op !== 'absent').map((p) => p.path), invalidates: o.invalidates, bySelf: o.actor === this.actor }));
        return ok({ log: 'spec', total: this.log.ops.length, shown: ops.length, canUndo: this.log.canUndo, canRedo: this.log.canRedo }, { data: { ops }, source: 'oplog' });
      }
      case 'get_run_record': {
        const x = a as ToolInput<'get_run_record'>;
        const r = this.results.get(x.study);
        if (!r) return fail('no_run');
        const stale = r.specHash !== (await specHash(this.log.data));
        if (!r.outcome.ok) return ok({ runOk: false, stale }, { data: { study: r.outcome.study, at: r.at, stage: r.outcome.stage, message: r.outcome.message }, source: 'run' });
        return ok({ runOk: true, stale }, { data: { study: r.outcome.study, at: r.at, run: r.outcome.solution.run }, source: 'run' });
      }
      case 'get_results_summary': {
        const x = a as ToolInput<'get_results_summary'>;
        const r = this.results.get(x.study);
        if (!r) return fail('no_run');
        return ok(await this.summaryTrusted(r.outcome, r.specHash), { data: this.summaryData(r.outcome), source: 'results' });
      }
      case 'run_study': {
        const x = a as ToolInput<'run_study'>;
        if (!this.runner) return fail('no_runner');
        const studies = ((this.log.data as { studies?: Array<{ id?: unknown }> }).studies ?? []).map((t) => t.id);
        // default (no study named): the host's chosen study when it is a study of the spec, else the first
        const chosen = this.runner.defaultStudy?.() ?? null;
        const study = x.study ?? (chosen !== null && studies.includes(chosen) ? chosen : typeof studies[0] === 'string' ? studies[0] : undefined);
        if (study === undefined) return fail('no_study', { studies }, 'spec');
        if (!studies.includes(study)) return fail('unknown_study', { study, studies }, 'spec');
        const h = await specHash(this.log.data);
        const ctl = new AbortController();
        const onAbort = () => ctl.abort();
        signal?.addEventListener('abort', onAbort, { once: true });
        let outcome: StudyOutcome;
        try { outcome = await this.runner.run({ specText: this.log.text, studyId: study, signal: ctl.signal, oplogHead: this.log.head }); }
        catch (e) { outcome = { ok: false, study, stage: 'runner', message: (e as Error).message }; }
        finally { signal?.removeEventListener('abort', onAbort); }
        const at = this.clock();
        this.results.set(outcome, h, at);
        this.sideEffects.push({ seq: this.sideEffects.length + 1, ts: at, actor: this.actor, kind: 'run', study, ok: outcome.ok, specHash: h, turn: this.turn, opSeq: this.log.ops.length });
        return { ...ok({ ...(x.study === undefined ? { study_default: true } : {}), ...(await this.summaryTrusted(outcome, h)) }, { data: this.summaryData(outcome), source: 'results' }), isError: !outcome.ok };
      }
      case 'evaluate': {
        const x = a as ToolInput<'evaluate'>;
        const host = this.resultsHost;
        if (!host) return fail('no_results_host');
        const nodes = resultNodes((this.log.data as { results?: unknown }).results);
        try {
          if (x.node !== undefined) {
            if (x.data !== undefined || x.kind !== undefined || x.over || x.from || x.to || x.at) return fail('node_or_adhoc', { hint: 'give node (a results node) or the ad hoc fields (data, kind, ...), not both' }, 'input-validation');
            const n = nodes.find((r) => r.id === x.node);
            if (!n) return fail('unknown_results_node', { node: x.node, nodes: nodes.map((r) => `${r.id}:${r.type}`) }, 'spec');
            if (n.section === 'datasets') {
              const r = await host.dataset(x.node, x.expr ?? null, { ...(x.unit ? { unit: x.unit } : {}), ...(x.step !== undefined ? { step: x.step } : {}) });
              if (r.value.error && !r.value.points.length) return fail('not_evaluated', { node: x.node, reason: r.value.error }, 'results');
              return ok({ stale: r.stale, study: r.study, kind: 'dataset', n: r.value.n, valuesGiven: r.value.values !== null }, { data: datasetView(r.value, x.max_points ?? 50), source: 'results' });
            }
            if (n.section === 'plots') return fail('not_an_evaluation', { node: x.node, hint: 'a plot group or plot item; evaluate its dataset with its expr, or show_plot' }, 'spec');
            if (x.expr !== undefined || x.unit !== undefined || x.max_points !== undefined) return fail('not_for_evaluation_nodes', { node: x.node, hint: 'expr, unit and max_points apply to datasets and ad hoc evaluations; an evaluation node uses its own expr and unit' }, 'input-validation');
            const tid = n.section === 'evaluations' && n.parent ? n.parent : x.node;
            const r = await host.table(tid);
            const only = n.section === 'evaluations' && n.parent ? x.node : null;
            const v = tableView(r.value, { item: only, step: x.step, from: 1, to: 50 });
            if (x.step !== undefined && !v.total && r.value.rows.length) return fail('step_not_in_table', { node: x.node, step: x.step, steps: [...new Set(r.value.rows.map((q) => q.step))] }, 'results');
            return ok({ stale: r.stale, study: r.study, kind: only ? 'item' : 'table', rows: v.total, shown: v.rows.length, notEvaluated: v.notEvaluated }, { data: v, source: 'results' });
          }
          if (!x.data || !x.kind) return fail('missing_target', { hint: 'give node, or data and kind (ad hoc)' }, 'input-validation');
          if ((x.from === undefined) !== (x.to === undefined)) return fail('cut_line_needs_from_and_to');
          if (!nodes.some((r) => r.section === 'datasets' && r.id === x.data)) return fail('unknown_dataset', { data: x.data, datasets: nodes.filter((r) => r.section === 'datasets').map((r) => `${r.id}:${r.type}`) }, 'spec');
          const r = await host.adhoc({
            data: x.data, kind: x.kind, ...(x.expr ? { expr: x.expr } : {}), ...(x.unit ? { unit: x.unit } : {}), ...(x.over ? { over: x.over } : {}), ...(x.method ? { method: x.method } : {}),
            ...(x.from ? { from: x.from, to: x.to! } : {}), ...(x.n !== undefined ? { n: x.n } : {}), ...(x.at ? { points: x.at } : {}), ...(x.step !== undefined ? { steps: x.step } : {}),
          });
          const v = tableView(r.value, { item: '__adhoc', step: undefined, from: 1, to: 50 });
          return ok({ stale: r.stale, study: r.study, kind: 'adhoc', rows: v.total, shown: v.rows.length, notEvaluated: v.notEvaluated, stored: false }, { data: v, source: 'results' });
        } catch (e) { return fail('evaluate_failed', { message: (e as Error).message }, 'results-error'); }
      }
      case 'get_table': {
        const x = a as ToolInput<'get_table'>;
        const host = this.resultsHost;
        if (!host) return fail('no_results_host');
        const n = resultNodes((this.log.data as { results?: unknown }).results).find((r) => r.id === x.table);
        if (!n || (n.section !== 'tables' && !(n.section === 'evaluations' && !n.parent))) return fail('unknown_table', { table: x.table }, 'spec');
        try {
          const r = await host.table(x.table);
          const from = x.from_row ?? 1, to = x.to_row ?? from + 49;
          if (to < from) return fail('row_range');
          const v = tableView(r.value, { item: null, step: undefined, from, to: Math.min(to, from + 199) });
          return ok({ stale: r.stale, study: r.study, total_rows: v.total, from_row: from, to_row: Math.min(to, v.total), next_from_row: Math.min(to, from + 199) < v.total ? Math.min(to, from + 199) + 1 : null, notEvaluated: v.notEvaluated }, { data: v, source: 'results' });
        } catch (e) { return fail('table_failed', { message: (e as Error).message }, 'results-error'); }
      }
      case 'show_plot': {
        const x = a as ToolInput<'show_plot'>;
        const n = resultNodes((this.log.data as { results?: unknown }).results).find((r) => r.id === x.plot);
        if (!n || n.section !== 'plots' || n.parent) return fail('unknown_plot', { plot: x.plot }, 'spec');
        if (!this.nav.showPlot) return fail('show_plot_unavailable');
        const r = await this.nav.showPlot(x.plot);
        return r.ok ? ok({ plot: x.plot, ...(r.message ? { notDrawn: r.message } : {}) }) : fail('ui_refused', { message: r.message ?? '' }, 'ui');
      }
      case 'focus_node':
      case 'open_settings': {
        const x = a as ToolInput<'open_settings'>;
        if (!this.resolves(x.pointer)) return fail('pointer_not_found');
        const r = name === 'focus_node' ? await this.nav.focusNode(x.pointer) : await this.nav.openSettings(x.pointer, x.field);
        return r.ok ? ok({}) : fail('ui_refused', { message: r.message ?? '' }, 'ui');
      }
      case 'highlight_selection': {
        const x = a as ToolInput<'highlight_selection'>;
        const feats = new Set(((this.log.data as { geometry?: { features?: Array<{ id?: unknown }> } }).geometry?.features ?? []).map((f) => f.id));
        const unknownFeature = x.ids.filter((id) => !(parseEntityId(id)?.features ?? ['']).every((f) => feats.has(f)));
        const g = this.geometry();
        const unknown = g ? x.ids.filter((id) => { const p = parseEntityId(id); if (!p) return true; const r = g.resolve(g.table, ENTITY_LIST[p.kind], [id]); return r.unknown.length > 0 || r.indices.length === 0; }) : [];
        if (unknownFeature.length || unknown.length) return fail('unknown_entities', { ids: [...new Set([...unknownFeature, ...unknown])] }, 'selection');
        const r = await this.nav.highlightSelection(x.ids, x.color);
        return r.ok ? ok({ count: x.ids.length }) : fail('ui_refused', { message: r.message ?? '' }, 'ui');
      }
      case 'set_camera': {
        const x = a as ToolInput<'set_camera'>;
        const req = x.kind === 'fit' ? { kind: 'fit' as const }
          : x.kind === 'preset' ? (x.preset ? { kind: 'preset' as const, preset: x.preset } : null)
          : (x.target ? { kind: 'look_at' as const, target: x.target as [number, number, number], ...(x.distance !== undefined ? { distance: x.distance } : {}), ...(x.preset ? { preset: x.preset } : {}) } : null);
        if (!req) return fail('missing_camera_argument');
        const r = await this.nav.setCamera(req);
        return r.ok ? ok(r.message ? { note: r.message } : {}) : fail('ui_refused', { message: r.message ?? '' }, 'ui');
      }
      case 'cancel_run': {
        if (!this.nav.cancelRun) return fail('cancel_run_unavailable');
        const r = await this.nav.cancelRun();
        return r.ok ? ok(r.message ? { note: r.message } : {}) : fail('ui_refused', { message: r.message ?? '' }, 'ui');
      }
      case 'select_sweep_point': {
        const x = a as ToolInput<'select_sweep_point'>;
        if (!this.nav.sweep || !this.nav.selectSweepPoint) return fail('select_sweep_point_unavailable');
        const before = this.nav.sweep();
        if (!before) return fail('no_sweep', { hint: 'run a parametric study first (run_study with the parametric study id, or Compute in the workbench)' }, 'ui');
        if (x.index !== undefined) {
          if (!before.points.some((p) => p.index === x.index)) return fail('no_sweep_point', { index: x.index, total: before.total }, 'ui');
          const r = await this.nav.selectSweepPoint(x.index);
          if (!r.ok) return fail('ui_refused', { message: r.message ?? '' }, 'ui');
        }
        const sw = this.nav.sweep() ?? before;
        return ok({ total: sw.total, done: sw.done, shown: sw.shown, ...(x.index !== undefined ? { selected: x.index } : {}) }, { data: sw, source: 'sweep' });
      }
      case 'probe': {
        const x = a as ToolInput<'probe'>;
        const n = this.nav;
        if (!n.probeAdd || !n.probeList || !n.probeRemove) return fail('probe_unavailable');
        if (x.action === 'add') {
          if (!x.at) return fail('missing_point', { hint: 'at: [x, y] or [x, y, z] in metres' }, 'input-validation');
          const at: [number, number, number] = [x.at[0]!, x.at[1]!, x.at[2] ?? 0];
          const r = await n.probeAdd(at);
          if (!r.ok || !r.probe) return fail('ui_refused', { message: r.message ?? '' }, 'ui');
          return ok({ n: r.probe.n, inside: r.probe.value !== null }, { data: r.probe, source: 'probe' });
        }
        if (x.action === 'remove' || x.action === 'clear') {
          if (x.action === 'remove' && x.n === undefined) return fail('missing_probe_number');
          const r = n.probeRemove(x.action === 'clear' ? 'all' : x.n!);
          if (!r.ok) return fail('ui_refused', { message: r.message ?? '' }, 'ui');
        }
        const rows = n.probeList();
        if (!rows) return fail('no_probe_table', { hint: 'open the results view (set_view_mode results) after a solve' }, 'ui');
        return ok({ count: rows.length }, { data: { probes: rows }, source: 'probe' });
      }
      case 'quick_view': {
        const x = a as ToolInput<'quick_view'>;
        if (!this.nav.quickView || !this.nav.setQuickView) return fail('quick_view_unavailable');
        const patch = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined));
        // a component for the shown field is checked here too (the view checks a requested field's components itself)
        if (x.component !== undefined && x.field === undefined) {
          const cur = this.nav.quickView();
          const n = cur ? cur.components.length : 0;
          const bad = cur && (n > 1 ? x.component < -1 || x.component >= n : x.component !== -1 && x.component !== 0);
          if (bad) return fail('component_out_of_range', { message: n > 1 ? `field ${cur.field ?? ''} has ${n} components: use -1 (magnitude) or 0 .. ${n - 1}` : `field ${cur.field ?? ''} is a scalar: no components`, components: cur.components }, 'input-validation');
        }
        if (Object.keys(patch).length) {
          const r = await this.nav.setQuickView(patch);
          if (!r.ok) return fail('ui_refused', { message: r.message ?? '', current: this.nav.quickView() }, 'ui');
        }
        const v = this.nav.quickView();
        if (!v) return fail('no_field_drawn', { hint: 'switch to results after a solve (set_view_mode results)' }, 'ui');
        return ok({ changed: Object.keys(patch) }, { data: v, source: 'view' });
      }
      case 'set_view_mode': {
        const x = a as ToolInput<'set_view_mode'>;
        const r = await this.nav.setViewMode(x.mode);
        return r.ok ? ok({ mode: x.mode }) : fail('ui_refused', { message: r.message ?? '' }, 'ui');
      }
      case 'screenshot': {
        const x = a as ToolInput<'screenshot'>;
        const s = await this.nav.screenshot(x.view);
        if (!s) return fail('screenshot_unavailable');
        return { content: [{ type: 'text', text: toolText({ ok: true, width: s.width ?? null, height: s.height ?? null }) }, { type: 'image', mediaType: s.mediaType, base64: s.base64 }], isError: false };
      }
      case 'memory_read': {
        const x = a as ToolInput<'memory_read'>;
        const t = this.memory.text(`${x.name}.md`);
        if (t === null) return fail('no_memory_file');
        this.partialMemory.delete(`${x.name}.md`);
        return ok({}, { data: { file: `${x.name}.md`, text: t }, source: 'memory' });
      }
      case 'memory_write': {
        const x = a as ToolInput<'memory_write'>;
        if (this.partialMemory.has(`${x.name}.md`)) return fail('read_full_memory_first', { hint: 'memory_read this file before rewriting it; your context showed it cut' }, 'memory');
        try {
          const op = await this.memory.write({ name: x.name, type: x.type, description: x.description, appliesWhen: x.applies_when ?? [], body: x.body }, meta(x.reason));
          this.mark('memory', op.seq);
          return ok({ log: 'memory', seq: op.seq, created: op.before === null });
        } catch (e) { return fail('memory_write_failed', { message: (e as Error).message }, 'memory-error'); }
      }
      case 'memory_delete': {
        const x = a as ToolInput<'memory_delete'>;
        try { const op = await this.memory.remove(x.name, meta(x.reason)); this.mark('memory', op.seq); return ok({ log: 'memory', seq: op.seq }); }
        catch (e) { return fail('memory_delete_failed', { message: (e as Error).message }, 'memory-error'); }
      }
    }
    return fail('unknown_tool');
  }

  /** Apply a built patch as one agent op (reason logged), with validation issues, like apply_ops. */
  private async applyEdit(r: Extract<EditPatch, { ok: true }>, reason: string): Promise<ToolOutput> {
    let op;
    try { op = await this.log.apply(r.patch, { actor: this.actor, reason }); }
    catch (e) { return fail('patch_failed', { message: (e as Error).message }, 'oplog-error'); }
    this.mark('spec', op.seq);
    const v = structuredIssues(this.log.data, this.registry);
    return ok({ seq: op.seq, valid: v.ok, issueCount: v.count, invalidates: op.invalidates }, { data: { id: r.id, pointer: r.pointer, ...(r.note ? { note: r.note } : {}), ...(v.count ? { issues: v.issues } : {}) }, source: 'edit' });
  }

  private async summaryTrusted(o: StudyOutcome, h: string): Promise<Record<string, unknown>> {
    const stale = h !== (await specHash(this.log.data));
    if (!o.ok) return { runOk: false, stale, ready: o.readiness?.ready ?? null };
    const g = o.gates ?? [];
    return {
      runOk: true, stale, ready: o.readiness?.ready ?? null,
      gatesPassed: g.filter((x) => x.pass === true).length,
      gatesFailed: g.filter((x) => x.pass === false).length,
      gatesPending: g.filter((x) => x.pass === 'pending' || x.pass === 'unavailable').length,
    };
  }

  private summaryData(o: StudyOutcome): unknown {
    if (!o.ok) return { study: o.study, stage: o.stage, message: o.message, readiness: o.readiness ?? null };
    return { study: o.study, scalars: o.solution.scalars, stats: o.solution.stats, timing_ms: o.solution.timing, readiness: o.readiness ?? null, gates: o.gates ?? [], steps: o.solution.steps ?? null };
  }
}

/** A table for the model: columns with units, rows as {column key: value}, per-cell errors and diagnostics. */
function tableView(t: ResultsTableJson, o: { item: string | null; step: number | 'first' | 'last' | undefined; from: number; to: number }): { id: string; group: string; label: string; columns: Array<{ key: string; name: string; unit: string; type?: string; expr?: string; point?: number[]; about: string }>; rows: Array<Record<string, unknown>>; total: number; notEvaluated: number; errors: string[] } {
  const keep = t.columns.map((c, i) => [c, i] as const).filter(([c]) => !o.item || c.kind !== 'item' || c.item === o.item);
  let rows = t.rows;
  if (o.step !== undefined && rows.length) {
    const want = o.step === 'first' ? rows[0]!.step : o.step === 'last' ? rows[rows.length - 1]!.step : o.step;
    rows = rows.filter((r) => r.step === want);
  }
  let notEvaluated = 0;
  const out = rows.slice(o.from - 1, o.to).map((r) => {
    const row: Record<string, unknown> = { step: r.step };
    const errs: Record<string, string> = {}, diag: Record<string, unknown> = {};
    for (const [c, i] of keep) {
      row[c.key] = r.cells[i] ?? null;
      const e = r.errors[i];
      if (e) { errs[c.key] = e; if (c.kind === 'item') notEvaluated++; }
      const m = r.meta[i];
      if (m && c.kind === 'item') diag[c.key] = Object.fromEntries(Object.entries(m as Record<string, unknown>).filter(([k]) => ['method', 'n', 'nOutside', 'nNaN', 'coverage', 'at', 'continuous', 'measure', 'si', 'siUnit'].includes(k)));
    }
    if (Object.keys(errs).length) row.not_evaluated = errs;
    if (Object.keys(diag).length) row.diagnostics = diag;
    return row;
  });
  return {
    id: t.id, group: t.group, label: t.label,
    columns: keep.map(([c]) => ({ key: c.key, name: c.name, unit: c.unit || '1', ...(c.type ? { type: c.type } : {}), ...(c.expr ? { expr: c.expr } : {}), ...(c.point ? { point: c.point } : {}), about: c.tip })),
    rows: out, total: rows.length, notEvaluated, errors: t.errors,
  };
}

/** Dataset values for the model: at most `max` points (evenly spaced, ends included), plus min / max of the values. */
function datasetView(d: DatasetValuesJson, max: number): Record<string, unknown> {
  const n = d.n;
  const idx: number[] = [];
  if (n <= max) for (let i = 0; i < n; i++) idx.push(i);
  else for (let k = 0; k < max; k++) idx.push(Math.round((k * (n - 1)) / (max - 1)));
  const fin = d.values ? d.values.map((v, i) => [v, i] as const).filter(([v]) => Number.isFinite(v)) : [];
  const ext = fin.length ? { min: fin.reduce((a, b) => (b[0] < a[0] ? b : a)), max: fin.reduce((a, b) => (b[0] > a[0] ? b : a)) } : null;
  return {
    id: d.id, type: d.type, n, unit: d.unit || '1', continuous: d.continuous, step: d.step, ...(d.stepValue !== null ? { stepValue: d.stepValue, stepUnit: d.stepUnit } : {}),
    ...(d.length !== undefined ? { length_m: d.length } : {}), ...(d.covered !== undefined ? { covered_m: d.covered } : {}),
    outside: d.outside.length, ...(d.error ? { error: d.error } : {}),
    ...(ext ? { min: { value: ext.min[0], at: d.points[ext.min[1]], ...(d.s ? { s: d.s[ext.min[1]] } : {}) }, max: { value: ext.max[0], at: d.points[ext.max[1]], ...(d.s ? { s: d.s[ext.max[1]] } : {}) } } : {}),
    shown: idx.length,
    points: idx.map((i) => ({ i, x: d.points[i], ...(d.s ? { s: d.s[i] } : {}), ...(d.values ? { value: Number.isFinite(d.values[i]!) ? d.values[i] : null } : {}) })),
  };
}
