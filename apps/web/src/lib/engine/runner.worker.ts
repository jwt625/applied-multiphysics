// SPDX-License-Identifier: GPL-3.0-or-later
// Engine runner Web Worker (C6, DevLog-011 s.1.6): spec text -> parse/validate (@amp/spec) -> geometry + mesh
// (@amp/geom, @amp/mesh; @amp/physics prepareRun when exported) -> every physics of the chosen study (RunOptions
// studyId, default the first; DevLog-040 study picker) through the
// @amp/physics study driver `runStudy` (C11: couplings, merged solution with physics tags; DevLog-031), or the single
// module run when the driver is not exported. Without a registered module or coupling implementation the run ends
// with `unavailable` and its reasons; nothing is computed in its place.
/// <reference lib="webworker" />
import { activeData, couplingHints, formatIssues, parseSpecText, runnable, switchedOff } from '@amp/spec';
import type { Mesh, PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { buildMesh } from './spec-adapter';
import { preloadMaterials, defaultLibrary } from './materials-node-shim';
import { meshFromSpec } from '@amp/mesh/spec';
import { pictureMesh, type Picture } from './picture';
import { meshPlan, tooMany } from './mesh-estimate';
import { toMesh2D, triShapeQuality } from '../post/field2d';
import { cellQuality } from '../post/solid3d';
import { findModule, loadPhysics, type PhysicsExports } from './physics';
import { appRegistry } from './registry';
import type { SweepStore } from '@amp/physics';
import { orderMsg } from '../state/steps.ts';
import { nowIso, type FromRunner, type RunOptions, type ToRunner } from './protocol';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

/** @amp/physics study driver (C11), when exported. */
interface StudyDriver {
	runStudy?: (prep: RunContext, o?: { progress?: RunContext['progress']; signal?: AbortSignal }) => Promise<Solution>;
	studyReadiness?: (spec: Spec, studyId?: string, o?: { library?: unknown }) => { ready: boolean; reasons: string[]; order: string[] };
	solveSteps?: (spec: Spec, studyId?: string) => Array<{ id: string; label?: string }>;
}
const runs = new Map<string, AbortController>();
/** what the points of the sweep at hand hand on (RunOptions.sweep); any other run lets it go */
let kept: { id: string; store: SweepStore; /** the mesh that the page has */ sent?: Mesh } | null = null;
function storeOf(phys: PhysicsExports | null, { sweep, top }: RunOptions): SweepStore | null {
	if (kept && kept.id !== sweep) { kept.store.clear(); kept = null; }
	const make = (phys as { SweepStore?: new (top?: number) => SweepStore } | null)?.SweepStore;
	if (sweep && make) kept ??= { id: sweep, store: new make(top) };
	return kept?.store ?? null;
}

const post = (m: FromRunner, transfer: Transferable[] = []) => ctx.postMessage(m, transfer);

function solutionBuffers(s: Solution): ArrayBuffer[] {
	// the values at the nodes of each cell are most of a result: a copy left here would lie beside the next solve
	const b = s.fields.flatMap((f) => (f.elementNodal ? [f.data, f.elementNodal] : [f.data]).map((x) => x.buffer as ArrayBuffer));
	if (s.steps) b.push(s.steps.values.buffer as ArrayBuffer);
	return [...new Set(b)];
}

function firstStudy(data: unknown): string | undefined {
	const s = (data as { studies?: Array<{ id?: string }> }).studies;
	return Array.isArray(s) ? s[0]?.id : undefined;
}

async function run(id: string, specText: string, opts: RunOptions) {
	const ac = new AbortController();
	runs.set(id, ac);
	let stage = 'parse';
	const progress: RunContext['progress'] = (st, frac, msg, more) => post({ type: 'progress', id, stage: st, frac, ...(msg ? { msg } : {}), ...(more ? { more } : {}), ts: nowIso() });
	try {
		const t0 = performance.now();
		const phys = await loadPhysics(), store = storeOf(phys, opts);
		const { reg, source } = appRegistry(phys);
		let parsed = parseSpecText(specText, reg);
		// unfinished entries (DevLog-089 s.8): left out and named when this run does not read them, else it stops with the list
		const said: string[] = [];
		if (parsed.data && !opts.meshOnly) for (const h of couplingHints(activeData(parsed.data), reg)) if (h.study === (opts.studyId ?? firstStudy(parsed.data))) said.push(h.message);
		const offs = opts.meshOnly ? [] : switchedOff(parsed.data, opts.studyId);
		if (offs.length) said.push(`switched off in this result: ${offs.join(', ')}`);
		if (!parsed.ok && parsed.data && typeof parsed.data === 'object') {
			const r = runnable(parsed.data, reg, opts.meshOnly ? 'geometry' : opts.studyId === undefined ? {} : { study: opts.studyId });
			if (r.data) { said.push(...r.left.map((l) => `left out, not finished: ${l.what} (${l.why})`)); parsed = { ...parsed, ...r.check, data: r.data }; }
			else if (r.needs.length) { post({ type: 'unavailable', id, reasons: r.needs.map((l) => `${l.what}: ${l.why}`), ts: nowIso() }); return; }
		}
		const tParse = performance.now() - t0;
		if (!parsed.ok || !parsed.spec) throw new Error(`spec does not validate:\n${formatIssues(parsed.issues)}`);
		progress('parse', 1, `${source}, ${tParse.toFixed(1)} ms`);
		if (ac.signal.aborted) return;

		// readiness of every physics of the chosen study (default: the first) and of its couplings (C4, C11) before any mesh
		const study = opts.studyId !== undefined ? parsed.spec.studies?.find((x) => x.id === opts.studyId) : parsed.spec.studies?.[0];
		const reasons: string[] = [];
		if (opts.studyId !== undefined && !study) reasons.push(`no study '${opts.studyId}' in the spec`);
		const ready: Array<{ mod: PhysicsModule; pid: string }> = [];
		const drv = phys as (PhysicsExports & StudyDriver) | null;
		// a wave study needs the permittivity of its library materials at its frequencies: said before the mesh
		const refs = study?.type === 'frequency' && parsed.spec.materials?.some((m) => (m as { ref?: string }).ref);
		if (refs) await preloadMaterials();
		const sr = study && drv?.studyReadiness ? drv.studyReadiness(parsed.spec, study.id, refs ? { library: defaultLibrary() } : {}) : null;
		const order: string[] = sr ? sr.order : ((study as { physics?: string[] } | undefined)?.physics ?? []);
		if (sr) reasons.push(...sr.reasons);
		for (const pid of order) {
			const node = parsed.spec.physics?.find((p) => p.id === pid);
			const mod = node ? findModule(phys, node.type) : null;
			if (!node) { if (!sr) reasons.push(`physics '${pid}' not in the spec`); }
			else if (!mod) { if (!sr) reasons.push(`no @amp/physics module registered for type '${node.type}' (${pid})`); }
			else if (sr) ready.push({ mod, pid });
			else {
				const r = mod.readiness(parsed.spec, pid);
				if (!r.ready) reasons.push(...r.reasons.map((x) => `${pid}: ${x}`));
				else ready.push({ mod, pid });
			}
		}
		if (!study && opts.studyId === undefined) reasons.push('no study in the spec');
		if (!phys?.prepareRun && ready.length) reasons.push('@amp/physics prepareRun is not exported: no run context (materials, study) can be built');
		const solve = !opts.meshOnly && !reasons.length && ready.length > 0 && !!phys?.prepareRun;

		stage = 'mesh';
		if (!opts.meshOnly) for (const n of said) progress('prepare', 1, n);
		// a new model: nothing to draw, and nothing wrong
		if (!parsed.spec.geometry.features.length) { post({ type: 'unavailable', id, reasons: opts.meshOnly ? [] : ['the geometry has no shape yet', ...reasons], ts: nowIso() }); return; }
		// a mesh that would fill the memory is not built before the visitor says so
		// (finer levels of a run that is there are planned with its memory and unknowns: post/mesh-study.ts)
		const scale = opts.meshScale ?? 1;
		let much = '';
		if (scale >= 1 && (!opts.meshOnly || scale !== 1)) try {
			const p = meshPlan(activeData(parsed.data) as Record<string, unknown>, opts.meshOnly ? {} : { study: study?.id ?? '' });
			// nobody can allow what cannot be built
			much = (scale === 1 ? p.over : '') || (opts.anyway ? '' : tooMany(p.cells / scale ** (parsed.spec.geometry.dim === 3 ? 3 : 2)));
		} catch { /* the mesher says what is wrong */ }
		if (much && !opts.meshOnly) { post({ type: 'unavailable', id, reasons: [...reasons, much], ts: nowIso() }); return; }
		progress('mesh', 0);
		let mesh: Mesh;
		let ms = { parse: tParse, geometry: 0, mesh: 0 };
		let prep: (RunContext & { notes?: string[] }) | null = null;
		let meshSource: string;
		let picture: Picture | undefined;
		const tm = performance.now();
		if (solve) {
			await preloadMaterials();
			// prepareRun's own default library is Node-only (null in a worker): pass the preloaded browser library so
			// `ref: materials/<id>` properties resolve (found 2026-11-07, DevLog-030 / DevLog-029)
			prep = await phys!.prepareRun!({ spec: parsed.data as Record<string, unknown>, physicsId: ready[0]!.pid, studyId: study!.id, hFactor: opts.meshScale ?? 1, signal: ac.signal, library: defaultLibrary(), ...(store ? { store } : {}), ...(opts.case ? { case: opts.case } : {}) });
			mesh = prep.mesh;
			meshSource = '@amp/physics prepareRun (solve order)';
		} else {
			if (scale === 1 || much) {
				if (opts.meshOnly) ({ mesh, picture } = pictureMesh(parsed.data as Record<string, unknown>)); else mesh = meshFromSpec(parsed.data as Record<string, unknown>, { order: 1 });
				meshSource = picture?.auto ? `size for the picture only: ${picture.auto}` : '@amp/mesh meshFromSpec (order 1)';
			} else {
				// coarse drag preview: the same features and size field with every size scaled (meshFromSpec has no scale)
				try {
					mesh = buildMesh(parsed.spec, parsed.params, opts.meshScale!).mesh;
					meshSource = `apps/web spec adapter (sizes x${opts.meshScale})`;
				} catch (e) {
					if (!opts.meshOnly) throw e;
					({ mesh, picture } = pictureMesh(parsed.data as Record<string, unknown>));
					meshSource = 'size for the picture only';
				}
			}
		}
		ms = { parse: tParse, geometry: 0, mesh: performance.now() - tm };
		progress('mesh', 1, `${mesh.cells.domain.length} ${mesh.cells.type} cells, ${meshSource}`);
		// the mesh of the point before: the page has it, and another copy for every point is much beside a large solve
		if (kept && kept.sent === mesh && !opts.meshOnly) post({ type: 'mesh-again', id, ms, source: meshSource, ts: nowIso() });
		else {
			// structured clone (no transfer): the worker still needs the mesh for the solve
			// element quality computed here, off the main thread (audit S6)
			const quality = mesh.dim === 2 ? triShapeQuality(toMesh2D(mesh)) : cellQuality(mesh);
			post({ type: 'mesh', id, mesh, quality, ms, source: meshSource, ...(picture ? { picture } : {}), ts: nowIso() }, [quality.buffer]);
			if (kept) kept.sent = mesh;
		}
		if (opts.meshOnly || ac.signal.aborted) return;
		if (!solve || !prep) {
			post({ type: 'unavailable', id, reasons: reasons.length ? reasons : ['nothing to run'], ts: nowIso() });
			return;
		}
		stage = 'solve';
		for (const n of prep.notes ?? []) progress('prepare', 1, n);
		const { mod, pid } = ready[0]!;
		const steps = drv?.solveSteps?.(parsed.spec, study!.id) ?? [];
		progress('order', 0, steps.length ? orderMsg(steps.map((x) => x.id.split('+')), steps.map((x) => x.label)) : orderMsg(ready.map((r) => [r.pid])));
		const memory = opts.memory ? { memory: { ...opts.memory, ...(opts.anyway ? { anyway: true } : {}) } } : {};
		let sol;
		try {
			// all physics of the study in coupling order (one physics without couplings = the plain module run)
			sol = drv?.runStudy
				? await drv.runStudy({ ...prep, ...memory, physicsId: pid, progress, signal: ac.signal }, { progress, signal: ac.signal })
				: await mod.run({ ...prep, ...memory, physicsId: pid, progress, signal: ac.signal });
		} catch (e) {
			// a module that cannot run with the inputs it was given (e.g. a material value that is N/A) has no result
			// its matrix or factor may be half made
			kept?.store.clear();
			if (ac.signal.aborted) return;
			// its message is a question to the visitor (picture-says.ts)
			if ((e as { memory?: boolean }).memory) { post({ type: 'unavailable', id, reasons: [(e as Error).message], ts: nowIso() }); return; }
			post({ type: 'unavailable', id, reasons: [`${ready.length > 1 ? 'study' : pid}: ${(e as Error).message}`, ...(prep.notes ?? [])], ts: nowIso() });
			return;
		}
		if (ac.signal.aborted) return;
		post({ type: 'result', id, solution: sol, ts: nowIso() }, solutionBuffers(sol));
	} catch (e) {
		if (ac.signal.aborted) return;
		post({ type: 'error', id, message: e instanceof Error ? e.message : String(e), stage, ts: nowIso() });
	} finally {
		runs.delete(id);
	}
}

ctx.onmessage = (ev: MessageEvent<ToRunner>) => {
	const m = ev.data;
	if (m.type === 'run') void run(m.id, m.specText, (m.options ?? {}) as RunOptions);
	else if (m.type === 'cancel') runs.get(m.id)?.abort();
};
