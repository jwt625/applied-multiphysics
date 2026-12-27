// SPDX-License-Identifier: GPL-3.0-or-later
// Screenshot of the graphics canvas on demand (navigation tool `screenshot`). The renderers do not keep their drawing
// buffer (audit M11); a registered canvas redraws and reads back in the same task.
type Grab = () => { base64: string; width: number; height: number } | null;
const grabs = new Set<Grab>();

/** redraws a canvas and hands it to `use` before its buffer is gone */
type Paint = (use: (c: HTMLCanvasElement) => void) => boolean;
const paints = new Set<Paint>();

export function registerCapture(g: Grab, paint?: Paint): () => void {
	grabs.add(g);
	if (paint) paints.add(paint);
	return () => { grabs.delete(g); if (paint) paints.delete(paint); };
}

/** The graphics canvas as it is drawn now, for a frame of an animation. */
export function paintGraphics(use: (c: HTMLCanvasElement) => void): boolean {
	for (const p of paints) if (p(use)) return true;
	return false;
}

export function captureGraphics(): { base64: string; width: number; height: number } | null {
	for (const g of grabs) {
		const r = g();
		if (r) return r;
	}
	return null;
}

export function grabCanvas(c: HTMLCanvasElement, redraw: () => void): { base64: string; width: number; height: number } | null {
	try {
		redraw();
		return { base64: c.toDataURL('image/png').split(',')[1] ?? '', width: c.width, height: c.height };
	} catch {
		return null;
	}
}
