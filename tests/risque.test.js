// Tests du coupe-circuit et du test de solidité : node --test tests/risque.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const R = require('../backtest/risque.js');
const J = '2026-12-28', f = (x) => ({ date: J, actif: 'US30', sens: 1, pris: true, ...x });

test('coupe-circuit : bloque à la limite, pas avant', () => {
  assert.equal(R.etatJour([f({ resultatPerso: -1 })], J).bloque, false);
  const e = R.etatJour([f({ resultatPerso: -1 }), f({ resultatPerso: -1 })], J);
  assert.equal(e.bloque, true); assert.match(R.texteJour(e), /COUPE-CIRCUIT/);
  assert.equal(R.etatJour([f({ resultatPerso: -1 }), f({ resultatPerso: -1 }), f({ resultatPerso: 1.5 })], J).bloque, false);
});
test('coupe-circuit : ne compte que les trades pris du jour', () => {
  const e = R.etatJour([f({ resultatPerso: -5, date: '2026-12-27' }), f({ resultatRegles: -1, pris: false }), f({ resultatRegles: -1, pris: null }), f({})], J);
  assert.equal(e.r, 0); assert.equal(e.n, 1); assert.equal(e.sansResultat, 1); assert.equal(e.aPreciser, 1); assert.equal(e.bloque, false);
});
test('résultat : le réel passe avant l’argent, puis les règles', () => {
  const reg = R.reglages({ capital: 10000, risque: 1 });
  assert.equal(R.resultatFiche({ resultatPerso: 0, resultatRegles: -1 }, reg).r, 0);
  assert.equal(R.resultatFiche({ reel: { pnl: -150 }, resultatRegles: 1.5 }, reg).r, -1.5);
  assert.equal(R.resultatFiche({ reel: { pnl: -150, statut: 'ouvert' } }, reg), null);
});
test('la limite la plus stricte gagne (propfirm 3 %, risque 2 % → 1,5 R)', () => {
  assert.equal(R.etatJour([], J, { risque: 2, pfJour: 3, stopJour: 2 }).limite, 1.5);
  assert.equal(R.etatJour([], J, { stopJour: 0, pfJour: 'x' }).limite, 2); // valeurs absurdes → défauts
});
test('prévient si le prochain trade perdu dépasserait la limite', () => {
  const e = R.etatJour([f({ resultatPerso: -1.5 })], J);
  assert.equal(e.depasserait, true); assert.match(R.texteJour(e), /plus de 0,5 R/);
  assert.equal(R.etatJour([f({ resultatPerso: -1 })], J).depasserait, false);
});
test('solidité : cas connus et résultat reproductible', () => {
  assert.equal(R.pireBaisse([1, -1, -1, 2, -1]), 2);
  assert.equal(R.solidite([1, -1]).insuffisant, true);
  const p = R.solidite(Array(12).fill(-1)); assert.equal(p.mediane, 12); assert.equal(p.touche, 1); assert.equal(p.risqueMax, 0.8); assert.equal(R.solidite(Array(10).fill(-1)).risqueMax, 0.95); // strictement sous la limite
  const g = R.solidite(Array(12).fill(1)); assert.equal(g.pire, 0); assert.equal(g.touche, 0); assert.equal(g.risqueMax, null);
  const rs = Array.from({ length: 40 }, (_, i) => (i % 2 ? 1.5 : -1)), a = R.solidite(rs), b = R.solidite(rs);
  assert.deepEqual([a.mediane, a.c95, a.pire], [b.mediane, b.c95, b.pire]); assert.ok(a.mediane <= a.c95 && a.c95 <= a.pire);
  assert.ok(Math.abs(a.courbePire.at(-1) - a.total) < 1e-9);
});
test('la page charge le module avant la salle, et le CEO vérifie avant de commencer', () => {
  const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(h.indexOf('backtest/risque.js') > 0 && h.indexOf('backtest/risque.js') < h.indexOf('backtest/salle.js'));
  assert.match(h, /function demarrerEntree\(\) \{\s*const jour = etatRisque\(\);/);
});

test('pertes jamais oubliées : position trop grosse, trade ouvert, fermeture le lendemain', () => {
  const gros = f({ resultatPerso: -1, reel: { pnl: -300, statut: 'ferme' } });
  assert.equal(R.etatJour([gros], J, { capitalOk: true }).bloque, true); // -3 % sur 10 000 = -3 R
  assert.equal(R.etatJour([gros], J).r, -1); // capital inconnu : on garde le résultat en R
  const ouvert = R.etatJour([f({ resultatRegles: 2, reel: { pnl: -300, statut: 'ouvert' } })], J);
  assert.equal(ouvert.r, 0); assert.equal(ouvert.sansResultat, 1);
  assert.equal(R.etatJour([f({ date: '2026-12-27', resultatPerso: -2, reel: { fermeture: '2026-12-28 09:00' } })], J).bloque, true);
});
test('capture : même trade complété, autre trade dans une nouvelle fiche', () => {
  const o = { entree: 50000, stop: 49950, ouverture: '2026-12-28 18:50', statut: 'ouvert' }, m = (x, t) => R.memeTrade(x, t, 1);
  assert.equal(m({ resultatPerso: null }, o), true);
  assert.equal(m({ reel: o }, { ...o, sortie: 49950, pnl: -100, statut: 'ferme' }), true);
  assert.equal(m({ reel: o }, { ...o, ouverture: '2026-12-28 19:35' }), false);
  assert.equal(m({ reel: { entree: 50000 } }, { entree: 50100 }), false);
  assert.equal(m({ reel: { entree: 50000 } }, { entree: 50000.4 }), true);
  assert.equal(m({ reel: { pnl: -100, statut: 'ferme' } }, { pnl: -120 }), false); // entrée illisible
  assert.equal(m({ resultatPerso: -1 }, { entree: 50000, stop: 49950, sortie: 50025 }), false); // -1 R tapé à la main, capture à +0,5 R
  assert.equal(m({ resultatPerso: -1 }, { entree: 50000, stop: 49950, sortie: 49950 }), true);
});
