"""uv run --no-project --with pyyaml --with pytest pytest -q test_make_blind.py"""
import pytest, yaml
import make_blind as mb


def record(**extra):
    d = {'id': 'demo2020', 'grade': 'B', 'sanity_check': 'gives 6.8 GHz',
         'geometry': [{'name': 'diameter', 'value': 24.0, 'unit': 'mm', 'locator': 'Table 1, p.12'}],
         'targets': [{'quantity': 'frequency', 'definition': 'lowest mode; found at 6.797 GHz', 'value': 6.797, 'unit': 'GHz', 'basis': 'measured',
                      'locator': 'Fig. 3 (about 6.797 GHz)', 'suggested_tolerance': '2 %', 'tolerance_reason': 'reading of 6.797'},
                     {'quantity': 'peak', 'definition': 'highest', 'points': [[10, 231.4], [20, 287.6]], 'unit': '[mm, degC]', 'suggested_tolerance': '20 K'}],
         'missing': [{'input': 'k', 'assumption': 'constant', 'range': 'wide', 'effect_on_target': '3 %'}]}
    return {**d, **extra}


def setup(tmp_path, d):
    (tmp_path / 'K1').mkdir(); (tmp_path / 'runs' / 'blind').mkdir(parents=True)
    (tmp_path / 'K1' / 'demo2020.yaml').write_text(yaml.safe_dump(d))
    return tmp_path / 'runs'


def test_keeps_limits_and_drops_answers(tmp_path):
    root = setup(tmp_path, record())
    mb.make('demo2020', root)
    text = (root / 'blind' / 'demo2020.yaml').read_text()
    b = yaml.safe_load(text)
    assert [t['limit'] for t in b['targets']] == ['2 %', '20 K']
    assert b['targets'][1]['compute_at'] == [10, 20]
    assert b['targets'][0]['definition'] == 'lowest mode' and b['targets'][0]['locator'] == 'Fig. 3'
    assert not any(s in text for s in ('6.797', '6.8', '231', '287', 'sanity', 'effect_on_target', 'tolerance_reason'))
    assert 'Fig. 3 (about 6.797 GHz)' in (root / 'blind' / 'demo2020.key.yaml').read_text()


@pytest.mark.parametrize('leak', [6.797, 6797, '6797 MHz', 504.55, '504.6 K', '6.80 GHz'])
def test_refuses_answer_in_input_also_in_other_units(tmp_path, leak):
    d = record(boundary_conditions=[{'where': 'wall', 'value': leak}])
    root = setup(tmp_path, d)
    if isinstance(leak, str):  # free text is cut, a number in a value field stops the run
        mb.make('demo2020', root)
        assert leak.split()[0] not in (root / 'blind' / 'demo2020.yaml').read_text()
    else:
        with pytest.raises(SystemExit, match='nothing written'): mb.make('demo2020', root)
        assert not list((root / 'blind').iterdir())


def test_allow_needs_the_number_and_is_recorded(tmp_path):
    root = setup(tmp_path, record(boundary_conditions=[{'where': 'wall', 'value': 6797}]))
    mb.make('demo2020', root, {'6797': 'drive, an input'})
    assert 'drive, an input' in (root / 'blind' / 'demo2020.key.yaml').read_text()
    assert mb.check('demo2020', root) == []


def test_never_overwrites(tmp_path):
    root = setup(tmp_path, record())
    (root / 'blind' / 'demo2020.yaml').write_text('edited by hand')
    with pytest.raises(SystemExit, match='not overwritten'): mb.make('demo2020', root)
    assert (root / 'blind' / 'demo2020.yaml').read_text() == 'edited by hand'


def test_check_finds_a_leak_and_ignores_page_numbers(tmp_path):
    root = setup(tmp_path, record())
    mb.make('demo2020', root)
    p = root / 'blind' / 'demo2020.yaml'
    b = yaml.safe_load(p.read_text())
    b['note'] = 'see p. 6797 and Fig. 6.797'
    p.write_text(yaml.safe_dump(b)); assert mb.check('demo2020', root) == []
    b['main_run'] = ['start at 6.797 GHz']
    p.write_text(yaml.safe_dump(b)); assert len(mb.check('demo2020', root)) == 1


def test_rows_of_three_keep_both_coordinates():
    t = {'definition': 'stress; rows [x in, y in, stress]', 'value': [[0, 1.5, -6.6], [7.2, 9.5, 3.7]], 'unit': 'ksi'}
    b, _, hits = mb.build({'id': 'a', 'targets': [t]})
    assert b['targets'][0]['compute_at'] == [[0, 1.5], [7.2, 9.5]] and not hits


def test_limit_is_kept_word_for_word_or_stops(tmp_path):
    d = record()
    d['targets'][1] = {'quantity': 'four', 'value': [2.12, 2.20, 1.90, 1.95], 'unit': 'K', 'suggested_tolerance': '15 % on the mean of the four (2.04 K)'}
    root = setup(tmp_path, d)
    with pytest.raises(SystemExit, match='mean 2.04'): mb.make('demo2020', root)
    d['targets'][1]['suggested_tolerance'] = '15 % on the mean of the four'
    (tmp_path / 'K1' / 'demo2020.yaml').write_text(yaml.safe_dump(d))
    mb.make('demo2020', root)
    assert yaml.safe_load((root / 'blind' / 'demo2020.yaml').read_text())['targets'][1]['limit'] == '15 % on the mean of the four'


def test_geometry_paragraph_is_kept_without_answers():
    d = record(geometry_paragraph='A rod in a box. The lid lies over the whole box, not only the well. The rod rings at 6.797 GHz.')
    b, key, hits = mb.build(d)
    assert b['geometry_paragraph'] == 'A rod in a box. The lid lies over the whole box, not only the well' and not hits
    assert key['withheld_from_blind_copy'][0]['field'] == 'geometry_paragraph'


def test_fitted_values_go_to_the_key_and_stop_the_copy_elsewhere():
    d = record(fitted_by_authors=['shear modulus 822.1 kbar'])
    b, key, hits = mb.build(d)
    assert 'fitted_by_authors' not in b and key['fitted_by_authors'] == ['shear modulus 822.1 kbar'] and not hits
    d['materials'] = [{'part': 'rod', 'G': 82.21}]
    assert 'fitted 822.1' in mb.build(d)[2][0]


def test_check_uses_the_fitted_values_in_the_key(tmp_path):
    root = setup(tmp_path, record(fitted_by_authors=['E = 71.1 GPa']))
    mb.make('demo2020', root)
    p = root / 'blind' / 'demo2020.yaml'
    p.write_text(p.read_text() + 'main_run: [E = 71.1 GPa]\n')
    assert len(mb.check('demo2020', root)) == 1


def test_input_columns():
    rows = [['steel', 0.25, -3.9], ['brass', 0.5, 5.95]]
    t = {'quantity': 'strain', 'value': rows, 'unit': '[plate, y/a, strain]'}
    with pytest.raises(SystemExit, match='need input_columns'): mb.build({'id': 'a', 'targets': [t]})
    b, _, hits = mb.build({'id': 'a', 'targets': [{**t, 'input_columns': 2}]})
    assert b['targets'][0]['compute_at'] == [['steel', 0.25], ['brass', 0.5]] and not hits
    b, _, _ = mb.build({'id': 'a', 'targets': [{'quantity': 'f', 'points': [[0.5, 184, 236], [1.5, 394, 600]], 'input_columns': 1}]})
    assert b['targets'][0]['compute_at'] == [0.5, 1.5]
    with pytest.raises(SystemExit, match='must be 0 to 2'): mb.build({'id': 'a', 'targets': [{**t, 'input_columns': 3}]})
    with pytest.raises(SystemExit, match='need input_columns'): mb.build({'id': 'a', 'targets': [{**t, 'value': {'A': rows}}]})


@pytest.mark.parametrize('limit, answer, unit, leak', [
    ('6 % for rows 1 to 3', 6.0, 'nH', False), ('6 % for 6 nH and above', 6.0, 'nH', True), ('20 K', 20.0, 'K', False), ('+/- 20 K on each', 20.0, 'K', False),
    ('0.15 absolute', 0.15, '1', False), ('within 0.15 absolute of 0.71', 0.71, '1', True), ('2.04 K +/- 15 %', 2.04, 'K', True), ('15 % (2.04 K)', 2.04, 'K', True),
    ('above 43', 43, '%', True), ('5 % around 43 %', 43, '%', True), ('below 6.0', 6.0, 'nH', True)])
def test_tolerance_is_no_answer_but_an_answer_in_a_limit_is(limit, answer, unit, leak):
    _, _, hits = mb.build({'id': 'a', 'targets': [{'quantity': 'q', 'value': answer, 'unit': unit, 'suggested_tolerance': limit}]})
    assert bool(hits) == leak


def test_tolerance_rule_holds_for_limits_only():
    d = {'id': 'a', 'targets': [{'quantity': 'q', 'value': 6.0, 'unit': 'nH', 'suggested_tolerance': '6 %'}], 'geometry': [{'name': 'g', 'value': 6}]}
    assert len(mb.build(d)[2]) == 1


def test_calibration_input_is_kept():
    b, _, hits = mb.build(record(calibration_input={'what': 'first bar', 'value': 9797}))
    assert b['calibration_input']['value'] == 9797 and not hits


def test_open_ended_row_header_does_not_expose_answers():
    t = {'quantity': 'f', 'definition': 'rows [bar, f1, f2, ...]', 'value': [['II', 18057, 35823, 52884]]}
    with pytest.raises(SystemExit, match='need input_columns'): mb.build({'id': 'a', 'targets': [t]})


def test_check_accepts_the_input_columns_but_not_other_positions(tmp_path):
    d = record(); d['targets'] = [{'quantity': 'ratio', 'points': [[1.23, 0.82], [2.17, 1.23]], 'unit': '[r/a, 1]'}]
    root = setup(tmp_path, d)
    mb.make('demo2020', root); assert mb.check('demo2020', root) == []
    p = root / 'blind' / 'demo2020.yaml'
    b = yaml.safe_load(p.read_text()); b['targets'][0]['compute_at'] = [1.23, 0.82]
    p.write_text(yaml.safe_dump(b)); assert len(mb.check('demo2020', root)) == 2


def leak(note, answer=6.797, unit='GHz', quantity='frequency', **more):
    t = {'quantity': quantity, 'unit': unit, 'suggested_tolerance': '2 %', **({'value': answer} if not isinstance(answer, list) else {'points': answer})}
    return mb.leaks(note, mb.answers([t]), {})


@pytest.mark.parametrize('note, answer, unit', [
    ('found 18,171 Hz', 18171, 'Hz'), ('found 18 171 Hz', 18171, 'Hz'), ('about 18,170', 18171, 'Hz'),
    ('strain 3.9 x 10^-4', 3.9e-4, 'N/A'), ('strain -3.9 \u00d7 10\u22124', -3.9e-4, 'N/A'), ('strain 3.9*10**-4', 3.9e-4, 'N/A'), ('390 microstrain', 3.9e-4, 'N/A'),
    ('near 6.8 GHz', 6.797, 'GHz'), ('scan 6.7 to 6.9 GHz', 6.797, 'GHz'), ('scan 6.7-6.9', 6.797, 'GHz'), ('scan 6.7 GHz to 6.9 GHz', 6.797, 'GHz'), ('scan 6700 to 6900 MHz', 6.797, 'GHz'),
    ('period 147 ps', 6.797, 'GHz'), ('wavelength 44.1 mm', 6.797, 'GHz'), ('sound wave of 0.709 m', 484, 'Hz'), ('omega 42.7e9 rad/s', 6.797, 'GHz'), ('29040 rpm', 484, 'Hz'),
    ('at 97.7 F', 36.5, '\u00b0C'), ('at 97.7 F', 36.5, '[place, C]'), ('power ratio 0.00200', -27.0, 'dB')])
def test_written_forms_of_an_answer(note, answer, unit):
    assert leak(note, answer, unit)


@pytest.mark.parametrize('note, answer, unit', [
    ('1,2,3 and 10,20,30', 123, 'Hz'), ('plate 6.8 mm', 6.797, 'mm'), ('layer 6.8 um', 6.797, 'GHz'), ('scan 2 to 12 GHz', 6.797, 'GHz'), ('scan 0 to 13.6 GHz', 6.797, 'GHz'),
    ('time step 147 ps', 6.7, 'GHz'), ('plate 44.1 mm', 6.797, 'GHz'), ('1.8e-4 per K', 3.0, 'K'), ('mesh 3 x 10 cells', 30.0, 'Hz')])
def test_inputs_are_not_taken_for_answers(note, answer, unit):
    assert not leak(note, answer, unit)


def test_count_in_words():
    assert leak('look for four peaks', 4, 'N/A', 'number of peaks') and not leak('four holes', 4, 'mm', 'width')


def test_window_as_a_pair_centred_on_an_answer():
    t = {'quantity': 'f', 'value': 6.797, 'unit': 'GHz'}
    d = {'id': 'a', 'targets': [t], 'main_run': {'search_window': [6.7, 6.9]}}
    assert 'centred' in mb.build(d)[2][0]
    d['main_run'] = {'search_window': [3, 12]}; assert not mb.build(d)[2]
    d['main_run'] = {'size': [6.7, 6.9]}; assert not mb.build(d)[2]


def test_a_text_with_a_centred_range_is_cut_and_can_be_allowed():
    d = record(identification='Take the lowest mode; search 6.7 to 6.9 GHz')
    b, _, hits = mb.build(d); assert b['identification'] == 'Take the lowest mode' and not hits
    b, _, hits = mb.build(d, {'6.7 to 6.9': 'band of the instrument'}); assert b['identification'].endswith('6.9 GHz') and not hits


def test_words_in_an_input_column_are_checked(tmp_path):
    t = {'quantity': 'depth', 'points': [['10.5 to 11.5 GHz', 5.2], ['wall 12 mm', 8.1]], 'unit': '[band, layers]'}
    d = {'id': 'demo2020', 'targets': [t, {'quantity': 'centre', 'value': 11.0, 'unit': 'GHz'}]}
    assert 'centred' in mb.build(d)[2][0]
    root = setup(tmp_path, d)
    mb.make('demo2020', root, {'10.5 to 11.5': 'part of the definition'}); assert mb.check('demo2020', root) == []
    p = root / 'blind' / 'demo2020.key.yaml'
    k = yaml.safe_load(p.read_text()); del k['numbers_allowed_in_blind_copy']
    p.write_text(yaml.safe_dump(k)); assert len(mb.check('demo2020', root)) == 1


@pytest.mark.parametrize('limit, n', [('8 %; sign only at 7.75 in', 1), ('8 % at 3 in; 2.25 in report only', 1), ('report only', 0), ('8 %', 0), ('report only until the gap is known', 0)])
def test_limits_that_single_out_points_give_a_remark(limit, n):
    assert len(mb.remarks({'targets': [{'limit': limit}]})) == n


def test_compare_names_the_fields_that_were_edited_by_hand(tmp_path):
    root = setup(tmp_path, record())
    mb.make('demo2020', root); assert mb.compare('demo2020', root) == []
    p = root / 'blind' / 'demo2020.yaml'
    b = yaml.safe_load(p.read_text()); b['geometry'][0]['value'] = 25.0; b['runner_rules'] = ['read this']; b['missing'].append({'input': 'x'})
    p.write_text(yaml.safe_dump(b)); assert mb.compare('demo2020', root) == ['blind.geometry[0].value', 'blind.missing']
