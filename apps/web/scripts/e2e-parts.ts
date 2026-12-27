// SPDX-License-Identifier: GPL-3.0-or-later
// Parts of the browser smoke (e2e-smoke.ts --part i/n): the models are dealt out in turn, not cut into blocks, because
// slow models sit together in the alphabet (tfln-*, visible-*).
export interface Part { i: number; n: number }

/** 'i/n' with 1 <= i <= n; undefined = everything in one part. Throws on anything else. */
export function parsePart(text: string | undefined): Part {
	if (text === undefined) return { i: 1, n: 1 };
	const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(text);
	const i = Number(m?.[1]), n = Number(m?.[2]);
	if (!m || i > n) throw new Error(`--part ${text}: expected i/n with 1 <= i <= n, for example 2/3`);
	return { i, n };
}

/** the items of one part; the parts are disjoint and together hold every item */
export const inPart = <T>(items: readonly T[], p: Part): T[] => items.filter((_, k) => k % p.n === p.i - 1);
