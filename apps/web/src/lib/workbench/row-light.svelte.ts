// SPDX-License-Identifier: GPL-3.0-or-later
// The row of a table and the point or layer of the picture that belong together: the one under the pointer lights up on
// both sides. `by`: where the pointer is, so that a table scrolls only for the picture.
export class RowLight {
	at = $state.raw<{ pointer: string; row: number; by: 'table' | 'picture' } | null>(null);
	set(pointer: string, row: number | null, by: 'table' | 'picture'): void {
		const was = this.at;
		if (row === null) { if (was?.by === by && was.pointer === pointer) this.at = null; return; }
		if (was?.pointer !== pointer || was.row !== row || was.by !== by) this.at = { pointer, row, by };
	}
}
