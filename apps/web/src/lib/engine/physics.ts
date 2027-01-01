// SPDX-License-Identifier: GPL-3.0-or-later
// Late binding to @amp/physics (L4): the glob is empty until packages/physics/src/index.ts exists, so the app builds and
// runs before L4 exports anything; once it does, its modules and registrations are used without an app change.
import type { PhysicsModule, RunContext } from '@amp/spec/types';
import type { Registry, Spec } from '@amp/spec';

export interface SolveStep { id: string; label?: string; physics: string[]; settings: Array<{ kind: 'physics' | 'coupling'; id: string; keys?: readonly string[] }> }
export interface PhysicsExports {
	modules?: PhysicsModule[] | Record<string, PhysicsModule>;
	registerPhysics?: (r: Registry) => Registry;
	physicsRegistry?: () => Registry;
	register?: (r: Registry) => void;
	registerAll?: (r: Registry) => void;
	/** L4: prepareRun(specData, {hFactor, signal, T}) -> RunContext (+ notes) */
	prepareRun?: (a: { spec: Record<string, unknown>; physicsId?: string; studyId?: string; hFactor?: number; signal?: AbortSignal; T?: number; case?: Record<string, unknown>; library?: { getProperty(id: string, prop: string, o?: { T?: number }): { value: number | Record<string, number> } } | null }) => Promise<RunContext & { notes?: string[] }>;
	/** steps of a study in solve order, with the places of their settings */
	solveSteps?: (spec: Spec, studyId?: string) => SolveStep[];
	/** which stiffness the solid studies use for a material, in words; library: its file has a tensor C */
	stiffnessInUse?: (spec: Spec, matId: string, library: boolean) => string[];
	RESULT_NAMES?: Record<string, { fields: string[]; scalars: string[] }>;
	/** plain words and unit of a result name; ids: the names in the model */
	resultWord?: (types: readonly string[], name: string, ids?: ReadonlySet<string>) => { text: string; unit?: string; vector?: boolean } | null;
	/** the names a study gives for sure, before it is solved */
	sureResults?: (type: string, study: string, dims: string, couplings?: readonly string[]) => { fields: string[]; scalars: string[] };
}

const found = import.meta.glob<PhysicsExports>('../../../../../packages/physics/src/index.ts');

let cached: Promise<PhysicsExports | null> | null = null;

export function loadPhysics(): Promise<PhysicsExports | null> {
	const load = Object.values(found)[0];
	if (!load) return Promise.resolve(null);
	return (cached ??= load().catch((e) => {
		cached = null;
		console.warn('@amp/physics failed to load', e);
		return null;
	}));
}

export function moduleList(p: PhysicsExports | null): PhysicsModule[] {
	if (!p?.modules) return [];
	return Array.isArray(p.modules) ? p.modules : Object.values(p.modules);
}

export function findModule(p: PhysicsExports | null, type: string): PhysicsModule | null {
	return moduleList(p).find((m) => m.type === type) ?? null;
}

export type { RunContext, Spec };
