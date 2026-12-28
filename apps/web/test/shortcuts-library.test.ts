// SPDX-License-Identifier: GPL-3.0-or-later
// Repeat cells, Revolve and Mirror on every library model and every one of its studies: a button that is not grey writes
// a model that validates and copies that stand on the mesh. No solve: the mesh of the solver and one named field do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createOpLog, parseYaml, resolveParams } from '@amp/spec';
import type { Mesh } from '@amp/spec/types';
import { physicsRegistry, prepareRun } from '@amp/physics';
import { datasetProblems } from '../src/lib/results/adapter.ts';
import { chainTo } from '../src/lib/results/chains.ts';
import { runStudies } from '../src/lib/results/api.ts';
import type { PlotCtx } from '../src/lib/results/plot-ops.ts';
import { shortcutPatch, shortcutsOf } from '../src/lib/results/shortcuts.ts';

type Study = { id: string; physics?: string[]; settings?: { study?: string } };
type Data = { geometry?: { axisym?: boolean }; physics?: Array<{ bcs?: Array<{ type: string }> }>; studies?: Study[]; params?: never; results?: { plots?: Array<{ id: string; type: string; data: string; enabled?: boolean }> } };
const dir = new URL('../../../sims/', import.meta.url), reg = physicsRegistry(), marks = ['roller', 'pmc', 'displacement', 'periodic'];

test('every shortcut that is not grey gives a valid model, for all library models and all their studies', async () => {
	const faults: string[] = [], offered = { array: 0, revolve: 0, mirror: 0 };
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const text = readFileSync(new URL(f, dir), 'utf8'), data = parseYaml(text).data as Data;
		// nothing to offer without an axis, a periodic side or a plane of symmetry
		if (!data.geometry?.axisym && !(data.physics ?? []).some((p) => (p.bcs ?? []).some((b) => marks.includes(b.type)))) continue;
		const params = resolveParams(data.params).scope;
		let mesh: Mesh | null = null;
		for (const st of data.studies ?? []) {
			const study = st.settings?.study ?? st.id, physics = data.studies!.find((x) => x.id === study)!.physics![0]!;
			mesh ??= (await prepareRun({ spec: data as never, physicsId: physics, studyId: study })).mesh;
			const ctx = { data, mesh, sol: { fields: [{ name: 'u', physics, components: 1, unit: 'm', space: 'H1P1', data: [0] }], scalars: {} }, study, params } as unknown as PlotCtx;
			const plots = (data.results?.plots ?? []).filter((g) => /^plot[23]d$/.test(g.type) && g.enabled !== false && runStudies(data, study).includes(String(chainTo(data, g.data).at(-1)?.data)));
			for (const kind of shortcutsOf(ctx)) for (const g of [null, ...plots.map((p) => p.id)]) {
				offered[kind]++;
				const what = `${f}, study ${st.id}, ${kind} on ${g ?? 'the quick view'}`;
				const r = shortcutPatch(ctx, kind, g, g ? null : { physics, field: 'u', comp: -1, components: 1, axisym: !!mesh.axisym, step: 0, nSteps: 1, unit: '', rule: 'full', log: false, colormap: 'auto', contours: false, levels: 14, wire: false });
				if ('error' in r) { faults.push(`${what}: ${r.error}`); continue; }
				if (!r.patch.length) continue;
				const log = await createOpLog(text, { registry: reg }), op = await log.apply(r.patch, { actor: 'user' });
				faults.push(...(op.validation.ok ? datasetProblems(log.data, mesh, params as never).filter((p) => p.id === r.dataset).map((p) => p.message) : op.validation.errors).map((m) => `${what}: ${m}`));
			}
		}
	}
	assert.deepEqual(faults, []);
	assert.ok(offered.array > 15 && offered.revolve > 40 && offered.mirror > 15, JSON.stringify(offered));
});
