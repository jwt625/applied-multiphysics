<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Accuracy of a model as small tags: one per level with its number of values, or "not graded" (catalog.ts resultTag).
	import type { ResultTag } from './catalog';
	let { result }: { result: ResultTag } = $props();
</script>

{#each result.tags as t (t.kind)}<span class="tag {t.kind}">{t.text}</span>{/each}
