// SPDX-License-Identifier: GPL-3.0-or-later
// One rule for the name of a menu item that has children (materials menu, examples tree). `here`: the item is the
// present selection (a group or a material that is shown, the section in view).
//   closed         opens, and goes there unless it is here already
//   open, not here goes there and stays open
//   open and here  folds; page, selection and scroll position stay
// The +/- sign beside the name only opens and folds.
export function clickItem(open: boolean, here: boolean): { open: boolean; go: boolean } {
	return open && here ? { open: false, go: false } : { open: true, go: !here };
}
/** a click that opens a new tab or window belongs to the browser */
export const plainClick = (e: MouseEvent): boolean => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
