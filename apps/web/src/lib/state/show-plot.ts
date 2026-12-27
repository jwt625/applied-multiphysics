// SPDX-License-Identifier: GPL-3.0-or-later
// Opening a plot group, the same way for a click in the tree and for the agent (`show_plot`): the group is drawn at its
// own step. A mode chosen before (a line of the Modes table, a measured row) belongs to the earlier view and is dropped.
import type { NavResult } from '@amp/agent';

export interface PlotOpener { /** forget the mode chosen by a click */ dropMode(): void; select(pointer: string): void; show(id: string, type: string): void }

/** Open a group that is known to exist. */
export function openPlot(v: Pick<PlotOpener, 'dropMode' | 'show'>, id: string, type: string): void { v.dropMode(); v.show(id, type); }

/** Open a group by id, or say which ids there are. */
export function openPlotById(v: PlotOpener, plots: ReadonlyArray<{ id?: unknown; type?: unknown }>, id: string): NavResult {
	const i = plots.findIndex((g) => g?.id === id);
	if (i < 0) return { ok: false, message: `no plot group '${id}' (results.plots ids: ${plots.map((g) => String(g?.id)).join(', ') || 'none'})` };
	v.select(`/results/plots/${i}`);
	openPlot(v, id, String(plots[i]!.type));
	return { ok: true };
}
