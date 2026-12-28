<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// 3D toolbar controls (split from Graphics.svelte, DevLog-052): cutaway (revolved views), section, slice, isosurfaces,
	// deformation scale.
	import Slider from '../ui/Slider.svelte';
	import { fmt } from './ticks';

	let {
		rev, results, nodal, isoNo = '', hasDisp, dispPhase = null, deform, autoScale,
		cutaway = $bindable(true), clipOn = $bindable(false), clipAxis = $bindable(0), clipFrac = $bindable(0.5),
		sliceOn = $bindable(false), sliceAxis = $bindable(2), sliceFrac = $bindable(0.5), isoOn = $bindable(false), isoN = $bindable(5),
		deformOn = $bindable(true), deformUser = $bindable(null)
	}: {
		rev: boolean; results: boolean; nodal: boolean; /** why isosurfaces cannot be drawn */ isoNo?: string; hasDisp: boolean; dispPhase?: number | null; deform: number; autoScale: number;
		cutaway?: boolean; clipOn?: boolean; clipAxis?: 0 | 1 | 2; clipFrac?: number; sliceOn?: boolean; sliceAxis?: 0 | 1 | 2; sliceFrac?: number;
		isoOn?: boolean; isoN?: number; deformOn?: boolean; deformUser?: number | null;
	} = $props();
</script>

{#if rev}<button class:on={cutaway} data-tip="Cutaway: a quarter of the revolved body removed (phi 270 to 360 deg); the two meridional section planes show the field inside (the vertex-averaged P1 projection of the (r, z) Nedelec solution times the azimuthal factor)" onclick={() => (cutaway = !cutaway)}>Cutaway</button>{/if}
{#if clipOn}
	<button class="on" data-tip="Section: the half space beyond the plane is cut away. Click: off" onclick={() => (clipOn = false)}>Section</button>
	<select bind:value={clipAxis} aria-label="Section axis">{#each ['x', 'y', 'z'] as a, i}<option value={i}>{a}</option>{/each}</select>
	<span class="sl"><Slider min={0} max={1} step={0.005} value={clipFrac} label="Section position" tip="Section position (fraction of the bounding box)" oninput={(v) => (clipFrac = v)} /></span>
{/if}
{#if results && nodal}
	<button class:on={sliceOn} data-tip="Slice plane of the field" onclick={() => (sliceOn = !sliceOn)}>Slice</button>
	{#if sliceOn}
		<select bind:value={sliceAxis} aria-label="Slice axis">{#each ['x', 'y', 'z'] as a, i}<option value={i}>{a}</option>{/each}</select>
		<span class="sl"><Slider min={0} max={1} step={0.005} value={sliceFrac} label="Slice position" tip="Slice position (fraction of the bounding box)" oninput={(v) => (sliceFrac = v)} /></span>
	{/if}
	<button class:on={isoOn && !isoNo} disabled={!!isoNo} data-tip={isoNo || 'Isosurfaces at evenly spaced levels inside the colour range'} onclick={() => (isoOn = !isoOn)}>Iso</button>
	{#if isoOn && !isoNo}<input class="n" type="number" min="1" max="12" bind:value={isoN} data-tip="Number of isosurfaces" />{/if}
{/if}
{#if hasDisp}
	<button class:on={deformOn} data-tip={dispPhase === null ? 'Deformation p + s u' : `Deformation p + s Re(u e^(jφ)) at the phase φ = ${fmt((dispPhase * 180) / Math.PI, 3)} deg${Math.abs(dispPhase) < 1e-9 ? '' : ', unless a part is chosen the one of the largest motion'}`} onclick={() => (deformOn = !deformOn)}>Deform</button>
	<input class="n" type="number" value={fmt(deform, 3)} data-tip={`deformation scale s; auto: the largest movement of the period is 10 % of the diagonal of the moving bodies, s = ${fmt(autoScale)}`} onchange={(e) => { const v = Number((e.currentTarget as HTMLInputElement).value); deformUser = Number.isFinite(v) && v >= 0 ? v : null; }} />
	{#if deformUser !== null}<button data-tip="Back to the automatic scale" onclick={() => (deformUser = null)}>Auto</button>{/if}
{/if}

<style>
	.n { width: 56px; }
	.sl { display: flex; width: 90px; }
</style>
