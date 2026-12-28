#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// One paper reproduction from a setup file. Guide: DevLog/research/paper-pool/HOWTO-reproduce.md.
//   node packages/eval/src/repro/cli.ts <setup.yaml> check | freeze | run | converge | vary | compare | report

import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { NO_ORDER, richardson } from '../metrics.ts';
import { isoWithOffset, logsDir, repoCommit, timestampStamp } from '../node-io.ts';
import { beside, frozenAttempt, freeze, inputFiles, changedFiles, keyLeaks, keyOpenings, keyFormProblems, latestAttempt, openKey, readJson, writeJson, type Attempt, type CheckFile, type KnownResult } from './attempt.ts';
import { compareTargets, keyProblems, simpleProblems, within } from './compare.ts';
import { armsOf, combine, engineVersion, joinArms, solve, solveTargets, type Batch, type Runner, type SolveFile } from './jobs.ts';
import { buildModel, evalNumber, loadEngine, loadHook, numericPoints, scopeOf } from './model.ts';
import { resultPath, stageFacts, toMarkdown, toRecord, type ComparisonFile, type ConvergeFile, type RunFile, type VaryFile } from './report.ts';
import { changes, versionOf, keyRefProblems, levelInUse, loadSetup, SetupError, type KeyRef, type Loaded, type SolveSpec, type Target } from './setup.ts';

export const STEPS = ['check', 'freeze', 'run', 'converge', 'vary', 'compare', 'report'] as const;
const USAGE = `usage: node packages/eval/src/repro/cli.ts <setup.yaml> <step>
  check      setup valid, every model builds, known answers within their limits
  freeze     record the hashes of setup, inputs and limits (--reason "..." for a second attempt)
  run        solve every target
  converge   solve again on every mesh level
  vary       one change at a time
  compare    open the key and compare (--key-map <file.yaml> when a place in the key was wrong)
  report     RESULT.md and record.json
options: --memory <MB> (default 2048 or memory_mb of the setup), --minutes <n> per solve (default 10)
Without a step: what is done and what comes next. A step that was stopped goes on where it was.`;

export interface RunOptions { reason?: string; keyMap?: string; memory?: number; minutes?: number; out?: (s: string) => void; log?: boolean }

export async function step(setupPath: string, name: string | undefined, o: RunOptions = {}): Promise<number> {
  const l = loadSetup(setupPath), s = l.setup;
  const logFile = o.log === false || !name ? null : join(logsDir(), `repro-${s.id}-${name}-${timestampStamp()}.log`);
  const say = (m: string): void => { (o.out ?? ((x) => { process.stdout.write(x); }))(`${m}\n`); if (logFile) appendFileSync(logFile, `${isoWithOffset()} ${m}\n`); };
  const runner = (folder: string): Runner => ({ loaded: l, folder, memory_mb: o.memory ?? s.memory_mb ?? 2048, minutes: o.minutes ?? 10, log: (m) => say(`  ${m}`) });
  const level = levelInUse(s);
  const afterKey = (a: Attempt): boolean => keyOpenings(l).some((k) => k.attempt === a.n) || a.freeze.key_opened_before !== null;
  const facts = (a: Attempt, x: SolveFile[]): ReturnType<typeof stageFacts> => stageFacts(x, engineVersion(), afterKey(a), isoWithOffset());
  const done = (a: Attempt, file: string): boolean => { if (!existsSync(join(a.folder, file))) return false; say(`${file} of attempt ${a.n} exists already (nothing to do)`); return true; };

  switch (name) {
    case undefined: {
      const a = latestAttempt(l), has = (f: string): boolean => !!a && existsSync(join(a.folder, f)), c = readJson<CheckFile>(beside(l, 'check.json')), now = inputFiles(l);
      const ok = !!a && !changedFiles(a.freeze.files, now).length;
      say(`${s.id}: ${a ? `attempt ${a.n} frozen ${a.freeze.frozen_at}${ok ? '' : ' (an input changed since)'}` : 'not frozen'}`);
      const steps: Array<[string, boolean]> = [['check', !!c?.pass && !changedFiles(c.files, now).length], ['freeze', ok], ['run', ok && has('run.json')], ['converge', ok && has('converge.json')], ...(s.vary ? [['vary', ok && has('vary.json')] as [string, boolean]] : []), ['compare', ok && has('comparison.json')], ['report', ok && has('record.json')]];
      for (const [n, d] of steps) say(`  ${n.padEnd(9)} ${d ? 'done' : 'open'}`);
      say(`next: ${steps.find(([, d]) => !d)?.[0] ?? 'nothing'}`);
      return 0;
    }
    case 'check': {
      const files = inputFiles(l), problems = keyLeaks(l), engine = await loadEngine(), hook = await loadHook(l.dir, s.hook?.file);
      const build = (what: string, x: SolveSpec, t?: Target): ReturnType<typeof buildModel> | null => {
        const study = x.study ?? s.study, params = { ...s.params, ...x.params };
        try {
          const b = buildModel(engine, { dir: l.dir, model: x.model ?? s.model, params, set: { ...s.set, ...x.set }, ...(study ? { study } : {}), ...versionOf(s) }, hook, { ids: [what], params, change: null, level });
          if (t?.simple !== undefined) evalNumber(t.simple, scopeOf(b.spec), t.unit);
          if (t) numericPoints(t.extract.kind === 'join' ? t.extract.of : t.extract, scopeOf(b.spec));   // a wrong name or unit in a point shows here, not after the solve
          return b;
        } catch (e) { problems.push(`${what}: ${(e as Error).message}`); return null; }
      };
      for (const t of s.targets) { if (t.extract.kind !== 'combine' || t.simple !== undefined) for (const [arm, own] of armsOf(t)) build(`target '${t.id}'${arm === null ? '' : `, arm '${arm}'`}`, { ...t, params: { ...t.params, ...(t.curve ? { [t.curve.param]: t.curve.values[0]! } : {}), ...own.params }, set: { ...t.set, ...own.set } }, t); }
      for (const c of s.vary ? changes(s.vary) : []) for (const id of s.vary!.targets) { const t = s.targets.find((x) => x.id === id)!; if (t.extract.kind !== 'combine') for (const [, own] of armsOf(t)) build(`change '${c.id}'`, { ...t, ...(c.model ? { model: c.model } : {}), params: { ...t.params, ...c.params, ...own.params }, set: { ...t.set, ...c.set, ...own.set } }); }
      const trial = Object.fromEntries(s.targets.map((t, i) => [t.id, { value: 1 + 0.1 * i }]));   // units of combinations
      for (const t of s.targets) if (t.extract.kind === 'join') try { joinArms(t, Object.fromEntries(armsOf(t).map(([n], i) => [n!, { value: 1 + 0.1 * i }]))); } catch (e) { problems.push(`target ${(e as Error).message}`); }
      for (const t of s.targets) if (t.extract.kind === 'combine') try { await combine(t, s.targets, trial); } catch (e) { problems.push(`target ${(e as Error).message}`); }
      const form = s.targets.some((t) => t.key) ? keyFormProblems(l, (k) => keyProblems(l, k)) : [];
      problems.push(...(form ?? []));
      if (!problems.length) problems.push(...simpleProblems(l, engine, hook));   // the estimates are first needed after the key is open: an error must show here
      if (!form) say('  the key file is not here: the places in it are not checked');
      const known: KnownResult[] = [];
      for (const k of Array.isArray(s.known) ? s.known : []) {
        const b = build(`known answer '${k.id}'`, k);
        if (!b || problems.length) continue;
        const exact = evalNumber(k.exact, scopeOf(b.spec), k.unit), mode = k.mode ?? s.mode;
        const r = await solve(runner(beside(l, 'check-solves')), { ...k, level: k.level ?? level, items: [{ id: k.id, unit: k.unit, extract: k.extract, ...(mode ? { mode } : {}) }] });
        const v = r.values[k.id]!;
        known.push({ id: k.id, unit: k.unit, exact, simulated: v, error_pct: 100 * (v / exact - 1), limit: k.limit, pass: within(v, exact, k.limit) });
        say(`  known answer '${k.id}': exact ${exact.toPrecision(8)}, simulated ${v.toPrecision(8)} ${k.unit}: ${known.at(-1)!.pass ? 'within the limit' : 'OUTSIDE the limit'}`);
      }
      if (problems.length) { say(`${problems.length} problem(s):`); for (const p of problems) say(`- ${p}`); return 1; }
      for (const t of s.targets) if (t.key) { const b = l.blind.targets![t.key.target]!; say(`  target '${t.id}' [${t.unit}] is compared with entry ${t.key.target} of the key: ${String(b.quantity)} [${String(b.unit ?? '?')}]${t.key.at !== undefined ? `, row '${t.key.at}'` : ''}${t.key.expr !== undefined ? `, as ${t.key.expr} with ${Object.entries(t.key.of!).map(([n, x]) => `${n} = ${x.target !== undefined ? `entry ${x.target}, ` : ''}${x.at !== undefined ? `row '${x.at}'` : 'the entry'}`).join(', ')}` : ''}${t.key.mean ? `, mean of the rows ${t.key.mean.join('; ')}` : ''}${t.key.column !== undefined ? `, column ${[t.key.column].flat().join(', ')}` : ''}`); }
      const pass = known.every((k) => k.pass);
      writeJson(beside(l, 'check.json'), { checked_at: isoWithOffset(), files, engine: engineVersion(), known, no_known_reason: typeof s.known === 'string' ? s.known : null, pass } satisfies CheckFile);
      say(pass ? 'setup valid. Next: freeze' : 'a known answer is outside its limit: correct the model or the mesh');
      return pass ? 0 : 1;
    }
    case 'freeze': {
      const leaks = keyLeaks(l);
      if (leaks.length) throw new SetupError(leaks);
      const a = freeze(l, o.reason ?? null);
      say(`attempt ${a.n} frozen ${a.freeze.frozen_at}: ${Object.keys(a.freeze.files).length} files, ${Object.keys(a.freeze.limits).length} limits${a.freeze.key_opened_before ? '. The key was opened before: this attempt is marked as not blind' : ''}. Next: run`);
      return 0;
    }
    case 'run': {
      const a = frozenAttempt(l);
      if (done(a, 'run.json')) return 0;
      const b = await solveTargets(runner(join(a.folder, 'solves')), s.targets.map((t) => t.id), level);
      const res = b.solves.flatMap((x) => (x.residual === null ? [] : [x.residual]));
      writeJson(join(a.folder, 'run.json'), { ...facts(a, b.solves), level, values: b.values, residual_max: res.length ? Math.max(...res) : null } satisfies RunFile);
      for (const t of s.targets) if (!t.curve) say(`${t.id} = ${b.values[t.id]!.value.toPrecision(7)} ${t.unit}`);
      say('run finished. Next: converge');
      return 0;
    }
    case 'converge': {
      const a = frozenAttempt(l);
      if (done(a, 'converge.json')) return 0;
      const ids = s.mesh.converge ?? s.targets.filter((t) => !t.curve).map((t) => t.id);
      if (!ids.length) throw new Error("no target to refine: name targets in 'mesh.converge' (a curve needs a target at one point for this)");
      const runs: Batch[] = [];
      for (const h of s.mesh.levels) runs.push(await solveTargets(runner(join(a.folder, 'solves')), ids, h));
      const targets = ids.map((id) => {
        const values = runs.map((r) => r.values[id]!.value), r = richardson(values, s.mesh.levels), change = values.at(-1)! - values.at(-2)!, last = 100 * (values.at(-1)! / values.at(-2)! - 1), abs = s.mesh.limit_abs?.[id] ?? null;
        return { id, unit: s.targets.find((t) => t.id === id)!.unit, levels: s.mesh.levels, unknowns: runs.map((x) => x.solves[0]?.unknowns ?? null), values, last_change_pct: last, last_change: change, limit_abs: abs, order: r.p_obs, ...(r.p_obs_reason ? { order_none: NO_ORDER[r.p_obs_reason] } : {}), extrapolated: r.p_obs !== null ? r.f_ext : null, pass: abs === null ? Math.abs(last) <= s.mesh.limit_pct : Math.abs(change) <= abs };
      });
      writeJson(join(a.folder, 'converge.json'), { ...facts(a, runs.flatMap((r) => r.solves)), limit_pct: s.mesh.limit_pct, targets } satisfies ConvergeFile);
      for (const t of targets) say(`${t.id}: last change ${t.limit_abs === null ? `${t.last_change_pct.toExponential(2)} %` : `${t.last_change.toExponential(2)} ${t.unit}`} (${t.pass ? 'within' : 'ABOVE'} ${t.limit_abs === null ? `${s.mesh.limit_pct} %` : `${t.limit_abs} ${t.unit}`})`);
      return 0;
    }
    case 'vary': {
      if (!s.vary) throw new Error("the setup has no entry 'vary'");
      const a = frozenAttempt(l), v = s.vary, h = v.level ?? level, r = runner(join(a.folder, 'solves'));
      if (done(a, 'vary.json')) return 0;
      const base = await solveTargets(r, v.targets, h), solves = [...base.solves], rows: VaryFile['rows'] = [];
      for (const c of changes(v)) {
        const b = await solveTargets(r, v.targets, h, c);
        solves.push(...b.solves);
        for (const id of v.targets) { const x = b.values[id]!; rows.push({ change: c.id, target: id, unit: s.targets.find((t) => t.id === id)!.unit, value: x.value, change_pct: 100 * (x.value / base.values[id]!.value - 1), clear: x.mode?.clear ?? true }); }
      }
      writeJson(join(a.folder, 'vary.json'), { ...facts(a, solves), level: h, base: Object.fromEntries(v.targets.map((id) => [id, base.values[id]!.value])), rows } satisfies VaryFile);
      for (const x of rows) say(`${x.change}: ${x.target} ${x.change_pct >= 0 ? '+' : ''}${x.change_pct.toFixed(3)} %`);
      return 0;
    }
    case 'compare': {
      const engine = await loadEngine(), hook = await loadHook(l.dir, s.hook?.file);
      const map = o.keyMap ? (parse(readFileSync(o.keyMap, 'utf8')) as Record<string, KeyRef>) : {};
      for (const id of Object.keys(map)) if (!s.targets.some((t) => t.id === id && t.key)) throw new Error(`key map: '${id}' is not a target with a key entry`);
      const bad = Object.entries(map).flatMap(([id, r]) => keyRefProblems(r, `key map '${id}'`));
      if (bad.length) throw new Error(bad.join('\n'));
      const { attempt: a, key, opening } = openKey(l, (k) => keyProblems(l, k, map));
      const run = readJson<RunFile>(join(a.folder, 'run.json'))!;
      const rows = compareTargets(l, run.values, key, map, engine, hook);
      writeJson(join(a.folder, 'comparison.json'), { compared_at: isoWithOffset(), key: opening, key_map: map, rows } satisfies ComparisonFile);
      for (const r of rows) say(`${r.status.padEnd(7)} ${r.id}: ${r.simulated?.toPrecision(5) ?? 'no value'} against ${r.reference?.toPrecision(5) ?? 'nothing'} ${r.unit}${r.error_pct !== null ? ` (${r.error_pct.toFixed(2)} %)` : ''}`);
      return 0;
    }
    case 'report': {
      const a = frozenAttempt(l), read = <T>(f: string): T | null => readJson<T>(join(a.folder, f));
      const run = read<RunFile>('run.json'), comparison = read<ComparisonFile>('comparison.json');
      if (!run || !comparison) throw new Error("the step 'compare' is not done");
      writeJson(join(a.folder, 'record.json'), toRecord(l, run, comparison.rows, `@amp/eval@0.0.0+${repoCommit()}`));
      const md = resultPath(a), where = `${basename(a.folder)}/RESULT.md`;
      if (existsSync(md)) say(`${where} exists and may hold your text: not overwritten. Rename it to get a new one`);
      else { writeFileSync(md, toMarkdown(l, a, { run, converge: read<ConvergeFile>('converge.json'), vary: read<VaryFile>('vary.json'), comparison })); say(`${where} written; fill in the lines marked TODO`); }
      say(`${basename(a.folder)}/record.json written`);
      return 0;
    }
    default: throw new Error(`unknown step '${name}' (steps: ${STEPS.join(', ')})`);
  }
}

export async function main(argv: string[]): Promise<number> {
  try {
    const { values: v, positionals: p } = parseArgs({ args: argv, allowPositionals: true, options: { reason: { type: 'string' }, 'key-map': { type: 'string' }, memory: { type: 'string' }, minutes: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
    if (v.help || !p.length || p.length > 2) { process.stdout.write(`${USAGE}\n`); return v.help ? 0 : 1; }
    const n = (k: 'memory' | 'minutes'): number | undefined => { if (v[k] === undefined) return undefined; const x = Number(v[k]); if (!(x > 0)) throw new Error(`--${k}: a positive number`); return x; };
    const memory = n('memory'), minutes = n('minutes');
    return await step(p[0]!, p[1], { ...(v.reason ? { reason: v.reason } : {}), ...(v['key-map'] ? { keyMap: v['key-map'] } : {}), ...(memory ? { memory } : {}), ...(minutes ? { minutes } : {}) });
  } catch (e) {
    process.stderr.write(e instanceof SetupError ? `${e.problems.length} problem(s) in the setup:\n${e.problems.map((x) => `- ${x}`).join('\n')}\n` : `${(e as Error).message}\n`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = 1;
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; });
}
