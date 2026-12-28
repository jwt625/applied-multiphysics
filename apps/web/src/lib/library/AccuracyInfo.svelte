<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// "i" beside the accuracy: what the levels mean and how the error is taken (accuracy.ts, grades.ts).
	import InfoPop from '../ui/InfoPop.svelte';
	import { LEVELS } from './accuracy';
</script>

<InfoPop label="How accuracy is counted">
	<h4>Accuracy</h4>
	<p>Error of every compared value: (simulated - reference) / |reference|.</p>
	<ul>{#each LEVELS as l (l.id)}<li><span class="tag {l.id}">{l.id === 'off' ? 'off 15 %' : l.text}</span> {l.tip}</li>{/each}</ul>
	<p>×3 means three values. The reference is a measurement, a published simulation, a formula, a benchmark or another solver; the card of a model names it.</p>
	<h4>Which values count</h4>
	<p>Those with a limit set beforehand. A model without any counts its other values. Values left out are stated on the card with their accuracy. An uncertainty of the measurement is shown and does not change the level.</p>
	<h4>Special cases</h4>
	<p>A temperature counts from the coldest temperature the model states, from 0 °C if it states none. A reference of zero, or below 1 % of the largest one of its series, is compared with that largest one. Values in dB are taken as printed, with the difference in dB beside them.</p>
	<h4>Limits</h4>
	<p>The limits of the evaluation are wider or narrower than these levels, from case to case. They stand in the table of the open model.</p>
</InfoPop>

<style>
	h4 { margin: 6px 0 1px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
	h4:first-child { margin-top: 0; }
	p { margin: 0; }
	ul { margin: 3px 0; padding: 0; list-style: none; }
	li { margin: 2px 0; }
</style>
