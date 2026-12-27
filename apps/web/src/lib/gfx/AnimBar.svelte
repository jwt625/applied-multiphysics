<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Animation of the shown plot: what runs, play, position, speed, colour range of a sequence, and saving one loop.
	import Slider from '../ui/Slider.svelte';
	import { wrapPhase } from './complex';

	export interface AnimKind { id: string; label: string; tip: string; /** frames of a sequence; null = continuous */ frames: Array<{ label: string }> | null }
	let { kinds, kind, playing, phase, frame, speed, fixed, reading, saving, error = '', onkind, onplay, onphase, onframe, onspeed, onfixed, onsave, onclose }: {
		kinds: AnimKind[]; kind: AnimKind; playing: boolean; phase: number; frame: number; speed: number; fixed: boolean;
		/** frames read so far for the common colour range (-1: done) */ reading: number; /** frames saved so far (-1: not saving) */ saving: number; error?: string;
		onkind: (id: string) => void; onplay: () => void; onphase: (p: number) => void; onframe: (i: number) => void; onspeed: (v: number) => void; onfixed: (v: boolean) => void; onsave: () => void; onclose: () => void;
	} = $props();
	const deg = $derived(Math.round((wrapPhase(phase) * 180) / Math.PI) % 360);
	const n = $derived(kind.frames?.length ?? 0);
	const busy = $derived(saving >= 0);
</script>

<div class="anim" role="group" aria-label="Animation">
	<button class="pp" class:on={playing} disabled={busy} data-tip={playing ? 'Pause (Space)' : 'Play (Space)'} aria-label={playing ? 'Pause' : 'Play'} onclick={onplay}>{playing ? 'Pause' : 'Play'}</button>
	{#if kinds.length > 1}
		<select value={kind.id} disabled={busy} aria-label="What runs" data-tip={kind.tip} onchange={(e) => onkind((e.currentTarget as HTMLSelectElement).value)}>
			{#each kinds as k}<option value={k.id}>{k.label}</option>{/each}
		</select>
	{:else}<span class="k" data-tip={kind.tip}>{kind.label}</span>{/if}
	{#if kind.frames}
		<span class="sl"><Slider min={0} max={Math.max(1, n - 1)} step={1} value={frame} label="Frame" tip="Frame of the sequence" oninput={(v) => onframe(Math.round(v))} /></span>
		<span class="v mono">{kind.frames[frame]?.label ?? ''} ({frame + 1}/{n})</span>
	{:else}
		<span class="sl"><Slider min={0} max={360} step={1} value={deg} label="Phase" tip={kind.id === 'load' ? 'Load: 0 at 0°, full at 180°' : 'Phase φ = ωt, degrees'} oninput={(v) => onphase((v * Math.PI) / 180)} /></span>
		<span class="v mono" class:ph={true}>{kind.id === 'load' ? `${Math.round(50 * (1 - Math.cos(phase)))} %` : `${deg}°`}</span>
	{/if}
	<select value={speed} disabled={busy} aria-label="Speed" data-tip={kind.frames ? 'Speed: x1 shows 4 frames per second' : 'Speed: x1 is one period in 2 s'} onchange={(e) => onspeed(Number((e.currentTarget as HTMLSelectElement).value))}>
		{#each [0.25, 0.5, 1, 2, 4] as v}<option value={v}>x{v}</option>{/each}
	</select>
	{#if kind.frames}
		<select value={fixed ? 'fixed' : 'frame'} disabled={busy} aria-label="Colour range of the sequence" data-tip="Colour range: one range for the whole sequence (every frame is read once), or the range of each frame" onchange={(e) => onfixed((e.currentTarget as HTMLSelectElement).value === 'fixed')}>
			<option value="fixed">one range</option>
			<option value="frame">range per frame</option>
		</select>
	{/if}
	<button disabled={busy || reading >= 0} data-tip={kind.frames ? 'Save one loop as a GIF: the plot with its axes and colour bar, at most 64 frames' : 'Save one period as a GIF of 32 frames: the plot with its axes and colour bar'} onclick={onsave}>{busy ? 'Saving' : 'Save GIF'}</button>
	{#if busy || reading >= 0}<span class="v mono">{busy ? `frame ${saving}` : `range ${reading}/${n}`}</span>{/if}
	{#if error}<span class="v err">{error}</span>{/if}
	<button class="x" data-tip="End the animation" aria-label="End the animation" onclick={onclose}>x</button>
</div>

<style>
	.anim { display: inline-flex; flex-wrap: wrap; gap: 3px; align-items: center; background: rgba(13, 13, 13, 0.75); }
	.pp { min-width: 46px; }
	.sl { display: flex; width: 130px; }
	.k { font-size: 11px; color: var(--ink-2); padding: 0 4px; }
	.v { font-size: 11px; color: var(--ink-2); white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis; }
	.v.ph { min-width: 34px; }
	.err { color: var(--warn); }
	.x { min-width: 22px; padding: 0; }
</style>
