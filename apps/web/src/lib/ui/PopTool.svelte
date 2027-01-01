<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// An icon button with options (DevLog-088). With `ontoggle` a press switches it, and switching on opens the options; the
	// narrow button beside it opens them at any time. Without it a press opens the options. The box closes like every
	// opened box of the page (popover.ts). `help`: the longer explanation, behind the "i" of the box; one paragraph per line.
	import type { Snippet } from 'svelte';
	import type { IconName } from '../icons/map';
	import Tool from './Tool.svelte';
	import InfoPop from './InfoPop.svelte';
	import { follow, keepOpen } from './popover.ts';
	let { icon, name, word = '', tip = '', key = '', no = '', on, value, width = 0, ontoggle, help = '', children }: {
		icon: IconName; name: string; /** the name also stands beside the icon */ word?: string; tip?: string; key?: string; no?: string; on?: boolean; /** the button shows this value in place of the icon */ value?: string; /** px of a button with a value */ width?: number;
		ontoggle?: () => void; help?: string; children: Snippet<[() => void]>;
	} = $props();
	let open = $state(false);
	let frame = $state<HTMLSpanElement>();
	let box = $state<HTMLDivElement>();
	let pos = $state('');
	function close() {
		if (box?.contains(document.activeElement)) frame?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
		open = false;
	}
	const flip = () => { if (open) close(); else open = true; };
	const press = () => { const was = !!on; ontoggle!(); open = !was; };
	$effect(() => { if (no && open) close(); });
	$effect(() => {
		if (!open || !frame || !box) return;
		const offPlace = follow(frame, box, (p) => (pos = p)), offKeep = keepOpen(() => [frame, box], close);
		return () => { offPlace(); offKeep(); };
	});
</script>

<span class="ptool" bind:this={frame}>
	{#if value !== undefined}
		<span class="tool" data-tip={open ? undefined : `${name}${no ? `: ${no}` : tip ? `: ${tip}` : ''}`}><button type="button" class="val" style:width="{width}px" class:on={open} disabled={!!no} aria-label={`${name}: ${value}`} aria-expanded={open} onclick={flip}><span class="t">{value}</span></button></span>
	{:else if ontoggle}
		<Tool {icon} {name} {tip} {key} {no} on={!!on} onclick={press} /><Tool icon="chevron" name={`${name}: options`} {no} kind="menu" expanded={open} onclick={flip} />
	{:else}
		<Tool {icon} {name} {word} {tip} {key} {no} on={on || open} pressed={false} expanded={open} onclick={flip} />
	{/if}
</span>
{#if open}
	<div class="popbox" bind:this={box} style={pos} role="dialog" aria-label={name} tabindex="-1">
		<div class="ph"><span>{name}</span>{#if help}<InfoPop label={`About: ${name}`}>{#each help.split('\n').filter(Boolean) as t (t)}<p>{t}</p>{/each}</InfoPop>{/if}</div>
		{@render children(close)}
	</div>
{/if}

<style>
	p { margin: 0; }
	p + p { margin-top: 5px; }
</style>
