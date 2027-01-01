// SPDX-License-Identifier: GPL-3.0-or-later
// What the guide and "What is new" need to know from the workbench: how many solutions arrived, how the picture is turned
// and zoomed, whether something is being solved.
export const bench = $state<{ solved: number; view: '3d' | '2d' | 'line'; busy: boolean }>({ solved: 0, view: '2d', busy: false });
/** "Show the guide again" on the examples page itself */
export const guide = $state({ again: 0 });
/** "What is new": asked for in the help; the last step of the guide was done; the box is shown, and the guide rests */
export const news = $state({ ask: 0, ended: 0, open: false });
