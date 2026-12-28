// SPDX-License-Identifier: GPL-3.0-or-later
// One style for all pages (DevLog/lanes/2026-12-26-ui-style.md): the sizes, colours and shared classes of app.css, no
// local copies of them; unit labels in one form.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { quantityLabel, unitLabel } from '../src/lib/gfx/units.ts';

const root = join(import.meta.dirname, '../src');
const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith('.svelte')).map((f) => {
	const t = readFileSync(join(root, f), 'utf8'), i = t.indexOf('<style>');
	return { f, text: t, css: i < 0 ? '' : t.slice(i) };
});
const css = [...files.map((x) => [x.f, x.css] as const), ['app.css', readFileSync(join(root, 'app.css'), 'utf8')] as const];

test('text sizes are 10, 11, 12, 14 and 22 px, in normal case', () => {
	const bad: string[] = [];
	for (const [f, c] of css) {
		for (const m of c.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)) if (![10, 11, 12, 14, 22].includes(Number(m[1]))) bad.push(`${f}: ${m[0]}`);
		for (const m of c.matchAll(/text-transform: *(?:upper|capital)[^;}]*|letter-spacing: *\d/g)) bad.push(`${f}: ${m[0]}`);
	}
	assert.deepEqual(bad, []);
});

test('shared styles are not copied: tags, choices, tabs, buttons, fixed colours, focus outline', () => {
	const bad: string[] = [];
	for (const { f, css: c, text } of files) {
		for (const m of c.matchAll(/^\t\.(?:tag|btn|seg|tabrow|pane|phead)(?:\.[a-z]+)? \{[^}]*/gm)) bad.push(`${f}: ${m[0]}`);
		for (const m of text.matchAll(/#(?:2462b5|30302d|22221f|898781)\b/gi)) bad.push(`${f}: ${m[0]}`);
		for (const m of c.matchAll(/border-left: *[2-9]px solid|inset [2-9]px 0 0/g)) if (!f.endsWith('FilterBar.svelte') && !f.endsWith('LibraryPicker.svelte')) bad.push(`${f}: ${m[0]}`);
		if (!f.endsWith('ui/Slider.svelte') && /type="range"/.test(text)) bad.push(`${f}: own slider`);
		if (f !== 'lib/ui/TopBar.svelte' && /<header[ >]/.test(text)) bad.push(`${f}: own page header`);
	}
	assert.deepEqual(bad, []);
});

test('colours stand in app.css only: pages and drawings name them', () => {
	const bad: string[] = [];
	for (const f of readdirSync(root, { recursive: true }) as string[]) {
		// colour maps are data; the grey of ui/palette.ts stands in where there is no page
		if (!/\.(svelte|ts)$/.test(f) || /colormaps\.ts$|ui\/palette\.ts$/.test(f)) continue;
		for (const m of readFileSync(join(root, f), 'utf8').matchAll(/(?<![&\w])#(?:[0-9a-f]{6}|[0-9a-f]{3})\b(?![\w-])|rgba?\(\d[^)]*\)|\b0x[0-9a-f]{6}\b(?=[,)])/gi)) bad.push(`${f}: ${m[0]}`);
	}
	assert.deepEqual(bad, []);
});

test('unitLabel: one form for every unit, quantityLabel keeps what is not number and unit', () => {
	const U: Record<string, string> = { 1: '', um: 'µm', 'W/(m*K)': 'W/(m·K)', 'W/(m^2*K)': 'W/(m²·K)', 'uV/um': 'µV/µm', degC: '°C', 'W/(m*degC)': 'W/(m·°C)', 'ohm*m': 'Ω·m', kohm: 'kΩ', '1/m^3': '1/m³', 'm^-1': 'm⁻¹', 'Hz^0.5': 'Hz^0.5', 'dB/cm': 'dB/cm', unit: 'unit', MPa: 'MPa', mu: 'mu' };
	for (const [a, b] of Object.entries(U)) assert.equal(unitLabel(a), b, a);
	assert.equal(quantityLabel('0.5 um'), '0.5 µm');
	assert.equal(quantityLabel('-3e-2 W/(m^2*K)'), '-3e-2 W/(m²·K)');
	assert.equal(quantityLabel('w/2 + 3'), 'w/2 + 3');
	assert.equal(quantityLabel('2 * um'), '2 * um');
});
