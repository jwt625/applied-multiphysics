// SPDX-License-Identifier: GPL-3.0-or-later
// How much memory this page may take, set by the visitor and kept in the browser. Estimates are held against it before a
// run begins; the page cannot measure what it takes, and one run has the limits of its own numbers arrays besides.

export const MEMORY_CHOICES = ['auto', 2, 4, 8, 12, 16] as const;
/** 'auto', or a number of GB */
export type MemoryChoice = (typeof MEMORY_CHOICES)[number];
const KEY = 'amp.memory-limit', GB = 1e9;
type Device = { deviceMemory?: number; userAgentData?: { mobile?: boolean } } | undefined;

/** Main input of the device is a finger: a phone or a tablet, where the system ends a page that takes much. */
const handheld = (d: Device): boolean => !!d?.userAgentData?.mobile || !!globalThis.matchMedia?.('(pointer: coarse)').matches;
/** Limit of 'auto', bytes: half of the memory the browser names, at least 1 GB, as small models need about that much with the page, and 4 GB at most (Chrome named up to 8 GB for long, version 159 names 16), 2 GB where it names none and at most that on a phone or tablet. */
export function autoLimit(d: Device = globalThis.navigator as Device, hand = handheld(d)): number {
	const m = d?.deviceMemory, half = typeof m === 'number' && m > 0 ? (Math.max(2, Math.min(m, 8)) * GB) / 2 : 2 * GB;
	return hand ? Math.min(half, 2 * GB) : half;
}

const known = (x: unknown): MemoryChoice => MEMORY_CHOICES.find((c) => String(c) === String(x)) ?? 'auto';
const read = (): MemoryChoice => { try { return known(globalThis.localStorage?.getItem(KEY)); } catch { return 'auto'; } };
let choice: MemoryChoice | null = null;
const heard = new Set<() => void>();
const tell = (): void => { for (const f of [...heard]) f(); };

export const memoryChoice = (): MemoryChoice => (choice ??= read());
/** Without storage the choice holds until the page is closed. */
export function setMemoryChoice(c: MemoryChoice): void {
	choice = known(c);
	try { if (choice === 'auto') globalThis.localStorage?.removeItem(KEY); else globalThis.localStorage?.setItem(KEY, String(choice)); } catch { /* blocked */ }
	tell();
}
/** The limit, bytes. */
export const memoryLimit = (): number => { const c = memoryChoice(); return c === 'auto' ? autoLimit() : c * GB; };
/** `f` is called after every change, also one made in another tab; returns how to stop that. */
export function onMemoryLimit(f: () => void): () => void { heard.add(f); return () => { heard.delete(f); }; }
/** "4 GB" */
export const gbText = (bytes: number): string => `${Number((bytes / GB).toFixed(1))} GB`;

globalThis.addEventListener?.('storage', (e: Event) => { const k = (e as StorageEvent).key; if (k === KEY || k === null) { choice = null; tell(); } });
