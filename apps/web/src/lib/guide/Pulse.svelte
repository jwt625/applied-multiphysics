<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The click ring of the drawn pointer as a frame around a text box of the guide: same line, colour, start, speed and fade
	// (app.css holds them, Guide.svelte keeps both on one clock). One element whose edges move (inset), not a scaled one: the
	// line keeps its width and its corners stay closed.
</script>

<span class="pulse" aria-hidden="true"></span>

<style>
	.pulse { position: absolute; inset: -3px; border: var(--ring-line) solid var(--pick); pointer-events: none; animation: frame-out var(--ring-time), ring-fade var(--ring-time); }
	@keyframes frame-out { 0%, 27% { inset: -3px; } 80%, 100% { inset: -13px; } }
	/* without movement: one still frame */
	@media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
</style>
