// SPDX-License-Identifier: GPL-3.0-or-later
// The real Session of the workbench in Node, without a browser: the runes are compiled as for a server, the engine runs
// in this process on a coarse mesh (or is a stand-in), and the evaluations go through the handler of the post worker.
// The stand-in workers answer nothing.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';
import type { Mesh, Solution } from '@amp/spec/types';
import type { ResultsToWorker } from '../src/lib/results/api.ts';
import type { Session } from '../src/lib/workbench/session.svelte.ts';
import type { RunHandlers, RunOutcome } from '../src/lib/engine/client.ts';

registerHooks({
	resolve(s, c, next) {
		if (/^\.\.?\//.test(s) && c.parentURL?.includes('/src/lib/')) for (const e of ['', '.ts', '.svelte.ts', '/index.ts']) { const u = new URL(s + e, c.parentURL); if (/\.\w+$/.test(u.pathname) && existsSync(fileURLToPath(u))) return next(u.href, c); }
		return next(s, c);
	},
	load(url, c, next) {
		if (!url.includes('/src/lib/') || !url.endsWith('.ts')) return next(url, c);
		let src = readFileSync(fileURLToPath(url), 'utf8');
		if (!url.endsWith('.svelte.ts') && !src.includes('import.meta.glob')) return next(url, c);
		src = stripTypeScriptTypes(src).replace(/import\.meta\.glob\s*\([^;]*\)/g, '({})');
		return { format: 'module', shortCircuit: true, source: url.endsWith('.svelte.ts') ? compileModule(src, { generate: 'server', filename: fileURLToPath(url).replace(/\.ts$/, '.js') }).js.code : src };
	}
});
class Silent { onmessage = null; onerror = null; onmessageerror = null; postMessage() {} terminate() {} addEventListener() {} }
Object.assign(globalThis, { Worker: Silent });

const { Session: Workbench } = await import('../src/lib/workbench/session.svelte.ts');
const { handleResults } = await import('../src/lib/results/eval-worker.ts');
const physics = await import('@amp/physics'), { prepareRun, runStudy } = physics;
const { parseSpecText } = await import('@amp/spec');
const { appRegistry } = await import('../src/lib/engine/registry.ts');
export type { Session };

export type Solve = (data: any, study: string) => Promise<{ mesh: Mesh; solution: Solution }>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** a real solve on a mesh of `hFactor` times the size */
export const coarse = (hFactor: number): Solve => async (data, study) => {
	const st = data.studies.find((x: { id: string }) => x.id === study), ctx = await prepareRun({ spec: data, physicsId: st.physics[0], studyId: study, hFactor, level: 0 } as Parameters<typeof prepareRun>[0]) as unknown as { mesh: Mesh };
	return { solution: await runStudy(ctx as never, { studyId: study }) as Solution, mesh: ctx.mesh };
};

/** A session over the text of a model. `solve` stands for the engine; a run it throws in ends as an error, or, with a list as the cause, as one that cannot be solved for these reasons. */
export async function open(text: string, solve: Solve, id = 'test'): Promise<Session> {
	const { reg } = appRegistry(physics as never), s = await Workbench.open(id, text, reg);
	const run = async (specText: string, o: { studyId?: string; meshOnly?: boolean }, h: RunHandlers = {}): Promise<RunOutcome> => {
		const t0 = performance.now(), data = parseSpecText(specText, reg).data as { studies: Array<{ id: string }> };
		if (o.meshOnly) return { kind: 'meshed', ms: 0 };
		try {
			const r = await solve(data, o.studyId ?? data.studies[0]!.id);
			h.mesh?.(r.mesh, new Float64Array(r.mesh.cells.domain.length).fill(1), { parse: 0, geometry: 0, mesh: 0 }, 'test');
			return { kind: 'result', solution: r.solution, ms: performance.now() - t0 };
		} catch (e) { const why = (e as Error).cause; return Array.isArray(why) ? { kind: 'unavailable', reasons: why as string[], ms: 0 } : { kind: 'error', message: (e as Error).message, ms: performance.now() - t0 }; }
	};
	const e = s.engine as unknown as Record<string, unknown>;
	e.run = run;
	e.cancel = () => {};
	e.runSweep = async (jobs: Array<{ specText: string; options: object; handlers: RunHandlers }>, onPoint: (i: number, o: RunOutcome) => void) => {
		const out: RunOutcome[] = [];
		for (const [i, j] of jobs.entries()) { const r = await run(j.specText, j.options, j.handlers); j.handlers.done?.(r); onPoint(i, r); out.push(r); await settled(s); }
		return out;
	};
	// a point that was let go is solved again by a second engine
	(s as unknown as { reEngine: unknown }).reEngine = { run, cancel() {}, dispose() {} };
	(s.post as unknown as Record<string, unknown>).call = async (m: ResultsToWorker) => (await handleResults({ ...m, req: 0 })).reply;
	s.sweepEnabled = true;
	return s;
}

/** until the values of every solved point are there */
export async function settled(s: Session): Promise<void> {
	for (let k = 0; k < 20_000 && s.sweep?.points.some((p) => p.status === 'solved' && p.evals === null); k++) await new Promise((r) => setTimeout(r, 5));
}
