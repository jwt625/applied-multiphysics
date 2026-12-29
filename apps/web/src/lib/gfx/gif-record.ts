// SPDX-License-Identifier: GPL-3.0-or-later
// One loop of the shown plot as a GIF (lane array-and-animate, 2026-12-27). Each frame is the drawing on the screen: the
// graphics canvas redrawn at that frame, the overlay (axes, outlines, labels) with its styles, and the colour bar. The
// encoder runs in a worker (gif.worker.ts).
import { alpha, token } from '../ui/palette.ts';
import { watchCode } from '../shell/code-gone';
import { paintGraphics } from './capture';
import type { FromGif, ToGif } from './gif.worker';

const PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'paint-order', 'shape-rendering', 'display', 'visibility'];

/** an overlay with the styles of the page written into it, as an image */
async function overlay(svg: SVGSVGElement, last: Map<SVGSVGElement, { code: string; img: HTMLImageElement }>): Promise<HTMLImageElement> {
	const c = svg.cloneNode(true) as SVGSVGElement, a = [svg, ...svg.querySelectorAll('*')], b = [c, ...c.querySelectorAll('*')], r = svg.getBoundingClientRect(), drop: Element[] = [];
	a.forEach((e, i) => {
		const st = getComputedStyle(e), to = b[i] as SVGElement;
		if (e.matches('.hd, .ring, .hit')) { drop.push(to); return; }
		to.setAttribute('style', PROPS.map((p) => `${p}:${st.getPropertyValue(p)}`).join(';'));
	});
	drop.forEach((e) => e.remove());
	c.setAttribute('width', String(r.width)); c.setAttribute('height', String(r.height));
	const code = new XMLSerializer().serializeToString(c), had = last.get(svg);
	if (had?.code === code) return had.img;
	const img = new Image();
	img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(code)}`;
	await img.decode();
	last.set(svg, { code, img });
	return img;
}

export class GifRecorder {
	private worker: Worker;
	private cv = document.createElement('canvas');
	private g: CanvasRenderingContext2D;
	private last = new Map<SVGSVGElement, { code: string; img: HTMLImageElement }>();
	private root: HTMLElement;
	private top: number;
	private k: number;
	private failed = '';
	/** `root`: the graphics panel; `top`: height left out above the drawing (the toolbar), px */
	constructor(root: HTMLElement, top: number) {
		const b = root.getBoundingClientRect();
		this.root = root; this.top = top;
		// a small screen is saved at twice its size, so that the labels stay readable
		this.k = b.width < 600 ? 2 : 1;
		this.cv.width = Math.round(b.width * this.k); this.cv.height = Math.round((b.height - top) * this.k);
		this.g = this.cv.getContext('2d', { willReadFrequently: true })!;
		this.worker = watchCode(new Worker(new URL('./gif.worker.ts', import.meta.url), { type: 'module', name: 'amp-gif' }));
		this.worker.onerror = (e) => { this.failed = e.message || 'the encoder did not start'; };
	}

	/** take the drawing as it is now; `label`: name of the frame, written in the corner */
	async frame(label = '') {
		const { g, cv, k, root } = this, R = root.getBoundingClientRect(), at = (e: Element) => { const r = e.getBoundingClientRect(); return [r.left - R.left, r.top - R.top, r.width, r.height] as const; };
		const imgs: Array<[HTMLImageElement, readonly [number, number, number, number]]> = [];
		for (const s of root.querySelectorAll<SVGSVGElement>('.stage svg')) imgs.push([await overlay(s, this.last), at(s)]);
		g.setTransform(k, 0, 0, k, 0, -this.top * k);
		g.fillStyle = token('--bg');
		g.fillRect(0, this.top, R.width, R.height);
		const canvas = root.querySelector<HTMLCanvasElement>('.stage canvas');
		if (!canvas || !paintGraphics((c) => g.drawImage(c, ...at(canvas)))) throw new Error('the drawing cannot be read');
		for (const [i, r] of imgs) g.drawImage(i, ...r);
		this.bar(at);
		if (label) { g.font = '12px ui-monospace, Menlo, Consolas, monospace'; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = token('--ink-2'); g.fillText(label, 10, this.top + 6); }
		const d = g.getImageData(0, 0, cv.width, cv.height).data;
		this.worker.postMessage({ type: 'frame', width: cv.width, height: cv.height, data: d.buffer } satisfies ToGif, [d.buffer]);
		if (this.failed) throw new Error(this.failed);
	}

	/** the colour bar as the page shows it: gradient, marks, ticks, numbers, unit */
	private bar(at: (e: Element) => readonly [number, number, number, number]) {
		const g = this.g, cb = this.root.querySelector<HTMLElement>('.cb');
		if (!cb) return;
		const [cx, cy, cw, ch] = at(cb), H = cy + ch;
		// the bar beside the plot starts below the part that is left out; one along the bottom stays as it is
		const fy = cy < this.top ? (y: number) => this.top + (y * (H - this.top)) / H : (y: number) => y;
		g.fillStyle = token('--bg'); g.fillRect(cx, cy, cw, ch);
		const text = (e: Element) => { const [x, y, , h] = at(e), st = getComputedStyle(e); if (!h) return; g.font = `${st.fontSize} ${st.fontFamily}`; g.fillStyle = st.color; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(e.textContent ?? '', x, fy(y + h / 2)); };
		const lab = cb.querySelector('.lab');
		if (lab) text(lab);
		for (const b of cb.querySelectorAll<HTMLElement>('.bar')) {
			const [x, y0, w, h0] = at(b), y = fy(y0), h = fy(y0 + h0) - y;
			if (!w || !h) continue;
			const v = b.classList.contains('v'), stops = [...getComputedStyle(b).backgroundImage.matchAll(/(rgba?\([^)]*\))\s*([\d.]+)?%?/g)];
			const gr = v ? g.createLinearGradient(0, y + h, 0, y) : g.createLinearGradient(x, 0, x + w, 0);
			stops.forEach((m, i) => gr.addColorStop(m[2] !== undefined ? Number(m[2]) / 100 : i / Math.max(1, stops.length - 1), m[1]!));
			g.fillStyle = gr; g.fillRect(x, y, w, h);
			g.fillStyle = alpha(token('--bg'), 0.55);
			for (const l of b.querySelectorAll('.lvl, .lvlh')) { const [lx, ly, lw, lh] = at(l); g.fillRect(lx, fy(ly), Math.max(1, lw), Math.max(1, lh)); }
			for (const t of b.querySelectorAll('.tick, .tickh')) { const [tx, ty, tw, th] = at(t); g.fillStyle = getComputedStyle(t).borderTopColor; g.fillRect(tx, fy(ty), Math.max(1, tw), Math.max(1, th)); const n = t.querySelector('span'); if (n) text(n); }
		}
	}

	/** the file; `delay` per frame in 1/100 s */
	finish(delay: number): Promise<Blob> {
		return new Promise<Blob>((res, rej) => {
			this.worker.onmessage = (e: MessageEvent<FromGif>) => (e.data.type === 'done' ? res(new Blob([e.data.bytes as Uint8Array<ArrayBuffer>], { type: 'image/gif' })) : rej(new Error(e.data.message)));
			this.worker.onerror = (e) => rej(new Error(e.message));
			this.worker.postMessage({ type: 'end', delay } satisfies ToGif);
		}).finally(() => this.close());
	}
	close() { this.worker.terminate(); }
}
