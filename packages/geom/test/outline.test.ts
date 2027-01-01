// SPDX-License-Identifier: GPL-3.0-or-later
// Import of an outline (DevLog-097).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_OUTLINES, MAX_OUTLINE_POINTS, outlineSettings, readOutline, type Outline, type OutlineOptions } from '../src/outline.ts';
import { buildGeometry2D, domainAreas } from '../src/index.ts';
import { geometryFromSpec, makeResolver } from '../src/spec.ts';

const read = (t: string, o: Partial<OutlineOptions> = {}) => readOutline(t, { unit: 'um', ...o });
const one = (t: string, o: Partial<OutlineOptions> = {}): Outline => { const r = read(t, o); assert.ok(r.ok, r.ok ? '' : r.reason); assert.equal(r.outlines.length, 1); return r.outlines[0]!; };
const why = (t: string, o: Partial<OutlineOptions> = {}): string => { const r = read(t, o); assert.ok(!r.ok, 'taken'); return r.reason; };
const area = (a: Outline) => domainAreas(buildGeometry2D({ features: [{ id: 'p', type: 'polygon', points: a.points }] }))[0]!;
const svg = (x: string, more = '') => `<?xml version="1.0"?>\n<!-- a > b --><svg xmlns="http://www.w3.org/2000/svg" ${more}>${x}</svg>`;
const SQUARE = [[0, 0], [2, 0], [2, 1.5], [0, 1.5]];

test('points as text: separators, header, decimal comma', () => {
  for (const t of ['0\t0\n2\t0\n2\t1.5\n0\t1.5', 'x\ty\r\n0\t0\r\n2\t0\r\n2\t1.5\r\n0\t1.5\r\n', '0,0\n2,0\n2,1.5\n0,1.5', '0, 0\n2, 0\n2, 1.5\n0, 1.5\n\n', 'x;y\n0;0\n2;0\n2;1.5\n0;1.5',
    '0 0\n2 0\n2   1.5\n0 1.5', '"0";"0"\n2;0;\n2;1.5\n0;1.5', '\ufeff0;0\n2;0\n2;1,5\n0;1,5', '0\t0\n2\t0\n2\t1,5\n0\t1,5', '0 0\n2 0\n2 1,5\n0 1,5', '0,0 0,0\n2,0 0,0\n2,0 1,5\n0,0 1,5', 'X [mm]\tY [mm]\n0\t0\n2e0\t0\n2\t15e-1\n0\t+1.5'])
    assert.deepEqual(one(t).points, SQUARE, t);
  assert.deepEqual(one('\u22121 0\n1 0\n0 1').points[0], [-1, 0]);
  const r = read('X [mm]\tY [mm]\n0\t0\n2\t0\n0\t1'); assert.ok(r.ok); assert.match(r.notes[0]!, /header and was left out: 'X \[mm\] Y \[mm\]'/);
  // settings of a polygon, and the shape they give
  const s = outlineSettings(one('0 0\n2 0\n2 1.5\n0 1.5'), 'um');
  assert.deepEqual(s.points[2], ['2 um', '1.5 um']);
  const G = geometryFromSpec({ dim: 2, features: [{ id: 'p', type: 'polygon', settings: s }] }, makeResolver(new Map()));
  assert.ok(G.dim === 2 && Math.abs(domainAreas(G.geometry)[0]! - 3e-12) < 1e-24);
});

test('points as text: what can be read in two ways is refused, and settled by the caller', () => {
  const two = '0;0\n1,234;0\n1,234;2,500';
  assert.match(why(two), /^'1,234' can be 1\.234 or 1234; say what the comma means, or take it out$/);
  assert.deepEqual(one(two, { comma: 'decimal' }).points[2], [1.234, 2.5]);
  assert.deepEqual(one(two, { comma: 'thousands' }).points[2], [1234, 2500]);
  assert.deepEqual(one('0;0\n1,234;0\n1,234;2,5').points[2], [1.234, 2.5]);
  assert.match(why('0;0\n1,5;0\n1.5;2'), /some numbers have a decimal point and others a comma/);
  assert.match(why('0;0\n1.234,5;0\n1;2'), /more than one point or comma/);
  assert.match(why('0,5,0,5\n1,5,0,5\n1,5,2,5'), /line 1 has 4 numbers.*decimal comma/);
  assert.match(why('0,0\n2 1,5\n2 1'), /between the numbers in some lines and inside them in others/);
});

test('points as text: refusals name the line', () => {
  const r = read('x y\n0 0\n1 0\n1 um 1'); assert.ok(!r.ok); assert.equal(r.line, 4);
  assert.match(why('0\t0\n1 um\t0\n1\t1'), /line 2: '1 um' is no number; leave units out/);
  assert.match(why('0\t0\t0\n1\t0\t0\n1\t1\t0'), /line 1 has 3 columns/);
  assert.match(why('0\t0\n\t1\n1\t1'), /line 2/);
  assert.match(why('1\n2\n3'), /line 1 has 1 column/);
  assert.match(why('=A1;0\n1;0\n=B2;1'), /line 3: '=B2' is no number/);
  assert.match(why(''), /empty/); assert.match(why('x y'), /no points/);
  assert.match(why('0 0\n1 0\n1 1', { unit: '' }), /choose the unit/);
  for (const unit of ['K', 'bananas', '1', 'um^2']) assert.match(why('0 0\n1 0\n1 1', { unit }), /no unit of length/);
});

test('outline: closing point, double points, direction, crossings, folds', () => {
  const a = one('0 0\n2 0\n2 0\n2 1.5\n0 1.5\n0 0');
  assert.deepEqual(a.points, SQUARE); assert.equal(a.direction, 'counter-clockwise');
  assert.deepEqual(a.notes, ['1 double point left out', 'the last point repeats the first and was left out']);
  const b = one('0 1.5\n2 1.5\n2 0\n0 0');   // clockwise: the order of the table stays, the body is the same
  assert.equal(b.direction, 'clockwise'); assert.deepEqual(b.points[0], [0, 1.5]); assert.ok(Math.abs(area(b) - 3) < 1e-12);
  assert.match(why('0 0\n2 2\n2 0\n0 2'), /crosses itself: the side from point 1 \(0, 0\) and the side from point 3 \(2, 0\)/);
  assert.match(why('0 0\n2 0\n2 2\n1 0\n0 2'), /touches itself/);
  assert.match(why('0 0\n2 0\n1 1\n2 0\n0 2'), /runs back on itself|touches itself/);
  assert.match(why('0 0\n2 0\n1 0\n1 1'), /runs back on itself at point 2/);
  assert.match(why('0 0\n1 1\n2 2'), /back on itself|one line/); assert.match(why('0 0\n1 0\n0 0\n1 0'), /back on itself|at least 3/); assert.match(why('0 0\n1 1'), /at least 3 different points, here 2/);
  assert.match(why(Array.from({ length: MAX_OUTLINE_POINTS + 1 }, (_, i) => `${i} ${i * i}`).join('\n')), /5001 points, at most 5000/);
});

test('SVG: straight commands, absolute and relative, y turned up', () => {
  for (const d of ['M1 1 H3 V2.5 H1 Z', 'm1,1 2,0 0,1.5 -2,0z', 'M1 1L3 1 3 2.5 1 2.5Z', 'M1 1h2v1.5h-2v-1.5z', 'M 1 1 l 2 0 l 0 1.5 l -2 0 z']) {
    const a = one(svg(`<path id="core" d="${d}"/>`));
    assert.equal(a.name, 'core'); assert.deepEqual(a.points, [[1, -1], [3, -1], [3, -2.5], [1, -2.5]], d); assert.equal(area(a), 3);
    assert.deepEqual(one(d).points, a.points);
  }
  assert.match(one(svg('<path d="M0 0H1V1"/>')).notes.join(), /open in the file: closed by a straight line/);
});

test('SVG: curves lie within the tolerance', () => {
  // circle of radius 10 from two arcs: corners on the circle, middle of each side at most `tolerance` inside
  for (const tolerance of [0.5, 0.01, 1e-4]) {
    const a = one(svg('<path d="M-10 0A10 10 0 0 1 10 0A10 10 0 0 1-10 0Z"/>'), { tolerance });
    a.points.forEach((p, i) => { const q = a.points[(i + 1) % a.points.length]!; assert.ok(Math.abs(Math.hypot(...p) - 10) < 1e-6); const d = 10 - Math.hypot((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); assert.ok(d > 0 && d <= tolerance, `${d}`); });
    assert.match(a.notes[0]!, new RegExp(`2 became straight pieces, none further than ${tolerance} um`));
  }
  // default: 1/1000 of the larger side
  assert.match(one(svg('<path d="M-10 0A10 10 0 0 1 10 0A10 10 0 0 1-10 0Z"/>')).notes[0]!, /further than 0\.02 um/);
  // parabola y = x (4 - x) / 2 as quadratic and as the same cubic: area 16/3 under it
  for (const d of ['M0 0Q2 4 4 0Z', 'M0 0C1.3333333333333333 2.6666666666666665 2.6666666666666665 2.6666666666666665 4 0Z']) {
    const a = one(svg(`<path d="${d}"/>`), { tolerance: 1e-3 });
    for (const [x, y] of a.points) assert.ok(Math.abs(-y - (x * (4 - x)) / 2) < 1e-7);
    a.points.slice(1).forEach((p, i) => { const q = a.points[i]!, x = (p[0] + q[0]) / 2; assert.ok(-(p[1] + q[1]) / 2 >= (x * (4 - x)) / 2 - 1.001e-3); });
    assert.ok(Math.abs(area(a) - 16 / 3) < 4e-3);
  }
  // smooth forms S and T mirror the last handle
  assert.deepEqual(one(svg('<path d="M0 0Q1 1 2 0T4 0V5H0Z"/>')).points, one(svg('<path d="M0 0Q1 1 2 0Q3 -1 4 0V5H0Z"/>')).points);
  assert.deepEqual(one(svg('<path d="M0 0C0 1 2 1 2 0S4 -1 4 0V5H0Z"/>')).points, one(svg('<path d="M0 0C0 1 2 1 2 0C2 -1 4 -1 4 0V5H0Z"/>')).points);
  // flags without spaces, an ellipse turned by 90 degrees, a radius that is too short
  assert.ok(Math.abs(area(one(svg('<path d="M-1 0a1 2 0 012 0a1 2 0 01-2 0z"/>'), { tolerance: 1e-5 })) - 2 * Math.PI) < 1e-3);
  assert.deepEqual(one(svg('<path d="M-1 0a2 1 90 0 1 2 0a2 1 90 0 1-2 0z"/>')).points.length, one(svg('<path d="M-1 0a1 2 0 0 1 2 0a1 2 0 0 1-2 0z"/>')).points.length);
  assert.ok(Math.abs(area(one(svg('<path d="M-1 0A.1 .1 0 0 1 1 0Z"/>'), { tolerance: 1e-5 })) - Math.PI / 2) < 1e-3);
  assert.match(why(svg('<path d="M-1 0A1 1 0 0 1 1 0Z"/>'), { tolerance: 1e-13 }), /larger tolerance/);
});

test('SVG: transforms of groups, several parts, holes, what is not read', () => {
  const a = one(svg('<g transform="translate(10,20) scale(2)"><g transform="rotate(90)"><path d="M0 0H1V2H0Z" transform="matrix(1 0 0 1 0 0)"/></g></g>'));
  assert.deepEqual(a.points, [[10, -20], [10, -22], [6, -22], [6, -20]]);
  const r = read(svg('<defs><path d="M0 0H9V9Z"/></defs><path d="M0 0H10V10H0ZM2 2H4V4H2Z"/><rect width="3" height="2"/><rect/><text>M0 0</text><path style="display:none" d="M0 0H1V1Z"/>', 'width="10mm" height="10mm" viewBox="0 0 10 10"'));
  assert.ok(r.ok); assert.deepEqual(r.outlines.map((o) => [o.name, o.inside]), [['path 1, part 1', null], ['path 1, part 2', 0]]);
  assert.deepEqual(r.left.map((l) => l.name), ['rect', 'text']); assert.match(r.left[0]!.reason, /^2 not read: only paths are/);
  assert.match(r.notes.join(), /width 10mm, height 10mm/);
  // one bad path does not stop the others
  const q = read(svg('<path id="bad" d="M0 0L2 2L2 0L0 2Z"/><path id="good" d="M0 0H1V1Z"/>'));
  assert.ok(q.ok); assert.equal(q.outlines[0]!.name, 'good'); assert.match(q.left[0]!.reason, /crosses itself/);
});

test('SVG: a hostile or broken file is refused, quickly, and nothing of it is taken over', () => {
  assert.match(why(svg('<path d="M0 0 L1"/>')), /cannot be read at character 8: a number is missing/);
  assert.match(why(svg('<path d="M0 0 X1 1"/>')), /unknown command 'X'/);
  assert.match(why(svg('<path d="L0 0 1 1 1 0"/>')), /starts with M/);
  assert.match(why(svg('<path d="M0 0A1 1 0 2 1 3 3"/>')), /flag of an arc/);
  assert.match(why(svg('<path d="M0 0H1e999V1Z"/>')), /not finite/);
  assert.match(why('<!DOCTYPE svg [<!ENTITY a "M0 0">]><svg><path d="&a;"/></svg>'), /entities/);
  assert.match(why(svg('<circle r="3"/>')), /circle: 1 not read/);
  assert.match(why(svg('<path style="transform:scale(2)" d="M0 0H1V1Z"/>')), /style attribute/);
  assert.match(why(svg('<path transform="perspective(2)" d="M0 0H1V1Z"/>')), /cannot be read/);
  assert.match(why('<svg><path d="M0 0'), /ends inside <path>/); assert.match(why('<svg></g>'), /closes nothing/);
  const odd = read(svg('<script>if (a<b) alert("</")</script><path id="x onload=alert(1)" d="M0 0H1V1Z"/>'));
  assert.ok(odd.ok); assert.equal(odd.outlines[0]!.name, 'path 1');
  const t = performance.now();
  for (const x of ['<'.repeat(2e5), `<svg ${'a '.repeat(2e5)}`, `<svg>${'<g>'.repeat(5e4)}`, `M0 0${' '.repeat(2e5)}x`, `M0 0L${'1'.repeat(2e5)}`, '1,'.repeat(1e5), ' '.repeat(2e5) + '1', `<svg><g transform="${' '.repeat(1e5)}x"/>`]) assert.equal(read(x).ok, false);
  assert.ok(performance.now() - t < 5000, `${performance.now() - t} ms`);
});

test('DXF: LWPOLYLINE with bulge, joined lines, what is not read', () => {
  const dxf = (...e: Array<Array<[number, string | number]>>) => [[0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, 4], [0, 'ENDSEC'], [0, 'SECTION'], [2, 'ENTITIES'], ...e.flat(), [0, 'ENDSEC'], [0, 'EOF']].map(([c, v]) => `  ${c}\n${v}`).join('\n');
  const line = (a: number[], b: number[]): Array<[number, number | string]> => [[0, 'LINE'], [8, '0'], [10, a[0]!], [20, a[1]!], [11, b[0]!], [21, b[1]!]];
  // two half circles of radius 1: bulge 1 each
  const r = read(dxf([[0, 'LWPOLYLINE'], [90, 2], [70, 1], [10, -1], [20, 0], [42, 1], [10, 1], [20, 0], [42, 1]]), { tolerance: 1e-5 });
  assert.ok(r.ok); assert.equal(r.format, 'dxf'); assert.match(r.notes.join(), /its unit is mm/);
  assert.equal(r.outlines[0]!.direction, 'counter-clockwise'); assert.ok(Math.abs(area(r.outlines[0]!) - Math.PI) < 1e-4);
  const b = one(dxf([[0, 'LWPOLYLINE'], [70, 1], [10, 0], [20, 0], [42, -0.4142135623730951], [10, 1], [20, 1], [10, 0], [20, 1]]), { tolerance: 1e-6 });   // quarter circle, clockwise
  for (const p of b.points.slice(0, -1)) assert.ok(Math.abs(Math.hypot(p[0] - 1, p[1]) - 1) < 1e-6);
  const l = one(dxf(line([0, 0], [2, 0]), line([2, 1], [2, 0]), line([0, 1], [0, 0]), line([2, 1], [0, 1])));
  assert.equal(area(l), 2);
  assert.match(why(dxf(line([0, 0], [2, 0]), line([2, 1], [2, 0]))), /2 lines do not close: an end is free at/);
  assert.match(why(dxf(line([0, 0], [1, 0]), line([1, 0], [0, 1]), line([0, 1], [0, 0]), line([1, 0], [2, 0]))), /3 lines meet at \(1, 0\)/);
  assert.match(why(dxf([[0, 'SPLINE'], [10, 0], [20, 0]])), /SPLINE: 1 not read/);
  assert.match(why(dxf([[0, 'LWPOLYLINE'], [70, 1], [10, 0], [20, 0], [10, 1], [20, 0], [10, 1], [20, 1], [230, -1]])), /tilted/);
  assert.match(why('0\nSECTION\nabc\n1', { format: 'dxf' }), /no group code/);
  assert.match(why('AutoCAD Binary DXF\r\n\x1a\x00'), /binary/);
});

// The DXF texts below are written for these tests after the published DXF reference, not saved by a program.
type Pairs = Array<[number, string | number]>;
const dxfText = (entities: Pairs[], before: Pairs = [], end: Pairs = [[0, 'ENDSEC'], [0, 'EOF']]) => [...before, [0, 'SECTION'], [2, 'ENTITIES'], ...entities.flat(), ...end].map(([c, v]) => `${String(c).padStart(3)}\n${v}`).join('\r\n');
const vertex = (x: number, y: number, more: Pairs = []): Pairs => [[0, 'VERTEX'], [8, '0'], [10, x], [20, y], [30, 0], ...more];
const polyline = (flag: number, v: Pairs[], more: Pairs = []): Pairs => [[0, 'POLYLINE'], [8, '0'], [66, 1], [10, 0], [20, 0], [30, 0], [70, flag], ...more, ...v.flat(), [0, 'SEQEND'], [8, '0']];
const lineOf = (a: number[], b: number[], layer = '0'): Pairs => [[0, 'LINE'], [8, layer], [10, a[0]!], [20, a[1]!], [11, b[0]!], [21, b[1]!]];
const arcOf = (x: number, y: number, r: number, from: number, to: number): Pairs => [[0, 'ARC'], [8, '0'], [10, x], [20, y], [40, r], [50, from], [51, to]];

test('DXF: POLYLINE with VERTEX, closed flag, bulge, width; 3D ones and meshes are named', () => {
  const sq = [vertex(0, 0), vertex(2, 0), vertex(2, 1.5), vertex(0, 1.5)];
  const a = one(dxfText([polyline(1, sq)])); assert.deepEqual(a.points, SQUARE); assert.deepEqual(a.notes, []);
  assert.deepEqual(one(dxfText([polyline(1, [...sq, vertex(0, 0)])])).notes, ['the last point repeats the first and was left out']);
  assert.match(one(dxfText([polyline(0, sq)])).notes.join(), /^open in the file/);
  const c = one(dxfText([polyline(1, [vertex(-1, 0, [[42, 1]]), vertex(1, 0, [[42, 1]])])]), { tolerance: 1e-5 });
  assert.ok(Math.abs(area(c) - Math.PI) < 1e-4); assert.equal(c.notes.length, 1);
  // points that only steer a fitted curve (flag 16) are no corners
  assert.deepEqual(one(dxfText([polyline(5, [vertex(9, 9, [[70, 16]]), ...sq])])).points, SQUARE);
  assert.match(one(dxfText([polyline(0, sq, [[40, 0.2], [41, 0.2]])])).notes.join(), /width in the file/);
  const r = read(dxfText([polyline(9, sq), polyline(16, sq), polyline(64, sq), polyline(1, sq)])); assert.ok(r.ok);
  assert.deepEqual([r.outlines.length, r.left.map((l) => l.reason)], [1, ['it is a 3D polyline', 'it is a mesh of faces', 'it is a mesh of faces']]);
  assert.match(why(dxfText([polyline(1, sq).slice(0, -2)])), /SEQEND\) is missing/);
});

test('DXF: a repeated point is told only when the file repeats it', () => {
  const lw = (p: number[][]): Pairs => [[0, 'LWPOLYLINE'], [70, 1], ...p.flatMap(([x, y]): Pairs => [[10, x!], [20, y!]])];
  assert.deepEqual(one(dxfText([lw(SQUARE)])).notes, []);
  assert.deepEqual(one(dxfText([lw([...SQUARE, [0, 0]])])).notes, ['the last point repeats the first and was left out']);
  const chain = one(dxfText(SQUARE.map((p, i) => lineOf(p, SQUARE[(i + 1) % 4]!)))); assert.deepEqual([chain.points, chain.notes], [SQUARE, []]);
});

test('DXF: CIRCLE, and ARC in a closed chain, within the tolerance', () => {
  const c = one(dxfText([[[0, 'CIRCLE'], [8, '0'], [10, 3], [20, -1], [40, 2]]]), { tolerance: 0.01 });
  assert.match(c.notes.join(), /^curves: 1 became straight pieces, none further than 0.01 um from the curve$/);
  c.points.forEach((p, i) => { const q = c.points[(i + 1) % c.points.length]!; assert.ok(Math.abs(Math.hypot(p[0] - 3, p[1] + 1) - 2) < 1e-8); assert.ok(Math.hypot((p[0] + q[0]) / 2 - 3, (p[1] + q[1]) / 2 + 1) >= 2 - 0.01 - 1e-9); });
  assert.match(why(dxfText([[[0, 'CIRCLE'], [10, 0], [20, 0], [40, 0]]])), /radius is not above 0/);
  assert.ok(Math.abs(area(one(dxfText([arcOf(0, 0, 1, 0, 360)]), { tolerance: 1e-5 })) - Math.PI) < 1e-4);
  // a track: two lines and two half circles; both directions of walking through an arc occur
  for (const low of [lineOf([0, 0], [4, 0]), lineOf([4, 0], [0, 0])]) {
    const t = one(dxfText([low, arcOf(4, 1, 1, 270, 90), arcOf(0, 1, 1, 90, 270), lineOf([0, 2], [4, 2])]), { tolerance: 1e-5 });
    assert.ok(Math.abs(area(t) - 8 - Math.PI) < 1e-4); assert.match(t.notes.join(), /^curves: 2 /);
  }
  assert.ok(Math.abs(area(one(dxfText([arcOf(0, 0, 1, 0, 180), arcOf(0, 0, 1, 180, 0)]), { tolerance: 1e-5 })) - Math.PI) < 1e-4);
  assert.match(why(dxfText([arcOf(0, 0, 1, 0, 90)])), /1 arc does not close: an end is free/);
  assert.match(why(dxfText([lineOf([0, 0], [1, 0]), arcOf(0, 0, 1, 0, 90)])), /1 line and 1 arc do not close/);
  assert.match(why(dxfText([lineOf([1, 1], [1, 1])])), /start and end are the same point/);
});

test('DXF: blocks, layers and the unit are told', () => {
  const box = (layer: string, x: number) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b], i, l) => lineOf([a! + x, b!], [l[(i + 1) % 4]![0]! + x, l[(i + 1) % 4]![1]!], layer));
  const blocks: Pairs = [[0, 'SECTION'], [2, 'BLOCKS'], [0, 'BLOCK'], [8, '0'], [2, '*Model_Space'], [0, 'ENDBLK'], [0, 'BLOCK'], [8, '0'], [2, 'VIA'], ...lineOf([0, 0], [1, 1]), [0, 'ENDBLK'], [0, 'ENDSEC']];
  const r = read(dxfText([[[0, 'INSERT'], [2, 'VIA'], [10, 5], [20, 5]], ...box('METAL', 0), ...box('OXIDE', 1)], blocks)); assert.ok(r.ok);
  // outlines on two layers that share corners stay two outlines
  assert.deepEqual(r.outlines.map((o) => o.name), ["lines 1, layer 'METAL'", "lines 2, layer 'OXIDE'"]);
  assert.deepEqual(r.left, [{ name: 'INSERT', reason: "1 not read: placed copies of blocks ('VIA'); break the blocks up (explode) in the drawing program" }, { name: 'BLOCKS', reason: "shapes inside blocks are not read: 'VIA'" }]);
  assert.deepEqual(r.notes, ['the file states no unit', "2 layers, all are read, also hidden ones: 'METAL', 'OXIDE'"]);
  assert.match(why(dxfText([], blocks)), /BLOCKS: shapes inside blocks are not read/);
  const unit = (code: number): string => { const x = read(dxfText(box('0', 0), [[0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, code], [0, 'ENDSEC']])); assert.ok(x.ok); return x.notes.join(); };
  assert.equal(unit(13), 'the file says that its unit is um');
  assert.equal(unit(4), 'the file says that its unit is mm; the numbers are taken as um, as chosen');
  assert.equal(unit(0), 'the file states no unit'); assert.match(unit(18), /by the code '18', which is not read/);
  const cut = read(dxfText(box('0', 0), [], [])); assert.ok(cut.ok); assert.match(cut.notes.join(), /may be cut off/);
});

test('many outlines: the nearest one around each, a limit that is told, and no long wait', () => {
  const sq = (n: number, f: (i: number) => [number, number, number]) => Array.from({ length: n }, (_, i) => { const [x, y, a] = f(i); return `M${x} ${y}h${a}v${a}h-${a}z`; }).join('');
  const t = performance.now(), nested = read(sq(MAX_OUTLINES, (i) => [i, i, 4 * MAX_OUTLINES - 2 * i]));
  assert.ok(nested.ok);
  assert.deepEqual(nested.outlines.map((o) => o.inside), Array.from({ length: MAX_OUTLINES }, (_, i) => (i ? i - 1 : null)));
  // the bounds of a corner hold the square beside it, the corner itself does not
  const L = read('M0 0H10V10H9V1H0zM2 3h2v2h-2z');
  assert.ok(L.ok && L.outlines[1]!.inside === null);
  assert.match(why(sq(8000, (i) => [3 * (i % 90), 3 * Math.floor(i / 90), 2])), /8000 outlines, at most 500 .*repeat it/);
  const zig = (y: number) => `M0 ${y}` + Array.from({ length: 4000 }, (_, i) => `L${i + 1} ${y + (i % 2)}`).join('') + `V${y + 9}H0z`;
  assert.match(why([0, 20, 40, 60, 80].map(zig).join('')), /more than 20000 points together/);
  assert.ok(performance.now() - t < 5000);
});
