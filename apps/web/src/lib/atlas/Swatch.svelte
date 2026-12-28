<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The mark of a category or status as drawn in the plots.
	import { SIM_COLOR, type Shape } from './marks';
	import type { Status } from './types';
	let { color, shape = 0, status = 'measured', line = false }: { color: string; shape?: Shape; status?: Status; line?: boolean } = $props();
	const fill = $derived(status === 'measured' ? color : 'var(--bg)');
	const dash = $derived({ measured: '', calculated: '5 3', quoted: '1.5 2.5' }[status]);
</script>

<svg width={line ? 26 : 11} height="11" viewBox="{line ? -7.5 : 0} 0 {line ? 26 : 11} 11" aria-hidden="true">
	{#if line}<line x1="-7.5" x2="18.5" y1="5.5" y2="5.5" stroke={color} stroke-width={color === SIM_COLOR ? 2 : 1.5} stroke-dasharray={dash} />{/if}
	<g {fill} stroke={color} stroke-width="1.4">
		{#if shape === 0}<circle cx="5.5" cy="5.5" r="3.5" />{:else if shape === 1}<rect x="2.3" y="2.3" width="6.4" height="6.4" />{:else if shape === 2}<path d="M5.5 1.3 9.5 8.5H1.5Z" />{:else}<path d="M5.5 1 10 5.5 5.5 10 1 5.5Z" />{/if}
		{#if status === 'quoted'}<path d="M3.4 3.4 7.6 7.6M7.6 3.4 3.4 7.6" stroke-width="1.1" />{/if}
	</g>
</svg>

<style>svg { flex: none; display: block; }</style>
