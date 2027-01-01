// SPDX-License-Identifier: GPL-3.0-or-later
// Labels of the conditions in the pictures of Play: on or off, kept between visits. Set in Play and in the settings of
// the whole app.
const KEY = 'amp.play.conditions';
class Labels {
	on = $state(true);
	/** after mount: the built pages have no storage */
	restore(): void { try { this.on = localStorage.getItem(KEY) !== '0'; } catch { /* private window */ } }
	set(on: boolean): void { this.on = on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private window */ } }
}
export const labels = new Labels();
