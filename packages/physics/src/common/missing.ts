// SPDX-License-Identifier: GPL-3.0-or-later
// Why a material property has no value in a run. The library often holds it but cannot give it: it depends on the
// temperature, the frequency or the wavelength, and the model states none, or one outside the range of the data. The solver
// that misses the value says so itself; without this it would only say that there is none.

import type { Mesh, RunContext, Spec } from '@amp/spec/types';
import { selectEntities } from './mesh.ts';

/** Library properties that gave no value, by material and property, as sentences (filled by prepareRun). */
export type MissingValues = Record<string, Record<string, string>>;

/** A message of the material library in the words of a model. */
export function libraryReason(ref: string, prop: string, message: string): string {
  const on = /depends on (T|lambda|f)\b/.exec(message)?.[1], what = `the library value of ${prop} (${ref})`;
  if (on === 'T') return `${what} depends on the temperature, and none is given. Give the material a temperature (T), or override ${prop}`;
  if (on === 'lambda') return `${what} depends on the wavelength, and this study gives none for it. Override ${prop} with the value at your wavelength`;
  const many = /; (\d+) frequencies$/.exec(message)?.[1];
  if (on === 'f' && many) return `${what} depends on the frequency, and this solver reads its materials once for all ${many} frequencies of the study. Solve one frequency at a time (a parametric study can step it), or override ${prop}`;
  if (on === 'f') return `${what} depends on the frequency, and this study gives none for it. Override ${prop} with the value at your frequency`;
  if (/ has no property /.test(message)) return `${ref} does not hold ${prop}. Override ${prop}`;
  const text = message.replace(/^[\w-]+\.\w+(: | is )/, (_, x: string) => (x === ' is ' ? 'is ' : '')).replace(/; pass \{extrapolate: true\} to use it anyway/, '').replace(/\d+\.\d{5,}/g, (x) => String(Number(Number(x).toPrecision(6))));
  return `${what}${text.startsWith('is ') ? ' ' : ': '}${text}. Override ${prop}`;
}

/** What the library says about the first of these properties that it could not give, to stand behind a message; else ''. */
export function because(ctx: Pick<RunContext, 'missing'>, material: string, ...props: string[]): string {
  // what the library holds but cannot give comes before what it does not hold
  const said = props.map((p) => ctx.missing?.[material]?.[p]).filter((x) => x !== undefined), best = said.find((x) => !/ does not hold /.test(x)) ?? said[0];
  return best ? `: ${best}` : '';
}

/** Id of the material of a domain, '' when it has none. */
export const materialAt = (spec: Spec, m: Mesh, domain: number): string => (spec.materials ?? []).find((x) => selectEntities(m.entities, 'domains', x.select).includes(domain))?.id ?? '';
