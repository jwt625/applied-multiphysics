// SPDX-License-Identifier: GPL-3.0-or-later
// A period computed frame by frame goes on when another step is chosen: its frames are read again there. A paused picture comes
// back to the instant at which it stood before the first change, also when another change stops the reading (DevLog-102).
export interface Run {
	/** the frame on the screen */ frame: () => number;
	playing: () => boolean;
	/** the period is still open */ on: () => boolean;
	/** number of the newest run; an older one has been stopped */ token: () => number;
	/** reads all frames, and plays on; takes a new number at once */ run: () => Promise<void>;
	show: (frame: number, token: number) => Promise<boolean>;
}

export class GoOn {
	private at: number | null = null;
	private r: Run;
	constructor(r: Run) { this.r = r; }
	/** another step is chosen */
	change(): void { this.at = this.r.playing() ? null : (this.at ?? this.r.frame()); }
	/** the instant was chosen anew, or it plays */
	drop(): void { this.at = null; }
	async again(): Promise<void> {
		const first = this.r.frame(), run = this.r.run(), token = this.r.token();
		await run;
		if (token !== this.r.token() || this.r.playing() || !this.r.on()) return;
		if (await this.r.show(this.at ?? first, token)) this.at = null;
	}
}
