// SPDX-License-Identifier: GPL-3.0-or-later
// Runs a heavy command only when this computer has room for it, and stops it when it takes more than it asked for.
// All worktrees share one list of running jobs, so agents that do not know each other cannot overload the machine.
//   node tools/slot.ts <shared|big|timing> --gb <limit> [--wait <minutes>] [--log <file>] -- <command> [args]
//   node tools/slot.ts status
// --first: only for a release, by the coordinator.
// The order of waiting stands in slot-rules.ts.
// shared: up to 2 GB each. big: up to 8 GB, one at a time. timing: alone on the machine, for numbers that are reported.
// Exit 75: no room now (do other work, or start it in the background with --wait). Exit 137: stopped by this guard.
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, statfsSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Block, Job } from './slot-rules.ts';

const DIR = process.env.AMP_SLOTS ?? '/tmp/amp-slots', LOCK = `${DIR}/lock`;
/** GB of disk and percent of memory below which a running job is stopped */
const STOP_DISK_GB = 3, STOP_FREE = 12;
const LIMIT = { shared: 2, big: 8, timing: 8 } as const;
type Kind = keyof typeof LIMIT;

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

const RULES = new URL('./slot-rules.ts', import.meta.url), BLOCK = `${DIR}/timing-block`;
/** the rules as they stand in the file now */
const rules = async () => (await import(`${RULES.href}?v=${statSync(RULES).mtimeMs}`)) as typeof import('./slot-rules.ts');
const block = (): Block | null => { try { return JSON.parse(readFileSync(BLOCK, 'utf8')) as Block; } catch { return null; } };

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

const me: Job = { pid: process.pid, kind, gb, cmd: cmd.join(' ').slice(0, 160), since: new Date().toISOString(), waiting: true, ...(head.includes('--first') ? { first: true } : {}) };
const drop = () => { try { unlinkSync(file(me.pid)); } catch { /* not written */ } };
process.on('exit', drop);
for (;;) {
  const { refusal } = await rules();
  const why = await locked(() => {
    const now = Date.now(), b = block(), r = refusal(me, { jobs: jobs(), free: freePercent(), disk: freeDisk(), now, block: b }), wait = now < end;
    if (!r) me.waiting = false;
    if (!r && kind === 'timing') writeFileSync(BLOCK, JSON.stringify({ start: b && now - b.end < 10_000 ? b.start : now, end: now }));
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
  if (kind === 'timing') { const b = block(); writeFileSync(BLOCK, JSON.stringify({ start: b?.start ?? Date.now(), end: Date.now() })); }
  const line = JSON.stringify({ end: new Date().toISOString(), kind, gb, peak_gb: Number(peak.toFixed(3)), s: Number(((performance.now() - t0) / 1000).toFixed(2)), code, ...(text ? { stopped: text } : {}), cmd: me.cmd });
  console.error(`slot ${line}`);
  if (log) appendFileSync(log, `${line}\n`);
  process.exit(code);
};
child.on('error', (e) => done(127, e.message));
child.on('exit', (code, sig) => { stop('SIGKILL'); done(killed ? 137 : code ?? (sig ? 128 : 1), killed); });
