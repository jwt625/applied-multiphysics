// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GifEncoder } from '../src/lib/gfx/gif.ts';

/** plain decoder of the test: composed RGB frames, delays, loop count */
function decode(b: Uint8Array) {
	const u16 = (i: number) => b[i]! | (b[i + 1]! << 8), W = u16(6), H = u16(8), pal = b.subarray(13, 13 + 768), screen = new Uint8Array(3 * W * H), frames: Uint8Array[] = [], delays: number[] = [];
	let i = 781, loops = -1, tr = -1;
	assert.equal(String.fromCharCode(...b.subarray(0, 6)), 'GIF89a');
	for (;;) {
		const t = b[i++];
		if (t === 0x3b) { assert.equal(i, b.length); return { W, H, frames, delays, loops }; }
		if (t === 0x21) {
			const k = b[i++];
			if (k === 0xf9) { delays.push(u16(i + 2)); tr = b[i + 1]! & 1 ? b[i + 4]! : -1; }
			if (k === 0xff) loops = u16(i + 14);
			while (b[i]) i += b[i]! + 1;
			i++;
			continue;
		}
		assert.equal(t, 0x2c);
		const x0 = u16(i), y0 = u16(i + 2), w = u16(i + 4), h = u16(i + 6);
		i += 9;
		assert.equal(b[i++], 8);
		const d: number[] = [];
		while (b[i]) { d.push(...b.subarray(i + 1, i + 1 + b[i]!)); i += b[i]! + 1; }
		i++;
		let size = 9, bit = 0, dict: number[][] = [], old: number[] | null = null;
		const reset = () => { dict = Array.from({ length: 258 }, (_, c) => [c]); size = 9; old = null; }, px: number[] = [];
		reset();
		for (;;) {
			let c = 0;
			for (let q = 0; q < size; q++, bit++) c |= ((d[bit >> 3]! >> (bit & 7)) & 1) << q;
			if (c === 256) { reset(); continue; }
			if (c === 257) break;
			const e: number[] = dict[c] ?? [...old!, old![0]!];
			for (const v of e) px.push(v);
			if (old && dict.length < 4096) dict.push([...old, e[0]!]);
			if (dict.length === 1 << size && size < 12) size++;
			old = e;
		}
		assert.equal(px.length, w * h);
		px.forEach((c, q) => { if (c !== tr) screen.set(pal.subarray(3 * c, 3 * c + 3), 3 * ((y0 + Math.floor(q / w)) * W + x0 + (q % w))); });
		frames.push(Uint8Array.from(screen));
	}
}

test('a loop comes back with its frames, size, frame time and endless repeat', () => {
	const W = 97, H = 61, N = 5, src: Uint8Array[] = [];
	const enc = new GifEncoder(W, H);
	for (let f = 0; f < N; f++) {
		const a = new Uint8Array(4 * W * H);
		// a moving wave in one part, a still ramp and noise-like detail elsewhere: long runs, table overflow, unchanged pixels
		for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = y < 30 ? 127 + 120 * Math.sin(x / 7 - (2 * Math.PI * f) / N) : (x * 7919 + y * 104729) % 256; a.set(f === 3 ? src[2]!.subarray(4 * (y * W + x), 4 * (y * W + x) + 4) : [v, 255 - v, 60, 255], 4 * (y * W + x)); }
		src.push(a); enc.add(a);
	}
	const g = decode(enc.finish(6));
	assert.deepEqual([g.W, g.H, g.frames.length, g.loops], [W, H, N, 0]);
	assert.deepEqual(g.delays, [6, 6, 6, 6, 6]);
	g.frames.forEach((fr, f) => { let e = 0; for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) e = Math.max(e, Math.abs(fr[3 * i + c]! - src[f]![4 * i + c]!)); assert.ok(e <= 8, `frame ${f}: largest colour error ${e} of 255`); });
});

test('a large noisy frame fills the code table many times', () => {
	const W = 300, H = 200, a = new Uint8Array(4 * W * H);
	let s = 7;
	for (let i = 0; i < W * H; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = (s >> 16) & 7; a.set([32 * v, 32 * v, 32 * v, 255], 4 * i); }
	const e = new GifEncoder(W, H);
	e.add(a);
	const f = decode(e.finish(4)).frames[0]!;
	for (let i = 0; i < W * H; i++) assert.equal(f[3 * i], a[4 * i]);
});
