const test = require('node:test');
const assert = require('node:assert');
const O = require('../backtest/outils.js');

// 10 bougies, avec un trou de week-end entre la 5e et la 6e
const bars = Array.from({ length: 10 }, (_, k) => [1000000 + k * 900 + (k > 4 ? 172800 : 0), 100 + k, 102 + k, 99 + k, 101 + k]);

test('index et heure se correspondent, y compris après un week-end et hors des bougies', () => {
  for (const i of [-3, 0, 2, 4, 5, 9, 14]) assert.strictEqual(O.idxDe(bars, O.tDe(bars, i)), i);
});
test('distance à un segment', () => {
  assert.strictEqual(O.distance(5, 3, [0, 0, 10, 0]), 3);
  assert.strictEqual(O.distance(13, 4, [0, 0, 10, 0]), 5);
});
test('le rayon va jusqu’au bord', () => {
  assert.deepStrictEqual(O.prolonger(0, 0, 10, 10, 100, 50), [50, 50]);
  assert.deepStrictEqual(O.prolonger(20, 10, 10, 10, 100, 50), [0, 10]);
});
test('Fibonacci : 1 au départ, 0 à l’arrivée', () => {
  const n = O.niveauxFibo(100, 200);
  assert.strictEqual(n[0].p, 200); assert.strictEqual(n.at(-1).p, 100); assert.strictEqual(n.find((x) => x.r === 0.5).p, 150);
});
test('régression et motif de barres ne lisent jamais les bougies cachées', () => {
  const r = O.regression(bars, 0, 9, 6);
  assert.strictEqual(r.b, 6); assert.ok(Math.abs(r.fin - 107) < 1e-9); assert.ok(r.ecart < 1e-6);
  assert.strictEqual(O.copierBarres(bars, 4, 9, 6).length, 3);
  assert.deepStrictEqual(O.copierBarres(bars, 8, 9, 6), []);
  assert.deepStrictEqual(O.copierBarres(bars, 2, 2, 6), [[0, 2, -1, 1]]);
});
test('durée lisible', () => { assert.strictEqual(O.duree(5400), '1 h 30 min'); assert.strictEqual(O.duree(-86400), '1 j'); });
