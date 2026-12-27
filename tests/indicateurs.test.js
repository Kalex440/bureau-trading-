const test = require('node:test');
const assert = require('node:assert');
const I = require('../backtest/indicateurs.js');

const barre = (t, o, h, l, c) => [t, o, h, l, c];
const lin = Array.from({ length: 30 }, (_, k) => barre(1700000000 + k * 900, 100 + k, 101 + k, 99 + k, 100 + k));

test('SMA et EMA', () => {
  const s = I.sma(lin, 5), e = I.ema(lin, 5);
  assert.strictEqual(s[3], null); assert.strictEqual(s[4], 102); assert.strictEqual(s[29], 127);
  assert.strictEqual(e[4], 102); // départ sur la moyenne simple
  assert.ok(Math.abs(e[29] - 127) < 1e-9); // tendance linéaire : l'EMA suit avec 2 de retard
});
test('heure dans un fuseau, heure d’été comprise', () => {
  assert.deepStrictEqual(I.heureFuseau(Date.parse('2026-07-01T13:30:00Z') / 1000, 'America/New_York'), { date: '2026-07-01', min: 9 * 60 + 30 });
  assert.deepStrictEqual(I.heureFuseau(Date.parse('2026-12-01T14:30:00Z') / 1000, 'America/New_York'), { date: '2026-12-01', min: 9 * 60 + 30 });
});
test('session de Tokyo : plus haut et plus bas sans regarder après cur', () => {
  const t0 = Date.parse('2026-12-01T00:00:00Z') / 1000; // 09h00 à Tokyo
  const b = Array.from({ length: 48 }, (_, k) => barre(t0 + k * 900, 10, 10 + (k === 30 ? 50 : k % 5), 9 - (k === 5 ? 3 : 0), 10));
  const [r] = I.rangesAsie(b, 0, 47, 47);
  assert.strictEqual(r.debut, 0); assert.strictEqual(r.fin, 35); // 9 h de session = 36 bougies
  assert.strictEqual(r.haut, 60); assert.strictEqual(r.bas, 6);
  const [r2] = I.rangesAsie(b, 0, 47, 20); // rejoué jusqu'à la bougie 20 : le pic de la bougie 30 n'existe pas encore
  assert.strictEqual(r2.fin, 20); assert.ok(r2.haut < 60);
});
test('order block haussier détecté, puis mitigé', () => {
  const b = [];
  for (let k = 0; k < 20; k++) b.push(barre(k * 900, 100, 101, 99, 100.2));
  b.push(barre(20 * 900, 100.5, 100.8, 99.5, 99.7)); // bougie baissière (le futur OB)
  b.push(barre(21 * 900, 99.8, 103, 99.8, 102.8), barre(22 * 900, 102.8, 105, 102.5, 104.6), barre(23 * 900, 104.6, 105.5, 104, 105));
  let obs = I.orderBlocks(b, 23);
  assert.strictEqual(obs.length, 1); assert.strictEqual(obs[0].type, 'haussier'); assert.strictEqual(obs[0].i, 20);
  b.push(barre(24 * 900, 105, 105, 98, 98.5)); // clôture sous le bloc : il disparaît
  obs = I.orderBlocks(b, 24);
  assert.strictEqual(obs.filter((o) => o.i === 20).length, 0);
  assert.strictEqual(I.orderBlocks(b, 22).length, 0); // pas assez de bougies après le bloc à la bougie 22 : pas de détection anticipée
});
test('écart de taux : dernière valeur connue', () => {
  const s = [['2026-12-01', 0.4], ['2026-12-02', 0.45], ['2026-12-05', 0.5]];
  assert.strictEqual(I.valeurTaux(s, '2026-11-30'), null);
  assert.strictEqual(I.valeurTaux(s, '2026-12-03'), 0.45);
  assert.strictEqual(I.valeurTaux(s, '2026-12-09'), 0.5);
});
