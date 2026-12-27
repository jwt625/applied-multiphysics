// SPDX-License-Identifier: GPL-3.0-or-later
// materials/observations/LICENSES.md -> what the sources page shows. The table names in it become the materials.
export interface Licences { title: string; intro: string[]; groups: string[][]; sections: Array<{ id: string; title: string; text: string[]; head: string[]; rows: Array<{ source: string; url: string; pages: string[]; rows: string; licence: string }> }> }

const cells = (l: string) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const plain = (s: string) => s.replace(/ in the `[^`]+` tables?/g, '').replace(/`/g, '').replace(/ ?Decided on \d{4}-\d\d-\d\d: [^.]*\./g, '').replace(/tables in this folder hold/, 'tables behind these pages hold');
/** Address of a licence named in a text; the general page when the version is not stated. */
export function licenceUrl(text: string | undefined): string | undefined {
	const t = text ?? '', cc = /CC BY((?:-(?:NC|ND|SA))*)(?: (\d\.\d))?/.exec(t);
	if (cc) return cc[2] ? `https://creativecommons.org/licenses/by${cc[1]!.toLowerCase()}/${cc[2]}/` : 'https://creativecommons.org/licenses/';
	if (/CC0/.test(t)) return 'https://creativecommons.org/publicdomain/zero/1.0/';
	if (/Apache-2\.0/.test(t)) return 'https://www.apache.org/licenses/LICENSE-2.0';
	return undefined;
}
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function parseLicences(md: string, pageOf: (table: string) => string | undefined): Licences {
	const out: Licences = { title: '', intro: [], groups: [], sections: [] };
	for (const raw of md.split('\n')) {
		const l = raw.trim(), s = out.sections.at(-1);
		if (!l || /^\|[-| :]+\|$/.test(l)) continue;
		if (l.startsWith('## ')) out.sections.push({ id: slug(l.slice(3)), title: l.slice(3), text: [], head: [], rows: [] });
		else if (l.startsWith('# ')) out.title = l.slice(2);
		else if (!l.startsWith('|')) (s ? s.text : out.intro).push(plain(l));
		else if (!s) out.groups.push(cells(l));
		else if (!s.head.length) s.head = cells(l);
		else {
			const c = cells(l);
			s.rows.push({ source: c[0] ?? '', url: /^https?:\/\//.test(c[1] ?? '') ? c[1]! : '', pages: [...new Set((c[2] ?? '').split(/,\s*/).flatMap((t) => pageOf(t) ?? []))], rows: c[3] ?? '', licence: plain(c[4] ?? '') });
		}
	}
	return out;
}
