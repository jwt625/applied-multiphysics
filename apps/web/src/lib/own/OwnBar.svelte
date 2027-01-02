<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// What the visitor must know about the saving of the open model, one line under the header: not saved, changed in
	// another tab, went on as a copy, Undo starts anew; and about the changes of a link that do not fit as they were made.
	import Tool from '../ui/Tool.svelte';
	import { own } from './store.svelte';
	import { drafts } from './drafts.svelte';
	import { saveFile } from './files';
	import { decodeLink } from '../state/link';
	let { ondownload = () => {}, linkOnly = false, onopen }: { ondownload?: () => void; /** open a model of the visitor */ onopen?: (at: { id: string } | { text: string }) => void; /** a page that keeps no models */ linkOnly?: boolean } = $props();
	let read = $state('');
	let sure = $state(false);
	/** changes that do not fit the example any more: a model of their own when the whole text was kept */
	const left = $derived(linkOnly ? undefined : drafts.left.at(-1));
	const leftText = $derived(left && `This example is another one now, and it is not certain where changes you made before belong. They are not in the model you see, but they are kept in this browser${drafts.left.length > 1 ? ` (${drafts.left.length} sets)` : ''}.`);
	function toModel() {
		if (left?.text === undefined) return;
		const r = own.add({ text: left.text });
		if ('id' in r) drafts.throwAway(left);
		onopen?.('id' in r ? r : { text: left.text });
	}
	const toFile = () => { if (left) saveFile('changes.json', JSON.stringify(decodeLink(left.code) ?? left.code, null, 1)); };
	const drop = () => { if (!sure) { sure = true; return; } sure = false; if (left) drafts.throwAway(left); };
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

{#if left && read !== left.code}
	<div class="bar bad" role="alert">
		<span>{leftText}</span>
		{#if left.text !== undefined}<button type="button" onclick={toModel}>Open them as your own model</button>{:else}<button type="button" onclick={toFile}>Save them as a file</button>{/if}
		<button type="button" onclick={drop}>{sure ? 'Throw them away for good' : 'Throw them away'}</button>
		<Tool icon="close" name="Close" kind="bare" onclick={() => (read = left!.code)} />
	</div>
{:else if msg && read !== msg.key}
	<div class="bar" class:bad={msg.bad} role={msg.bad ? 'alert' : 'status'}>
		<span>{msg.text}</span>
		{#if msg.act === 'reload'}<button type="button" onclick={() => own.showOther()}>Show the other state</button>{:else if msg.act === 'keep'}<button type="button" onclick={() => own.keepOpen()}>Keep it</button>{:else if msg.act === 'original'}<button type="button" onclick={() => drafts.original()}>Show the original</button>{:else if msg.act === 'bring'}<button type="button" onclick={() => drafts.bring()}>Bring the changes back</button>{:else if msg.act === 'file'}<button type="button" onclick={ondownload}>Download</button>{/if}
		{#if (!msg.bad || msg === drafts.link) && msg.act !== 'keep'}<Tool icon="close" name="Close" kind="bare" onclick={() => (read = msg!.key)} />{/if}
	</div>
{/if}

<style>
	.bar { display: flex; align-items: center; gap: 8px; padding: 2px 12px; font-size: 11px; background: color-mix(in srgb, var(--warn) 14%, var(--surface)); border-bottom: 1px solid var(--line); }
	.bar.bad { background: color-mix(in srgb, var(--crit) 22%, var(--surface)); }
	.bar button { height: 20px; flex: none; white-space: nowrap; }
	/* on a phone the words take the width and the buttons stand below them */
	@media (max-width: 700px) { .bar { flex-wrap: wrap; padding: 4px 12px; } .bar > span { flex: 1 1 100%; } }
</style>
