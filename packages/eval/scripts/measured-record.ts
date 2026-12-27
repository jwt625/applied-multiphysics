// SPDX-License-Identifier: GPL-3.0-or-later
// Turns a CLI run of the measured-paper cases into eval/measured/<case>.json (amp-measured/0, DevLog-082 s.2).
//   node packages/eval/scripts/measured-record.ts --case MEAS-004[,MEAS-001]   run the case(s) and write the record(s)
//   node packages/eval/scripts/measured-record.ts --all                       every eval/cases/b/MEAS-*.yaml, one after the other
//   node packages/eval/scripts/measured-record.ts --from run.json             use a saved `cli.ts --case <ID> --json` output
// Text comes from the case file: label = quantity, note = note, and the top-level block
//   x-measured: {simple_formula: ..., known_issue: ..., unc: {<target id>: <half width in the target unit>}, later_findings: [{date, text}]}
// later_findings (optional): what was learned after the measured values were known. It never changes a value or a verdict, and it is only written when present.
//   paper_run: {folder: <attempt folder of the finished run of the paper>, sim: <model id>}
// paper_run (optional): a value that the harness cannot compute (pending) comes, with its verdict, from the comparison.json of that
// folder. Reference and gate must agree with the case file; the run command in the record then names both sources.
// Intermediate targets (no reference value and not graded) are left out. A run with an error or a timeout writes nothing.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { main } from '../src/cli.ts';

const ROOT = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

type Num = number | null;
interface SimRef { sim: string; params?: Record<string, number | string>; study?: string }
interface Tol { rel?: number; abs?: number; rule?: { type: string; range?: [number, number]; sign?: number } }
interface Ref { id?: string; metric_id?: string; quantity: string; value?: unknown; unit: string; tolerance: Tol; gate?: boolean; form: string; note?: string; spec?: unknown; extract?: { kind: string; targets?: Record<string, string> } }
export interface MeasuredCase { id: string; title: string; source?: { citation: string; doi?: string | null }; spec: unknown; references: Ref[]; 'x-measured'?: { simple_formula?: string | null; known_issue?: string | null; unc?: Record<string, number>; later_findings?: LaterFinding[]; paper_run?: PaperRun } }
export interface PaperRun { folder: string; sim: string }
export interface PaperRow { id: string; reference: Num; simulated: Num; gated: boolean; status: string }
export interface LaterFinding { date: string; text: string }
interface RunTarget { target: string; status: string; value?: unknown; reason?: string }
export interface CliRun { meta: { started_at: string; harness: string }; results: Array<{ case: string; status: string; reason?: string; peak_mb?: number; targets: RunTarget[] }> }
export interface MeasuredTarget { id: string; label: string; sim: string | null; params: Record<string, number | string>; study: string | null; unit: string; measured: Num; measured_unc: Num; reference: 'measured' | 'simulated_by_authors' | 'computed'; simulated: Num; error_rel: Num; limit: string; gated: boolean; status: 'pass' | 'fail' | 'info' | 'pending'; note: string | null }
export interface MeasuredRecord { schema: 'amp-measured/0'; case: string; sims: string[]; title: string; citation: string; doi: string | null; run: { date: string; command: string; harness: string; /** largest memory of the process, MB; absent in records made before 2026-12-27 */ peak_mb?: number }; targets: MeasuredTarget[]; simple_formula: string | null; known_issue: string | null; later_findings?: LaterFinding[] }

const tid = (r: Ref): string => r.id ?? r.metric_id ?? r.quantity;
const num = (v: unknown): Num => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isSim = (s: unknown): s is SimRef => !!s && typeof s === 'object' && typeof (s as SimRef).sim === 'string';
const simId = (p: string): string => basename(p, '.yaml');
const n4 = (x: number): string => String(Number(x.toPrecision(4)));

/** The limit in words, e.g. "3 %", "0.15 MHz", "0.892 to 5.575 dB/cm". */
export function limitText(t: Tol, unit: string): string {
  const u = unit === '1' ? '' : ` ${unit}`;
  const parts: string[] = [];
  if (t.rel !== undefined) parts.push(`${n4(100 * t.rel)} %`);
  if (t.abs !== undefined) parts.push(`${n4(t.abs)}${u}`);
  if (t.rule?.type === 'range' && t.rule.range) parts.push(`${n4(t.rule.range[0])} to ${n4(t.rule.range[1])}${u}`);
  if (t.rule?.type === 'sign') parts.push((t.rule.sign ?? 1) > 0 ? 'positive' : 'negative');
  if (!parts.length) throw new Error(`limit not expressible: ${JSON.stringify(t)}`);
  return parts.join(' or ');
}

/** Model of a target; a target computed from other targets gets their common model, or null when they use several. */
function modelOf(c: MeasuredCase, r: Ref, sims: Set<string>): { sim: string | null; params: Record<string, number | string>; study: string | null } {
  const one = (x: Ref): SimRef => {
    const s = x.spec ?? c.spec;
    if (typeof s === 'string') return { sim: s };
    if (isSim(s)) return s;
    if (s && typeof s === 'object' && (s as { status?: string }).status === 'pending') return { sim: '' };
    throw new Error(`${c.id} ${tid(x)}: the model is not a sims/ file`);
  };
  if (r.extract?.kind !== 'combine') {
    const s = one(r);
    if (!s.sim) return { sim: null, params: {}, study: null };
    sims.add(simId(s.sim));
    return { sim: simId(s.sim), params: s.params ?? {}, study: s.study ?? null };
  }
  const used = new Set<string>();
  for (const id of Object.values(r.extract.targets ?? {})) {
    const m = c.references.find((x) => x.metric_id === id || tid(x) === id);
    if (!m) throw new Error(`${c.id} ${tid(r)}: no target '${id}'`);
    const s = one(m);
    if (s.sim) { used.add(simId(s.sim)); sims.add(simId(s.sim)); }
  }
  return { sim: used.size === 1 ? [...used][0]! : null, params: {}, study: null };
}

export function buildRecord(c: MeasuredCase, run: CliRun, paperRows: PaperRow[] = []): MeasuredRecord {
  const res = run.results.find((x) => x.case === c.id);
  if (!res) throw new Error(`${c.id}: not in the run`);
  const bad = res.targets.filter((t) => !['pass', 'fail', 'info', 'pending'].includes(t.status));
  if (['error', 'timeout'].includes(res.status) || bad.length) throw new Error(`${c.id}: run ended with ${bad.map((t) => `${t.target}=${t.status}`).join(' ') || res.status}${res.reason ? ` (${res.reason})` : ''}`);
  if (!c.source?.citation) throw new Error(`${c.id}: source.citation missing`);
  const x = c['x-measured'] ?? {};
  if (x.paper_run && !paperRows.length) throw new Error(`${c.id}: no values in ${x.paper_run.folder}`);
  for (const l of x.later_findings ?? []) if (!/^\d{4}-\d{2}-\d{2}$/.test(l?.date) || typeof l.text !== 'string' || !l.text.trim()) throw new Error(`${c.id}: x-measured.later_findings needs an ISO date and a text`);
  const sims = new Set<string>();
  const targets: MeasuredTarget[] = [];
  const taken: boolean[] = [];   // for every value from the paper run: is it graded?
  const ids = new Set(c.references.map(tid));
  for (const k of Object.keys(x.unc ?? {})) if (!ids.has(k)) throw new Error(`${c.id}: x-measured.unc names no target '${k}'`);
  for (const r of c.references) {
    const id = tid(r), gated = r.gate !== false, measured = num(r.value);
    const m = modelOf(c, r, sims);
    if (measured === null && !gated) continue;
    const t = res.targets.find((y) => y.target === id);
    if (!t) throw new Error(`${c.id}: target '${id}' not in the run`);
    let simulated = num(t.value);
    let status = t.status as MeasuredTarget['status'];
    if (x.paper_run && status === 'pending') {
      const p = paperRows.find((y) => y.id === id);
      if (!p || p.simulated === null || p.reference !== measured || p.gated !== gated || !['pass', 'fail', 'info'].includes(p.status)) throw new Error(`${c.id} ${id}: the paper run has no matching value`);
      taken.push(gated); simulated = p.simulated; status = p.status as MeasuredTarget['status']; m.sim = x.paper_run.sim; sims.add(m.sim);
    }
    if (simulated === null && status !== 'pending') throw new Error(`${c.id} ${id}: ${status} without a value`);
    targets.push({
      id, label: r.quantity, ...m, unit: r.unit, measured, measured_unc: x.unc?.[id] ?? null,
      reference: r.form === 'paper_measured' ? 'measured' : r.form === 'paper_sim' ? 'simulated_by_authors' : 'computed',
      simulated, error_rel: simulated !== null && measured ? (simulated - measured) / Math.abs(measured) : null,
      limit: limitText(r.tolerance, r.unit), gated, status, note: r.note ?? null,
    });
  }
  return {
    schema: 'amp-measured/0', case: c.id, sims: [...sims].sort(), title: c.title, citation: c.source.citation, doi: c.source.doi ?? null,
    run: { date: run.meta.started_at, command: `node packages/eval/src/cli.ts --case ${c.id}${x.paper_run ? `; ${taken.some(Boolean) ? 'graded values' : 'values not computed by the case'}: node packages/eval/src/repro/cli.ts ${x.paper_run.folder.replace(/\/attempt-\d+$/, '')}/setup.yaml run` : ''}`, harness: run.meta.harness, ...(res.peak_mb !== undefined ? { peak_mb: res.peak_mb } : {}) },
    targets, simple_formula: x.simple_formula ?? null, known_issue: x.known_issue ?? null,
    ...(x.later_findings?.length ? { later_findings: x.later_findings.map(({ date, text }) => ({ date, text })) } : {}),
  };
}

/** Rows of the comparison that x-measured.paper_run names; [] when the case has none. */
export function readPaperRun(c: MeasuredCase): PaperRow[] {
  const f = c['x-measured']?.paper_run?.folder;
  return f ? (JSON.parse(readFileSync(join(ROOT, f, 'comparison.json'), 'utf8')) as { rows: PaperRow[] }).rows : [];
}

async function runCli(id: string): Promise<CliRun> {
  let buf = '';
  await main(['--case', id, '--json'], { out: (s) => { buf += s; }, err: (s) => { process.stderr.write(s); } });
  return JSON.parse(buf) as CliRun;
}

async function cli(argv: string[]): Promise<number> {
  const opt = (k: string): string | undefined => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; };
  const dir = join(ROOT, 'eval/cases/b'), out = join(ROOT, 'eval/measured');
  const from = opt('--from');
  const saved = from ? JSON.parse(readFileSync(from, 'utf8')) as CliRun : null;
  const ids = saved ? saved.results.map((r) => r.case) : argv.includes('--all')
    ? readdirSync(dir).filter((f) => /^MEAS-.*\.yaml$/.test(f)).map((f) => basename(f, '.yaml')).sort()
    : (opt('--case') ?? '').split(',').filter(Boolean);
  if (!ids.length || ids.some((i) => !/^MEAS-[A-Za-z0-9-]+$/.test(i))) { process.stderr.write('usage: measured-record.ts --case MEAS-NNN[,...] | --all | --from run.json\n'); return 1; }
  mkdirSync(out, { recursive: true });
  let code = 0;
  for (const id of ids) {
    try {
      const c = parse(readFileSync(join(dir, `${id}.yaml`), 'utf8')) as MeasuredCase;
      const rec = buildRecord(c, saved ?? await runCli(id), readPaperRun(c));
      writeFileSync(join(out, `${id}.json`), JSON.stringify(rec, null, 2) + '\n');
      const k = (s: string): number => rec.targets.filter((t) => t.status === s).length;
      process.stdout.write(`eval/measured/${id}.json  ${k('pass')} pass, ${k('fail')} miss, ${k('info')} info, ${k('pending')} pending\n`);
    } catch (e) { process.stderr.write(`${(e as Error).message}\n`); code = 1; }
  }
  return code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = 1;
  cli(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(`${(e as Error).stack ?? e}\n`); });
}
