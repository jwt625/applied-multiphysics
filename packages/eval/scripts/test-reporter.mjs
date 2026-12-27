// SPDX-License-Identifier: GPL-3.0-or-later
// Reporter of tests.ts: one JSON line per test, and one for the process with its processor time and peak memory.
export default async function* report(source) {
  const names = [];
  for await (const e of source) {
    if (e.type === 'test:start') { names.length = e.data.nesting; names[e.data.nesting] = e.data.name; }
    if (e.type !== 'test:pass' && e.type !== 'test:fail') continue;
    const d = e.data, err = d.details?.error;
    yield JSON.stringify({ kind: 'test', name: d.name, under: names.slice(0, d.nesting), ok: e.type === 'test:pass' || d.todo !== undefined, skipped: d.skip !== undefined, suite: d.details?.type === 'suite', ms: +d.details.duration_ms.toFixed(1), ...(err ? { error: String(err.cause?.stack ?? err.cause ?? err.message ?? err).slice(0, 3000) } : {}) }) + '\n';
  }
  const c = process.cpuUsage(), r = process.resourceUsage();
  yield JSON.stringify({ kind: 'process', cpu_s: +((c.user + c.system) / 1e6).toFixed(2), peak_mb: Math.round(r.maxRSS / 1024) }) + '\n';
}
