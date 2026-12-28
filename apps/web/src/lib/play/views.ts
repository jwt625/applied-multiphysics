// SPDX-License-Identifier: GPL-3.0-or-later
// Every Play view by its plain title, from the lists the pages are built from (DevLog-088).
import { CATALOG } from '../library/catalog';
import { physicsInfo, type IconName } from '../icons/map';
import { HEROES } from '../sims';
import { RT_DEFS, RT_KERNELS } from './rt-kernels';

export interface PlayView { id: string; title: string; icon: IconName; /** simulated on the graphics card while it is shown */ live: boolean; /** name of the method */ tip?: string }
export const PLAY_VIEWS: readonly PlayView[] = [
	...HEROES.map((id) => { const e = CATALOG.find((x) => x.id === id); return { id, title: e?.title ?? id, icon: physicsInfo(e?.physics[0] ?? '').icon, live: false }; }),
	...RT_KERNELS.map((id) => ({ id, title: RT_DEFS[id].title, tip: RT_DEFS[id].method, icon: 'running' as const, live: true })),
];
