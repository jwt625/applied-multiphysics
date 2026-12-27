<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Frame of the list and the material pages: header, tree, content. The tree stays in place from page to page.
	import { onMount } from 'svelte';
	import MaterialTree from '../../lib/atlas/MaterialTree.svelte';
	import { side } from '../../lib/atlas/side.svelte';
	import SidePanel from '../../lib/ui/SidePanel.svelte';
	import Tip from '../../lib/ui/Tip.svelte';
	import TopBar from '../../lib/ui/TopBar.svelte';
	let { data, children } = $props();
	onMount(() => side.folds.restore());
</script>

<Tip />
<div class="atlas">
	<TopBar page="materials" />
	<div class="main">
		<SidePanel name="Materials" {side} from={761} opener="materials-list-button"><MaterialTree nodes={data.nodes} /></SidePanel>
		<div class="page">{@render children()}</div>
	</div>
</div>

<style>
	.atlas { height: 100%; display: flex; flex-direction: column; min-width: 0; }
	.main { position: relative; flex: 1; min-height: 0; display: flex; }
	.page { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
</style>
