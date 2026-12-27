// SPDX-License-Identifier: GPL-3.0-or-later
// Panels of the Play pages (models and realtime): one stored entry, so the parameters keep their width from one to the other.
import { Panes } from '../ui/panes.svelte';

export const PLAY_MIN = { controls: 220, agent: 240 } as const;
export const playPanes = () => new Panes<'controls' | 'agent'>('amp-play-panes', { controls: 300, agent: 320 }, PLAY_MIN);
