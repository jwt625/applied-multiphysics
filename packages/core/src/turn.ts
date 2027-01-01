// SPDX-License-Identifier: GPL-3.0-or-later
// One run at a time per worker. Records of a run (linear solver, iterations, memory, arithmetic of the factors) and
// settings that hold during it stand in variables of their modules. That is right as long as no other run begins before
// it ends, which held while a solve never waited; one on the graphics processor does. So a run takes a turn: the next
// one begins when this one has ended, also after an error or a stop.

let last: Promise<void> = Promise.resolve();

/** Runs `f` after every run that asked before. `signal`: a run stopped while it waits never begins, and does not let others pass. Not to be nested. */
export async function inTurn<T>(f: () => Promise<T>, signal?: AbortSignal | null): Promise<T> {
  const before = last; let end!: () => void; const mine = new Promise<void>((ok) => { end = ok; });
  last = before.then(() => mine);
  let stop: (() => void) | undefined;
  try {
    if (signal) await Promise.race([before, new Promise<never>((_, no) => { stop = () => no(signal.reason); if (signal.aborted) stop(); else signal.addEventListener('abort', stop); })]);
    else await before;
    signal?.throwIfAborted();
    return await f();
  } finally { if (stop) signal!.removeEventListener('abort', stop); end(); }
}
