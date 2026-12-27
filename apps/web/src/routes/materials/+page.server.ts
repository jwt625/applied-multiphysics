// SPDX-License-Identifier: GPL-3.0-or-later
import { loadAtlas } from '../../lib/atlas/disk.server';
export const load = () => ({ materials: loadAtlas().materials.map((m) => m.summary) });
