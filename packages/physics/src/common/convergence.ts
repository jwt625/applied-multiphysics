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
export const FIRST_RESIDUAL = ['Heat balance', 'residual over the first one'] as const;

type Head = Pick<ConvergenceCurve, 'kind' | 'name' | 'quantity' | 'unit'>;

export class Track {
  readonly curve: ConvergenceCurve;
  /** first point and solve that were not sent yet, or changed since */
  sentPoints = 0; sentSolves = 0;
  /** the page knows that this curve exists, so that it can keep room for it */
  told = false;
  private count = 0;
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
  /** error after the next iteration */
  push(y: number): void {
    const c = this.curve;
    c.x.push(++this.count); c.y.push(y);
    if (c.x.length > 2 * MAX_POINTS) this.thin();
    this.rec.send(false);
  }
  /** the solve ended: at its tolerance or not */
  end(ok: boolean): void {
    const c = this.curve, s = c.solves.at(-1);
    if (!s || s.ok !== null) return;
    s.ok = ok;
    this.sentSolves = Math.min(this.sentSolves, c.solves.length - 1);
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
