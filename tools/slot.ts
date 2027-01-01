// SPDX-License-Identifier: GPL-3.0-or-later
// Runs a heavy command only when this computer has room for it, and stops it when it takes more than it asked for.
// All worktrees share one list of running jobs, so agents that do not know each other cannot overload the machine.
//   node tools/slot.ts <shared|big|timing> --gb <limit> [--wait <minutes>] [--log <file>] -- <command> [args]
//   node tools/slot.ts status
// --first: only for a release, by the coordinator.
// shared: up to 2 GB each. big: up to 8 GB, one at a time. timing: alone on the machine, for numbers that are reported.
// Exit 75: no room now (do other work, or start it in the background with --wait). Exit 137: stopped by this guard.
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, rmdirSync, statfsSync, unlinkSync, writeFileSync } from 'node:fs';

const DIR = process.env.AMP_SLOTS ?? '/tmp/amp-slots', LONG_MS = Number(process.env.AMP_SLOTS_LONG_MS ?? 300_000), LOCK = `${DIR}/lock`;
/** GB for all jobs together; jobs at once; GB of disk and percent of memory that stay free. With 14 GB the system moved
 *  7 GB of memory to the disk (2026-12-31), which took nearly all that was free there. */
const TOTAL_GB = 10, MAX_JOBS = 5, DISK_GB = 6, STOP_DISK_GB = 3, START_FREE = 40, STOP_FREE = 12;
const LIMIT = { shared: 2, big: 8, timing: 8 } as const;
type Kind = keyof typeof LIMIT;
interface Job { pid: number; kind: Kind; gb: number; cmd: string; since: string; waiting: boolean; first?: boolean; /** version of the order of waiting */ v?: 2 }

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
const freePercent = () => process.platform === 'darwin' ? Number(execFileSync('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_level'], { encoding: 'utf8' })) : 100;
const freeDisk = () => { const s = statfsSync('.'); return (s.bavail * s.bsize) / 1e9; };
const file = (pid: number) => `${DIR}/${pid}.json`;

function jobs(): Job[] {
  const out: Job[] = [];
  for (const f of readdirSync(DIR)) {
    if (!/^\d+\.json$/.test(f)) continue;
    let j: Job;
    try { j = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as Job; } catch { continue; }
    if (alive(j.pid)) out.push(j);
    else try { unlinkSync(`${DIR}/${f}`); } catch { /* another process removed it */ }
  }
  return out;
}

async function locked<T>(fn: () => T): Promise<T> {
  for (let i = 0; ; i++) {
    try { mkdirSync(LOCK); writeFileSync(`${LOCK}.pid`, String(process.pid)); break; } catch {
      // a holder that died leaves the folder behind
      if (i > 20) { let pid = 0; try { pid = Number(readFileSync(`${LOCK}.pid`, 'utf8')); } catch { /* not written yet */ } if (pid && !alive(pid)) { try { rmdirSync(LOCK); } catch { /* taken over */ } i = 0; } }
      await pause(50 + Math.random() * 50);
    }
  }
  try { return fn(); } finally { rmdirSync(LOCK); }
}

/** why the job cannot start now, or '' */
function refusal(me: Job): string {
  const all = jobs().filter((j) => j.pid !== me.pid), run = all.filter((j) => !j.waiting);
  const gb = run.reduce((s, j) => s + j.gb, 0), free = freePercent(), disk = freeDisk();
  if (run.some((j) => j.kind === 'timing')) return 'a timing run has the machine';
  if (me.kind === 'timing' && run.length) return `${run.length} jobs still run`;
  // One strict order, so that two waiting jobs never wait for each other: releases, then by age. Ahead of a job count a
  // release, a timing run (the machine has to become empty for it) and whoever has waited more than five minutes.
  const t = Date.parse(me.since), ahead = (j: Job) => !!j.first !== !!me.first ? !!j.first : Date.parse(j.since) !== t ? Date.parse(j.since) < t : j.pid < me.pid;
  const next = all.find((j) => j.waiting && j.v === 2 && ahead(j) && (j.first || j.kind === 'timing' || Date.now() - Date.parse(j.since) > LONG_MS));
  if (next) return next.first ? 'a release waits for room' : next.kind === 'timing' ? 'a timing run waits for the machine' : 'others have waited longer';
  if (me.kind === 'big' && run.some((j) => j.kind === 'big')) return 'another big job runs';
  if (run.length >= MAX_JOBS) return `${run.length} jobs run`;
  if (gb + me.gb > TOTAL_GB) return `${gb} of ${TOTAL_GB} GB are taken`;
  if (free < START_FREE) return `only ${free} % of memory free`;
  if (disk < DISK_GB) return `only ${disk.toFixed(1)} GB of disk free`;
  return '';
}

/** resident memory of a process and everything it started, GB */
function treeGb(root: number): number {
  const kids = new Map<number, number[]>(), rss = new Map<number, number>();
  for (const line of execFileSync('/bin/ps', ['-axo', 'pid=,ppid=,rss='], { encoding: 'utf8', maxBuffer: 2 ** 24 }).split('\n')) {
    const [p, pp, r] = line.trim().split(/\s+/).map(Number) as [number, number, number];
    if (!p) continue;
    rss.set(p, r); (kids.get(pp) ?? kids.set(pp, []).get(pp)!).push(p);
  }
  let kb = 0; const todo = [root];
  while (todo.length) { const p = todo.pop()!; kb += rss.get(p) ?? 0; todo.push(...(kids.get(p) ?? [])); }
  return kb / 1e6;
}

mkdirSync(DIR, { recursive: true });
const args = process.argv.slice(2);
if (args[0] === 'status') {
  for (const j of jobs()) console.log(`${j.waiting ? 'waits' : 'runs '} ${j.kind} ${j.gb} GB  ${j.pid}  since ${j.since}  ${j.cmd}`);
  console.log(`memory free ${freePercent()} %, disk free ${freeDisk().toFixed(1)} GB`);
  process.exit(0);
}
const cut = args.indexOf('--'), head = cut < 0 ? args : args.slice(0, cut), cmd = cut < 0 ? [] : args.slice(cut + 1);
const kind = head[0] as Kind, opt = (n: string) => { const i = head.indexOf(`--${n}`); return i < 0 ? '' : head[i + 1]!; };
const gb = Number(opt('gb')), log = opt('log'), end = Date.now() + Number(opt('wait') || 0) * 60_000;
if (!(kind in LIMIT) || !cmd.length || !(gb > 0)) { console.error('usage: slot.ts <shared|big|timing> --gb <limit> [--wait <minutes>] [--log <file>] -- <command> [args]'); process.exit(2); }
if (gb > LIMIT[kind]) { console.error(`${kind} jobs get at most ${LIMIT[kind]} GB`); process.exit(2); }

const me: Job = { pid: process.pid, kind, gb, cmd: cmd.join(' ').slice(0, 160), since: new Date().toISOString(), waiting: true, v: 2, ...(head.includes('--first') ? { first: true } : {}) };
const drop = () => { try { unlinkSync(file(me.pid)); } catch { /* not written */ } };
process.on('exit', drop);
for (;;) {
  const why = await locked(() => {
    const r = refusal(me), wait = Date.now() < end;
    if (!r) me.waiting = false;
    if (!r || wait) writeFileSync(file(me.pid), JSON.stringify(me));
    return r;
  });
  if (!why) break;
  if (Date.now() >= end) { console.error(`no room: ${why}`); process.exit(75); }
  await pause(3000);
}

const t0 = performance.now();
// its own process group, so that everything it starts ends with it
const child = spawn('/usr/bin/nice', ['-n', kind === 'timing' ? '0' : '10', ...cmd], { stdio: 'inherit', detached: true });
const stop = (s: NodeJS.Signals) => { try { if (child.pid) process.kill(-child.pid, s); } catch { /* ended */ } };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => { stop('SIGKILL'); process.exit(130); });
let peak = 0, killed = '';
const watch = setInterval(() => {
  if (!child.pid || killed) return;
  const now = treeGb(child.pid), free = freePercent();
  peak = Math.max(peak, now);
  if (now > gb) killed = `took ${now.toFixed(2)} GB of ${gb} GB`;
  else if (free < STOP_FREE) killed = `only ${free} % of memory free on the machine`;
  else if (freeDisk() < STOP_DISK_GB) killed = `only ${freeDisk().toFixed(1)} GB of disk free on the machine`;
  if (killed) stop('SIGKILL');
}, 300);
const done = (code: number, text: string) => {
  clearInterval(watch);
  const line = JSON.stringify({ end: new Date().toISOString(), kind, gb, peak_gb: Number(peak.toFixed(3)), s: Number(((performance.now() - t0) / 1000).toFixed(2)), code, ...(text ? { stopped: text } : {}), cmd: me.cmd });
  console.error(`slot ${line}`);
  if (log) appendFileSync(log, `${line}\n`);
  process.exit(code);
};
child.on('error', (e) => done(127, e.message));
child.on('exit', (code, sig) => { stop('SIGKILL'); done(killed ? 137 : code ?? (sig ? 128 : 1), killed); });
