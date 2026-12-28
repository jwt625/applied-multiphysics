<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// What the visitor must know about the saving of the open model, one line under the header: not saved, changed in
	// another tab, went on as a copy, Undo starts anew.
	import Tool from '../ui/Tool.svelte';
	import { own } from './store.svelte';
	let { ondownload }: { ondownload: () => void } = $props();
	let read = $state('');
	const msg = $derived.by((): { key: string; text: string; bad?: boolean; act?: 'reload' | 'file' } | null => {
		if (!own.mine) return null;
		const s = own.state;
		if (s.state === 'full' || s.state === 'blocked') return { key: s.state, text: `Not saved. ${s.reason}`, bad: true, act: 'file' };
		if (!own.id && own.models.blocked) return { key: 'blocked', text: 'Not saved. This browser does not let the site keep models. Download the model before closing the page.', bad: true, act: 'file' };
		if (own.elsewhere) return { key: 'elsewhere', text: 'This model was changed in another tab. A change here is kept as a copy.', act: 'reload' };
		if (own.copied) return { key: `copied ${own.id}`, text: 'This is now a copy: another tab had changed the model. Both are under Yours.' };
		if (own.noUndo) return { key: 'undo', text: 'The model is complete. Its earlier operations could not be read, so Undo starts here.' };
		return null;
	});
</script>

{#if msg && read !== msg.key}
	<div class="bar" class:bad={msg.bad} role={msg.bad ? 'alert' : 'status'}>
		<span>{msg.text}</span>
		{#if msg.act === 'reload'}<button type="button" onclick={() => location.reload()}>Show the other state</button>{:else if msg.act === 'file'}<button type="button" onclick={ondownload}>Download</button>{/if}
		{#if !msg.bad}<Tool icon="close" name="Close" kind="bare" onclick={() => (read = msg!.key)} />{/if}
	</div>
{/if}

<style>
	.bar { display: flex; align-items: center; gap: 8px; padding: 2px 12px; font-size: 11px; background: color-mix(in srgb, var(--warn) 14%, var(--surface)); border-bottom: 1px solid var(--line); }
	.bar.bad { background: color-mix(in srgb, var(--crit) 22%, var(--surface)); }
	.bar button { height: 20px; }
</style>
