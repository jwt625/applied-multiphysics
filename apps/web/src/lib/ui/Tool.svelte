<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The one icon button (DevLog-088). It is always in its place: `no` greys it and says why in a few words. The tooltip is
	// the name, or the name with a few words and the key. `word`: the name also stands beside the icon.
	import Icon from '../icons/Icon.svelte';
	import type { IconName } from '../icons/map';
	let { icon, name, tip = '', key = '', no = '', on, word = '', kind = '', pressed = on !== undefined, expanded, mark = false, onclick, el = $bindable() }: {
		icon: IconName; /** what it is called: the tooltip and the name for screen readers */ name: string; /** at most about six words after the name */ tip?: string;
		/** its shortcut */ key?: string; /** why it does nothing now ('' = it works) */ no?: string; on?: boolean; word?: string; kind?: '' | 'go' | 'stop' | 'bare' | 'menu'; pressed?: boolean;
		/** state of the box the button opens */ expanded?: boolean; /** a dot: something here waits for the visitor */ mark?: boolean; onclick?: (e: MouseEvent) => void; el?: HTMLButtonElement;
	} = $props();
</script>

<!-- the tooltip hangs on the frame: a disabled button gets no pointer in every browser -->
<span class="tool" data-tip={expanded ? undefined : `${name}${no ? `: ${no}` : `${tip ? `: ${tip}` : ''}${key ? ` (${key})` : ''}`}`}><button bind:this={el} type="button" class={kind} class:on={!!on && !no} class:w={!!word} class:mark={mark && !no} disabled={!!no} aria-label={name} aria-pressed={pressed ? !!on && !no : undefined} aria-expanded={expanded} {onclick}><Icon name={icon} />{#if word}<span class="wd">{word}</span>{/if}</button></span>
