// SPDX-License-Identifier: GPL-3.0-or-later
// Every plot of a solved model, opened one after another in the workbench: does it show what it names? Used by e2e-smoke.ts.
import type { Page } from 'playwright-core';

/** what the page says about one open plot */
export interface PlotSeen {
	id: string; type: string;
	/** studies it reads that the run does not answer for (study-results.ts, plotUnsolved) */
	other: string[];
	/** lines that say what could not be evaluated */
	errors: string[];
	/** lines about items that this view does not draw */
	notes: string[];
	/** the drawing came to its end within the time */
	drawn: boolean;
}
/** The words of the results adapter for an expression of a study that is not solved (study-results.ts, notSolvedText). */
const OTHER = /study '([^']+)' has no results yet/;

/**
 * Failures and warnings of the plots of a run, in the order of the model; the first is the picture on the card. A plot, or a
 * curve of it, that reads another study which this run did not solve is right to be empty, except the first: the first Compute opens it. Everything else that has no values
 * is a fault of the model or the program, whichever plot it is in. An item that the view cannot draw is a warning.
 */
export function judgePlots(seen: readonly PlotSeen[]): { fails: string[]; warns: string[]; checked: number; other: number; bad: PlotSeen[] } {
	const fails: string[] = [], warns: string[] = [], bad: PlotSeen[] = []; let checked = 0, other = 0;
	seen.forEach((p, i) => {
		const n = fails.length + warns.length;
		const name = `${i ? 'plot' : 'first plot'} '${p.id}'`, own = p.errors.filter((e) => { const m = OTHER.exec(e); return !m || !p.other.includes(m[1]!); });
		if (p.other.length) other++; else checked++;
		if (!i && p.other.length && !p.drawn) fails.push(`${name}: it reads study '${p.other[0]}', which the first Compute does not solve`);
		if (own.length) fails.push(`${name}: not evaluated: ${own.slice(0, 3).join('; ')}${own.length > 3 ? `; and ${own.length - 3} more` : ''}`);
		else if (!p.drawn && !p.other.length) fails.push(`${name}: nothing drawn`);
		// without its study a plot has no field to tell what it can draw
		if (p.notes.length && !p.other.length) warns.push(`${name}: not drawn: ${p.notes.join('; ')}`);
		if (fails.length + warns.length > n) bad.push(p);
	});
	return { fails, warns, checked, other, bad };
}

type W = Window & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Opens each enabled plot of the model in turn after a solve and reads what stands on it. `ms`: longest wait for one plot. */
export async function readPlots(page: Page, ms: number): Promise<PlotSeen[]> {
	const list = await page.evaluate(async () => {
		const s = (window as unknown as W).__ampWorkbench.session, M = (await import(/* @vite-ignore */ '/src/lib/state/study-results.ts' as string)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
		return ((s.model.data?.results?.plots ?? []) as Array<{ id: string; type: string; enabled?: boolean }>).filter((p) => p.enabled !== false).map((p) => ({ id: p.id, type: p.type, other: M.plotUnsolved(s.model.data, p.id, s.solvedStudy) as string[] }));
	});
	const out: PlotSeen[] = [];
	for (const p of list) {
		const opened = await page.evaluate((id) => {
			const w = (window as unknown as W).__ampWorkbench, was = w.plots.plot1d === id ? -1 : (w.plots.plotSeq as number), r = w.showPlot(id) as { ok: boolean; message?: string };
			return { was, bad: r.ok ? '' : (r.message ?? 'could not be opened') };
		}, p.id);
		if (opened.bad) { out.push({ ...p, errors: [opened.bad], notes: [], drawn: false }); continue; }
		const look = () => page.evaluate(({ line, was }) => {
			const on = (e: Element | null): e is HTMLElement => !!e && e.getClientRects().length > 0, tips = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].filter(on);
			if (line) {
				const root = [...document.querySelectorAll('.p1')].find(on), wait = root?.querySelector<HTMLElement>('.msg [data-study]')?.dataset.study, msg = wait ? `study '${wait}' has no results yet` : (root?.querySelector('.msg')?.textContent?.trim() ?? ''), busy = !root || msg === 'evaluating...' || (was >= 0 && (window as unknown as W).__ampWorkbench.plots.plotSeq <= was && !msg);
				return { errors: [...tips('.p1 .errs > div').map((e) => e.textContent!.trim()), ...(msg && !busy ? [msg] : [])], notes: [] as string[], drawn: !busy && !!root!.querySelector('canvas, svg') };
			}
			const chips = tips('.gnotes > span'), text = (e: HTMLElement) => (e.dataset.tip ?? '').split('\n').filter(Boolean);
			return {
				// a chip in the colour of a fault: "n not evaluated", or the step that is missing; "a mode may be missing" is about the solve
				errors: chips.filter((e) => e.classList.contains('crit') && !/may be missing/.test(e.textContent!)).flatMap((e) => (/not evaluated/.test(e.textContent!) ? text(e) : [e.textContent!.trim()])),
				notes: chips.filter((e) => /not drawn/.test(e.textContent!)).flatMap(text),
				drawn: tips('.gfx').some((e) => e.dataset.drawn === 'true')
			};
		}, { line: p.type === 'plot1d', was: opened.was });
		// a plot that waits for another study may stay empty: it gets 3 s
		// an error of one item can come after the rest is drawn: the same answer three times in a row
		let now = await look(), same = 0;
		for (const t0 = Date.now(), end = p.other.length ? Math.min(ms, 3000) : ms; Date.now() - t0 < end && same < 3;) {
			await page.waitForTimeout(150);
			const next = await look();
			same = (next.drawn || next.errors.length) && JSON.stringify(next) === JSON.stringify(now) ? same + 1 : 0;
			now = next;
		}
		out.push({ ...p, ...now });
	}
	return out;
}
