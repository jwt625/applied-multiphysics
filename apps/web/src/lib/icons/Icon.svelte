<script lang="ts" module>
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One icon of the set (map.ts), inlined at build: no request. Colour follows the text (currentColor). With `label` it is
	// an image with that name, without it is decoration.
	import type { IconName } from './map';
	const files = import.meta.glob<string>('./svg/*.svg', { eager: true, query: '?raw', import: 'default' });
	/** the file's own title would show as a second tooltip */
	const svg = new Map(Object.entries(files).map(([p, t]) => [p.replace(/^.*\/|\.svg$/g, ''), t.replace(/<title>[^<]*<\/title>/, '').trim()]));
</script>

<script lang="ts">
	let { name, label }: { name: IconName; label?: string } = $props();
</script>

<span class="ico" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>{@html svg.get(name) ?? svg.get('physics')}</span>

<style>
	.ico { display: inline-flex; flex: 0 0 auto; line-height: 0; }
</style>
