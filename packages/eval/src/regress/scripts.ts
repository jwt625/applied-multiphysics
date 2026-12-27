// SPDX-License-Identifier: GPL-3.0-or-later
// The 15 older reproductions that have their own run script instead of a setup file.
// `base`: the calls that give the graded numbers. `more`: mesh and variation calls, only where a value moved.
// `mb`: peak memory stated in the RESULT.md of the run (or 2000 where none is stated).

export interface Call { args: string[]; /** new file -> stored file(s) it is compared with */ out: Record<string, string | string[]> }
export interface ScriptRun {
  papers?: string[]; script: string; blind: boolean; note: string; mb: number; seconds: number | null; engine: { source: string; basis: string };
  /** a line of the script that later engines refuse, and what stands there when it is repeated. The stored script stays as it is */
  edit?: { from: string; to: string; why: string; /** engines that solve the script as stored */ not: string[] };
  /** entries of the result files that depend on the order of modes with equal frequency, not on the physics: left out of the comparison */
  unordered?: { at: RegExp; why: string };
  base: Call[]; more: Call[]; grade?: { cmd: 'node' | 'python'; file: string; out: string };
}
const A = '5e3569d1aba7';
const seen = { source: A, basis: 'from file times: physics sources did not change between 2026-11-18 and 2026-12-26 14:08 PST' };
const early = { source: A, basis: 'from file times; ran before 12:51 PST, when an optional coefficient block was added to the materials package' };
const node = (file: string, out: string): ScriptRun['grade'] => ({ cmd: 'node', file, out });
const one = (arg: string, out: string, stored: string | string[] = out): Call => ({ args: [arg], out: { [out]: stored } });

export const SCRIPTS: Record<string, ScriptRun> = {
  cai2019: { script: 'run.ts', blind: true, note: '', mb: 1800, seconds: 338, engine: seen, base: [one('base', 'first-result.json')], more: [[1, 1], [1, 2], [2, 1], [2, 2]].map(([w, t]) => ({ args: ['convergence', String(w), String(t)], out: { [`results-convergence-${w}-${t}.json`]: `results-convergence-${w}-${t}.json` } })), grade: node('compare.ts', 'comparison.csv') },
  didier2026: { script: 'run.ts', blind: true, note: 'not strictly blind: the agent had a memory of the paper', mb: 1800, seconds: null, engine: seen, base: [one('base', 'results-base.json')], more: [one('convergence', 'results-convergence.json'), one('sensitivity', 'results-sensitivity.json')], grade: node('compare.ts', 'comparison.json') },
  dulkeith2006: { script: 'run.ts', blind: false, note: 'pilot: the record with the measured values was read first', mb: 2000, seconds: 39, engine: early, base: [one('base', 'results-base.json')], more: [one('convergence', 'results-convergence.json'), one('sensitivity', 'results-sensitivity.json')] },
  godbole2026: { script: 'run.ts', blind: true, note: '', mb: 3700, seconds: 141, engine: early, base: [one('first', 'first-result.json')], more: [one('full', 'results.json')] },
  goppl2008: { script: 'run.ts', blind: true, note: 'not strictly blind: some published values were remembered', mb: 1200, seconds: 320, engine: seen, base: [one('line', 'results-line.json'), one('fingers', 'results-fingers.json')], more: [one('convergence', 'results-convergence.json'), one('sensitivity', 'results-sensitivity.json')], grade: node('compare.ts', 'comparison.csv') },
  guo1990: { script: 'run.ts', blind: true, note: '', mb: 1716, seconds: 240, engine: { source: A, basis: 'from file times: first result 13:55, before the engine change of 14:08 PST; later steps ran partly after it' }, base: [one('base', 'first-result.json')], more: [], grade: { cmd: 'python', file: 'compare.py', out: 'comparison.json' } },
  huang2019: { script: 'run.mjs', blind: true, note: '', mb: 1300, seconds: null, engine: seen, base: [one('first', 'first.csv')], more: [one('converge', 'converge.csv'), one('vary', 'vary.csv')], grade: node('compare.mjs', 'compare.csv') },
  ingerly2019: { script: 'run.ts', blind: false, note: 'pilot: the record holds the answers', mb: 2000, seconds: 31, engine: early, base: [{ args: [], out: { 'results.json': 'results.json', 'results.csv': 'results.csv' } }], more: [] },
  jacques2019: { script: 'run.mjs', blind: false, note: 'pilot', mb: 3500, seconds: null, engine: early, base: [one('metal', 'metal.csv'), one('doped', 'doped.csv')], more: ['metal-die', 'doped-die', 'metal-step', 'doped-step'].map((x) => one(x, `${x}.csv`)) },
  laer2015: { script: 'run.ts', blind: true, note: 'not fully blind: one answer stood in the blind file', mb: 3500, seconds: 198, engine: early, base: [{ args: [], out: { 'results.json': 'results.json' } }], more: [], grade: node('compare.ts', 'comparison.csv') },
  moldover1988: { script: 'run.ts', blind: true, note: 'approximate values were remembered', mb: 1050, seconds: 51, engine: seen,
    edit: { from: "const full = await shell({ full: true }, cs.sensitivity_level);", to: "const full = await shell({ full: true }, cs.sensitivity_level, ['eig']);", why: 'the side check of the whole section under pressure has no support along the axis, so its displacement is undetermined; the engine refuses it since 2026-12-26. Its vibrations are still solved', not: ['5e3569d1aba7', '817f1b882542', '1c852cb7eab9'] },
    base: [{ args: [], out: { 'results.json': 'results.json' } }], more: [], grade: node('compare.ts', 'comparison.csv') },
  soltani2007: { script: 'run.ts', blind: true, note: '', mb: 2000, seconds: null, engine: { source: A, basis: 'hash of the solver file recorded at freeze; the rest from file times' }, base: [one('base', 'results-base.json', ['results-base.json', 'results-first.json'])], more: [one('convergence', 'results-convergence.json'), one('sensitivity', 'results-sensitivity.json')], grade: node('grade.ts', 'results.csv') },
  'steel-bars': { papers: ['spinner1960', 'tefft1961'], script: 'run.ts', blind: true, note: 'one mode pick corrected before the key was opened', mb: 1400, seconds: 210, engine: seen,
    unordered: { at: /^cases\.twist A11\.convergence\[\d+\]\.info\[0\]\.twist$/, why: 'bar A11 is a cube, its first twisting mode is one of two with equal frequency, and the script records the twist share of whichever comes first; the frequency itself is compared' },
    base: [{ args: [], out: { 'results.json': 'results.json' } }], more: [], grade: node('compare.ts', 'comparison.csv') },
  tian2020: { script: 'run.ts', blind: true, note: '', mb: 1443, seconds: 42, engine: seen, base: [one('base', 'first-result.json')], more: [one('convergence', 'results-convergence.json'), one('sensitivity', 'results-sensitivity.json')], grade: { cmd: 'python', file: 'compare.py', out: 'comparison.json' } },
  xu2020: { script: 'run.ts', blind: true, note: 'not strictly blind: approximate values were remembered', mb: 1400, seconds: 33, engine: seen, base: [one('base', 'results-base.json')], more: [one('convergence', 'results-convergence.json'), one('sensitivity', 'results-sensitivity.json')], grade: node('compare.ts', 'comparison.json') },
};
/** Files of a script folder that are results, not inputs. RESULT.md and logs are left out of the snapshot. */
export const IS_RESULT = /^(results?[-.].*|comparison\..*|compare\.csv|first-result.*|first\.csv|frozen.*|.*\.sha256|modes-.*\.csv|precheck\.json|widths\.csv|sensitivity\.csv|(converge|exact|ring|simple|vary|extra)\.csv|(metal|doped)[\w-]*\.csv)$/;
export const LEFT_OUT = /^(RESULT\.md|logs\/.*|__pycache__\/.*|.*\.key\.ya?ml)$/;
