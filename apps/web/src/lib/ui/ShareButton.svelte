<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Copies the link of the open model and answers on the button itself, so the answer shows at every width. The link
	// also goes to the address bar, which is the way out when the clipboard is refused.
	let { link, disabled = false, oncopied }: { /** builds the link */ link: () => string; disabled?: boolean; oncopied?: (url: string, ok: boolean) => void } = $props();
	let said = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	async function copy() {
		const url = link();
		history.replaceState(null, '', url);
		let ok = true;
		try { await navigator.clipboard.writeText(url); } catch { ok = false; }
		said = ok ? 'Copied' : 'In address bar';
		oncopied?.(url, ok);
		clearTimeout(timer);
		timer = setTimeout(() => (said = ''), 3000);
	}
</script>

<button {disabled} onclick={copy} data-tip="Copy a link that holds your changes to the model"><span aria-live="polite">{said || 'Share'}</span></button>
