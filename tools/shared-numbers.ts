// SPDX-License-Identifier: GPL-3.0-or-later
// Finds object literals that V8 (seen in Node 23.7, Chromium 130 and Chrome 151) can build wrongly: two objects made by
// two calls of one function then share the storage of their number properties, and the first one takes the numbers of the
// second (DevLog-084). The pattern: a literal { a, b: ... } that starts with plain keys, holds at least one
// computed number, and stands behind a loop statement of the same function without being inside a loop itself.
// Remedy: start the literal with ...FRESH (@amp/spec/fresh), which makes the engine build it property by property.
// Usage: node tools/shared-numbers.ts [--json]
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Hit { file: string; line: number; fn: string; numbers: string[]; /** true: the literal is an argument of a call (options), read before the function runs again */ argument: boolean }
export const ROOT = fileURLToPath(new URL('..', import.meta.url));

function files(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') files(p, out); } else if (/\.(ts|mjs|js|svelte)$/.test(e.name) && !/\.d\.m?ts$/.test(e.name)) out.push(p);
  }
  return out;
}
/** Sources that are shipped to the browser or run in Node. */
export function shipped(root = ROOT): string[] {
  return [...readdirSync(join(root, 'packages')).map((p) => join(root, 'packages', p, 'src')), join(root, 'apps/web/src')].flatMap((d) => { try { return files(d); } catch { return []; } });
}
/** The scripts of a Svelte file with everything else blanked, so that line numbers stay. */
const scripts = (s: string): string => { let out = '', at = 0; for (const m of s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) { const a = m.index! + m[0].indexOf('>') + 1, b = a + m[1]!.length; out += s.slice(at, a).replace(/[^\n]/g, ' ') + s.slice(a, b); at = b; } return out + s.slice(at).replace(/[^\n]/g, ' '); };

export interface Literal { line: number; /** name of a leading spread, '' for another leading spread, null without one */ first: string | null; keys: string }
/** All object literals of one file with their plain keys up to the next spread or computed key. */
export function literals(path: string, text: string): Literal[] {
  const src = ts.createSourceFile(path.endsWith('.svelte') ? `${path}.ts` : path, path.endsWith('.svelte') ? scripts(text) : text, ts.ScriptTarget.ES2024, true), out: Literal[] = [];
  const walk = (n: ts.Node): void => {
    if (ts.isObjectLiteralExpression(n)) {
      const [a] = n.properties, lead = a && ts.isSpreadAssignment(a) ? a.expression : null, keys: string[] = [];
      for (const p of lead ? n.properties.slice(1) : n.properties) { if (!p.name || ts.isComputedPropertyName(p.name)) break; keys.push(ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name) || ts.isNumericLiteral(p.name) ? p.name.text : p.name.getText()); }
      out.push({ line: src.getLineAndCharacterOfPosition(n.getStart()).line + 1, first: lead ? (ts.isIdentifier(lead) ? lead.text : '') : null, keys: keys.join(',') });
    }
    ts.forEachChild(n, walk);
  };
  walk(src); return out;
}

const isLoop = (n: ts.Node): boolean => ts.isForStatement(n) || ts.isForInStatement(n) || ts.isForOfStatement(n) || ts.isWhileStatement(n) || ts.isDoStatement(n);

/** `text`: file contents by path, for tests; else the files are read. */
export function scan(paths: string[], text: Record<string, string> = {}): Hit[] {
  const name = (p: string) => (p.endsWith('.svelte') ? `${p}.ts` : p), real = new Map(paths.map((p) => [name(p), p]));
  const options: ts.CompilerOptions = { target: ts.ScriptTarget.ES2024, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, noEmit: true, strict: true, allowJs: true, skipLibCheck: true, lib: ['lib.es2024.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] };
  const host = ts.createCompilerHost(options), read = host.readFile.bind(host), exists = host.fileExists.bind(host);
  host.readFile = (f) => { const p = real.get(f); if (p === undefined) return read(f); const s = text[p] ?? readFileSync(p, 'utf8'); return p.endsWith('.svelte') ? scripts(s) : s; };
  host.fileExists = (f) => real.has(f) || exists(f);
  host.getSourceFile = (f, v) => { const s = host.readFile(f); return s === undefined ? undefined : ts.createSourceFile(f, s, v, true); };
  const program = ts.createProgram([...real.keys()], options, host), checker = program.getTypeChecker(), hits: Hit[] = [];
  const mayBeNumber = (e: ts.Expression): boolean => {
    let v: ts.Expression = e; while (ts.isParenthesizedExpression(v) || ts.isAsExpression(v) || ts.isNonNullExpression(v) || ts.isSatisfiesExpression(v)) v = v.expression;
    if (ts.isNumericLiteral(v) || (ts.isPrefixUnaryExpression(v) && ts.isNumericLiteral(v.operand))) return false;
    const has = (t: ts.Type): boolean => (t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.NumberLike | ts.TypeFlags.TypeParameter)) !== 0 || (t.isUnion() && t.types.some(has));
    return has(checker.getTypeAtLocation(v));
  };
  /** Computed number properties of a literal up to the first spread or computed key, those of nested literals included. */
  const numbers = (o: ts.ObjectLiteralExpression): string[] => {
    const out: string[] = [];
    for (const p of o.properties) {
      if (ts.isSpreadAssignment(p) || (p.name && ts.isComputedPropertyName(p.name))) break;
      const key = p.name?.getText() ?? '', v = ts.isPropertyAssignment(p) ? p.initializer : ts.isShorthandPropertyAssignment(p) ? p.name : null;
      if (!v) continue;
      if (ts.isObjectLiteralExpression(v)) out.push(...numbers(v).map((x) => `${key}.${x}`)); else if (ts.isShorthandPropertyAssignment(p) ? numberSymbol(p) : mayBeNumber(v)) out.push(key);
    }
    return out;
  };
  const numberSymbol = (p: ts.ShorthandPropertyAssignment): boolean => { const s = checker.getShorthandAssignmentValueSymbol(p); if (!s) return true; const t = checker.getTypeOfSymbolAtLocation(s, p), has = (q: ts.Type): boolean => (q.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.NumberLike | ts.TypeFlags.TypeParameter)) !== 0 || (q.isUnion() && q.types.some(has)); return has(t); };
  for (const [f, p] of real) {
    const src = program.getSourceFile(f); if (!src) throw new Error(`not parsed: ${p}`);
    const fnName = (n: ts.Node): string => { const q = n as ts.FunctionLikeDeclaration; if (q.name) return q.name.getText(); const u = n.parent; return u && ts.isVariableDeclaration(u) ? u.name.getText() : u && ts.isPropertyAssignment(u) ? u.name.getText() : `${n.kind === ts.SyntaxKind.SourceFile ? 'module' : 'function'} at line ${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`; };
    // the body of one function; functions inside it are visited by themselves
    const body = (fn: ts.Node): void => {
      let looped = false;
      const walk = (n: ts.Node, inside: boolean, inLiteral: boolean): void => {
        if (n !== fn && ts.isFunctionLike(n)) { body(n); return; }
        if (n !== fn && ts.isClassLike(n)) { n.members.forEach((c) => (ts.isFunctionLike(c) ? body(c) : ts.forEachChild(c, (x) => body(x)))); return; }
        if (ts.isObjectLiteralExpression(n)) {
          if (looped && !inside && !inLiteral) { const v = numbers(n); if (v.length) hits.push({ file: relative(ROOT, p), line: src.getLineAndCharacterOfPosition(n.getStart()).line + 1, fn: fnName(fn), numbers: v, argument: ts.isCallExpression(n.parent) && !/\.(push|set|unshift|assign)$/.test(n.parent.expression.getText()) }); }
          // a loop cannot stand between the parts of one literal; nested plain literals belong to the outer one
          // up to its first spread or computed key; behind that they are built one by one
          let whole = true;
          n.properties.forEach((c) => { if (ts.isSpreadAssignment(c) || (c.name && ts.isComputedPropertyName(c.name))) whole = false; ts.forEachChild(c, (x) => walk(x, inside, whole && ts.isPropertyAssignment(c) && x === c.initializer && ts.isObjectLiteralExpression(x))); }); return;
        }
        const loop = isLoop(n);
        ts.forEachChild(n, (c) => walk(c, inside || loop, false));
        if (loop) looped = true;
      };
      if (ts.isFunctionLike(fn)) ts.forEachChild(fn, (c) => walk(c, false, false)); else walk(fn, false, false);
    };
    body(src);
  }
  return hits;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const h = scan(shipped());
  if (process.argv.includes('--json')) console.log(JSON.stringify(h, null, 1)); else for (const x of h) console.log(`${x.file}:${x.line} ${x.fn}: ${x.numbers.join(', ')}`);
  console.error(`${h.length} places`);
}
