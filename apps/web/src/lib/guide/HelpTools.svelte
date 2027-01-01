<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The last two buttons of every page header: settings of the whole app, and help, also with the key "?". (H hides the
	// selection in the workbench.) Both boxes are fetched when they are opened first.
	import type { Component } from 'svelte';
	import Tool from '../ui/Tool.svelte';
	let { page }: { page: string } = $props();
	let help = $state(false), prefs = $state(false);
	let Help = $state.raw<Component<{ page: string; onclose: () => void }> | null>(null);
	let Prefs = $state.raw<Component<{ anchor: HTMLElement; onclose: () => void }> | null>(null);
	let gear = $state<HTMLButtonElement>();
	async function openHelp() { prefs = false; help = true; try { Help ??= (await import('./Help.svelte')).default; } catch { help = false; } }
	async function openPrefs() { if (prefs) { prefs = false; return; } prefs = true; try { Prefs ??= (await import('./AppSettings.svelte')).default; } catch { prefs = false; } }
	function key(e: KeyboardEvent) {
		if (e.key !== '?' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || help) return;
		const t = e.target as HTMLElement | null;
		if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
		e.preventDefault();
		void openHelp();
	}
</script>

<svelte:window onkeydown={key} />
<span class="two"><Tool icon="settings" name="Settings" tip="of the whole app" expanded={prefs} bind:el={gear} onclick={() => void openPrefs()} /><span class="tool" data-tip="Help (?)"><button type="button" aria-label="Help" aria-haspopup="dialog" aria-expanded={help} onclick={() => void openHelp()}>?</button></span></span>
{#if prefs && Prefs && gear}<Prefs anchor={gear} onclose={() => (prefs = false)} />{/if}
{#if help && Help}<Help {page} onclose={() => (help = false)} />{/if}

<style>
	.two { display: inline-flex; gap: 2px; margin-left: 4px; }
	@media (max-width: 760px) { .two { gap: 1px; margin-left: 1px; } }
</style>
