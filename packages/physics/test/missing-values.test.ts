// SPDX-License-Identifier: GPL-3.0-or-later
// A solver that misses a library value says why the library gives none: no temperature, no frequency, no wavelength, a
// range, or no entry. Checked over the whole library, and in runs of several kinds of physics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultLibrary } from '@amp/materials/node';
import { prepareRun, runStudy } from '../src/index.ts';
import { libraryReason } from '../src/common/missing.ts';

type Any = any;
const spec = (type: string, ref: string, o: Any = {}): Any => ({ schema: 'amp-spec/0', id: 't', title: 't', params: {},
  geometry: { dim: 2, features: [{ id: 'a', type: 'rect', settings: { size: ['2 mm', '1 mm'], center: ['0 mm', '0 mm'] } }] },
  materials: [{ id: 'm', ref: `materials/${ref}`, select: ['dom:a'], ...o.mat }],
  physics: [{ id: 'p', type, select: ['dom:a'], ...(o.settings ? { settings: o.settings } : {}), bcs: o.bcs ?? [] }], ...(o.more ?? {}),
  mesh: { size: { hmax: '0.5 mm' } }, studies: [o.study ?? { id: 's', type: 'stationary', physics: ['p'] }] });
const run = async (s: Any, id = 'p'): Promise<string> => { try { await runStudy(await prepareRun(s, { physicsId: id }) as Any, { studyId: 's' }); return 'solved'; } catch (e) { return (e as Error).message; } };
const plates = [{ id: 'g', type: 'ground', select: ['bnd:a.left'] }, { id: 't', type: 'terminal', select: ['bnd:a.right'] }];
const heat = [{ id: 'c', type: 'temperature', select: ['bnd:a.left'], settings: { T: '300 K' } }];

test('silicon without a temperature: the message of the solver names the temperature', async () => {
  const no = await run(spec('electrostatics', 'silicon', { bcs: plates }));
  assert.equal(no, "material 'm' has no value for 'eps_r': the library value of eps_r (materials/silicon) depends on the temperature, and none is given. Give the material a temperature (T), or override eps_r");
  assert.equal(await run(spec('electrostatics', 'silicon', { bcs: plates, mat: { T: '300 K' } })), 'solved');
  // the same through the piezoelectric coupling, whose own message was all there was
  const solid = { id: 'q', type: 'elastic', select: ['dom:a'], settings: { model: 'plane-strain' }, bcs: [{ id: 'f', type: 'fixed', select: ['bnd:a.left'] }] };
  const both = spec('electrostatics', 'silicon', { bcs: plates, study: { id: 's', type: 'stationary', physics: ['q', 'p'] }, more: { couplings: [{ id: 'z', type: 'piezoelectric', from: 'q', to: 'p' }] } });
  both.physics.unshift(solid);
  assert.match(await run(both, 'q'), /has no permittivity eps_r: the library value of eps_r \(materials\/silicon\) depends on the temperature/);
});

test('other physics and other reasons: conductivity, sound, frequency, range, no entry', async () => {
  assert.match(await run(spec('heat', 'copper', { bcs: heat })), /no value for 'k': the library value of k \(materials\/copper\) depends on the temperature/);
  assert.match(await run(spec('heat', 'copper', { bcs: heat, mat: { T: '5000 K' } })), /no value for 'k': the library value of k \(materials\/copper\): T = 5000 K outside .*Override k$/);
  assert.match(await run(spec('electrostatics', 'bt-hl832nx', { bcs: plates })), /'eps_r': .* depends on the frequency, and this study gives none for it\. Override eps_r with the value at your frequency$/);
  assert.match(await run(spec('electrostatics', 'copper', { bcs: plates })), /'eps_r': materials\/copper does not hold eps_r\. Override eps_r$/);
  assert.match(await run(spec('acoustics', 'air', { settings: {}, study: { id: 's', type: 'eigen', physics: ['p'], settings: { nModes: 1 } } })), /'c': the library value of c \(materials\/air\) depends on the temperature/);
});

test('every library value that needs a temperature, a frequency or a wavelength is told in these words', () => {
  const lib = defaultLibrary(), n = { T: 0, lambda: 0, f: 0 };
  for (const id of lib.ids()) for (const prop of Object.keys(lib.get(id)!.properties)) {
    let msg = ''; try { lib.getProperty(id, prop); } catch (e) { msg = (e as Error).message; }
    const on = /depends on (T|lambda|f)\b/.exec(msg)?.[1] as keyof typeof n | undefined, said = msg ? libraryReason(`materials/${id}`, prop, msg) : '';
    assert.doesNotMatch(said, /pass \{|in SI/, said);
    if (on) { n[on]++; assert.match(said, { T: /temperature \(T\)/, lambda: /wavelength/, f: /frequency/ }[on]); }
  }
  assert.ok(n.T > 20 && n.lambda > 10 && n.f > 0, JSON.stringify(n));
});
