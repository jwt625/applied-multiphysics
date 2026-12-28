// SPDX-License-Identifier: GPL-3.0-or-later
// Messages / Log / Progress stores. Every log row starts with its ISO timestamp (s.6).
import { nowIso } from '../engine/protocol';
import type { Brief, RunSteps, Step, SweepSteps } from './steps.ts';

export type Level = 'info' | 'warn' | 'error';
export interface LogRow { ts: string; level: Level; msg: string }

class AppLog {
	rows = $state<LogRow[]>([]);
	/** steps of the newest run (Progress tab); an older run that still reports is not shown */
	steps = $state.raw<Step[]>([]);
	/** the same run in one line, null when nothing is counted */
	brief = $state.raw<Brief | null>(null);
	private run: RunSteps | SweepSteps | null = null;
	/** while steps are counted, the time left moves on once a second */
	private timer: ReturnType<typeof setInterval> | null = null;

	add(level: Level, msg: string): void {
		this.rows.push({ ts: nowIso(), level, msg });
		if (this.rows.length > 2000) this.rows.splice(0, this.rows.length - 2000);
	}
	info(msg: string) { this.add('info', msg); }
	warn(msg: string) { this.add('warn', msg); }
	error(msg: string) { this.add('error', msg); }

	/** the next run to report is the one shown */
	newRun(): void { this.run = null; this.steps = []; this.count(null); }
	private count(b: Brief | null): void {
		this.brief = b;
		const on = !!b || this.steps.some((s) => s.state === 'running' && s.left);
		if (on) this.timer ??= setInterval(() => this.run?.tick(), 1000);
		else if (this.timer) { clearInterval(this.timer); this.timer = null; }
	}
	show = (r: RunSteps | SweepSteps): void => {
		this.run ??= r;
		if (this.run === r) { this.steps = r.steps.map((s) => ({ ...s })); this.count(r.brief); }
	};
}

export const appLog = new AppLog();

/** Time part of an ISO timestamp for dense rows (the full stamp goes in the tooltip). */
export const tsShort = (ts: string): string => ts.slice(11, 23);
