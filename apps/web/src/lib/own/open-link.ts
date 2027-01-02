// SPDX-License-Identifier: GPL-3.0-or-later
// What a link with edits (#d=) makes of the open example; state/link.ts has the rules.
import { formatOf, parseYaml, validateSpec, type Registry } from '@amp/spec';
import { rawSimText } from '../sims.ts';
import { readLink, type History, type Read } from '../state/link.ts';

/** The example in an earlier format. A new format that changes more than the line with its number keeps the examples of the last one for this. */
async function baseOf(id: string, format: number): Promise<unknown | null> {
	const d = parseYaml(await rawSimText(id)).data;
	return formatOf(d) === format ? d : null;
}
// 52 kB packed: loaded for an old link only
const file = import.meta.glob<string>('../state/link-history.json', { query: '?raw', import: 'default' });
const history = async (id: string): Promise<History | null> => (JSON.parse(await Object.values(file)[0]!()) as Record<string, History>)[id] ?? null;

/** What the link `code` makes of the example `id`, which is open as `data`. */
export const openLink = (code: string, id: string, data: unknown, reg: Registry): Promise<Read> =>
	readLink(code, { data, base: (format) => baseOf(id, format), history: () => history(id), faults: (d) => validateSpec(d, reg).issues.filter((i) => i.severity !== 'notice').length });
