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
	<p>For a difference of two temperatures with an absolute limit, such as 0.5 mK, the error is shown in that unit instead of in percent. The level still follows from the percentage. "off 110 %, 15.8 mK" names the worst value of each kind.</p>
	<p>×3 means three values. The reference is a measurement, a published simulation, a formula, a benchmark or another solver; the card of a model names it.</p>
	<h4>Another solver, values not published</h4>
	<p>Some models are compared with results of another solver that are not published. Here only the level of each quantity is shown, by its point furthest off, and how many of its points lie in each level. Each quantity counts once. The comparison is made on the mesh the model opens with, but with the dimensions, materials and conditions of the other calculation.</p>
	<h4>Which values count</h4>
	<p>Those with a limit set beforehand. A model without any counts its other values. Values left out are stated on the card with their accuracy. An uncertainty of the measurement is shown and does not change the level. Only a reference smaller than its own uncertainty has no level; it stays in the table.</p>
	<h4>Special cases</h4>
	<p>A temperature counts from the coldest temperature the model states, from 0 °C if it states none. The error of a reference of zero is taken relative to the largest one of its series. A value in dB is compared as the power ratio it stands for: 10^(-dB/10) for a loss, 10^(dB/10) for a gain or a transmission. The difference in dB stands beside it. Losses per length are compared as they are.</p>
	<h4>Limits</h4>
	<p>The limits of the evaluation are wider or narrower than these levels, from case to case. They stand in the table of the open model. For a value in dB the limit is on the number of dB, not on the power.</p>
</InfoPop>

<style>
	h4 { margin: 6px 0 1px; font-size: 11px; font-weight: 600; color: var(--ink-2); }
	h4:first-child { margin-top: 0; }
	p { margin: 0; }
	ul { margin: 3px 0; padding: 0; list-style: none; }
	li { margin: 2px 0; }
</style>
