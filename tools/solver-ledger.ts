// SPDX-License-Identifier: GPL-3.0-or-later
// Cost ledger of the library models: time per stage, size of the factors and peak memory of every study. The engine
// source is not changed: a load hook appends a few lines to its modules in memory, which replace functions by timed ones.
//   node tools/solver-ledger.ts run [--part 1/3] [--only id,id] [--mb 1700] [--minutes 15] [--for 90] [--again] [--file <jsonl>]
//   node tools/solver-ledger.ts one <id> <study> [--h 0.8] [--solver amg-pcg]            one study, one line of JSON; --solver replaces the one of the model
//   node tools/solver-ledger.ts bench <id> <study> [--runs 5] [--h 1] [--solver ...] [--save]     repeats, each in a new process
//   node tools/solver-ledger.ts grow <id> <study> --from 1 [--by 1.85] [--mb 7600] [--solver ...]     one step towards the largest size: at most
//     twice the unknowns, and only when the peak estimated from the steps before stays below --mb. Exit 3: go on, 4: estimate above --mb
//   node tools/solver-ledger.ts report [--file <jsonl>]                                  tables (Markdown)
// run skips what the file already holds; --for: no new study after so many seconds, exit 3 (start it again to go on);
// --again repeats the studies that were stopped or failed. Every study runs in its
// own process, so its peak memory is its own. A time belongs to one stage only, the innermost one.
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';
import { basename } from 'node:path';

const SELF = fileURLToPath(import.meta.url), ROOT = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2), mode = argv[0];
const opt = (k: string, d = ''): string => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv[i + 1] ?? ''; };
const FILE = opt('file', `${ROOT}DevLog/research/solver-ledger.jsonl`);
/** A sweep or a list of frequencies with more points than this runs at its first, middle and last one; the rest is scaled. */
const WHOLE = 4;
const STAGES = ['mesh', 'prepare', 'assemble', 'order', 'factor', 'trisolve', 'precond', 'iterate', 'eigen', 'solve', 'post', 'rest'] as const;
type Stage = (typeof STAGES)[number];
type Ms = Partial<Record<Stage, number>>;
interface Study { id: string; type: string; physics?: string[]; settings?: Record<string, unknown> }
export interface Row {
  id: string; study: string; type: string; dim?: number; axisym?: true; physics?: string[]; couplings?: string[]; inner?: string; h?: number;
  dof?: number | null; number?: string; solver?: string; kernels?: string; iterations?: number;
  /** largest factor by operations: unknowns, entries of L, operations (sum of squared column counts), largest front */
  n?: number; nnzL?: number; flops?: number; front?: number;
  factors?: number; solves?: number; points?: number; pointsRun?: number; scaled?: true;
  /** points run without a result; the others are scaled to all */
  refused?: string;
  /** ms per stage of all points, scaled when `scaled` */
  ms?: Ms; total_s?: number; run_s?: number; peak_mb?: number; mb_limit?: number; load?: number; date: string; error?: string; asked?: string; estimate_mb?: number;
  /** repeats alone on the machine: number, median, smallest and largest time of them */
  runs?: number; median_s?: number; min_s?: number; max_s?: number; load_start?: number;
}

// ------------------------------------------------------------------------------------------------ timed functions
interface Factored { n: number; nnzL: number; flops: number; maxFront: number }
const FN: Record<string, Stage> = {
  analyze: 'order', ndOrder: 'order', amdOrder: 'order', cellDissection: 'order', eliminationOrder: 'order', rcm: 'order',
  buildPattern: 'assemble', buildElementPattern: 'assemble', elementSlots: 'assemble', blockPattern: 'assemble', blockElementSlots: 'assemble', triangleSlots: 'assemble',
  cellPattern: 'assemble', cellBlockPattern: 'assemble', cellBlockSlots: 'assemble', facetSlots: 'assemble', restrict: 'assemble', eliminate: 'assemble',
  buildVectorModel: 'assemble', buildCell: 'assemble', buildDevice: 'assemble', csrMatMat: 'assemble', csrTranspose: 'assemble', toHcurlMesh: 'assemble',
  buildAMG: 'precond', buildAMGSA: 'precond', buildTwoLevel: 'precond', buildAMSReal: 'precond', buildPMGReal: 'precond', buildAMS: 'precond',
  pcg: 'iterate', gmres: 'iterate', pcgCsr: 'iterate',
  blockArnoldi: 'eigen', symmetricLanczos: 'eigen', shiftInvertEigen: 'eigen', shiftInvertEigenNs: 'eigen', complexShiftInvert: 'eigen', searchNear: 'eigen', hermitianEigen: 'eigen', checkWindow: 'eigen',
};
const many = (a: unknown[]): number => (Array.isArray(a[0]) && !(ArrayBuffer.isView(a[0])) ? (a[0] as unknown[]).length : Number(a[1]) || 1);
const CLASS: Record<string, Record<string, Stage>> = {
  SparseCholesky: { factor: 'factor', solve: 'trisolve', solveMany: 'trisolve' }, SupernodalLDLT: { factor: 'factor', solve: 'trisolve', solveMany: 'trisolve' },
  LDLT: { factor: 'factor', solve: 'trisolve', solveMany: 'trisolve' }, ComplexLDLT: { factor: 'factor', solve: 'trisolve' },
  ComplexSupernodalLDLT: { factor: 'factor', solve: 'trisolve' }, BlockedComplexLDLT: { factor: 'factor' },
  SparseLU: { factor: 'factor', solve: 'trisolve' }, FixedLU: { factor: 'factor', solve: 'trisolve' }, EnvelopeLU: { factor: 'factor', solve: 'trisolve' },
  SpdSolver: { pcg: 'iterate' }, TwoLevel: { factor: 'precond' }, DrivenSolver: { assemble: 'assemble' }, Wave2DSolver: { solve: 'rest' },
  DriftDiffusion: { assemble: 'assemble', assemblePoisson: 'assemble', edgeMobility: 'assemble', fieldMobility: 'assemble' }, RubberSolver: { evaluate: 'assemble' },
};

class Ledger {
  ms: Ms = {}; private stack: Array<{ s: Stage; name?: string }> = []; private t = performance.now();
  factors = new Map<string, { kernel: string; f: Factored | null; count: number; complex: boolean }>(); solves = 0; orders = 0;
  private tick(): void { const now = performance.now(), s = this.stack.at(-1)?.s ?? 'rest'; this.ms[s] = (this.ms[s] ?? 0) + now - this.t; this.t = now; }
  get top(): Stage { return this.stack.at(-1)?.s ?? 'rest'; }
  enter(s: Stage, name?: string): void { this.tick(); this.stack.push(name ? { s, name } : { s }); }
  exit(name?: string): void {
    this.tick();
    const i = name ? this.stack.findLastIndex((x) => x.name === name) : this.stack.length - 1;
    if (i >= 0) this.stack.splice(i, 1);
  }
  /** part of the stage that runs now belongs to `to`; measured by the engine itself */
  move(from: Stage, to: Stage, ms: number): void { this.tick(); const m = Math.min(ms, this.ms[from] ?? 0); this.ms[from] = (this.ms[from] ?? 0) - m; this.ms[to] = (this.ms[to] ?? 0) + m; }
  note(o: Record<string, unknown>, kernel: string): void {
    const sym = (o.sym ?? null) as Factored | null, n = sym?.n ?? Number((o.pat as { n?: number } | undefined)?.n ?? o.n ?? 0);
    const complex = /Complex|Envelope/.test(kernel), key = `${kernel}${o.single ? ' 32 bit' : ''}|${n}|${sym?.flops ?? 0}`, e = this.factors.get(key);
    if (e) { e.count++; return; }
    this.factors.set(key, { kernel: `${kernel}${o.single ? ' 32 bit' : ''}`, complex, count: 1, f: sym ? { n, nnzL: Number(sym.nnzL), flops: Number(sym.flops), maxFront: sym.maxFront } : n ? { n, nnzL: 0, flops: 0, maxFront: 0 } : null });
  }
}

let L = new Ledger();
/** called by the appended lines: the same function, timed */
function timed(name: string, f: (...a: unknown[]) => unknown): (...a: unknown[]) => unknown {
  const s = FN[name] ?? 'assemble';
  return function (this: unknown, ...a: unknown[]): unknown {
    if (name === 'analyze') L.orders++;
    L.enter(s);
    try { return f.apply(this, a); } finally { L.exit(); }
  };
}
function timedClass(name: string, C: { prototype: Record<string, (...a: unknown[]) => unknown> }): void {
  for (const [m, s] of Object.entries(CLASS[name] ?? {})) {
    if (!Object.hasOwn(C.prototype, m)) continue;
    const f = C.prototype[m]!;
    C.prototype[m] = function (this: Record<string, unknown>, ...a: unknown[]): unknown {
      const outer = L.top !== s;   // a method that calls its own parent or its single form counts once
      if (outer && s === 'factor') L.note(this, this.constructor.name);
      if (outer && s === 'trisolve') L.solves += m === 'solveMany' ? many(a) : 1;
      L.enter(s);
      try {
        const r = f.apply(this, a) as { timing?: { assemble: number; ports: number } };
        if (name === 'Wave2DSolver' && r.timing) L.move('rest', 'assemble', r.timing.assemble + r.timing.ports);
        return r;
      } finally { L.exit(); }
    };
  }
}
function install(): void {
  (globalThis as unknown as { __ledger: unknown }).__ledger = { fn: timed, cls: timedClass };
  registerHooks({
    load(url, context, next) {
      const r = next(url, context);
      if (!/\/packages\/(core|physics|mesh)\/src\/.*\.(mjs|ts)$/.test(url) || url.includes('/la/wasm/') || !r.source) return r;
      let text = typeof r.source === 'string' ? r.source : Buffer.from(r.source as Uint8Array).toString('utf8'), add = '';
      for (const m of text.matchAll(/^(?:export )?function (\w+)/gm)) if (m[1]! in FN || (url.includes('/physics/') && /^assemble[A-Z]?/.test(m[1]!))) add += `${m[1]} = __ledger.fn('${m[1]}', ${m[1]});\n`;
      for (const m of text.matchAll(/^(?:export )?class (\w+)/gm)) if (m[1]! in CLASS) add += `__ledger.cls('${m[1]}', ${m[1]});\n`;
      if (add) text += `\n;${add}`;
      return { ...r, source: text };
    },
  });
}

// ------------------------------------------------------------------------------------------------------ one study
type Spec = { physics?: Array<{ id: string; type: string; settings?: Record<string, unknown> }>; couplings?: Array<{ type: string }>; studies: Study[]; params?: Record<string, unknown> };
type Sol = { stats: { dof?: number; solver?: string; iterations?: number }; run?: { solver?: unknown } };

async function engine() {
  install();
  const phys = await import('../packages/physics/src/index.ts'), { StageTimer } = await import('../packages/physics/src/common/solution.ts');
  const { parseYaml } = await import('../packages/spec/src/index.ts');
  const P = StageTimer.prototype as unknown as { start(s: string): void; stop(s: string): number; add(s: string, ms: number): void };
  const { start, stop, add } = P, of: Record<string, Stage> = { assemble: 'assemble', model: 'assemble', ports: 'assemble', analyze: 'order', factor: 'precond', solve: 'solve', post: 'post', check: 'post' };
  P.start = function (s) { L.enter(of[s] ?? 'rest', `t:${s}`); start.call(this, s); };
  P.stop = function (s) { const r = stop.call(this, s); L.exit(`t:${s}`); return r; };
  P.add = function (s, ms) { if (s === 'post' || s === 'check') L.move(L.top, 'post', ms); add.call(this, s, ms); };
  return { phys, parseYaml: parseYaml as (t: string) => { data: Spec } };
}

interface Part { ms: Ms; L: Ledger; sol: Sol; mesh: { dim: number; axisym?: boolean }; dof: number | null }
const sum = (a: Ms, b: Ms, f = (x: number, y: number) => x + y): Ms => Object.fromEntries(STAGES.map((s) => [s, f(a[s] ?? 0, b[s] ?? 0)]));

async function one(id: string, studyId: string, h: number): Promise<Row> {
  const date = new Date().toISOString(), text = readFileSync(`${ROOT}sims/${id}.yaml`, 'utf8');
  const { phys, parseYaml } = await engine(), base = parseYaml(text).data;
  const study = base.studies.find((s) => s.id === studyId);
  if (!study) throw new Error(`no study ${studyId}`);
  const inner = study.type === 'parametric' ? base.studies.find((s) => s.id === study.settings!.study)! : study;

  const other = opt('solver'), solve = async (edit: (s: Spec) => void): Promise<Part> => {
    const spec = structuredClone(base); edit(spec);
    if (other) { const at = inner.type === 'frequency' ? spec.physics!.find((p) => p.type === 'emw')! : spec.studies.find((s) => s.id === inner.id)!; at.settings = { ...at.settings, solver: other }; }
    L = new Ledger(); L.enter('prepare');
    const ctx = await phys.prepareRun({ spec, hFactor: h, studyId: inner.id, ...(inner.physics?.length ? { physicsId: inner.physics[0] } : {}) } as never);
    const t = (ctx as unknown as { timing: Record<string, number> }).timing;
    L.move('prepare', 'mesh', t.geometry_mesh ?? 0); L.exit();
    const sol = await phys.runStudy(ctx as never, { studyId: inner.id } as never) as Sol;
    L.enter('rest'); L.exit();
    return { ms: L.ms, L, sol, mesh: ctx.mesh as Part['mesh'], dof: sol.stats.dof ?? null };
  };

  // frequencies inside the study
  const s0 = (inner.settings ?? {}) as { values?: unknown[]; wavelengths?: unknown[] }, key = s0.values ? 'values' : 'wavelengths', list = s0[key] as unknown[] | undefined, N = inner.type === 'frequency' ? list?.length ?? 1 : 1;
  const reduced = (base.physics ?? []).some((p) => p.settings?.sweep === 'reduced'), cut = N > WHOLE && !reduced;
  const thin = (s: Spec, at: number[]): void => { const st = s.studies.find((x) => x.id === inner.id)!; st.settings = { ...st.settings, [key]: at.map((i) => list![i]) }; };
  /** one value of the swept parameters; a long list of frequencies is solved at three, then at one: the difference is the cost of a point */
  let ran = 0;
  const point = async (edit: (s: Spec) => void): Promise<Part> => {
    if (!cut) { ran += N; return solve(edit); }
    const mid = N >> 1, once = (s: Spec): void => { edit(s); thin(s, [mid]); };
    // the first one meets code that is not compiled and no mesh: not compared, but what is done once for all points is taken from it
    const first = await solve(once), three = await solve((s) => { edit(s); thin(s, [0, mid, N - 1]); }), alone = await solve(once);
    ran += 5;
    const k = (N - 3) / 2, grow = (a: number, b: number): number => a + k * Math.max(0, a - b);
    for (const e of three.L.factors.values()) e.count = Math.round(grow(e.count, [...alone.L.factors.values()].find((x) => x.f?.flops === e.f?.flops && x.kernel === e.kernel)?.count ?? 0));
    three.L.solves = Math.round(grow(three.L.solves, alone.L.solves));
    const ms = sum(three.ms, alone.ms, grow);
    for (const s of ['mesh', 'prepare', ...(three.L.orders === alone.L.orders ? ['order'] : [])] as Stage[]) ms[s] = first.ms[s] ?? 0;
    return { ...three, ms };
  };

  const edits: Array<(s: Spec) => void> = []; let M = 1;
  if (inner !== study) {
    // as in the page: values in SI, written in the unit of the parameter
    const { resolveParams, resolveQuantity, units } = await import('../packages/spec/src/index.ts');
    const { scope } = resolveParams((base.params ?? {}) as never), si = (v: unknown): number => (resolveQuantity(v as never, scope) as { si: number }).si;
    const axes = (study.settings!.sweep as Array<{ param: string; values?: unknown[]; range?: { start: unknown; stop: unknown; n: number } }>).map((a) => ({ param: a.param,
      values: a.values ? a.values.map(si) : Array.from({ length: a.range!.n }, (_, i) => si(a.range!.start) + ((si(a.range!.stop) - si(a.range!.start)) * i) / (a.range!.n - 1)) }));
    M = axes.reduce((n, a) => n * a.values.length, 1);
    for (const i of M > WHOLE ? [0, M >> 1, M - 1] : Array.from({ length: M }, (_, i) => i)) edits.push((s) => {
      let r = i;
      for (const a of [...axes].reverse()) {
        const v = a.values[r % a.values.length]; r = Math.floor(r / a.values.length);
        const p = s.params as Record<string, unknown>, old = p[a.param], o = old && typeof old === 'object' ? (old as { unit?: string }) : {};
        const dim = (scope.get(a.param) as unknown as { dim: number[] }).dim, unit = o.unit ?? (dim.some((d) => d !== 0) ? units.formatUnit(dim as never) : '1'), u = units.parseUnit(unit);
        p[a.param] = { ...o, value: Number(((v! - u.offset) / u.factor).toPrecision(12)), unit };
      }
    });
  } else edits.push(() => {});

  const t0 = performance.now(), parts: Part[] = [];
  let refused = '';
  for (const e of edits) try { parts.push(await point(e)); } catch (err) { if (edits.length === 1) throw err; refused = (err as Error).message; }   // a point of a sweep can have no result
  if (!parts.length) throw new Error(refused);
  const run_s = (performance.now() - t0) / 1000, k = M / parts.length;
  const ms = parts.reduce((a, p) => sum(a, p.ms), {} as Ms), facs = parts.flatMap((p) => [...p.L.factors.values()]), big = facs.filter((f) => f.f).sort((a, b) => b.f!.flops - a.f!.flops || b.f!.n - a.f!.n)[0];
  const r4 = (x: number): number => Number(x.toPrecision(4)), last = parts.reduce((a, p) => ((p.dof ?? 0) > (a.dof ?? 0) ? p : a), parts[0]!);
  const ph = (base.physics ?? []).filter((p) => !(inner.physics?.length) || inner.physics.includes(p.id));
  const sols = parts.reduce((a, p) => a + p.L.solves, 0), count = facs.reduce((a, f) => a + f.count, 0), iterations = last.sol.stats.iterations;
  const row: Row = {
    id, study: studyId, type: study.type, ...(inner !== study ? { inner: inner.type } : {}), dim: last.mesh.dim, ...(last.mesh.axisym ? { axisym: true as const } : {}), ...(h !== 1 ? { h } : {}),
    physics: [...new Set(ph.map((p) => p.type))], ...(ph.length > 1 && base.couplings?.length ? { couplings: [...new Set(base.couplings.map((c) => c.type))] } : {}),
    dof: last.dof, number: [...new Set(facs.map((f) => (f.complex ? 'complex' : 'real')))].join('+') || 'N/A', solver: last.sol.stats.solver ?? 'N/A', kernels: [...new Set(facs.map((f) => f.kernel))].join(', '), ...(iterations !== undefined ? { iterations } : {}),
    ...(big ? { n: big.f!.n, nnzL: big.f!.nnzL, flops: r4(big.f!.flops), front: big.f!.maxFront } : {}),
    factors: Math.round(count * k), solves: Math.round(sols * k), points: M * N, pointsRun: ran, ...(k !== 1 || cut ? { scaled: true as const } : {}), ...(refused ? { refused: `${edits.length - parts.length} of ${edits.length} points: ${refused.slice(0, 120)}` } : {}),
    ms: Object.fromEntries(STAGES.map((s) => [s, r4((ms[s] ?? 0) * k)]).filter(([, v]) => (v as number) >= 0.05)), total_s: r4((STAGES.reduce((a, s) => a + (ms[s] ?? 0), 0) * k) / 1000), run_s: r4(run_s),
    peak_mb: Math.round(process.resourceUsage().maxRSS / 1024), load: Number(loadavg()[0]!.toFixed(1)), date,
  };
  return row;
}

// ---------------------------------------------------------------------------------------------- processes and lists
/** One study in a new process, stopped above `mb` of resident memory or after `minutes`. */
function child(id: string, study: string, h: number, mb: number, minutes: number): Promise<Row> {
  return new Promise((done) => {
    const heap = mb > 2000 ? 6144 : 1536, p = spawn(process.execPath, ['--no-warnings', `--max-old-space-size=${heap}`, SELF, 'one', id, study, '--h', String(h), ...(opt('solver') ? ['--solver', opt('solver')] : [])], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', why = '', peak = 0; const t0 = Date.now();
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err = (err + d).slice(-4000)));
    const w = setInterval(() => {
      let m = 0; try { m = Number(execFileSync('/bin/ps', ['-o', 'rss=', '-p', String(p.pid)], { encoding: 'utf8' })) / 1024; } catch { return; }
      peak = Math.max(peak, m);
      if (m > mb) why = `stopped above ${mb} MB`; else if (Date.now() - t0 > minutes * 60_000) why = `stopped after ${minutes} min`;
      if (why) p.kill('SIGKILL');
    }, 200);
    p.on('close', (code) => {
      clearInterval(w);
      const line = out.split('\n').find((l) => l.startsWith('{"id"'));
      if (line && !why) return done({ ...(JSON.parse(line) as Row), mb_limit: mb });
      const own = /^(?:\w*Error|FATAL).*$/m.exec(err)?.[0] ?? err.trim().split('\n').at(-1) ?? '';
      done({ id, study, type: '', ...(h !== 1 ? { h } : {}), error: why || `exit ${code}: ${own.slice(0, 300)}`, peak_mb: Math.round(peak), run_s: (Date.now() - t0) / 1000, mb_limit: mb, date: new Date().toISOString() });
    });
  });
}

/** last line of every study */
export function read(file: string): Map<string, Row> {
  const m = new Map<string, Row>();
  if (existsSync(file)) for (const l of readFileSync(file, 'utf8').split('\n')) if (l.startsWith('{')) { const r = JSON.parse(l) as Row; m.set(`${r.id}/${r.study}${r.h ? `@${r.h}` : ''}${r.asked ? ` ${r.asked}` : ''}${r.runs ? ' alone' : ''}`, r); }
  return m;
}
async function library(): Promise<Array<{ id: string; study: Study }>> {
  const { EXAMPLE_TYPES } = await import('../apps/web/src/lib/library/example-types.ts'), { parseYaml } = await import('../packages/spec/src/index.ts');
  return Object.keys(EXAMPLE_TYPES).flatMap((id) => (parseYaml(readFileSync(`${ROOT}sims/${id}.yaml`, 'utf8')).data as Spec).studies.map((study) => ({ id, study })));
}

const clock = (): string => new Date().toTimeString().slice(0, 8);
if (mode === 'one') {
  console.log(JSON.stringify(await one(argv[1]!, argv[2]!, Number(opt('h', '1')))));
  process.exit(0);
} else if (mode === 'run') {
  const [i, n] = opt('part', '1/1').split('/').map(Number) as [number, number], only = opt('only').split(',').filter(Boolean), again = argv.includes('--again');
  const ids = only.length ? only : null, all = (await library()).filter((x) => !ids || ids.includes(x.id) || ids.includes(`${x.id}/${x.study.id}`)).filter((_, k) => k % n === i - 1);
  const begun = Date.now(), limit = 1000 * Number(opt('for', '1e9'));
  let k = 0;
  for (const { id, study } of all) {
    k++;
    const had = read(FILE).get(`${id}/${study.id}`);
    if (had && !(again && had.error && (had.mb_limit ?? 0) < Number(opt('mb', '1700')))) continue;
    if (Date.now() - begun > limit) { console.log(`more to do from ${k}/${all.length}`); process.exit(3); }
    const r = await child(id, study.id, 1, Number(opt('mb', '1700')), Number(opt('minutes', '15')));
    appendFileSync(FILE, `${JSON.stringify({ ...r, type: study.type })}\n`);
    console.log(`${clock()} ${k}/${all.length} ${id}/${study.id} ${r.error ?? `${r.total_s} s${r.scaled ? ' (scaled)' : ''}, ${r.dof} unknowns`}, ${r.peak_mb} MB`);
  }
} else if (mode === 'bench') {
  const runs = Number(opt('runs', '5')), h = Number(opt('h', '1')), rows: Row[] = [], load = loadavg()[0]!.toFixed(1);
  for (let k = 0; k < runs; k++) rows.push(await child(argv[1]!, argv[2]!, h, Number(opt('mb', '7800')), 20));
  const bad = rows.find((r) => r.error), med = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1]!, tot = rows.map((r) => r.total_s ?? 0);
  const line = JSON.stringify(bad ?? { ...rows[0], ms: Object.fromEntries(STAGES.map((s) => [s, med(rows.map((r) => r.ms?.[s] ?? 0))])), runs, median_s: med(tot), min_s: Math.min(...tot), max_s: Math.max(...tot), peak_mb: Math.max(...rows.map((r) => r.peak_mb ?? 0)), load_start: Number(load) });
  console.log(line); if (argv.includes('--save') && !bad) appendFileSync(FILE, `${line}\n`);
} else if (mode === 'grow') {
  const id = argv[1]!, study = argv[2]!, asked = opt('solver'), mb = Number(opt('mb', '7600')), from = Number(opt('from', '1'));
  const had = [...read(FILE).values()].filter((r) => r.id === id && r.study === study && r.estimate_mb !== undefined && (r.asked ?? '') === asked).sort((a, b) => b.h! - a.h!), [b, a] = [had.at(-1), had.at(-2)];
  if (b?.error) { console.log(`ended: ${b.error}`); process.exit(0); }
  let h = from, estimate = 0;
  if (b) {
    const p = a ? Math.max(3, Math.log(b.dof! / a.dof!) / Math.log(a.h! / b.h!)) : 3.5, grow = Number(opt('by', '1.85'));   // below 2, as the mesh does not follow exactly
    h = Number((b.h! * grow ** (-1 / p)).toPrecision(4));
    const q = a ? Math.max(1, Math.min(1.6, Math.log(b.peak_mb! / a.peak_mb!) / Math.log(b.dof! / a.dof!))) : 1.3;
    estimate = Math.round(1.1 * b.peak_mb! * grow ** q);
    if (estimate > mb) { console.log(`next step h ${h}, about ${Math.round(b.dof! * grow)} unknowns: estimate ${estimate} MB, above ${mb} MB`); process.exit(4); }
  }
  const r = await child(id, study, h, mb, 30);
  appendFileSync(FILE, `${JSON.stringify({ ...r, h, ...(asked ? { asked } : {}), estimate_mb: estimate })}\n`);
  console.log(`${clock()} ${id} ${asked} h ${h}: ${r.error ?? `${r.dof} unknowns, ${r.total_s} s`}, ${r.peak_mb} MB, estimated ${estimate} MB`);
  process.exit(r.error ? 0 : 3);
} else if (mode === 'report') report();
else if (process.argv[1] && basename(process.argv[1]) === 'solver-ledger.ts') { console.error('run | one | bench | report, see the head of this file'); process.exit(2); }

// ---------------------------------------------------------------------------------------------------------- tables
export function classOf(r: Row): string {
  const t = r.inner ?? r.type, p = r.physics ?? [], has = (x: string): boolean => p.includes(x), d = `${r.dim}D`;
  if (r.error && !r.dim) return 'not solved';
  const eig = t === 'eigen' || t === 'bands', drv = t === 'frequency';
  if (has('semiconductor')) return `${d} semiconductor`;
  if (has('em-modes')) return `${d} guided modes`;
  if (has('hyperelastic')) return `${d} rubber`;
  const kind = has('emw') || has('emw-2d') || has('emw-axisym') ? 'electromagnetic waves' : has('acoustics') ? 'sound' : has('elastic') ? 'solids' : 'heat, potentials, diffusion';
  return `${d} ${kind}${eig ? ', eigenvalues' : drv ? ', driven' : ''}`;
}
function report(): void {
  const rows = [...read(FILE).values()].filter((r) => r.estimate_mb === undefined && !r.runs), ok = rows.filter((r) => !r.error), T = ok.reduce((a, r) => a + r.total_s!, 0);
  const pct = (x: number, y: number): string => (y ? ((100 * x) / y).toFixed(0) : '0'), s = (x: number): string => (x < 10 ? x.toPrecision(2) : x.toFixed(0));
  const groups = new Map<string, Row[]>(); for (const r of ok) { const c = classOf(r); (groups.get(c) ?? groups.set(c, []).get(c)!).push(r); }
  const st = (rs: Row[], k: Stage): number => rs.reduce((a, r) => a + (r.ms?.[k] ?? 0), 0) / 1000;
  console.log(`${ok.length} studies of ${new Set(ok.map((r) => r.id)).size} models solved, ${rows.length - ok.length} not; ${T.toFixed(0)} s in all\n`);
  console.log(`| Class | Studies | Time, s | Share, % | ${STAGES.join(' | ')} | Most unknowns | Largest peak, MB |\n|---|${'---:|'.repeat(STAGES.length + 5)}`);
  const line = (name: string, rs: Row[]): void => { const t = rs.reduce((a, r) => a + r.total_s!, 0); console.log(`| ${name} | ${rs.length} | ${s(t)} | ${pct(t, T)} | ${STAGES.map((k) => pct(st(rs, k), t)).join(' | ')} | ${Math.max(...rs.map((r) => r.dof ?? 0))} | ${Math.max(...rs.map((r) => r.peak_mb!))} |`); };
  for (const [c, rs] of [...groups].sort((a, b) => b[1].reduce((x, r) => x + r.total_s!, 0) - a[1].reduce((x, r) => x + r.total_s!, 0))) line(c, rs);
  line('All', ok);
  const per = new Map<string, { t: number; rows: Row[] }>(); for (const r of ok) { const e = per.get(r.id) ?? { t: 0, rows: [] }; e.t += r.total_s!; e.rows.push(r); per.set(r.id, e); }
  console.log('\n| Model | Time, s | Share, % | Studies | Heaviest study | Class | Unknowns | Entries of L | Points | Factors | Largest stages | Peak, MB |\n|---|---:|---:|---:|---|---|---:|---:|---:|---:|---|---:|');
  for (const [id, e] of [...per].sort((a, b) => b[1].t - a[1].t).slice(0, 10)) {
    const r = e.rows.reduce((a, b) => (b.total_s! > a.total_s! ? b : a));
    console.log(`| ${id} | ${s(e.t)} | ${pct(e.t, T)} | ${e.rows.length} | ${r.study} | ${classOf(r)} | ${r.dof} | ${r.nnzL ?? 'N/A'} | ${r.points} | ${r.factors} | ${STAGES.map((k) => [k, st(e.rows, k)] as const).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${pct(v, e.t)} %`).join(', ')} | ${Math.max(...e.rows.map((x) => x.peak_mb!))} |`);
  }
  console.log('\n| Stages at no cost | Library time saved, % | Mean of the saving per study, % | Median speedup of a study |\n|---|---:|---:|---:|');
  for (const [name, ks] of [['factor', ['factor']], ['factor and triangular solves', ['factor', 'trisolve']], ['assembly', ['assemble']], ['ordering', ['order']], ['eigen iterations, without their triangular solves', ['eigen']], ['eigen iterations with their triangular solves', ['eigen', 'trisolve']], ['iterative solves with their set-up', ['precond', 'iterate']], ['mesh', ['mesh']]] as Array<[string, Stage[]]>) {
    const cut = (r: Row): number => ks.reduce((a, k) => a + (k === 'trisolve' && ks[0] === 'eigen' && !/eigen|bands|mode/.test(`${r.inner ?? r.type}`) ? 0 : r.ms?.[k] ?? 0), 0) / 1000, sp = ok.map((r) => r.total_s! / Math.max(r.total_s! - cut(r), 1e-9)).sort((a, b) => a - b);
    console.log(`| ${name} | ${pct(ok.reduce((a, r) => a + cut(r), 0), T)} | ${(ok.reduce((a, r) => a + (100 * cut(r)) / r.total_s!, 0) / ok.length).toFixed(0)} | ${sp[sp.length >> 1]!.toFixed(2)} |`);
  }
  for (const r of rows.filter((x) => x.error)) console.log(`\nnot solved: ${r.id}/${r.study}: ${r.error}`);
}
