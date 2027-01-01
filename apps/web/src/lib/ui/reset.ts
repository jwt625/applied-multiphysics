// SPDX-License-Identifier: GPL-3.0-or-later
// Panels and sections as at the first visit: removes what is stored of every page, and tells those of the open page.
/** stored entries of all panels (Panes) and folded sections (Folds, SettingFolds); test/guide.test.ts finds a missing one */
export const LAYOUT_KEYS = ['amp-web-panes', 'amp-web-entities', 'amp-web-settings-groups', 'amp-play-panes', 'amp-examples-panes', 'amp-examples-folded', 'amp-examples-all', 'amp-materials-panes', 'amp-material-folded', 'amp.materials.tree'] as const;
const open = new Map<object, () => void>();
/** `who` once per page: a later call replaces the one before */
export function onReset(who: object, f: () => void): void { open.set(who, f); }
export function resetLayout(): void {
	for (const k of LAYOUT_KEYS) try { localStorage.removeItem(k); } catch { /* storage unavailable */ }
	for (const f of open.values()) f();
}
