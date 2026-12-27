// SPDX-License-Identifier: GPL-3.0-or-later
// Slices through the thickness follow the mesh level: 1 / level in the silicon and half of that in the thin films, rounded up. The command scales only the
// element size in the plane (exception: levels 1/2, 1/4, which need more than 2 GB here).
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

export const edit: Hook['edit'] = (model, c) => {
  const stack = (model.geometry as { features: Array<{ id: string; settings: { layers?: Array<{ id: string; nz?: number }> } }> }).features.find((f) => f.id === 'stack')!;
  for (const l of stack.settings.layers!) l.nz = Math.ceil((l.id === 'si' ? 1 : 0.5) / (c.level ?? 1) - 1e-9);
};
