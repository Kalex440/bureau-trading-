// Tests des vraies règles des bots : node --test tests/strategies.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../bots/strategies.js');

// marche aléatoire reproductible, bougies de 15 min
function serie({ jours = 40, prix = 100, vol = 0.0015, seed = 1, heures = null }) {
  let s = seed; const alea = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const out = [], t0 = Date.UTC(2026, 10, 2) / 1000; let p = prix;
  for (let k = 0; k < jours * 96; k++) {
    const t = t0 + k * 900, d = new Date(t * 1000), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    if (heures && (m < heures[0] || m >= heures[1] || d.getUTCDay() === 0 || d.getUTCDay() === 6)) continue;
    const o = p, c = p * (1 + (alea() - .5) * 2 * vol + Math.sin(k / 150) * vol * .3), h = Math.max(o, c) * (1 + alea() * vol * .6), l = Math.min(o, c) * (1 - alea() * vol * .6);
    out.push([t, o, h, l, c]); p = c;
  }
  return out;
}
const SERIES = {
  EURUSD: serie({ prix: 1.17, seed: 3 }), USDCAD: serie({ prix: 1.38, seed: 5 }), USDJPY: serie({ prix: 155, seed: 7 }), GBPUSD: serie({ prix: 1.34, seed: 11 }),
  XAUUSD: serie({ prix: 4300, seed: 13 }), US30: serie({ prix: 497, seed: 17, heures: [14 * 60 + 30, 21 * 60] }), US100: serie({ prix: 640, seed: 19, heures: [14 * 60 + 30, 21 * 60] }),
  GER40: serie({ prix: 44, seed: 23, heures: [14 * 60 + 30, 21 * 60] }), BTCUSD: serie({ prix: 97000, seed: 29, vol: .003 }), ETHUSD: serie({ prix: 3600, seed: 31, vol: .004 }),
  SOLUSD: serie({ prix: 210, seed: 37, vol: .005 }), XRPUSD: serie({ prix: 2.3, seed: 41, vol: .005 }),
};

test('chaque bot du bureau a une règle écrite et un actif', () => {
  const etages = { 0: ['Setup 3.1', 'Setup 3.2', 'Setup 3.3', 'Setup 3.4', 'Cassure H1', 'Retour M30', 'Confluence H4', 'Range Asie', 'Londres open', 'NY open', 'Tendance D1', 'Scalp M15', 'Moyenne 50', 'RSI 30/70'],
    1: ['Gap NY', 'Cassure 9h30', 'Or tendance', 'Pullback EMA', 'Ouverture DAX', 'VWAP', 'Range 1h', 'Momentum', 'Fade extrêmes', 'Breakout news', 'Swing D1', 'Scalp 5 min', 'ATR stop', 'Retest', 'OPR US100', 'OPR US30'],
    2: ['Halving cycle', 'Cassure ATH', 'Rebond support', 'Funding négatif', 'Pullback EMA 21', 'Range week-end', 'Ouverture Asie', 'Momentum', 'Dominance BTC', 'Alt season', 'Scalp 5 min', 'Swing H4', 'RSI 30/70', 'Retest'] };
  for (const [e, l] of Object.entries(etages)) for (const s of l) { const b = B.BOTS[`${e}:${s}`]; assert.ok(b, s); assert.ok(b.regle.length > 30, s); assert.ok(SERIES[b.actif], s); }
});

test('tous les bots tournent sur des bougies réelles simulées, avec des résultats cohérents en R', () => {
  const res = B.lancerTous(SERIES);
  assert.equal(Object.keys(res).length, Object.keys(B.BOTS).length);
  let total = 0;
  for (const [k, r] of Object.entries(res)) {
    for (const t of r.trades) {
      assert.ok(t.r >= -1.6 && t.r <= 6, `${k} : ${t.r} R`);
      assert.ok(t.tS >= t.tE, k);
      assert.ok(t.risque > 0, k);
    }
    total += r.trades.length;
  }
  assert.ok(total > 100, `seulement ${total} trades`);
});

test('pas de regard vers le futur : couper les données ne change pas les trades déjà clôturés', () => {
  for (const cle of ['0:Cassure H1', '0:Range Asie', '0:Setup 3.1', '1:VWAP', '1:Retest', '2:Swing H4', '2:Range week-end', '1:ATR stop']) {
    const st = B.BOTS[cle], b = SERIES[st.actif], coupe = Math.floor(b.length * .7);
    const plein = B.simuler(b, st, {}), court = B.simuler(b.slice(0, coupe), st, {});
    const limite = b[coupe - 1][0] + 900;
    const avant = (l) => l.filter((t) => t.tS <= limite).map((t) => `${t.tE}:${t.r}`);
    assert.deepEqual(avant(court.trades), avant(plein.trades), cle);
  }
});

test('stop et objectif : la règle prudente compte le stop si les deux sont touchés', () => {
  const bars = serie({ jours: 3, seed: 2 });
  let fois = 0;
  const strat = { regle: 'test', rr: 1, signal: (x, i) => (i === 70 && !fois++ ? { sens: 1, stop: x.c[i] - 0.001 * x.c[i] } : null) };
  const t = bars.slice(); const e = t[70][4]; t[71] = [t[71][0], e, e * 1.01, e * 0.98, e]; // touche les deux
  const r = B.simuler(t, strat);
  assert.equal(r.trades[0].r, -1); assert.equal(r.trades[0].raison, 'stop');
});

test('heure locale des places (heure d’hiver et d’été)', () => {
  assert.equal(B.local('America/New_York', Date.UTC(2026, 11, 15, 14, 30) / 1000).m, 9 * 60 + 30);
  assert.equal(B.local('America/New_York', Date.UTC(2026, 6, 15, 13, 30) / 1000).m, 9 * 60 + 30);
  assert.equal(B.local('Asia/Tokyo', Date.UTC(2026, 11, 15, 0, 15) / 1000).m, 9 * 60 + 15);
});
