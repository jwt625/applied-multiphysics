<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A text of several lines that grows with what is typed. Enter or leaving the box commits once, Shift+Enter starts a
	// new line, Escape brings the former text back.
	let { value, label, placeholder = '', oncommit, box = $bindable() }: { value: string; label: string; placeholder?: string; /** false = refused: what was typed stays */ oncommit: (v: string) => Promise<boolean> | void; box?: HTMLTextAreaElement } = $props();
	let draft = $state<string | null>(null);
	const shown = $derived(draft ?? value);
	$effect(() => {
		void shown;
		const el = box;
		if (!el) return;
		const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
		fit();
		let w = el.clientWidth;
		const o = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; fit(); } });
		o.observe(el);
		return () => o.disconnect();
	});
	async function commit() {
		const v = draft;
		draft = null;
		if (v !== null && v.trim() !== value.trim() && (await oncommit(v.trim())) === false) draft ??= v;
	}
</script>

<textarea rows="1" bind:this={box} value={shown} {placeholder} aria-label={label} spellcheck="false"
	oninput={(e) => (draft = e.currentTarget.value)} onblur={() => void commit()}
	onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void commit(); } else if (e.key === 'Escape') { draft = null; e.currentTarget.blur(); } }}></textarea>

<style>
	textarea { display: block; width: 100%; min-width: 0; resize: none; overflow: hidden; font: inherit; line-height: 1.35; padding: 2px 4px; }
</style>
