// SPDX-License-Identifier: GPL-3.0-or-later
// Fields of a run between the page and the post worker (DevLog-092 s.14). A solution over many steps is hundreds of MB,
// and a plot reads one or a few of its steps: the worker holds the solution with the list of its fields only. An
// evaluation that reads the values of a field the worker does not have stops there; the worker names the field, the page
// sends it, and the evaluation starts again. The values are those of the page, so a result does not depend on this.
import type { FieldData, Solution } from '@amp/spec/types';

/** The values of one field, by its place in the solution. */
export interface FieldValues { at: number; data: FieldData['data']; elementNodal?: FieldData['elementNodal'] }
/** A field without its values; `el`: it has element values too. */
export type FieldHead = Omit<FieldData, 'data' | 'elementNodal'> & { el: boolean };
export type SolutionHead = Omit<Solution, 'fields'> & { fields: FieldHead[] };

/** Beyond this the worker gives the fields of a run back after each answer. */
export const KEEP_FIELDS = 128 * 2 ** 20;

/** The solution without the values of its fields. */
export function headOf(sol: Solution): SolutionHead {
	return { ...sol, fields: sol.fields.map(({ data: _d, elementNodal, ...f }) => ({ ...f, el: elementNodal !== undefined })) };
}
export const valuesOf = (sol: Solution, at: readonly number[]): FieldValues[] =>
	at.map((i) => { const f = sol.fields[i]!; return { at: i, data: f.data, ...(f.elementNodal ? { elementNodal: f.elementNodal } : {}) }; });

/** Worker side: a solution whose fields are read as ever; one that is not here is noted and ends the evaluation. */
export class HeldFields {
	readonly solution: Solution;
	/** which of the runs sent under one key this is: values sent for an earlier one are refused */
	readonly id: number;
	private static last = 0;
	private heads: FieldHead[];
	private have = new Map<number, FieldValues>();
	private need = new Set<number>();
	private keep: number;

	constructor(head: SolutionHead, keep = KEEP_FIELDS) {
		this.id = ++HeldFields.last;
		this.heads = head.fields;
		this.keep = keep;
		this.solution = { ...head, fields: this.fresh() };
	}

	private fresh(): FieldData[] {
		return this.heads.map(({ el, ...f }, i) => {
			const read = (k: 'data' | 'elementNodal') => ({ enumerable: true, get: () => (this.have.get(i) ?? this.missing(i))[k] });
			return Object.defineProperties({ ...f }, { data: read('data'), ...(el ? { elementNodal: read('elementNodal') } : {}) }) as FieldData;
		});
	}

	private missing(i: number): never {
		const f = this.heads[i]!, pair = f.name.replace(/_(re|im)$/, (_, p: string) => (p === 're' ? '_im' : '_re'));
		this.need.add(i);
		// real and imaginary part are nearly always read together
		if (pair !== f.name) this.heads.forEach((g, j) => { if (g.name === pair && g.step === f.step && g.physics === f.physics && !this.have.has(j)) this.need.add(j); });
		throw new Error(`the values of '${f.name}' are not here yet`);
	}

	/** Fields that were read and are not here, since the last call. */
	wanted(): number[] { const n = [...this.need]; this.need.clear(); return n; }
	put(v: readonly FieldValues[]): void { for (const f of v) this.have.set(f.at, f); }
	get bytes(): number { let n = 0; for (const f of this.have.values()) n += f.data.byteLength + (f.elementNodal?.byteLength ?? 0); return n; }
	/** An answer is out: a run with many values does not keep them, nor what was derived from them. */
	settle(): void {
		if (this.bytes <= this.keep) return;
		this.have.clear();
		this.solution.fields = this.fresh();
	}
}
