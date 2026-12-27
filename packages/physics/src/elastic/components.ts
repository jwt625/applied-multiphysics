// SPDX-License-Identifier: GPL-3.0-or-later
// Vector settings of the solid conditions -> components of the model (DevLog-072). The model has x, y (, z), or r and z in
// axisymmetry, where `uy` and `uz` both name the axial direction. A component that the model does not have stops the run.

/** Component index and setting name of every component that a displacement condition gives. */
export function displacementComponents(s: Record<string, unknown>, id: string, dim: number, axisym: boolean): Array<{ name: string; component: number }> {
  const given = ['ux', 'uy', 'uz'].filter((k) => s[k] !== undefined);
  if (axisym && s.uy !== undefined && s.uz !== undefined) throw new Error(`${id}: uy and uz both name the axial direction of an axisymmetric model; give one of them`);
  if (dim === 2 && !axisym && s.uz !== undefined) throw new Error(`${id}: a 2D model has no displacement uz; give ux and uy only. Plane strain already holds the direction out of the section`);
  if (!given.length) throw new Error(`${id}: displacement needs at least one of ${axisym ? 'ux (radial), uz (axial; uy means the same)' : ['ux', 'uy', 'uz'].slice(0, dim).join(', ')}`);
  return given.map((name) => ({ name, component: name === 'ux' ? 0 : name === 'uy' || axisym ? 1 : 2 }));
}

/** Components of a traction setting ({value: [..], unit} or a list), as many as the model has. */
export function tractionComponents(tr: unknown, id: string, dim: number, axisym: boolean): unknown[] {
  const v = tr as { value?: unknown; unit?: string } | undefined;
  const all = Array.isArray(tr) ? tr : v && typeof v === 'object' && Array.isArray(v.value) ? v.value.map((value: unknown) => ({ value, unit: v.unit })) : null;
  if (!all) throw new Error(`${id}.traction: expected a vector`);
  const zero = (c: unknown): boolean => { const x = c && typeof c === 'object' ? (c as { value?: unknown }).value : c; return x === 0 || (typeof x === 'string' && /^[-+]?0*\.?0*(\s|$)/.test(x) && /0/.test(x)); };
  if (all.length < dim || all.slice(dim).some((c) => !zero(c))) throw new Error(`${id}.traction: this model takes ${dim} components, ${axisym ? '[radial, axial]' : ['x', 'y', 'z'].slice(0, dim).join(', ')}; ${all.length} given`);
  return all.slice(0, dim);
}
