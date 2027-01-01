// SPDX-License-Identifier: GPL-3.0-or-later
// A value inside a group of the model that is not written yet, and a group after one of its values went (FieldTree.svelte).
type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const keysOf = (rel: string) => rel.split('/').slice(1).map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~'));

/** `base` with `v` at the pointer `rel`, and the groups on the way */
export function nested(base: O, rel: string, v: unknown): O {
	const put = (at: unknown, keys: string[]): unknown => (keys.length ? { ...(isObj(at) ? at : {}), [keys[0]!]: put(isObj(at) ? at[keys[0]!] : undefined, keys.slice(1)) } : v);
	return put(base, keysOf(rel)) as O;
}
/** `value` without what is at `rel`, and without the groups that this leaves empty */
export function without(value: unknown, rel: string): unknown {
	const cut = (at: unknown, [k, ...rest]: string[]): unknown => {
		if (!isObj(at) || k === undefined) return at;
		const { [k]: was, ...others } = at, next = rest.length ? cut(was, rest) : undefined;
		return next === undefined || (isObj(next) && !Object.keys(next).length) ? others : { ...at, [k]: next };
	};
	return cut(value, keysOf(rel));
}
