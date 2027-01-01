// SPDX-License-Identifier: GPL-3.0-or-later
// Who may start next: the rules of tools/slot.ts. Waiting jobs load this file again when it changes, so that all of them
// always follow the same rules (on 2026-12-31 jobs with older rules were passed over for 48 minutes).
import { statSync } from 'node:fs';

export interface Job { pid: number; kind: 'shared' | 'big' | 'timing'; gb: number; cmd: string; since: string; waiting: boolean; first?: boolean }
/** the last block of timing runs, ms since 1970 */
export interface Block { start: number; end: number }
export interface State { jobs: Job[]; free: number; disk: number; now: number; block: Block | null }

/** GB for all jobs together; jobs at once; GB of disk and percent of memory that stay free. With 14 GB the system moved
 *  7 GB of memory to the disk (2026-12-31), which took nearly all that was free there. */
/** big jobs side by side need at most this together: all there is, so that no memory stands idle when only big jobs wait
 *  (2027-01-01: 21 of them waited behind two, 79 % of the memory free) */
const BIG_GB = 12;
const TOTAL_GB = 12, MAX_JOBS = 6, DISK_GB = 6, START_FREE = 40, LONG_MS = Number(process.env.AMP_SLOTS_LONG_MS ?? 300_000);
/** Timing runs need the empty machine, so they come in blocks: one after the other for up to BLOCK_MS, then the others
 *  have the machine for at least REST_MS. */
const BLOCK_MS = LONG_MS, REST_MS = 2 * LONG_MS, GAP_MS = 10_000;

/** A running job that lasts longer than this keeps no timing run waiting at the cost of all others: on 2027-01-01 one job
 *  of 18 minutes stopped 45. */
const DRAIN_MS = 0.6 * LONG_MS;
/** ms since a running job wrote its entry for the last time, which is its start */
function runs(j: Job, now: number): number {
  try { return now - statSync(`${process.env.AMP_SLOTS ?? '/tmp/amp-slots'}/${j.pid}.json`).mtimeMs; } catch { return 0; }
}

/** why the job cannot start now, or '' */
export function refusal(me: Job, s: State): string {
  const all = s.jobs.filter((j) => j.pid !== me.pid), run = all.filter((j) => !j.waiting), b = s.block;
  const gb = run.reduce((t, j) => t + j.gb, 0), timing = (j: Job) => j.kind === 'timing';
  if (run.some(timing)) return 'a timing run has the machine';
  if (timing(me) && run.length) return `${run.length} jobs still run`;
  const inBlock = !!b && s.now - b.end < GAP_MS && s.now - b.start < BLOCK_MS, turn = !b || inBlock || s.now - b.end > REST_MS;
  const drain = turn && !run.some((j) => runs(j, s.now) > DRAIN_MS);
  // without others that wait there is nothing to rest for
  if (timing(me) && !me.first && !turn && all.some((j) => j.waiting && !timing(j))) return 'the other jobs have their turn';
  // One strict order, so that two waiting jobs never wait for each other: releases, timing runs inside a block, age.
  // Ahead of a job count a release, a timing run whose turn it is, and whoever has waited long.
  const key = (j: Job) => [j.first ? 0 : 1, inBlock && drain && timing(j) ? 0 : 1, Date.parse(j.since), j.pid];
  const mine = key(me), ahead = (j: Job) => { const k = key(j), i = k.findIndex((x, n) => x !== mine[n]); return i >= 0 && k[i]! < mine[i]!; };
  // A big job that waits only for another big one holds nobody up; once that one has ended, the others make room for it.
  const bigs = run.filter((r) => r.kind === 'big'), full = (j: Job) => bigs.length > 0 && bigs.reduce((t, r) => t + r.gb, 0) + j.gb > BIG_GB;
  const held = (j: Job) => j.kind === 'big' && full(j);
  const next = all.find((j) => j.waiting && ahead(j) && !held(j) && (j.first || (timing(j) ? drain : s.now - Date.parse(j.since) > LONG_MS)));
  if (next) return next.first ? 'a release waits for room' : timing(next) ? 'a timing run waits for the machine' : 'others have waited longer';
  if (me.kind === 'big' && full(me)) return 'another big job runs';
  if (run.length >= MAX_JOBS) return `${run.length} jobs run`;
  if (gb + me.gb > TOTAL_GB) return `${gb} of ${TOTAL_GB} GB are taken`;
  if (s.free < START_FREE) return `only ${s.free} % of memory free`;
  if (s.disk < DISK_GB) return `only ${s.disk.toFixed(1)} GB of disk free`;
  return '';
}
