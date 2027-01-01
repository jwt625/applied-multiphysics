// SPDX-License-Identifier: GPL-3.0-or-later
// Notes and messages reach the visitor of the page: none names a source file, or a function or an option of the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const files = ['physics', 'mesh', 'geom', 'post'].flatMap((p) => (readdirSync(new URL(`${p}/src/`, ROOT), { recursive: true }) as string[]).filter((f) => /\.(ts|mjs)$/.test(f) && !/\.d\.m?ts$/.test(f)).map((f) => `${p}/src/${f}`));
const text = new Map(files.map((f) => [f, readFileSync(new URL(f, ROOT), 'utf8')]));
/** functions of the packages whose names are no plain words */
const functions = new Set([...text.values()].flatMap((s) => [...s.matchAll(/\bfunction\*? ([a-z]+(?:[A-Z0-9]\w*)+)/g)].map((m) => m[1]!)));
// names of the code that are also names of fields in a form or of results
const FIELDS = new Set(['maxLayerAspect', 'sweepFields', 'outOfPlane', 'bdf2']);
const OPTIONS = ['hFactor', 'dtFactor', 'pointNode', 'rhoCp', 'relTol', 'solverRtol', 'maxVertices', 'max_nodes'];
/** checks between functions of the code, which no model can set off */
const INTERNAL = /little-endian|epsGIm|nTris|columns differ/;

test('no message names a file, a function or an option of the code', () => {
  assert.ok(files.length > 100 && functions.size > 300);
  const bad: string[] = [];
  for (const [f, s] of text) s.split('\n').forEach((line, i) => {
    if (!/\b(Error|fail|note|push)\(/.test(line)) return;
    for (const m of line.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
      const said = (m[1] ?? m[2] ?? '').replace(/\$\{[^{}]*\}/g, '*');
      if (!said.includes(' ') || /[=;]>|\$\{|=== /.test(said) || INTERNAL.test(said)) continue;
      const hit = /[\w-]+\.(ts|mjs)\b/.exec(said)?.[0] ?? said.match(/\b[a-z]+[A-Z0-9_]\w*/g)?.find((w) => (functions.has(w) && !FIELDS.has(w)) || OPTIONS.includes(w));
      if (hit) bad.push(`${f}:${i + 1} ${hit}: ${said.slice(0, 120)}`);
    }
  });
  assert.deepEqual(bad, []);
});

test('no message or description names a mesh setting by its key in the model file', () => {
  const KEY = /\b(?:mesh\.(?:refine|size|budget)|size\.(?:hmax|hmin|hmaxZ|grading)|hmax|hmin|hmaxZ|nz)\b|\bdz\b(?! =)/, bad: string[] = [];
  // the integral over r dr dz is no setting
  for (const [f, s] of text) s.split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    for (const m of line.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
      const said = (m[1] ?? m[2] ?? '').replace(/\$\{[^{}]*\}/g, '*');
      if (said.includes(' ') && !/[=;]>|\$\{|=== /.test(said) && KEY.test(said)) bad.push(`${f}:${i + 1}: ${said.slice(0, 120)}`);
    }
  });
  assert.deepEqual(bad, []);
});
