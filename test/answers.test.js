import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textKey, cleanTolerance, toleranceOf, isRight, cleanBallot } from '../src/answers.js';
import { textKey as clientKey, parseNumber, cleanTolerance as clientTolerance } from '../public/answer-rules.js';

// Number and text answers (0012).

test('text answers ignore case, spaces, accents and punctuation, but ñ is not n (D4)', () => {
  assert.equal(textKey('  Júpiter '), textKey('jupiter'));
  assert.equal(textKey('JÚPITER'), 'jupiter');
  assert.equal(textKey("O'Neill"), 'oneill');
  assert.equal(textKey('e-mail'), 'email');
  assert.equal(textKey('Nueva  York'), 'nuevayork');
  assert.notEqual(textKey('año'), textKey('ano'));
  assert.equal(textKey('AÑO'), 'año');
  assert.equal(textKey('?!'), '');
  assert.equal(textKey('Français'), 'francais');
});

test('the client computes the same text key as the server', () => {
  const cases = ['  Júpiter ', 'AÑO', 'añÕ', 'Ça va?', 'e-mail', "O'Neill", '🚀 rocket 🚀', 'Ωμέγα',
    'H2O', '\tdos\ttabs\t', 'Straße', 'ñ', '١٢٣', 'İstanbul', '¿Qué?', 'Nueva York'];
  for (const s of cases) assert.equal(clientKey(s), textKey(s), JSON.stringify(s));
  for (const v of [5, 0, '5%', '5,0 %', '150%', -1, 'abc', null, undefined, Infinity, '0%', 1e16]) {
    assert.deepEqual(clientTolerance(v), cleanTolerance(v), String(v));
  }
});

test('tolerances: a number is absolute, "N%" a percentage; zero is exact (D2)', () => {
  assert.deepEqual(cleanTolerance(5), { value: 5 });
  assert.deepEqual(cleanTolerance(2.5), { value: 2.5 });
  assert.deepEqual(cleanTolerance('5%'), { value: '5%' });
  assert.deepEqual(cleanTolerance('5,0 %'), { value: '5%' });
  assert.deepEqual(cleanTolerance(' 2.5% '), { value: '2.5%' });
  assert.deepEqual(cleanTolerance('100%'), { value: '100%' });
  for (const exact of [0, '0%', null, undefined, '0,0%']) assert.deepEqual(cleanTolerance(exact), { value: null }, String(exact));
  for (const bad of ['150%', -1, 'abc', Infinity, NaN, '5', [], {}, true, 1e16, '-5%']) {
    assert.ok(cleanTolerance(bad).error, `rejects ${String(bad)}`);
  }
  assert.equal(toleranceOf(5, 100), 5);
  assert.equal(toleranceOf('5%', 200), 10);
  assert.equal(toleranceOf('5%', -200), 10);
  assert.equal(toleranceOf(undefined, 100), 0);
});

test('a number is right within its tolerance (D3)', () => {
  assert.equal(isRight('number', { answer: 100, tolerance: '5%' }, 105), true);
  assert.equal(isRight('number', { answer: 100, tolerance: '5%' }, 95), true);
  assert.equal(isRight('number', { answer: 100, tolerance: '5%' }, 105.01), false);
  assert.equal(isRight('number', { answer: 100, tolerance: 2 }, 98), true);
  assert.equal(isRight('number', { answer: 100, tolerance: 2 }, 97.9), false);
  assert.equal(isRight('number', { answer: 0.3 }, 0.1 + 0.2), true);
  assert.equal(isRight('number', { answer: 0.3 }, 0.31), false);
  assert.equal(isRight('number', { answer: 0, tolerance: '10%' }, 0.001), false);
  assert.equal(isRight('number', { answer: 0, tolerance: '10%' }, 0), true);
  assert.equal(isRight('number', null, 1), false);
});

test('a text is right when it matches the answer or an accepted one', () => {
  const sol = { answer: 'Júpiter', accept: ['Jove', 'Zeus'] };
  assert.equal(isRight('text', sol, textKey('jupiter ')), true);
  assert.equal(isRight('text', sol, textKey('JOVE')), true);
  assert.equal(isRight('text', sol, textKey('zeus!')), true);
  assert.equal(isRight('text', sol, textKey('Marte')), false);
  assert.equal(isRight('text', { answer: 'Júpiter' }, 'jupiter'), true);
  assert.equal(isRight('text', null, 'jupiter'), false);
});

test('ballots are cleaned; empty, odd or huge answers are refused (D15)', () => {
  assert.deepEqual(cleanBallot('text', '  Júpiter\t '), { value: 'Júpiter', key: 'jupiter' });
  assert.equal(cleanBallot('text', '?!'), null);
  assert.equal(cleanBallot('text', ''), null);
  assert.equal(cleanBallot('text', 5), null);
  assert.equal(cleanBallot('text', 'x'.repeat(1001)), null);
  assert.equal(cleanBallot('text', 'x'.repeat(300)).value.length, 150);
  assert.deepEqual(cleanBallot('number', 3.5), { value: 3.5, key: 3.5 });
  assert.deepEqual(cleanBallot('number', -0), { value: 0, key: 0 });
  assert.ok(Object.is(cleanBallot('number', -0).value, 0));
  for (const bad of ['3', NaN, Infinity, 1e16, null, [1], true]) assert.equal(cleanBallot('number', bad), null, String(bad));
  assert.equal(cleanBallot('choice', [0]), null);
});

test('typed numbers: a comma is the decimal point; thousands separators are refused (D13)', () => {
  assert.equal(parseNumber('3,14'), 3.14);
  assert.equal(parseNumber(' -2.5e3 '), -2500);
  assert.equal(parseNumber('.5'), 0.5);
  assert.equal(parseNumber('+7'), 7);
  assert.equal(parseNumber('12.742'), 12.742);
  assert.equal(parseNumber('12 742'), 12742);
  assert.equal(parseNumber('5.'), 5);
  for (const bad of ['1.234,5', '1,234.5', '1e400', '', '  ', 'abc', '1e', '--1', '1.2.3', '2e16']) {
    assert.equal(parseNumber(bad), null, bad);
  }
});
