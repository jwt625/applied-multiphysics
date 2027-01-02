<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// What the visitor must know about the saving of the open model, one line under the header: not saved, changed in
	// another tab, went on as a copy, Undo starts anew; and about the changes of a link that do not fit as they were made.
	import Tool from '../ui/Tool.svelte';
	import { own } from './store.svelte';
	import { drafts } from './drafts.svelte';
	let { ondownload = () => {}, linkOnly = false }: { ondownload?: () => void; /** a page that keeps no models */ linkOnly?: boolean } = $props();
	let read = $state('');
	const msg = $derived.by((): { key: string; text: string; bad?: boolean; act?: 'reload' | 'file' | 'keep' | 'original' | 'bring' } | null => {
		if (linkOnly) return drafts.link;
		if (drafts.earlier === 'back') return { key: 'back', text: 'Your changes of this example from before the reload are in place.', act: 'original' };
		if (drafts.earlier === 'offer') return { key: 'offer', text: 'You changed this example before in this tab. This is the original.', act: 'bring' };
		if (drafts.link) return drafts.link;
		if (!own.mine) return null;
		const s = own.state;
		if (s.state === 'full' || s.state === 'blocked') return { key: s.state, text: `Not saved. ${s.reason}`, bad: true, act: 'file' };
		if (!own.id && own.models.blocked) return { key: 'blocked', text: 'Not saved. This browser does not let the site keep models. Download the model before closing the page.', bad: true, act: 'file' };
		if (own.elsewhere === 'deleted') return { key: 'deleted', text: 'This model was deleted in another tab. What is open here is the last copy; it is kept again with the next change.', act: 'keep' };
		if (own.elsewhere === 'unreadable') return { key: 'unreadable', text: 'The saved copy of this model can no longer be read. What is open here is complete; it is kept again with the next change.', act: 'keep' };
		if (own.elsewhere) return { key: 'elsewhere', text: 'This model was changed in another tab. A change here is kept as a copy.', act: 'reload' };
		if (own.copied) return { key: `copied ${own.id}`, text: own.copied === 'changed' ? 'This is now a copy: another tab had changed the model. Both are under Yours.' : 'The model is under Yours again.' };
		if (own.noUndo) return { key: 'undo', text: 'The model is complete. Its earlier operations could not be read, so Undo starts here.' };
		return null;
	});
</script>

{#if msg && read !== msg.key}
	<div class="bar" class:bad={msg.bad} role={msg.bad ? 'alert' : 'status'}>
		<span>{msg.text}</span>
		{#if msg.act === 'reload'}<button type="button" onclick={() => own.showOther()}>Show the other state</button>{:else if msg.act === 'keep'}<button type="button" onclick={() => own.keepOpen()}>Keep it</button>{:else if msg.act === 'original'}<button type="button" onclick={() => drafts.original()}>Show the original</button>{:else if msg.act === 'bring'}<button type="button" onclick={() => drafts.bring()}>Bring the changes back</button>{:else if msg.act === 'file'}<button type="button" onclick={ondownload}>Download</button>{/if}
		{#if (!msg.bad || msg === drafts.link) && msg.act !== 'keep'}<Tool icon="close" name="Close" kind="bare" onclick={() => (read = msg!.key)} />{/if}
	</div>
{/if}

<style>
	.bar { display: flex; align-items: center; gap: 8px; padding: 2px 12px; font-size: 11px; background: color-mix(in srgb, var(--warn) 14%, var(--surface)); border-bottom: 1px solid var(--line); }
	.bar.bad { background: color-mix(in srgb, var(--crit) 22%, var(--surface)); }
	.bar button { height: 20px; }
</style>
