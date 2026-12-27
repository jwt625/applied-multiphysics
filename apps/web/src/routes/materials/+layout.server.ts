// SPDX-License-Identifier: GPL-3.0-or-later
import { loadAtlas } from '../../lib/atlas/disk.server';
/** what the tree beside the pages lists */
export const load = () => ({ nodes: loadAtlas().materials.map(({ summary: m }) => ({ id: m.id, name: m.name, group: m.group, values: m.values })) });
