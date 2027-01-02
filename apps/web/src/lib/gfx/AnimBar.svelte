<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Animation of the shown plot: what runs, play, position, speed, colour range of a sequence, and saving one loop.
	import Slider from '../ui/Slider.svelte';
	import Tool from '../ui/Tool.svelte';
	import { wrapPhase } from './complex';

	export interface AnimKind { id: string; label: string; tip: string; /** frames of a sequence; null = continuous */ frames: Array<{ label: string }> | null }
	let { kinds, kind, playing, phase, frame, speed, fixed, reading, saving, error = '', note = null, onkind, onplay, onphase, onframe, onspeed, onfixed, onsave, onclose }: {
		kinds: AnimKind[]; kind: AnimKind; playing: boolean; phase: number; frame: number; speed: number; fixed: boolean;
		/** frames read so far for the common colour range (-1: done) */ reading: number; /** frames saved so far (-1: not saving) */ saving: number; error?: string; /** a few words on what is seen, the rest in the tooltip */ note?: { text: string; tip: string } | null;
		onkind: (id: string) => void; onplay: () => void; onphase: (p: number) => void; onframe: (i: number) => void; onspeed: (v: number) => void; onfixed: (v: boolean) => void; onsave: () => void; onclose: () => void;
	} = $props();
	const deg = $derived(Math.round((wrapPhase(phase) * 180) / Math.PI) % 360);
	const n = $derived(kind.frames?.length ?? 0);
	const busy = $derived(saving >= 0);
</script>

<div class="anim" role="group" aria-label="Animation">
	<Tool icon={playing ? 'pause' : 'run'} name={playing ? 'Pause' : 'Play'} key="Space" no={busy ? 'saving' : ''} on={playing} onclick={onplay} />
	{#if kinds.length > 1}
		<select value={kind.id} disabled={busy} aria-label="What runs" data-tip={kind.tip} onchange={(e) => onkind((e.currentTarget as HTMLSelectElement).value)}>
			{#each kinds as k}<option value={k.id}>{k.label}</option>{/each}
		</select>
	{:else}<span class="k" data-tip={kind.tip}>{kind.label}</span>{/if}
	{#if kind.frames}
		<span class="sl"><Slider min={0} max={Math.max(1, n - 1)} step={1} value={frame} label="Frame" tip="Frame of the sequence" oninput={(v) => onframe(Math.round(v))} /></span>
		<span class="v mono">{kind.frames[frame]?.label ?? ''} ({frame + 1}/{n})</span>
	{:else}
		<span class="sl"><Slider min={0} max={360} step={1} value={deg} label="Phase" tip={kind.id === 'load' ? 'Load: 0 at 0°, full at 180°' : kind.id === 'turn' ? 'Place in the swing: the saved view at 0° and 180°' : 'Phase φ = ωt, degrees'} oninput={(v) => onphase((v * Math.PI) / 180)} /></span>
		<span class="v mono" class:ph={true}>{kind.id === 'load' ? `${Math.round(50 * (1 - Math.cos(phase)))} %` : `${deg}°`}</span>
	{/if}
	<select value={speed} disabled={busy} aria-label="Speed" data-tip={kind.frames ? 'Speed: x1 is 4 frames per second' : 'Speed: x1 is a period in 2 s'} onchange={(e) => onspeed(Number((e.currentTarget as HTMLSelectElement).value))}>
		{#each [0.25, 0.5, 1, 2, 4] as v}<option value={v}>x{v}</option>{/each}
	</select>
	{#if kind.frames}
		<select value={fixed ? 'fixed' : 'frame'} disabled={busy} aria-label="Colour range of the sequence" data-tip="Colour range over the sequence" onchange={(e) => onfixed((e.currentTarget as HTMLSelectElement).value === 'fixed')}>
			<option value="fixed">one range</option>
			<option value="frame">range per frame</option>
		</select>
	{/if}
	<Tool icon="download" name="Save as GIF" tip={kind.frames ? 'one loop, at most 64 frames' : 'one period, 32 frames'} no={busy ? 'saving' : reading >= 0 ? 'reading the frames' : ''} onclick={onsave} />
	{#if busy || reading >= 0}<span class="v mono">{busy ? `frame ${saving}` : `range ${reading}/${n}`}</span>{/if}
	{#if note}<span class="v note" data-tip={note.tip}>{note.text}</span>{/if}
	{#if error}<span class="v err">{error}</span>{/if}
	<Tool icon="close" name="End the animation" onclick={onclose} />
</div>

<style>
	/* one line at every width: the slider and the lists give way first, then the line scrolls */
	.anim { display: flex; width: fit-content; max-width: 100%; overflow-x: auto; scrollbar-width: none; gap: 3px; align-items: center; background: color-mix(in srgb, var(--bg) 88%, transparent); padding: 1px; }
	.anim > select { flex: 0 1 auto; min-width: 44px; }
	.sl { display: flex; flex: 0 1 130px; min-width: 44px; }
	.k { font-size: 11px; color: var(--ink-2); padding: 0 4px; }
	.v { font-size: 11px; color: var(--ink-2); white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis; flex: 0 1 auto; }
	.v.ph { min-width: 34px; }
	.note { flex: none; }
	.err { color: var(--warn); }
</style>
