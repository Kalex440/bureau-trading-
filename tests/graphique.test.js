const test = require('node:test'), assert = require('node:assert');
const G = require('../backtest/graphique.js');
const bars = Array.from({ length: 12 }, (_, i) => [1794373200 + i * 900, 10 + i, 12 + i, 9 + i, 11 + i]);

test('agreger : en 1 h, ouverture, extrêmes et clôture justes, sans lire la suite', () => {
  const a = G.agreger(bars, 5, 60), tranche = bars.slice(0, 6);
  assert.equal(a[0][1], 10); assert.equal(a[a.length - 1][4], bars[5][4]);
  assert.equal(Math.max(...a.map((b) => b[2])), Math.max(...tranche.map((b) => b[2])));
  assert.ok(a.every((b) => b[0] % 3600 === 0));
  const truque = bars.map((b, i) => (i > 5 ? [b[0], 999, 999, 0, 999] : b));
  assert.deepEqual(G.agreger(truque, 5, 60), a);
});
test('agreger : la bougie du jour commence à minuit à La Réunion', () => {
  assert.equal((G.agreger(bars, 11, 1440)[0][0] + 4 * 3600) % 86400, 0);
});
test('indexDe et tempsDe sont inverses, trous et futur compris', () => {
  const A = [[0], [900], [90000], [90900]];
  for (const i of [-2, 0, 0.5, 1.25, 3, 7]) assert.ok(Math.abs(G.indexDe(A, G.tempsDe(A, i, 900), 900) - i) < 1e-9);
});
test('pasRond : 1, 2, 2,5 ou 5', () => { assert.equal(G.pasRond(17), 20); assert.equal(G.pasRond(22), 25); assert.ok(Math.abs(G.pasRond(0.00013) - 0.0002) < 1e-12); });
