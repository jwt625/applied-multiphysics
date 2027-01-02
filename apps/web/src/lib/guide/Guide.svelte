<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The guide of a first visit: a small speech bubble beside a real element, and a drawn pointer that clicks it. It takes
	// nothing from the page: no backdrop, no focus, no key but Escape at the welcome, and a click elsewhere does its work and moves the guide on
	// (steps.ts). On the examples page the bubble lies in the scrolled content itself, so it scrolls away with its card.
	import { onMount, untrack } from 'svelte';
	import { cardAnchor } from '../library/groups';
	import { hover } from '../ui/hover.svelte';
	import { onTap } from '../ui/popover';
	import { bench, news } from './bench.svelte';
	import { markSeen } from '../news/store';
	import { busyRects, findRoom, inSight, type Side, type Spot } from './room';
	import { GUIDE_KEY, ORDER, PICKED, next, parseState, shownOn, type GuideEvent, type GuidePage, type GuideState, type StepId } from './steps';
	import { readGuide, writeGuide } from './store';
	import Pulse from './Pulse.svelte';
	import Welcome from './Welcome.svelte';

	let { start, on, onend }: { start: GuideState; on: GuidePage; /** it is over: nothing of it stays on the page. `done`: its last step was reached and done */ onend: (done?: boolean) => void } = $props();
	// svelte-ignore state_referenced_locally (a new start makes a new guide)
	let s = $state.raw<GuideState>(start);
	const coarse = matchMedia('(pointer: coarse)').matches;

	/** `at`: the first of these that can be seen; `spot`: where in it the pointer clicks, parts of its width and height */
	const WHERE: Record<Exclude<StepId, 'welcome'>, { at: readonly string[]; sides: readonly Side[]; spot: readonly [number, number] }> = {
		// a window too low for the cards, or a phone: the title of the large example, a link as well
		open: { at: [`#${cardAnchor(PICKED)}`, '.banner .facts:not(.off) h2 a'], sides: ['above', 'below', 'right', 'left'], spot: [0.5, 0.25] },
		compute: { at: ['header button[aria-label="Compute"]:not(:disabled)'], sides: ['below'], spot: [0.75, 0.7] },
		result: { at: ['.graphics .gv', '.graphics .g1b'], sides: ['below', 'inside', 'left'], spot: [0.5, 0.5] },
		change: { at: ['[role="tree"] [data-row="/params"]', 'section[aria-label="Model Builder"]', '.mob button:first-child'], sides: ['right', 'below', 'above'], spot: [0.86, 0.5] },
		own: { at: ['header [aria-label="New model"]'], sides: ['below'], spot: [0.7, 0.7] },
	};
	const RESULT = { '3d': coarse ? 'drag to turn it, two fingers to zoom' : 'drag to turn it, scroll to zoom', '2d': coarse ? 'drag to move it' : 'drag to move it, scroll to zoom', line: coarse ? 'two fingers zoom in' : 'drag over a part to zoom in' };
	const words = $derived(s.at === 'open' ? 'Click an example to load its model.' : s.at === 'compute' ? 'Compute solves the model.' : s.at === 'result' ? `This is the result: ${RESULT[bench.view]}.`
		: s.at === 'change' ? 'Pick an entry here, change a value, then Compute again.' : s.at === 'own' ? 'New makes a model of your own. The ? shows this guide again.' : '');
	const shown = $derived(shownOn(s, on) && !news.open);
	const no = $derived(ORDER.indexOf(s.at as StepId) + 1);

	let layer = $state<HTMLDivElement>(), bubble = $state<HTMLDivElement>();
	let target: HTMLElement | null = null;
	/** the spot that was found, from the corner of the element, and what it was found for */
	let found: Spot | null = null, foundFor = '', again = 0;
	let place = $state.raw<{ x: number; y: number; tip: number; gap: number; clear: boolean; side: Side; mx: number; my: number } | null>(null);
	/** the scrolled element the bubble lies in, or null: fixed in the window */
	let scroller: HTMLElement | null = null;
	let since = 0;

	function seen(e: HTMLElement): boolean {
		const r = e.getBoundingClientRect();
		if (!r.width || !r.height || !e.checkVisibility({ visibilityProperty: true })) return false;
		// scrolled out of its panel
		const pane = e.closest('.pb')?.getBoundingClientRect();
		return !pane || (r.top >= pane.top - 2 && r.bottom <= pane.bottom + 2);
	}
	/** the first step chooses between card and title once: later the bubble stays with its example */
	let chosen = '';
	function find(): HTMLElement | null {
		if (s.at === 'done' || s.at === 'welcome') return null;
		const get = (q: string) => { const e = document.querySelector<HTMLElement>(q); return e && seen(e) ? e : null; };
		if (s.at !== 'open') { for (const q of WHERE[s.at].at) { const e = get(q); if (e) return e; } return null; }
		if (!chosen) { const [card, title] = WHERE.open.at as [string, string], e = get(card); chosen = get(title) && (!e || e.getBoundingClientRect().top > innerHeight - 70) ? title : e ? card : ''; }
		return chosen ? get(chosen) : null;
	}
	/** the part of the window where the page shows its content, without the bar over the examples */
	function roomNow() {
		const v = scroller?.getBoundingClientRect(), top = v ? v.top + (scroller!.querySelector<HTMLElement>(':scope > .bar')?.offsetHeight ?? 0) : 0;
		return { x: v?.left ?? 0, y: top, w: scroller?.clientWidth ?? innerWidth, h: innerHeight - top };
	}
	/** tooltips rest as long as the bubble is in sight, and come back at once when it is not */
	function rest() {
		if (shown && s.at === 'welcome') { hover.quiet = true; return; }
		const b = shown && place && bubble ? bubble.getBoundingClientRect() : null;
		hover.quiet = !!b && inSight({ x: b.left, y: b.top, w: b.width, h: b.height }, roomNow());
	}
	function put() { move(); rest(); }
	/** puts bubble and pointer beside the element; the same place again changes nothing */
	function move() {
		if (!shown || !layer || !bubble) return;
		const t = (target = find());
		if (!t || s.at === 'done' || s.at === 'welcome') { place = null; return; }
		const r = t.getBoundingClientRect(), { sides, spot } = WHERE[s.at], v = scroller?.getBoundingClientRect();
		const o = v && scroller ? { x: v.left - scroller.scrollLeft, y: v.top - scroller.scrollTop } : { x: 0, y: 0 };
		const now = performance.now(), size = { w: bubble.offsetWidth, h: bubble.offsetHeight };
		// found anew for another element, another place or size of it, and once more when the page has settled; not while it is scrolled
		const key = [s.at, innerWidth, innerHeight, size.w, size.h, r.left - o.x, r.top - o.y, r.width, r.height].map((x) => (typeof x === 'number' ? Math.round(x) : x)).join(' ');
		const inView = r.top < innerHeight - 20 && r.bottom > (v ? v.top + 40 : 0);
		if (!found || (inView && (key !== foundFor || (again && now > again)))) {
			const all = roomNow(), room = { x: all.x + 13, y: all.y + 13, w: all.w - 26, h: all.h - 26 };
			const area = s.at === 'result' ? room : { x: r.left - 460, y: r.top - 460, w: r.width + 920, h: r.height + 920 };
			const at = findRoom({ x: r.left, y: r.top, w: r.width, h: r.height }, size, room, sides, busyRects(area, layer));
			if (!at && !found) { place = null; return; }
			if (at) found = { ...at, x: at.x - r.left, y: at.y - r.top };
			again = key !== foundFor ? now + 1500 : 0;
			foundFor = key;
		}
		const x = r.left + found!.x - o.x, y = r.top + found!.y - o.y, mx = r.left + r.width * spot[0] - o.x, my = r.top + (s.at === 'open' && r.height > 120 ? 50 : r.height * spot[1]) - o.y;
		const p = { x: Math.round(x), y: Math.round(y), side: found!.side, tip: found!.tip, gap: found!.gap, clear: found!.clear === true, mx: Math.round(mx), my: Math.round(my) };
		if (!place || (Object.keys(p) as Array<keyof typeof p>).some((k) => p[k] !== place![k])) { if (!place) since = now; place = p; }
	}

	function go(e: GuideEvent) {
		// ended in another tab: here too
		const over = ended(), n = over ? { at: 'done' as const } : next(s, e);
		if (n === s) return;
		if (n.at !== s.at) { target = null; found = null; place = null; clearTimeout(later); }
		const last = s.at === 'own';
		s = n;
		hover.quiet = false;
		writeGuide(n);
		// after the last step comes "What is new" in full; who skips has read its line in the first step
		if (n.at === 'done') { const done = last && !over; if (!done) markSeen(); onend(done); }
	}
	/** the question about a new version (shell/NewVersion.svelte) is no part of the page: an answer to it is no step */
	const asked = (on: EventTarget | null) => !!(on as Element | null)?.closest?.('[data-new-version]');
	const ended = () => readGuide()?.at === 'done';
	let later: ReturnType<typeof setTimeout> | undefined;
	/** the picture was turned or zoomed: a moment to go on with it, then the next step */
	const played = () => { clearTimeout(later); later = setTimeout(() => { if (s.at === 'result') go('act'); }, 1500); };

	onMount(() => {
		if (ended()) { onend(); return; }
		since = performance.now();
		writeGuide(s);
		if (on === 'examples') { scroller = document.querySelector<HTMLElement>('.land .view'); if (scroller) scroller.append(layer!); }
		const offTap = onTap((_, from) => {
			if (!shown || (!place && s.at !== 'welcome') || performance.now() - since < 250 || layer?.contains(from) || asked(from)) return;
			go(target?.contains(from) ? 'act' : 'elsewhere');
		});
		// a drag and the wheel on the picture; both only watched
		let from: [number, number] | null = null;
		const down = (e: PointerEvent) => { from = s.at === 'result' && target?.contains(e.target as Node) ? [e.clientX, e.clientY] : null; };
		const up = (e: PointerEvent) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) played(); from = null; };
		const wheel = (e: WheelEvent) => { if (s.at === 'result' && shown && target?.contains(e.target as Node)) played(); };
		const stored = (e: StorageEvent) => { if (e.key === GUIDE_KEY && parseState(e.newValue)?.at === 'done') onend(); };
		// Escape at the welcome is Skip, unless something open or a field takes the key
		const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && shown && s.at === 'welcome' && !asked(e.target) && !(e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable]') && !document.querySelector('dialog[open], [role="dialog"], [role="menu"], .menu, button.back')) go('skip'); };
		addEventListener('storage', stored);
		addEventListener('keydown', key, true);
		addEventListener('pointerdown', down, true);
		addEventListener('pointerup', up, true);
		addEventListener('wheel', wheel, { capture: true, passive: true });
		addEventListener('resize', put);
		addEventListener('scroll', rest, { capture: true, passive: true });
		// panels open, sections fold, the run ends: cheaper to look than to be told by all of them
		const tick = setInterval(put, 200);
		return () => { offTap(); clearTimeout(later); clearInterval(tick); removeEventListener('storage', stored); removeEventListener('keydown', key, true); removeEventListener('pointerdown', down, true); removeEventListener('pointerup', up, true); removeEventListener('wheel', wheel, true); removeEventListener('resize', put); removeEventListener('scroll', rest, true); hover.quiet = false; layer?.remove(); };
	});
	$effect(() => { void s; void words; if (bubble) untrack(put); });
	$effect(() => { void place; void shown; untrack(rest); });
	// the picture is drawn a moment after the solution arrives
	$effect(() => { if (!bench.solved) return; const t = setTimeout(() => untrack(() => go('solved')), 500); return () => clearTimeout(t); });
	// pointer, ring and frame start when they are drawn, which is not the same moment: all of them count from one zero
	const oneClock = (e: AnimationEvent) => { for (const a of (e.target as Element).getAnimations()) a.startTime = 0; };
</script>

<div class="guide" class:fixed={on !== 'examples'} class:over={shown && s.at === 'welcome'} bind:this={layer} data-guide={shown && (place || s.at === 'welcome') ? s.at : ''} onanimationstart={oneClock}>
	{#if shown && s.at === 'welcome'}
		<Welcome {no} of={ORDER.length} onnext={() => go('act')} onskip={() => go('skip')} />
	{:else if shown}
		<div class="bubble {place?.side ?? ''}" class:off={!place} bind:this={bubble} style:left="{place?.x ?? 0}px" style:top="{place?.y ?? 0}px" style:--tip="{place?.tip ?? 0}px" style:--gap="{place?.gap ?? 0}px" class:far={(place?.gap ?? 0) > 14 && place?.clear} class:loose={(place?.gap ?? 0) > 14 && !place?.clear}>
			{#if place}{#key s.at}<Pulse />{/key}{/if}
			<span class="words" role="status">{place ? words : ''}</span>
			<!-- holds the size while the words are not said yet -->
			{#if !place}<span class="words" aria-hidden="true">{words}</span>{/if}
			<span class="foot"><span class="dim" aria-label="Step {no} of {ORDER.length}">{no} / {ORDER.length}</span><button type="button" aria-label={no === ORDER.length ? 'End the guide' : 'Skip the guide'} onclick={() => go('skip')}>{no === ORDER.length ? 'Done' : 'Skip'}</button></span>
		</div>
		{#if place}{#key s.at}
			<div class="mark" class:drag={s.at === 'result'} style:left="{place.mx}px" style:top="{place.my}px" aria-hidden="true">
				<span class="ring"></span>
				<svg viewBox="0 0 16 20" width="16" height="20"><path d="M1.5 1.5V15.2L5.2 11.9L7.6 17.6L10.1 16.5L7.7 11H12.8Z" /></svg>
			</div>
		{/key}{/if}
	{/if}
</div>

<style>
	/* below the bar of the examples page (5), its panel on a phone (80) and every opened box */
	.guide { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 4; }
	.guide.fixed { position: fixed; z-index: 50; }
	/* the welcome does not scroll with the page: over the bar too, which reaches it in a low window */
	.guide.over { z-index: 50; }
	.bubble { position: absolute; display: flex; align-items: center; gap: 10px; width: max-content; max-width: min(390px, calc(100vw - 32px)); padding: 5px 5px 5px 10px; background: var(--note); color: var(--ink); border: 1px solid var(--note-line); box-shadow: 0 0 34px 12px var(--note-shadow); font-size: 12px; line-height: 16px; }
	.bubble.off { visibility: hidden; }
	/* the pointer of the speech bubble: a turned square, half of it behind the box */
	.bubble::before { content: ''; position: absolute; width: 9px; height: 9px; background: var(--note); border: 1px solid var(--note-line); border-right: 0; border-bottom: 0; }
	.below::before { left: calc(var(--tip) - 4.5px); top: -5.5px; transform: rotate(45deg); }
	.above::before { left: calc(var(--tip) - 4.5px); bottom: -5.5px; transform: rotate(225deg); }
	.right::before { left: -5.5px; top: calc(var(--tip) - 5px); transform: rotate(-45deg); }
	.left::before { right: -5.5px; top: calc(var(--tip) - 5px); transform: rotate(135deg); }
	/* where a line would cross texts, only the moving pointer marks the element */
	.inside::before, .loose::before { display: none; }
	/* farther away: a line to the element */
	.far::after { content: ''; position: absolute; background: var(--note-line); pointer-events: none; }
	.below.far::after, .above.far::after { left: var(--tip); width: 1px; height: calc(var(--gap) - 6px); }
	.below.far::after { bottom: calc(100% + 5px); }
	.above.far::after { top: calc(100% + 5px); }
	.right.far::after, .left.far::after { top: var(--tip); height: 1px; width: calc(var(--gap) - 6px); }
	.right.far::after { right: calc(100% + 5px); }
	.left.far::after { left: calc(100% + 5px); }
	.foot .dim { color: var(--note-dim); }
	.foot { flex: none; display: flex; align-items: center; gap: 8px; margin-left: auto; font-size: 11px; white-space: nowrap; }
	.foot button { position: relative; height: 22px; padding: 0 8px; font-size: 11px; color: var(--ink-2); }
	/* a finger hits beside it too */
	.foot button::before { content: ''; position: absolute; inset: -10px -6px; }
	.mark { position: absolute; width: 0; height: 0; pointer-events: none; }
	.mark svg { position: absolute; left: -1px; top: -1px; max-width: none; fill: var(--ink); stroke: var(--bg); stroke-width: 1.2; animation: press 1.8s ease-in-out infinite; }
	.ring { position: absolute; left: -13px; top: -13px; width: 26px; height: 26px; border: var(--ring-line) solid var(--pick); border-radius: 50%; animation: ring var(--ring-time), ring-fade var(--ring-time); }
	.drag svg { animation-name: swing; animation-duration: 3.6s; }
	.drag .ring { animation: none; opacity: 0; }
	/* as long as the step is shown: to the element, one click, back, a pause */
	@keyframes press { 0%, 100% { transform: translate(14px, 16px); } 24%, 33%, 62% { transform: none; } 28% { transform: scale(0.82); } 84% { transform: translate(14px, 16px); } }
	@keyframes ring { 0%, 27% { transform: scale(0.2); } 80%, 100% { transform: scale(1); } }
	@keyframes swing { 0%, 100% { transform: none; } 22% { transform: translate(-34px, 8px); } 55% { transform: translate(34px, -8px); } 75% { transform: none; } }
	@media (prefers-reduced-motion: reduce) { .mark svg, .ring { animation: none; } }
</style>
