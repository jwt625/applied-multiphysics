// SPDX-License-Identifier: GPL-3.0-or-later
// Messages / Log / Progress stores. Every log row starts with its ISO timestamp (s.6).
import { nowIso } from '../engine/protocol';
import type { RunSteps, Step, SweepSteps } from './steps.ts';

export type Level = 'info' | 'warn' | 'error';
export interface LogRow { ts: string; level: Level; msg: string }

class AppLog {
	rows = $state<LogRow[]>([]);
	/** steps of the newest run (Progress tab); an older run that still reports is not shown */
	steps = $state.raw<Step[]>([]);
	private run: RunSteps | SweepSteps | null = null;

	add(level: Level, msg: string): void {
		this.rows.push({ ts: nowIso(), level, msg });
		if (this.rows.length > 2000) this.rows.splice(0, this.rows.length - 2000);
	}
	info(msg: string) { this.add('info', msg); }
	warn(msg: string) { this.add('warn', msg); }
	error(msg: string) { this.add('error', msg); }

	/** the next run to report is the one shown */
	newRun(): void { this.run = null; this.steps = []; }
	show = (r: RunSteps | SweepSteps): void => {
		this.run ??= r;
		if (this.run === r) this.steps = r.steps.map((s) => ({ ...s }));
	};
}

export const appLog = new AppLog();

/** Time part of an ISO timestamp for dense rows (the full stamp goes in the tooltip). */
export const tsShort = (ts: string): string => ts.slice(11, 23);
