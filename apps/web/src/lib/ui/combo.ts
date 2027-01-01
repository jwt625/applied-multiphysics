// SPDX-License-Identifier: GPL-3.0-or-later
// What a text field with a list under it says about the list (WAI-ARIA combobox). The list is `<id>-l`, its rows `<id>-<k>`.
export const COMBO = { role: 'combobox', 'aria-autocomplete': 'list', 'aria-haspopup': 'listbox' } as const;
export const comboAttrs = (open: boolean, id: string, row: number): Record<'aria-expanded' | 'aria-controls' | 'aria-activedescendant', string | null> =>
	({ 'aria-expanded': String(open), 'aria-controls': open ? `${id}-l` : null, 'aria-activedescendant': open && row >= 0 ? `${id}-${row}` : null });
/** sets them; null takes one away */
export function setAttrs(el: Element, a: Readonly<Record<string, string | null>>): void {
	for (const [k, v] of Object.entries(a)) if (v === null) el.removeAttribute(k); else el.setAttribute(k, v);
}
