<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Copies the link of the open model and answers right under the button, so the answer shows at every width and moves
	// nothing. The link also goes to the address bar, which is the way out when the clipboard is refused.
	import Tool from './Tool.svelte';
	let { link, disabled = false, stay = false, oncopied }: { /** the page has an address of its own, which stays unless the clipboard is refused */ stay?: boolean; /** builds the link */ link: () => string; disabled?: boolean; oncopied?: (url: string, ok: boolean) => void } = $props();
	let said = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	let el = $state<HTMLButtonElement>();
	let pos = $state('');
	async function copy() {
		const url = link();
		if (!stay) history.replaceState(null, '', url);
		let ok = true;
		try { await navigator.clipboard.writeText(url); } catch { ok = false; }
		if (stay && !ok) history.replaceState(null, '', url);
		const r = el?.getBoundingClientRect();
		pos = r ? `top: ${r.bottom + 4}px; left: ${Math.max(4, Math.min(r.left - 30, innerWidth - 150))}px` : '';
		said = ok ? 'Link copied' : 'Link is in the address bar';
		oncopied?.(url, ok);
		clearTimeout(timer);
		timer = setTimeout(() => (said = ''), 3000);
	}
</script>

<Tool icon="link" name="Share" tip="copy a link with your changes" no={disabled ? 'model is loading' : ''} onclick={copy} bind:el />
<span class="said" class:show={!!said} style={pos} aria-live="polite">{said}</span>

<style>
	.said { position: fixed; z-index: 1060; pointer-events: none; }
	.said.show { padding: 3px 7px; background: var(--pop); border: 1px solid var(--border); color: var(--ink); font-size: 11px; }
</style>
