// SPDX-License-Identifier: GPL-3.0-or-later
// Read while the site is built: README.md, the version in package.json of the app, and the commit that is built.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { aboutOf } from '../../lib/about/readme';
import { version } from '../../../package.json';

/** Commit and its date; null in a copy of the files without git. */
function commit(repo: string): { sha: string; date: string } | null {
	try {
		const [sha, date] = execFileSync('git', ['log', '-1', '--format=%H %cs'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split(' ');
		return sha && date ? { sha, date } : null;
	} catch { return null; }
}

export const load = () => {
	const repo = resolve(process.cwd(), '../..');
	return { version, commit: commit(repo), about: aboutOf(readFileSync(join(repo, 'README.md'), 'utf8')) };
};
