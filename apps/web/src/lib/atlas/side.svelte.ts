// SPDX-License-Identifier: GPL-3.0-or-later
// Tree panel of the Materials pages: width and visibility, both kept between visits. On a phone the tree is an
// overlay (`over`) that starts closed and is not kept.
const KEY = 'amp.materials.tree';
const phone = () => matchMedia('(max-width: 760px)').matches;
const clamp = (w: number) => Math.min(460, Math.max(150, w));

class Side {
	open = $state(true);
	over = $state(false);
	width = $state(200);
	restore(): void {
		try {
			const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { open?: boolean; width?: number };
			if (typeof s.width === 'number') this.width = clamp(s.width);
			this.open = s.open !== false;
		} catch { /* private window */ }
	}
	private save(): void { try { localStorage.setItem(KEY, JSON.stringify({ open: this.open, width: this.width })); } catch { /* private window */ } }
	resize = (d: number): void => { this.width = clamp(this.width + d); this.save(); };
	toggle = (): void => { if (phone()) this.over = !this.over; else { this.open = !this.open; this.save(); } };
}
export const side = new Side();
