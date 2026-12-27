// SPDX-License-Identifier: GPL-3.0-or-later
import { GifEncoder } from './gif.ts';
export type ToGif = { type: 'frame'; width: number; height: number; data: ArrayBuffer } | { type: 'end'; delay: number };
export type FromGif = { type: 'done'; bytes: Uint8Array } | { type: 'error'; message: string };
const ctx = self as unknown as { postMessage(m: FromGif, t?: Transferable[]): void; onmessage: ((e: MessageEvent<ToGif>) => void) | null };
let enc: GifEncoder | null = null;
ctx.onmessage = (e) => {
	const m = e.data;
	try {
		if (m.type === 'frame') (enc ??= new GifEncoder(m.width, m.height)).add(new Uint8Array(m.data));
		else { const bytes = enc!.finish(m.delay); ctx.postMessage({ type: 'done', bytes }, [bytes.buffer]); }
	} catch (x) { ctx.postMessage({ type: 'error', message: x instanceof Error ? x.message : String(x) }); }
};
