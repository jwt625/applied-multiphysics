<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// 3D pattern of a quantity over the direction (gfx/pattern3d.ts): radius and colour are the value, linear or in dB
	// above a floor. The value under the cursor is that of the nearest direction of the table.
	import { patternHit, patternSurface, toDb, type AngleTable } from '../gfx/pattern3d';
	import Colorbar from '../gfx/Colorbar.svelte';
	import { fmt } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';

	let { table, name, unit = '', tip = '' }: { table: AngleTable; name: string; unit?: string; tip?: string } = $props();
	let Canvas3D = $state.raw<typeof import('../gfx/Canvas3D.svelte').default | null>(null);
	$effect(() => { if (!Canvas3D) void import('../gfx/Canvas3D.svelte').then((m) => (Canvas3D = m.default)); });
	let dbOn = $state(true);
	let floor = $state(30);
	let lines = $state(true);
	let fit = $state(0);
	const db = $derived(dbOn || !!table.inDb);
	const p = $derived(patternSurface(table, { db, floor }));
	const layers = $derived({ rest: { pos: p.frame } });
	const u = $derived(db ? 'dB' : unit);
	const deg = (x: number) => `${fmt((x * 180) / Math.PI, 4)} deg`;
	let over = $state<number | null>(null);
	const words = $derived.by(() => {
		const k = over, n = table.phi.length;
		if (k === null) return p.peak ? `max ${fmt(p.peak.v)} ${unitLabel(u)} at θ ${deg(p.peak.theta)}, φ ${deg(p.peak.phi)}` : 'no value';
		const v = table.v[k]!, s = db && !table.inDb ? toDb(v) : v;
		return `θ ${deg(table.theta[Math.floor(k / n)]!)}, φ ${deg(table.phi[k % n]!)}: ${fmt(s)} ${unitLabel(u)}`;
	});
</script>

<div class="pt">
	<div class="stage">
		{#if Canvas3D}
			<Canvas3D surface={p.surface} edges={lines ? p.edges : null} range={p.range} {layers} half={[1, 1, 1]} fitKey={fit} pointer={(e) => { over = e.kind === 'out' ? null : patternHit(p, e.o, e.d); }} />
		{/if}
	</div>
	<div class="top">
		<button class:on={db} disabled={!!table.inDb} data-tip="Decibels: 10 log10 of the value" onclick={() => (dbOn = !dbOn)}>dB</button>
		{#if db}
			<select value={String(floor)} aria-label="Floor" data-tip="Values further below the largest are drawn at the centre" onchange={(e) => (floor = Number((e.currentTarget as HTMLSelectElement).value))}>
				{#each [10, 20, 30, 40, 60] as f (f)}<option value={String(f)}>{f} dB range</option>{/each}
			</select>
		{/if}
		<button class:on={lines} data-tip="Lines at about every 15 degrees" onclick={() => (lines = !lines)}>Lines</button>
		<button data-tip="Fit the pattern in the view" onclick={() => fit++}>Fit</button>
		<span class="nm" data-tip={tip || name}>{name}</span>
	</div>
	<Colorbar colormap="viridis" min={p.range.min} max={p.range.max} label={name} unit={u || '1'} />
	<div class="ft mono" data-tip="θ from the z axis, φ from x to y. Circles: the largest value">{words}</div>
</div>

<style>
	.pt { position: absolute; inset: 0; background: #0d0d0d; overflow: hidden; }
	.stage { position: absolute; inset: 0 84px 0 0; background: radial-gradient(ellipse at 50% 42%, #1d1e20 0%, #131314 55%, #0d0d0d 100%); }
	.top { position: absolute; left: 6px; top: 6px; right: 90px; display: flex; flex-wrap: wrap; gap: 3px; align-items: center; }
	.nm { font-size: 11px; color: var(--ink-2); padding-left: 6px; }
	.ft { position: absolute; left: 6px; bottom: 4px; font-size: 11px; color: var(--ink-2); background: rgba(13, 13, 13, 0.75); padding: 0 3px; }
	@media (max-width: 760px) { .stage { inset: 0 0 52px 0; } .top { right: 6px; } .ft { bottom: 54px; } }
</style>
