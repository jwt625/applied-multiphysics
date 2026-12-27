// SPDX-License-Identifier: GPL-3.0-or-later
// Helper models of the models checked against measured data: another study, another part or another set of constants of
// the same comparison. They have no card and no row in the picker; the Measured view of the main model lists their
// values and opens them. Also openable by `?sim=`.
export const HELPER_OF: Readonly<Record<string, string>> = {
	'folded-spiral-heater-step': 'folded-spiral-heater-switch',
	'straight-heater-step': 'folded-spiral-heater-switch',
	'graphene-heater-ring-step': 'graphene-heater-ring',
	'graphene-heater-ring-mode': 'graphene-heater-ring',
	'sic-ring-heater-step': 'sic-ring-heater',
	'sic-ring-heater-mode': 'sic-ring-heater',
	'visible-ln-mzm-oxide-gap-unclamped': 'visible-ln-mzm-oxide-gap',
	'nitride-loaded-ln-mzm-unclamped': 'nitride-loaded-ln-mzm',
	'dealii-step7-linear': 'dealii-step7',
};
/** the model that carries the card: the model itself unless it is a helper */
export const mainOf = (id: string): string => (Object.hasOwn(HELPER_OF, id) ? HELPER_OF[id]! : id);
