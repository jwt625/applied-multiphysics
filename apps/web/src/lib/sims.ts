// SPDX-License-Identifier: GPL-3.0-or-later
// The hero models (sims/*.yaml, L2), loaded lazily as raw text; ids are known without loading any of them.
import { convertText } from '@amp/spec';
const files = import.meta.glob<string>('../../../../sims/*.yaml', { query: '?raw', import: 'default' });

const idOf = (path: string) => path.replace(/^.*\//, '').replace(/\.yaml$/, '');
const byId = new Map(Object.entries(files).map(([p, load]) => [idOf(p), load] as const));

export const SIM_IDS: string[] = [...byId.keys()].sort();
export const DEFAULT_SIM = 'kirsch-plate';

/** The example in the format that the page works with. */
export const loadSimText = async (id: string): Promise<string> => convertText(await rawSimText(id)).text;

/** The file as it is. */
export async function rawSimText(id: string): Promise<string> {
	const load = byId.get(id);
	if (!load) throw new Error(`unknown model '${id}'`);
	return load();
}

/** Play views that draw another model file by default (the full 3D file stays available with `?solver=3d`) */
export const PLAY_SPEC: Readonly<Record<string, string>> = { 'cylinder-cavity': 'cylinder-cavity-axisym' };
/** Address part of the Play view that shows model file `sim` itself, so that changes made to one fit the other; null = none */
export function playOf(sim: string): { sim: string; query: string } | null {
	const hero = Object.keys(PLAY_SPEC).find((h) => PLAY_SPEC[h] === sim) ?? sim;
	return HEROES.includes(hero) ? { sim: hero, query: hero === sim && PLAY_SPEC[sim] ? '?solver=3d' : '' } : null;
}

/** Heroes with a Play view (DevLog-001 s.8 wave 1); the other sims files are eval models, opened in the workbench. */
export const HEROES = ['kirsch-plate', 'heat-plate-fin', 'helmholtz-coil', 'si-rib-waveguide', 'cylinder-cavity', 'box-acoustics'].filter((id) => SIM_IDS.includes(id));
