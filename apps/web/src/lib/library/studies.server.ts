// SPDX-License-Identifier: GPL-3.0-or-later
// Study types of every sims file, read at prerender (hover card): the pages carry the words, not the files.
import { parseYaml } from '@amp/spec';
import { loadSimText, SIM_IDS } from '../sims';

export async function loadStudies(): Promise<Record<string, string[]>> {
	return Object.fromEntries(await Promise.all(SIM_IDS.map(async (id) => {
		const st = (parseYaml(await loadSimText(id)).data as { studies?: Array<{ type?: string }> } | null)?.studies ?? [];
		return [id, [...new Set(st.flatMap((x) => (x?.type ? [x.type] : [])))]] as [string, string[]];
	})));
}
