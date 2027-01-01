// SPDX-License-Identifier: GPL-3.0-or-later
// What the guide needs to know from the workbench: how many solutions arrived, and how the picture is turned and zoomed.
export const bench = $state<{ solved: number; view: '3d' | '2d' | 'line' }>({ solved: 0, view: '2d' });
/** "Show the guide again" on the examples page itself */
export const guide = $state({ again: 0 });
