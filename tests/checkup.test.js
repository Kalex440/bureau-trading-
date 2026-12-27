// Tests du moteur de la salle d'analyse : node --test tests/checkup.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../backtest/checkup-moteur.js');

const T1830 = Date.UTC(2026, 11, 1, 14, 30) / 1000; // 18h30 à La Réunion
const b = (k, o, h, l, c) => [T1830 + k * 900, o, h, l, c];

test('regroupe le M15 en H1 aligné sur l’heure', () => {
  const bars = [0, 1, 2, 3, 4].map((k) => b(k + 2, 10 + k, 11 + k, 9 + k, 10.5 + k)); // 14h00 → 15h00 UTC
  const h1 = A.regrouper(bars, 60);
  assert.equal(h1.length, 2);
  assert.deepEqual(h1[0].slice(1), [10, 14, 9, 13.5]);
});

test('tendance haussière, baissière, ou pas assez de données', () => {
  const monte = Array.from({ length: 80 }, (_, k) => b(k, 100 + k, 101 + k, 99 + k, 100.5 + k));
  const baisse = monte.map(([t, o, h, l, c]) => [t, 300 - o, 300 - l, 300 - h, 300 - c]);
  assert.equal(A.tendance(monte).sens, 1);
  assert.equal(A.tendance(baisse).sens, -1);
  assert.equal(A.tendance(monte.slice(0, 10)).sens, 0);
});

test('OPR : attente avant la bougie de 18h30', () => {
  assert.equal(A.opr([b(-1, 1, 2, 0, 1)], '2026-12-01').phase, 'attente');
});

test('OPR : cassure du haut puis pullback avec rejet = signal d’achat, niveaux 1R / 2R', () => {
  const bars = [b(0, 100, 110, 100, 105), b(1, 105, 114, 104, 113), b(2, 113, 115, 109, 112)];
  const r = A.opr(bars, '2026-12-01');
  assert.equal(r.phase, 'signal');
  assert.deepEqual(r.rect, { haut: 110, bas: 100, hauteur: 10 });
  assert.equal(r.cassure.heure, '19h00');
  const s = r.signal;
  assert.equal(s.sens, 1); assert.equal(s.entree, 112); assert.equal(s.stop, 109); assert.equal(s.tp1, 115); assert.equal(s.tp2, 118);
  assert.equal(s.heure, '19h15'); assert.equal(s.termine, false);
});

test('OPR : suite du signal suivie (TP1 puis TP2 = +1,5 R)', () => {
  const bars = [b(0, 100, 110, 100, 105), b(1, 105, 114, 104, 113), b(2, 113, 115, 109, 112), b(3, 112, 116, 111, 115), b(4, 115, 119, 114, 118)];
  const s = A.opr(bars, '2026-12-01').signal;
  assert.equal(s.termine, true); assert.equal(s.resultatR, 1.5);
  assert.deepEqual(s.suite.map((e) => e.type), ['objectif 1R', 'objectif 2R']);
});

test('OPR : plan B quand le prix clôture de l’autre côté', () => {
  const bars = [b(0, 100, 110, 100, 105), b(1, 105, 114, 104, 113), b(2, 113, 113, 95, 96), b(3, 96, 101, 94, 98)];
  const r = A.opr(bars, '2026-12-01');
  assert.equal(r.planB, true); assert.equal(r.signal.sens, -1); assert.equal(r.signal.stop, 101);
});

test('OPR : pas de cassure en 16 bougies = rien à faire', () => {
  const bars = Array.from({ length: 18 }, (_, k) => b(k, 105, 110, 100, 105));
  assert.equal(A.opr(bars, '2026-12-01').phase, 'rien');
});

test('verdict : signal dans le sens de H1 = vert, contre = orange, déjà joué', () => {
  const sig = { phase: 'signal', signal: { sens: 1, termine: false } };
  const conf = (h1, h4) => ({ H1: { sens: h1 }, H4: { sens: h4 } });
  assert.equal(A.verdict({ conf: conf(1, 0), oprRes: sig }).niveau, 'vert');
  assert.equal(A.verdict({ conf: conf(-1, 0), oprRes: sig }).niveau, 'orange');
  assert.equal(A.verdict({ conf: conf(1, 1), oprRes: { phase: 'signal', signal: { sens: 1, termine: true, resultatR: -1 } } }).niveau, 'joue');
  assert.equal(A.verdict({ conf: { alignees: true, dir: -1, score: 3 } }).niveau, 'vert');
  assert.equal(A.verdict({ conf: { alignees: false, dir: 1, score: 2 } }).niveau, 'orange');
  assert.equal(A.verdict({ conf: { alignees: false, dir: 0, score: 1 } }).niveau, 'gris');
});

test('plus haut et plus bas de la veille', () => {
  const bars = [b(-40, 1, 5, 0.5, 2), b(-39, 2, 6, 1, 3), b(40, 3, 9, 2, 4)]; // 01/12 puis 02/12 (heure de La Réunion)
  assert.deepEqual(A.veille(bars), { date: '2026-12-01', haut: 6, bas: 0.5 });
});

test('lecture d’une réponse Twelve Data', () => {
  const bars = A.lireTwelveData({ status: 'ok', values: [{ datetime: '2026-12-01 14:45:00', open: '2', high: '3', low: '1', close: '2.5' }, { datetime: '2026-12-01 14:30:00', open: '1', high: '2', low: '0.5', close: '2' }] });
  assert.equal(bars[0][0], T1830); assert.deepEqual(bars[1].slice(1), [2, 3, 1, 2.5]);
  assert.throws(() => A.lireTwelveData({ status: 'error', message: 'You have run out of API credits' }), /credits/);
});

test('sur les vraies données US30, chaque séance donne une réponse cohérente', () => {
  global.window = {}; require('../backtest/donnees.js');
  const M = require('../backtest/moteur.js'), bars = window.BT_DONNEES.US30.bars;
  const phases = M.seances(bars).map((d) => A.opr(bars, d).phase);
  assert.ok(phases.every((p) => ['signal', 'rien', 'pullback', 'cassure'].includes(p)), phases.join());
  assert.ok(phases.includes('signal'));
});

test('backtest automatique des règles OPR sur l’historique', () => {
  const bars = window.BT_DONNEES.US30.bars, h = A.oprHistorique(bars);
  assert.ok(h.seances >= 15 && h.n > 5 && h.n <= h.seances);
  assert.equal(h.trades.reduce((s, t) => s + t.r, 0).toFixed(6), h.totalR.toFixed(6));
});

test('labo, checklist OPR, scanner et niveaux clés', () => {
  const A = require('../backtest/checkup-moteur.js'), M = require('../backtest/moteur.js');
  // séances synthétiques : bougies 15 min sur 12 jours
  const bars = []; let p = 500, t = Date.parse('2026-12-01T00:00:00Z') / 1000, x = 11;
  const rnd = () => { x = (x * 16807) % 2147483647; return x / 2147483647 - .5; };
  for (let k = 0; k < 96 * 12; k++) { const o = p; p = p * (1 + rnd() * .004); bars.push([t, o, Math.max(o, p) * 1.0008, Math.min(o, p) * .9992, p]); t += 900; }
  const lab = A.labo(bars);
  assert.equal(lab.length, 12); assert.equal(lab.filter((v) => v.officielle).length, 1);
  for (let k = 1; k < lab.length; k++) assert.ok(lab[k - 1].totalR >= lab[k].totalR);
  const off = lab.find((v) => v.officielle), base = A.oprHistorique(bars);
  assert.equal(off.n, base.n); assert.equal(off.totalR, base.totalR); // la variante officielle = ta règle actuelle
  const d = M.seances(bars)[3], ck = A.checklistOPR(bars, d, { news: () => null });
  assert.equal(ck.items.length, 7); assert.equal(ck.valide, ck.items.every((i) => i.ok === true));
  const ck2 = A.checklistOPR(bars, d, { news: () => 'USD NFP' });
  assert.equal(ck2.valide, false);
  const sc = A.scanner(bars);
  assert.ok(sc && typeof sc.ecart === 'number' && sc.veille && sc.position);
  const jours = A.regrouper(bars, 1440), nv = A.niveauxCles(bars, jours);
  assert.ok(nv.some((n) => n.nom === 'Plus haut d’hier') && nv.some((n) => n.nom === 'Plus haut historique'));
});
