<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Slider plus exact field with unit for one spec param (s.6: every parameter has both). Slider steps go through the op
	// log as one coalesced gesture (onpreview per step, ondragend on release); the exact field commits one op.
	import type { ParamView } from '../state/params';
	import { fmt, fmtBox, fmtExact } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import Slider from './Slider.svelte';
	import TextCommit from './TextCommit.svelte';

	let { p, tight = false, label = '', symbol = '', onpreview, ondragend, oncommit, ontext, resolved = '' }: { p: ParamView; /** name, slider and field on one line */ tight?: boolean; /** plain name; the slider then stands below it (Play) */ label?: string; /** its letter, after the name */ symbol?: string; /** a value typed as text: with a unit, or a formula */ ontext?: (s: string) => void; onpreview?: (v: number) => void; ondragend?: () => void; oncommit: (v: number) => void; resolved?: string } = $props();
	let live = $state<number | null>(null);
	const shown = $derived(live ?? p.value);
	const step = $derived(p.span ? (p.span[1] - p.span[0]) / 200 : 1);
	const tip = $derived(`${p.name}${p.description ? `: ${p.description}` : ''}\n${resolved}${p.span ? `\nslider ${fmt(p.span[0])} to ${fmt(p.span[1])} ${unitLabel(p.unit)}${p.spanFromSpec ? ' (range of the model)' : ' (half to twice the model value; the model gives no range)'}` : ''}`);
	/** the box shows a short form of a long number; editing starts from the value itself */
	const box = $derived(p.value === null ? '' : fmtBox(p.value));
	const boxTip = $derived(p.value !== null && box !== String(p.value) ? `${tip}\nvalue ${p.value} ${unitLabel(p.unit)}`.trimEnd() : tip);
</script>

<div class="ps" class:named={!!label && !tight} class:tight>
	{#if label}<span class="n" data-tip={tip}>{label}{#if symbol}{' '}<i>{symbol}</i>{/if}</span>
	{:else}<span class="n mono" data-tip={tip}>{p.name}</span>{/if}
	{#if p.value !== null && p.span}
		<Slider min={p.span[0]} max={p.span[1]} {step} value={shown ?? 0} label={label || p.name} {tip}
			oninput={(v) => { live = v; onpreview?.(v); }}
			onchange={(v) => { live = null; if (onpreview) { onpreview(v); ondragend?.(); } else oncommit(v); }} />
	{:else if p.value === null && ontext}
		<span class="wide"><TextCommit mono value={p.expr ?? ''} {tip} placeholder="5 mm or 2*a" oncommit={ontext} /></span>
	{:else}
		<span class="dim expr mono" data-tip={tip}>{p.expr ?? ''}</span>
	{/if}
	{#if p.value !== null}
		<TextCommit mono width={label ? '60px' : '68px'} value={live !== null ? fmt(live, 4) : fmtExact(p.value)} show={live !== null ? fmt(live, 4) : box} tip={boxTip} oncommit={(s) => { const v = Number(s); if (s.trim() !== '' && Number.isFinite(v)) oncommit(v); else ontext?.(s); }} />
	{:else if !ontext}
		<span></span>
	{/if}
	<span class="u mono dim">{unitLabel(p.unit)}</span>
</div>

<style>
	.ps { display: grid; grid-template-columns: 72px minmax(40px, 1fr) 68px 60px; gap: 6px; align-items: center; min-height: 24px; }
	.ps.named { grid-template-columns: minmax(0, 1fr) 60px 56px; column-gap: 6px; row-gap: 1px; }
	.ps.tight { grid-template-columns: 74px minmax(30px, 1fr) 60px 20px; }
	.named > :global(input[type='range']) { grid-column: 1 / 4; grid-row: 2; }
	.named i { font-family: Georgia, 'Times New Roman', serif; color: var(--ink); }
	.n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-2); }
	.expr { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.wide { grid-column: 2 / 4; display: flex; min-width: 0; }
	.u { font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
