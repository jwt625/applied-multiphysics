// SPDX-License-Identifier: GPL-3.0-or-later
// The one switch for everything that opens by hovering alone: tooltips (Tip.svelte), cards of the examples (HoverCard),
// "i" texts before they are clicked (InfoPop), readouts of plots. The guide of a first visit turns it off while its bubble
// can be seen (guide/Guide.svelte), and "What is new" while it is open (news/News.svelte). What a click, a tap or the keyboard opens does not ask here.
class Hover { /** nothing opens by hovering */ quiet = $state(false) }
export const hover = new Hover();
