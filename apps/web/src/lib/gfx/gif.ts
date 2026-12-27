// SPDX-License-Identifier: GPL-3.0-or-later
// Animated GIF writer (lane array-and-animate, 2026-12-27): own code after the GIF89a specification (W3C copy of the
// CompuServe text), no dependency. One palette for the whole loop, made from the colours of all frames (median cut over
// 15 bit colour), so that a colour does not flicker from frame to frame; pixels that do not change are left transparent,
// which keeps files small. Runs in gif.worker.ts. Pure (test/gif.test.ts).

const BINS = 32768;
const TRANSPARENT = 0;

export class GifEncoder {
	readonly width: number;
	readonly height: number;
	/** 15 bit colour per pixel and frame: the palette needs all frames, and this is an eighth of the memory of full colour with a map */
	private frames: Uint16Array[] = [];
	private n = new Uint32Array(BINS);
	private sum = new Float64Array(3 * BINS);
	constructor(width: number, height: number) { this.width = width; this.height = height; }

	add(rgba: Uint8Array | Uint8ClampedArray) {
		const N = this.width * this.height, f = new Uint16Array(N);
		if (rgba.length !== 4 * N) throw new Error(`frame of ${rgba.length / 4} pixels, expected ${N}`);
		for (let i = 0; i < N; i++) {
			const r = rgba[4 * i]!, g = rgba[4 * i + 1]!, b = rgba[4 * i + 2]!, k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
			f[i] = k;
			this.n[k]!++; this.sum[3 * k]! += r; this.sum[3 * k + 1]! += g; this.sum[3 * k + 2]! += b;
		}
		this.frames.push(f);
	}

	/** up to 255 colours (entry 0 stays transparent) and the entry of every 15 bit colour that occurs */
	private palette(): { rgb: Uint8Array; of: Uint8Array } {
		const all: number[] = [];
		for (let k = 0; k < BINS; k++) if (this.n[k]) all.push(k);
		const ch = (k: number, c: number) => this.sum[3 * k + c]! / this.n[k]!;
		// weight below the pixel count, so that a large background does not take the whole palette
		const w = (k: number) => Math.sqrt(this.n[k]!);
		interface Box { k: number[]; c: number; gain: number }
		const box = (k: number[]): Box => {
			let c = 0, gain = -1;
			for (let a = 0; a < 3; a++) {
				let m = 0, s = 0, q = 0;
				for (const x of k) { const v = ch(x, a), y = w(x); m += y; s += y * v; q += y * v * v; }
				const e = q - (s * s) / m;
				if (e > gain) { gain = e; c = a; }
			}
			return { k, c, gain: k.length > 1 ? gain : -1 };
		};
		const boxes = [box(all)];
		while (boxes.length < 255) {
			let j = 0;
			for (let i = 1; i < boxes.length; i++) if (boxes[i]!.gain > boxes[j]!.gain) j = i;
			const b = boxes[j]!;
			if (!(b.gain > 0)) break;
			b.k.sort((p, q) => ch(p, b.c) - ch(q, b.c));
			let half = 0, at = 0, tot = 0;
			for (const x of b.k) tot += w(x);
			while (at < b.k.length - 1 && half + w(b.k[at]!) <= tot / 2) half += w(b.k[at++]!);
			at = Math.max(1, at);
			boxes[j] = box(b.k.slice(0, at));
			boxes.push(box(b.k.slice(at)));
		}
		const rgb = new Uint8Array(768), of = new Uint8Array(BINS);
		boxes.forEach((b, i) => {
			let m = 0;
			const s = [0, 0, 0];
			for (const k of b.k) { m += this.n[k]!; for (let a = 0; a < 3; a++) s[a]! += this.sum[3 * k + a]!; of[k] = i + 1; }
			for (let a = 0; a < 3; a++) rgb[3 * (i + 1) + a] = Math.round(s[a]! / m);
		});
		return { rgb, of };
	}

	/** the file; `delay` of every frame in 1/100 s; the loop repeats without end */
	finish(delay: number): Uint8Array {
		const out: number[][] = [], chunks: Uint8Array[] = [], { width: W, height: H } = this, u16 = (v: number) => [v & 255, (v >> 8) & 255];
		const put = (...b: number[]) => { out.push(b); };
		const flush = () => { chunks.push(Uint8Array.from(out.flat())); out.length = 0; };
		const { rgb, of } = this.palette();
		put(...[...'GIF89a'].map((c) => c.charCodeAt(0)), ...u16(W), ...u16(H), 0xf7, TRANSPARENT, 0);
		flush();
		chunks.push(rgb);
		put(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
		let prev: Uint8Array | null = null;
		for (const f of this.frames) {
			const cur = new Uint8Array(f.length);
			let x0 = W, y0 = H, x1 = -1, y1 = -1;
			for (let i = 0; i < f.length; i++) {
				const c = (cur[i] = of[f[i]!]!);
				if (prev && prev[i] === c) continue;
				const x = i % W, y = (i - x) / W;
				if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
			}
			// a frame equal to the one before still takes its time: one transparent pixel
			if (x1 < 0) { x0 = y0 = x1 = y1 = 0; }
			const w = x1 - x0 + 1, h = y1 - y0 + 1, px = new Uint8Array(w * h);
			for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + y0) * W + x + x0; px[y * w + x] = prev && prev[i] === cur[i] ? TRANSPARENT : cur[i]!; }
			put(0x21, 0xf9, 4, 0x05, ...u16(delay), TRANSPARENT, 0, 0x2c, ...u16(x0), ...u16(y0), ...u16(w), ...u16(h), 0, 8);
			flush();
			chunks.push(blocks(lzw(px)));
			prev = cur;
		}
		put(0x3b);
		flush();
		const all = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
		let at = 0;
		for (const c of chunks) { all.set(c, at); at += c.length; }
		return all;
	}
}

/** data sub-blocks of at most 255 bytes, closed by an empty one */
function blocks(d: Uint8Array): Uint8Array {
	const n = Math.ceil(d.length / 255), out = new Uint8Array(d.length + n + 1);
	for (let i = 0, p = 0; i < d.length; i += 255) { const s = d.subarray(i, i + 255); out[p++] = s.length; out.set(s, p); p += s.length; }
	return out;
}

/** LZW of 8 bit pixels, codes of 9 to 12 bits, table cleared when full */
export function lzw(px: Uint8Array): Uint8Array {
	const CLEAR = 256, END = 257;
	let buf = new Uint8Array(Math.max(1024, px.length >> 1)), p = 0, acc = 0, nb = 0, size = 9, next = 258;
	const table = new Int16Array(4096 * 256), used: number[] = [];
	const emit = (c: number) => {
		acc |= c << nb; nb += size;
		while (nb >= 8) { if (p === buf.length) { const b = new Uint8Array(2 * p); b.set(buf); buf = b; } buf[p++] = acc & 255; acc >>>= 8; nb -= 8; }
	};
	emit(CLEAR);
	let cur = px[0]!;
	for (let i = 1; i < px.length; i++) {
		const k = (cur << 8) | px[i]!, t = table[k]!;
		if (t) { cur = t; continue; }
		emit(cur);
		if (next < 4096) {
			if (next === 1 << size) size++;
			table[k] = next++; used.push(k);
		} else {
			emit(CLEAR);
			for (const u of used) table[u] = 0;
			used.length = 0; size = 9; next = 258;
		}
		cur = px[i]!;
	}
	emit(cur);
	if (next === 1 << size && size < 12) size++;
	emit(END);
	if (nb > 0) { size = 8 - nb; emit(0); }
	return buf.slice(0, p);
}
