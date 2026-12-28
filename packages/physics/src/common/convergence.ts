// SPDX-License-Identifier: GPL-3.0-or-later
// Record of the iterations of a run (DevLog-092): error against iteration of nonlinear and iterative linear solves, and
// the time steps of a time study. The study driver sets it up around a run (one run at a time per JS realm, like the
// linear solver setting in scalar.ts); without it `track` gives null and the loops record nothing. The loops hand in
// numbers they have anyway: no result depends on the record.
import type { ConvergenceCurve, ConvergencePart } from '@amp/spec/types';

/** Points of one curve; beyond it every second solve is left out (of a single solve every second point). */
export const MAX_POINTS = 3000;
/** Shortest time between two parts sent while the run goes on, ms. */
const SEND_MS = 200;

/** Quantities, as the axis names them. */
export const RESIDUAL = 'residual over right side';
export const UPDATE_VT = 'largest change of a potential, in thermal voltages';
export const CHANGE_T = ['Temperature', 'largest change over largest temperature'] as const;
export const LOAD_RESIDUAL = ['Heat balance', 'residual over load'] as const;
export const MODE_RESIDUAL = 'residual over the eigenvalue';
export const FIRST_RESIDUAL = ['Heat balance', 'residual over the first one'] as const;

type Head = Pick<ConvergenceCurve, 'kind' | 'name' | 'quantity' | 'unit' | 'along'>;

export class Track {
  readonly curve: ConvergenceCurve;
  /** first point and solve that were not sent yet, or changed since */
  sentPoints = 0; sentSolves = 0;
  /** the page knows that this curve exists, so that it can keep room for it */
  told = false;
  /** x of the last point */
  count = 0;
  private rec: Recorder;
  constructor(rec: Recorder, head: Head) {
    this.rec = rec;
    this.curve = { ...head, ...(rec.physics ? { physics: rec.physics } : {}), x: [], y: [], solves: [] };
  }
  /** a new solve begins; `at`: where, in words (default: what the run says it is at) */
  begin(tol?: number, at?: string): this {
    const c = this.curve, where = at ?? this.rec.at;
    if (c.x.length > MAX_POINTS) this.thin();
    c.solves.push({ from: c.x.length, ok: null, ...(tol !== undefined ? { tol } : {}), ...(where ? { at: where } : {}) });
    return this;
  }
  /** error after the next iteration; `x`: its place on the axis when it is not the next number; `send`: false when points of other curves follow */
  push(y: number, x = this.count + 1, send = true): void {
    const c = this.curve;
    this.count = x;
    c.x.push(x); c.y.push(y);
    if (c.x.length > 2 * MAX_POINTS) this.thin();
    if (send) this.rec.send(false);
  }
  /** the solve ended: at its tolerance or not */
  end(ok: boolean): void {
    const c = this.curve, s = c.solves.at(-1);
    if (!s || s.ok !== null) return;
    s.ok = ok;
    this.sentSolves = Math.min(this.sentSolves, c.solves.length - 1);
  }
  /** a ramp of steps: size of the step just tried; the line breaks where one failed and goes on with the smaller one */
  tried(y: number, ok: boolean): void {
    if (this.curve.solves.at(-1)?.ok !== null) this.begin(undefined, '');
    this.push(y);
    if (!ok) this.end(false);
  }
  private thin(): void {
    const c = this.curve, n = c.solves.length, x: number[] = [], y: number[] = [], solves: ConvergenceCurve['solves'] = [];
    const many = n > 2;
    c.solves.forEach((s, k) => {
      if (many && (n - 1 - k) % 2) { c.dropped = (c.dropped ?? 0) + 1; return; }
      const to = c.solves[k + 1]?.from ?? c.x.length;
      solves.push({ ...s, from: x.length });
      for (let i = s.from; i < to; i++) if (many || (to - 1 - i) % 2 === 0) { x.push(c.x[i]!); y.push(c.y[i]!); }
    });
    c.x = x; c.y = y; c.solves = solves;
    this.sentPoints = 0; this.sentSolves = 0;
  }
}

export class Recorder {
  readonly tracks: Track[] = [];
  /** physics being solved, and where the run is, in words */
  physics = '';
  at = '';
  private last = -Infinity;
  private out: ((parts: ConvergencePart[]) => void) | undefined;
  constructor(out?: (parts: ConvergencePart[]) => void) { this.out = out; }

  track(head: Head): Track {
    let t = this.tracks.find((q) => q.curve.name === head.name && q.curve.kind === head.kind && (q.curve.physics ?? '') === this.physics);
    if (!t) { t = new Track(this, head); this.tracks.push(t); }
    return t;
  }
  /** the points since the last part; at most every SEND_MS unless `now` */
  send(now: boolean): void {
    if (!this.out) return;
    const t = performance.now();
    if (!now && t - this.last < SEND_MS) return;
    this.last = t;
    const parts: ConvergencePart[] = [];
    this.tracks.forEach((k, index) => {
      const c = k.curve;
      if (k.told && k.sentPoints === c.x.length && k.sentSolves === c.solves.length) return;
      k.told = true;
      const { x, y, solves, ...head } = c;
      parts.push({ index, head, from: k.sentPoints, x: x.slice(k.sentPoints), y: y.slice(k.sentPoints), solvesFrom: k.sentSolves, solves: solves.slice(k.sentSolves).map((s) => ({ ...s })) });
      k.sentPoints = c.x.length; k.sentSolves = c.solves.length;
    });
    if (parts.length) this.out(parts);
  }
  curves(): ConvergenceCurve[] { return this.tracks.map((t) => t.curve).filter((c) => c.x.length); }
}

let ambient: Recorder | null = null;
/** The recorder of the run, for loops that name where they are. */
export const recorder = (): Recorder | null => ambient;
/** The curve of a loop, or null when nothing is recorded. */
export const track = (kind: ConvergenceCurve['kind'], name: string, quantity: string, unit = '1'): Track | null => ambient && ambient.track({ kind, name, quantity, unit });

/** Modes of one search with a curve of their own; the others share one. */
export const MODES_SHOWN = 12;
/** Where a second search of the same values is. */
export const AGAIN = 'search repeated with more vectors';
export interface ModeSearch {
  /** `vectors`: search vectors tried so far; `res`: residual per value, nearest to the search value first */
  step(vectors: number, res: ArrayLike<number>): void;
  /** the search starts anew from what it found (another shift), counting its vectors from 0: the same solve goes on */
  resume(): void;
  /** the search is over; one that did not settle leaves the modes above the tolerance as missed */
  end(ok: boolean): void;
}
/** Smallest residual kept, half the spacing of numbers at 1: the search estimates far smaller ones, which rounding does not allow. */
const ROUNDING = Number.EPSILON / 2;
/**
 * The curves of a mode search: one per mode asked for, and one for the largest residual of the others that the search
 * has to settle as well. x counts the vectors tried: the size of the search space until a restart shortens it, and no
 * line goes back then. `per`: values that stand for one mode. Null when nothing is recorded.
 */
export function modeSearch(o: { modes: number; tol: number; per?: number; note?: string }): ModeSearch | null {
  const rec = ambient;
  if (!rec) return null;
  const own = Math.max(1, Math.min(o.modes, MODES_SHOWN)), per = o.per ?? 1, where = [rec.at, o.note].filter(Boolean).join(', ');
  const curve = (name: string): Track => rec.track({ kind: 'modes', name, quantity: MODE_RESIDUAL, unit: '1' });
  const tracks = Array.from({ length: own }, (_, k) => curve(`Mode ${k + 1}`));
  let base = Math.max(...tracks.map((t) => t.count)), last = 0, rest: Track | null = null;
  for (const t of tracks) t.begin(o.tol, where);
  rec.send(false);
  return {
    step(vectors, res) {
      last = vectors;
      const worst = (from: number, to: number): number => { let m = ROUNDING; for (let i = from; i < Math.min(to, res.length); i++) m = Math.max(m, res[i]!); return m; };
      tracks.forEach((t, k) => { if (k * per < res.length) t.push(worst(k * per, (k + 1) * per), base + vectors, false); });
      if (res.length > own * per) (rest ??= curve('Other modes').begin(o.tol, where)).push(worst(own * per, res.length), base + vectors, false);
      rec.send(false);
    },
    resume() { base += last; last = 0; },
    end(ok) { for (const t of rest ? [...tracks, rest] : tracks) t.end(ok || t.curve.y.at(-1)! < o.tol); },
  };
}

/** Run `f` with a recorder; the last part goes out also when it throws, and a solve that was under way counts as failed. */
export async function recording<T extends { convergence?: ConvergenceCurve[] }>(rec: Recorder, f: () => Promise<T>, cancelled: () => boolean): Promise<T> {
  const before = ambient;
  ambient = rec;
  try {
    const sol = await f(), curves = rec.curves();
    if (curves.length) sol.convergence = curves;
    return sol;
  } catch (e) {
    if (!cancelled()) for (const t of rec.tracks) t.end(false);
    throw e;
  } finally { ambient = before; rec.send(true); }
}
