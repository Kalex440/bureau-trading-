// Tests des horaires de marché : node --test tests/marches.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../backtest/marches.js');

const utc = (a, mo, j, h, mi = 0) => new Date(Date.UTC(a, mo - 1, j, h, mi));

test('week-end : forex, or et indices fermés, crypto ouverte', () => {
  const dimancheMidi = utc(2026, 12, 20, 12); // dimanche 20 déc. 2026, 7h à New York
  for (const a of ['EURUSD', 'USDJPY', 'XAUUSD', 'US30', 'US100', 'US500', 'GER40']) assert.equal(M.ouvert(a, dimancheMidi), false, a);
  assert.equal(M.ouvert('BTCUSD', dimancheMidi), true);
});

test('réouverture du dimanche soir (heure de New York)', () => {
  assert.equal(M.ouvert('EURUSD', utc(2026, 12, 20, 22, 30)), true); // 17h30 à New York
  assert.equal(M.ouvert('US30', utc(2026, 12, 20, 22, 30)), false); // les indices rouvrent à 18h
  assert.equal(M.ouvert('US30', utc(2026, 12, 20, 23, 30)), true);
});

test('vendredi soir : tout ferme à 17h (New York)', () => {
  assert.equal(M.ouvert('EURUSD', utc(2026, 12, 18, 21, 30)), true); // 16h30
  assert.equal(M.ouvert('EURUSD', utc(2026, 12, 18, 22, 30)), false); // 17h30
  assert.equal(M.ouvert('US500', utc(2026, 12, 18, 22, 30)), false);
});

test('pause quotidienne des indices US de 17h à 18h (New York)', () => {
  assert.equal(M.ouvert('US100', utc(2026, 12, 15, 22, 30)), false); // mardi 17h30
  assert.equal(M.ouvert('US100', utc(2026, 12, 15, 23, 30)), true); // mardi 18h30
  assert.equal(M.ouvert('EURUSD', utc(2026, 12, 15, 22, 30)), true); // le forex continue
});

test('GER40 de 8h à 22h à Francfort, en semaine', () => {
  assert.equal(M.ouvert('GER40', utc(2026, 12, 15, 6, 30)), false); // 7h30 à Francfort
  assert.equal(M.ouvert('GER40', utc(2026, 12, 15, 8)), true); // 9h
  assert.equal(M.ouvert('GER40', utc(2026, 12, 15, 21, 30)), false); // 22h30
});

test('Noël : marchés fermés sauf crypto', () => {
  const noel = utc(2026, 12, 25, 16);
  assert.equal(M.ouvert('EURUSD', noel), false);
  assert.equal(M.ouvert('US30', noel), false);
  assert.equal(M.ouvert('ETHUSD', noel), true);
});

test('bourse de New York (ETF) : 9h30 – 16h en semaine', () => {
  assert.equal(M.nyseOuvert(utc(2026, 12, 15, 15)), true); // 10h
  assert.equal(M.nyseOuvert(utc(2026, 12, 15, 21, 30)), false); // 16h30
  assert.equal(M.nyseOuvert(utc(2026, 12, 19, 15)), false); // samedi
});

test('heure d’été prise en compte (juillet)', () => {
  assert.equal(M.ouvert('US30', utc(2026, 7, 14, 21, 30)), false); // 17h30 à New York (UTC−4)
  assert.equal(M.ouvert('US30', utc(2026, 7, 14, 22, 30)), true); // 18h30
});

test('sessions Tokyo et Londres : fermées le week-end, ouvertes de 8h à 17h en semaine', () => {
  const dim = utc(2026, 12, 20, 2); // dimanche : 11h à Tokyo, 2h à Londres
  assert.deepEqual(M.session('Asia/Tokyo', dim), { ouvert: false, raison: 'week-end' });
  assert.equal(M.session('Europe/London', utc(2026, 12, 19, 10)).raison, 'week-end'); // samedi 10h
  assert.equal(M.session('Asia/Tokyo', utc(2026, 12, 15, 2)).ouvert, true); // mardi 11h à Tokyo
  assert.equal(M.session('Europe/London', utc(2026, 12, 15, 10)).ouvert, true); // mardi 10h à Londres
  assert.equal(M.session('Europe/London', utc(2026, 12, 15, 18)).raison, 'hors séance'); // mardi 18h
  assert.equal(M.session('Europe/London', utc(2026, 12, 25, 10)).raison, 'férié');
});
