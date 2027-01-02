// SPDX-License-Identifier: GPL-3.0-or-later
// The parts of README.md that the About page shows, so that its text and counts have one source (test/readme.test.ts
// checks the counts). Only the Markdown that README.md uses: paragraphs, tables, lists, code blocks, links, code, bold.
export const REPO_URL = 'https://github.com/jwt625/applied-multiphysics';
export const SITE_URL = 'https://outside5sigma.com/applied-multiphysics';

/** `href`: full address, or a path of this site that starts with '/' */
export interface Inline { text: string; href?: string; style?: 'code' | 'bold' }
export type Block =
	| { kind: 'p'; text: Inline[] }
	| { kind: 'list'; items: Inline[][] }
	| { kind: 'table'; head: Inline[][]; rows: Inline[][][] }
	| { kind: 'code'; text: string };
/** "What is new" stands above this section (routes/about/+page.svelte) */
export const NEWS_ABOVE = 'Pages';
export interface About { intro: Block[]; /** date of the state that README.md describes */ date: string; sections: { title: string; blocks: Block[] }[] }

function target(href: string): string {
	if (href.startsWith(SITE_URL)) return href.slice(SITE_URL.length) || '/';
	return /^https?:/.test(href) ? href : `${REPO_URL}/${/\/$/.test(href) ? 'tree' : 'blob'}/main/${href}`;
}

export function inline(s: string): Inline[] {
	const out: Inline[] = [];
	let at = 0;
	for (const m of s.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g)) {
		if (m.index > at) out.push({ text: s.slice(at, m.index) });
		if (m[1]) out.push({ text: m[1].replace(/`/g, ''), href: target(m[2]!) });
		else out.push(m[3] ? { text: m[3], style: 'code' } : { text: m[4]!, style: 'bold' });
		at = m.index + m[0].length;
	}
	if (at < s.length) out.push({ text: s.slice(at) });
	return out;
}

export function blocks(md: string): Block[] {
	const out: Block[] = [];
	for (const part of md.trim().split(/\n{2,}/)) {
		const lines = part.trim().split('\n');
		if (!lines[0]) continue;
		if (lines[0].startsWith('```')) out.push({ kind: 'code', text: lines.slice(1, -1).join('\n') });
		else if (lines[0].startsWith('|')) {
			const [head, , ...rows] = lines.map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim())));
			out.push({ kind: 'table', head: head!, rows });
		} else if (lines[0].startsWith('- ')) out.push({ kind: 'list', items: lines.map((l) => inline(l.replace(/^- /, ''))) });
		else out.push({ kind: 'p', text: inline(lines.join(' ')) });
	}
	return out;
}

/** Text after `from` up to the first of `to`; a heading that is gone from README.md stops the build. */
function between(md: string, from: string, ...to: string[]): string {
	const i = md.indexOf(from);
	if (i < 0) throw new Error(`About page: README.md has no "${from.trim()}"`);
	const rest = md.slice(i + from.length), body = rest.slice(rest.indexOf('\n'));
	const ends = to.map((t) => body.indexOf(t)).filter((n) => n >= 0);
	return body.slice(0, ends.length ? Math.min(...ends) : undefined);
}

export function aboutOf(readme: string): About {
	const date = /^## Current state \((\d{4}-\d{2}-\d{2})\)/m.exec(readme)?.[1];
	if (!date) throw new Error('About page: README.md has no "## Current state (YYYY-MM-DD)"');
	const next = ['\n**', '\n## '];
	const sect = (title: string, from: string, ...to: string[]) => ({ title, blocks: blocks(between(readme, from, ...(to.length ? to : next))) });
	return {
		intro: blocks(between(readme, '# ', '\n## ')),
		date,
		sections: [
			sect('Pages', '\n**Live:**'),
			sect('Physics', '\n**Engine**'),
			sect('Comparison with published measurements', '\nMeasured examples, graded values only:'),
			sect('Does not work yet', '\n**Does not work yet**'),
			sect('Run it locally', '\n## Run', '\n## '),
			sect('License', '\n## License', '\n## ')
		]
	};
}
