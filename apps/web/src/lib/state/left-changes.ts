// SPDX-License-Identifier: GPL-3.0-or-later
// Changes of an example that no longer fit it (the example is another one than before the reload) are never thrown away by
// the page: they are put aside in this browser, apart from the edits that are made from then on, until the visitor makes
// a model of his own of them or throws them away.
//   `amp-left:<example>`: a list of {code, text?, date}. `code`: the changes as the code of a link; `text`: the whole
//   model as it was left, which opens without the example. Changes kept by 0.3.21 and before have no text.
import type { Store } from './own-models.ts';

export interface Left { code: string; text?: string; date: string }
export const LEFT_PREFIX = 'amp-left:';

/** The changes put aside for an example, oldest first. */
export function leftOf(store: Store | null, id: string): Left[] {
	try { const v = JSON.parse(store?.getItem(LEFT_PREFIX + id) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is Left => !!x && typeof x === 'object' && typeof (x as Left).code === 'string') : []; } catch { return []; }
}

/** Put changes aside. False when the browser did not keep them: they must then stay where they are. The text is given up before the changes. */
export function putAside(store: Store | null, id: string, one: Left): boolean {
	if (!store) return false;
	const had = leftOf(store, id);
	if (had.some((x) => x.code === one.code)) return true;
	const { text: _text, ...bare } = one;
	for (const x of one.text === undefined ? [bare] : [one, bare]) {
		try { store.setItem(LEFT_PREFIX + id, JSON.stringify([...had, x])); if (leftOf(store, id).some((y) => y.code === one.code)) return true; } catch { /* full or blocked */ }
	}
	return false;
}

/** At the visitor's word, or once a model was made of them. */
export function throwAway(store: Store | null, id: string, code: string): void {
	const rest = leftOf(store, id).filter((x) => x.code !== code);
	try { if (rest.length) store?.setItem(LEFT_PREFIX + id, JSON.stringify(rest)); else store?.removeItem(LEFT_PREFIX + id); } catch { /* blocked */ }
}
