<script lang="ts" module>
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Large icon of a section of the library, before its title: the motif of the small one (map.ts sectionIcon), drawn for 36 px
	// with its own line width. Decoration: the title says the name.
	import { sectionIcon } from './map';
	const files = import.meta.glob<string>('./sections/*.svg', { eager: true, query: '?raw', import: 'default' });
	const svg = new Map(Object.entries(files).map(([p, t]) => [p.replace(/^.*\/|\.svg$/g, ''), t.replace(/<title>[^<]*<\/title>/, '').trim()]));
</script>

<script lang="ts">
	let { section }: { section: string } = $props();
</script>

<span class="ico" aria-hidden="true">{@html svg.get(sectionIcon(section)) ?? ''}</span>

<style>
	.ico { display: inline-flex; flex: none; line-height: 0; color: var(--ink-2); }
</style>
