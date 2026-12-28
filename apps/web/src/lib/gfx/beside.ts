// SPDX-License-Identifier: GPL-3.0-or-later
// Where the curve panel (S-parameters, far field, bands) and the picture stand in the graphics pane, in px from its left
// and top edge. The two never overlap and both start from the measured height of the toolbar, whatever it is: next to each
// other where the picture keeps a usable width, else the panel above and the picture below it.

/** strip of the colour bar: on the right, on phones at the bottom */
const STRIP = 84, STRIP_PHONE = 52;
const GAP = 6;
/** least width of a picture with axes */
export const PICTURE_MIN = 280;

export interface Box { left: number; top: number; width: number; height: number }
export interface Beside { stacked: boolean; stage: Box; panel: Box }

/** `head`: lower edge of what stands at the top of the pane (toolbar). `phone`: colour bar at the bottom. */
export function beside(w: number, h: number, head: number, phone: boolean): Beside {
	const right = phone ? 0 : STRIP, top = head + GAP;
	const free = Math.max(0, h - top - (phone ? STRIP_PHONE : 0));
	const wish = Math.max(260, Math.min(0.48 * w, 520)), room = w - right - 2 * GAP;
	if (!phone && (room - wish >= PICTURE_MIN || free < 300)) {
		// a low pane has no room for two rows: the panel gives way to the picture as far as it stays readable
		const width = Math.max(Math.min(160, room / 2), Math.min(wish, room - PICTURE_MIN));
		const height = Math.min(Math.max(200, Math.min(0.52 * h, 320)), free);
		return { stacked: false, stage: { left: 0, top: 0, width: room - width, height: h }, panel: { left: w - right - GAP - width, top, width, height } };
	}
	const height = Math.round(Math.max(Math.min(0.45 * free, 320), Math.min(140, 0.6 * free)));
	return { stacked: true, stage: { left: 0, top: top + height + GAP, width: w - right, height: Math.max(0, free - height - GAP) }, panel: { left: GAP, top, width: w - right - 2 * GAP, height } };
}
