// SPDX-License-Identifier: GPL-3.0-or-later
// The walker of the model format for a registry, built once (form.ts).
import { specJsonSchema, type Registry } from '@amp/spec';
import { SchemaWalker } from './form.ts';

const built = new WeakMap<Registry, SchemaWalker>();
export function walkerOf(reg: Registry): SchemaWalker {
	let w = built.get(reg);
	if (!w) built.set(reg, (w = new SchemaWalker(specJsonSchema(reg) as Record<string, unknown>)));
	return w;
}
