// SPDX-License-Identifier: GPL-3.0-or-later
// What the graphics panel of the workbench shows: the result or the convergence plot (DevLog-092 s.9). A run brings the
// plot to the front once there is something to draw, and the result when it is solved, or as soon as the shown result
// grows with the run (a curve over the points of a sweep). A view picked meanwhile stays until the next start.
export type FrontView = 'result' | 'convergence';
export interface Front { view: FrontView; /** the run in progress may still change the view */ follow: boolean }

/** a run shorter than this does not change the view, ms */
export const PLOT_AFTER_MS = 500;

export const FIRST: Front = { view: 'result', follow: false };
/** Someone started a run. */
export const started = (f: Front): Front => ({ ...f, follow: true });
/** There are curves, and the run takes long enough. */
export const drawn = (f: Front): Front => (f.follow ? { ...f, view: 'convergence' } : f);
/** The shown result has its first value and grows with the run: it takes the panel once, for the rest of the run. */
export const growing = (f: Front): Front => (f.follow ? { view: 'result', follow: false } : f);
/** The visitor picks a view (any view of the model is the result): it stays until the next start. */
export const picked = (_: Front, view: FrontView): Front => ({ view, follow: false });
/** The run ended: solved shows the result; after a failure or a stop the plot stays, and a failure with curves shows it. */
export function ended(f: Front, how: 'solved' | 'failed' | 'stopped', curves: boolean): Front {
	const view = !f.follow ? f.view : how === 'solved' ? 'result' : how === 'failed' && curves ? 'convergence' : f.view;
	return { view, follow: false };
}
