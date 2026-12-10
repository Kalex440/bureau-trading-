// Tests du moteur de la salle de backtest : node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../backtest/moteur.js');

// 2026-12-01 18h30 à La Réunion = 14h30 UTC
const T1830 = Date.UTC(2026, 11, 1, 14, 30) / 1000;
const bougie = (k, o, h, l, c) => [T1830 + k * 900, o, h, l, c];

test('heure locale de La Réunion (UTC+4)', () => {
  assert.deepEqual(M.heureLocale(T1830), { date: '2026-12-01', min: 18 * 60 + 30 });
  assert.equal(M.texteHeure(18 * 60 + 30), '18h30');
});

test('séances = jours avec une bougie de 18h30', () => {
  const bars = [bougie(-1, 1, 1, 1, 1), bougie(0, 1, 1, 1, 1), bougie(96, 1, 1, 1, 1)];
  assert.deepEqual(M.seances(bars), ['2026-12-01', '2026-12-02']);
});

test('départ à 17h45 : dernière bougie clôturée est celle de 17h30', () => {
  const bars = [-4, -3, -2, -1, 0, 1].map((k) => bougie(k, 1, 1, 1, 1)); // 17h30, 17h45, 18h00, 18h15, 18h30, 18h45
  assert.equal(M.indexDepart(bars, '2026-12-01'), 0);
});

test('le rectangle n’apparaît qu’une fois la bougie de 18h30 visible', () => {
  const bars = [bougie(-1, 10, 12, 9, 11), bougie(0, 11, 15, 8, 14), bougie(1, 14, 16, 13, 15)];
  assert.equal(M.rectangle(bars, 0, '2026-12-01'), null);
  assert.deepEqual(M.rectangle(bars, 1, '2026-12-01'), { i: 1, haut: 15, bas: 8 });
});

test('gestion OPR gagnante : TP1 puis TP2 = +1,5R', () => {
  const p = M.ouvrir({ sens: 1, entree: 100, stop: 90 });
  M.avancer(p, bougie(1, 100, 111, 99, 110)); // TP1 à 110 touché
  assert.equal(p.stop, 100); assert.equal(p.resultatR, 0.5); assert.equal(p.ferme, false);
  M.avancer(p, bougie(2, 110, 121, 105, 120)); // TP2 à 120
  assert.equal(p.ferme, true); assert.equal(p.resultatR, 1.5);
});

test('gestion OPR : TP1 puis retour à l’entrée = +0,5R', () => {
  const p = M.ouvrir({ sens: -1, entree: 100, stop: 110 });
  M.avancer(p, bougie(1, 100, 101, 89, 92)); // TP1 vente à 90
  M.avancer(p, bougie(2, 92, 100.5, 91, 100)); // revient à l'entrée
  assert.equal(p.ferme, true); assert.equal(p.resultatR, 0.5);
  assert.equal(p.evenements.at(-1).type, 'stop à l’entrée');
});

test('stop et objectif dans la même bougie : stop compté (prudent)', () => {
  const p = M.ouvrir({ sens: 1, entree: 100, stop: 90 });
  M.avancer(p, bougie(1, 100, 125, 85, 100));
  assert.equal(p.resultatR, -1); assert.equal(p.ferme, true);
});

test('gestion libre à 3R et clôture manuelle', () => {
  const p = M.ouvrir({ sens: 1, entree: 100, stop: 95, gestion: 'libre', objectifR: 3 });
  assert.equal(p.objectifs[0].prix, 115);
  M.avancer(p, bougie(1, 100, 104, 99, 103));
  assert.equal(M.latentR(p, 103), 0.6);
  M.cloturer(p, 103, 0); assert.equal(p.resultatR, 0.6); assert.equal(p.ferme, true);
});

test('stop du mauvais côté refusé', () => {
  assert.ok(M.ouvrir({ sens: 1, entree: 100, stop: 105 }).erreur);
  assert.ok(M.ouvrir({ sens: -1, entree: 100, stop: 95 }).erreur);
});

test('statistiques : réussite, total, drawdown, pire série', () => {
  const s = M.statistiques([{ r: 1.5 }, { r: -1 }, { r: -1 }, { r: 0.5 }, { r: 1.5 }]);
  assert.equal(s.n, 5); assert.equal(s.gagnants, 3); assert.equal(s.reussite, 0.6);
  assert.equal(s.totalR, 1.5); assert.equal(s.drawdownR, 2); assert.equal(s.pireSerie, 2);
  assert.equal(s.facteurProfit, 1.75);
  assert.deepEqual(s.courbe, [0, 1.5, 0.5, -0.5, 0, 1.5]);
});

test('import MT5 : en-têtes, tabulations et décalage serveur', () => {
  const csv = '<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\n2026.12.01\t16:30:00\t44000.5\t44010\t43990\t44005\t120\n2026.12.01\t16:15:00\t43980\t44001\t43970\t44000.5\t90\n';
  const bars = M.lireMT5(csv, 2);
  assert.equal(bars.length, 2);
  assert.equal(bars[1][0], T1830); // 16h30 serveur UTC+2 = 14h30 UTC = 18h30 La Réunion
  assert.deepEqual(bars[1].slice(1), [44000.5, 44010, 43990, 44005]);
  assert.equal(M.lireMT5('2026.12.01,16:30,1.1,1.2,1.0,1.15,5', 2).length, 1);
});

test('les données livrées sont des bougies valides', () => {
  global.window = {};
  require('../backtest/donnees.js');
  for (const [nom, d] of Object.entries(window.BT_DONNEES)) {
    assert.ok(d.bars.length > 1000, nom);
    for (const [t, o, h, l, c] of d.bars) assert.ok(h >= Math.max(o, c) && l <= Math.min(o, c) && t > 0, `${nom} ${t}`);
    assert.ok(M.seances(d.bars).length >= 15, nom);
  }
});
