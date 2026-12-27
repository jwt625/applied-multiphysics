// SPDX-License-Identifier: GPL-3.0-or-later
// Data of the Materials tab: what a prerendered file /data/materials/<id>.json holds. Numbers stay as stored in
// materials/; `units` of a property gives the factor from each stored unit to the display unit.

export type Status = 'measured' | 'calculated' | 'quoted';
export type Axis = 'T' | 'wavelength' | 'frequency' | 'thickness';
/** number, or [low, high] when the source gives a range */
export type Cond = number | [number, number];

export interface Curve {
	/** one of the four axes, or another quantity (strain, time) named in words */
	axis: Axis | 'other';
	label?: string;
	x: number[];
	y: number[];
}

export interface Row {
	/** number of the value on its page and in the downloads */
	id: string;
	prop: string;
	/** tensor component or direction in words; '' = scalar or not stated */
	comp: string;
	form: string;
	process: string;
	/** short class of form and process (tags, filters, colours) */
	kind: string;
	value?: Cond;
	curve?: Curve;
	unit: string;
	/** K, um, Hz, um */
	T?: Cond;
	wavelength?: Cond;
	frequency?: Cond;
	thickness?: number;
	conditions?: string;
	method?: string;
	basis: string;
	status: Status;
	/** simulation value whose kind of source is not recorded */
	unrecorded?: true;
	/** in `unit`, or relative */
	unc?: { abs?: number; rel?: number; range?: [number, number] };
	uncNote?: string;
	source: string[];
	locator?: string;
	note?: string;
	/** row of a model parameter set: index into MaterialData.sets */
	set?: number;
	/** from the simulation library: the value the simulations use, or an alternative kept beside it */
	lib?: 'default' | 'alternative';
	/** a fit in two variables is drawn along each: id of the row that stands for it in tables and counts */
	twin?: string;
	/** library entry it belongs to */
	libName?: string;
}

export interface Source {
	citation: string;
	/** "Hall 1967" */
	short: string;
	url?: string;
	year?: string;
	access?: string;
	licence?: string;
}

export interface PropMeta {
	id: string;
	name: string;
	symbol: string;
	group: string;
	/** display unit */
	unit: string;
	/** stored unit -> display unit */
	units: Record<string, number>;
	about?: string;
	/** coefficient of a model parameter set, listed under its set */
	param?: true;
}

export interface ParamSet { title: string; family: string; formula: string; source: string }

export interface MaterialSummary {
	id: string;
	name: string;
	group: string;
	about: string;
	/** library entries joined on this page */
	lib: string[];
	kinds: string[];
	props: Array<{ id: string; name: string; n: number }>;
	/** published values: rows, and the points of the curves among them */
	values: number;
	points: number;
	sources: number;
	/** sources listed without their values */
	pointers: number;
	models: ModelLink[];
	/** parameter sets of models, by family; id = their section on the page */
	families: Array<{ id: string; name: string; n: number }>;
}
/** a material in the tree */
export type TreeNode = Pick<MaterialSummary, 'id' | 'name' | 'group' | 'values'>;
export interface ModelLink { id: string; title: string; /** properties the model sets itself */ own: string[] }

export interface MaterialData {
	id: string;
	name: string;
	props: PropMeta[];
	rows: Row[];
	sources: Record<string, Source>;
	sets: ParamSet[];
	/** sources whose collected values may not be published here, with what they hold */
	pointers: Array<{ source: string; note: string }>;
	/** properties a library entry lists without a value, with the reason */
	missing: Array<{ name: string; why: string }>;
}
