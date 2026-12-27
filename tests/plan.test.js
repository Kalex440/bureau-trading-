const test = require('node:test'), assert = require('node:assert');
const M = require('../backtest/moteur.js'), P = require('../backtest/plan.js'), C = require('../backtest/maj-cours.js');
const F = { spread: 2, glisse: 1, com: 0 }, pres = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('frais : un achat stoppé perd plus de 1R avec le glissement', () => {
  const p = M.ouvrir({ sens: 1, entree: M.entreeMarche(1, 100, F), stop: 93, gestion: 'libre', objectifR: 2, frais: F, t: 0 });
  assert.equal(p.entree, 103); M.avancer(p, [900, 100, 101, 92, 95]); assert.ok(p.ferme); pres(p.resultatR, -1.1);
});
test('frais : le stop d’une vente tient compte du spread, et un trou de cotation coûte plus', () => {
  const v = () => M.ouvrir({ sens: -1, entree: 100, stop: 110, gestion: 'libre', objectifR: 2, frais: { spread: 2, glisse: 0, com: 0 }, t: 0 });
  let p = v(); M.avancer(p, [900, 100, 107.9, 99, 100]); assert.ok(!p.ferme); M.avancer(p, [1800, 100, 108, 99, 100]); assert.ok(p.ferme); pres(p.resultatR, -1);
  p = v(); M.avancer(p, [900, 118, 119, 117, 118]); pres(p.resultatR, -2);
});
test('commission : retirée une seule fois', () => { const p = M.ouvrir({ sens: 1, entree: 100, stop: 90, gestion: 'opr', frais: { spread: 0, glisse: 0, com: 1 }, t: 0 }); M.avancer(p, [1, 100, 121, 99, 120]); pres(p.resultatR, 1.4); });
test('sans frais, le moteur garde ses anciens résultats', () => { const p = M.ouvrir({ sens: 1, entree: 100, stop: 90, t: 0 }); M.avancer(p, [1, 80, 101, 79, 80]); assert.equal(p.resultatR, -1); });
test('ordre limite : attend le prix, compte le stop de la même bougie, jamais l’objectif', () => {
  const o = { sens: 1, type: 'limite', prix: 95, stop: 90, gestion: 'libre', objectifR: 1 };
  assert.equal(M.activer(o, [0, 100, 101, 95.5, 100]), null);
  let p = M.activer(o, [0, 100, 120, 94, 118]); assert.equal(p.entree, 95); assert.ok(!p.ferme);
  p = M.activer(o, [0, 100, 101, 89, 92]); assert.ok(p.ferme); assert.equal(p.resultatR, -1);
  assert.equal(M.activer(o, [0, 93, 96, 92, 95]).entree, 93);
});
test('après un ordre limite, l’objectif compte dès la bougie suivante', () => {
  const p = M.activer({ sens: -1, type: 'limite', prix: 105, stop: 110, gestion: 'libre', objectifR: 1 }, [0, 100, 106, 99, 104]);
  assert.ok(!p.ferme); M.avancer(p, [900, 104, 104, 99, 100]); assert.ok(p.ferme); assert.equal(p.resultatR, 1);
});
test('ordre stop : entre à l’ouverture si le marché saute le niveau', () => { assert.equal(M.activer({ sens: 1, type: 'stop', prix: 105, stop: 100 }, [0, 107, 109, 106, 108]).entree, 107); });
test('erreurOrdre : bon côté du prix', () => {
  assert.equal(M.erreurOrdre({ sens: 1, type: 'limite', prix: 95, stop: 90 }, 100), null); assert.ok(M.erreurOrdre({ sens: 1, type: 'limite', prix: 105, stop: 90 }, 100));
  assert.equal(M.erreurOrdre({ sens: -1, type: 'stop', prix: 95, stop: 99 }, 100), null); assert.ok(M.erreurOrdre({ sens: 1, type: 'stop', prix: 95, stop: 90 }, 100)); assert.ok(M.erreurOrdre({ sens: 1, type: 'limite', prix: 95, stop: 96 }, 100));
});
test('stop déplacé : bon côté, élargissement signalé, R de départ conservé', () => {
  const p = M.ouvrir({ sens: 1, entree: 100, stop: 90, t: 0 }); assert.ok(M.deplacerStop(p, 106, 105)); assert.equal(M.deplacerStop(p, 95, 105), null); assert.ok(!p.stopElargi);
  M.avancer(p, [1, 100, 101, 94, 95]); assert.equal(p.resultatR, -0.5);
  const q = M.ouvrir({ sens: 1, entree: 100, stop: 90, t: 0 }); M.deplacerStop(q, 85, 105); assert.ok(q.stopElargi);
});
test('ouverture de New York : 17h30 en octobre 2026, 18h30 en novembre', () => { assert.equal(M.ouvertureNY('2026-10-20'), 1050); assert.equal(M.ouvertureNY('2026-11-02'), 1110); });
test('import MT5 automatique : +3 l’été, +2 l’hiver', () => {
  const b = M.lireMT5('2026.07.01 16:30 1 2 1 2\n2026.12.01 16:30 1 2 1 2', 'auto'); assert.deepEqual(b.map((x) => new Date(x[0] * 1000).getUTCHours()), [13, 14]);
});
test('périodes : aucune séance commune', () => { const j = Array.from({ length: 10 }, (_, i) => `j${i}`), p = P.periodes(j); assert.equal(p.construire.length, 7); assert.deepEqual([...p.construire, ...p.verifier], j); });
test('compte simulé : perte du jour, perte totale, objectif', () => {
  const reg = { risque: 1, pfJour: 2, pfTotal: 4 }, d = { debut: 1, objectif: 3 }, t = (r, passage) => ({ r, passage, defi: 1 });
  assert.equal(P.etatDefi([t(-1, 1), t(-0.5, 1)], d, reg, 1).etat, 'en cours'); assert.equal(P.etatDefi([t(-1, 1), t(-1, 1)], d, reg, 1).etat, 'perdu');
  assert.equal(P.etatDefi([t(-1.5, 1), t(-1.5, 2), t(-1, 3)], d, reg, 3).etat, 'perdu'); assert.equal(P.etatDefi([t(3, 1), t(-2, 2)], d, reg, 2).etat, 'gagné');
  assert.equal(P.etatDefi([{ r: -9, passage: 1 }], d, reg, 1).n, 0);
});
test('statistiques par setup', () => { const g = P.parGroupe([{ setup: 'A', r: 2 }, { setup: 'A', r: -1 }, { r: 1 }], 'setup'); assert.equal(g[0].nom, 'A'); assert.equal(g[0].moyenne, 0.5); assert.equal(g[1].nom, 'Sans setup'); });
test('annonces : Fed et horaires habituels hors calendrier', () => {
  const j = Date.UTC(2026, 11, 9) / 1000, a = P.annonces(null, ['USD'], j, j + 86400, ['2026-12-09']);
  assert.deepEqual(a.map((x) => new Date(x.t * 1000).toISOString().slice(11, 16)), ['13:30', '15:00', '19:00']); assert.ok(a[2].fort);
});
test('unités : pip et point', () => { assert.equal(P.unite(5, 1.07).val, 0.0001); assert.equal(P.unite(3, 155).val, 0.01); assert.equal(P.unite(0, 52000).val, 1); assert.equal(P.unite(2, 2600).val, 1); });
test('lireYahoo : écarte la bougie en cours et les trous ; fusionner garde l’ancien historique', () => {
  const j = { chart: { result: [{ timestamp: [900, 1800, 2700, 2750], indicators: { quote: [{ open: [1, null, 1, 1], high: [2, 2, 2, 2], low: [1, 1, 1, 1], close: [2, 2, 2, 2] }] } }] } };
  assert.deepEqual(C.lireYahoo(j, 2, 3000), [[900, 1, 2, 1, 2]]); assert.deepEqual(C.fusionner([[1], [2]], [[2], [3]]), [[1], [2], [3]]);
});
test('sortie au marché : le glissement est compté ; sans frais, rien ne change', () => {
  const p = M.ouvrir({ sens: 1, entree: 100, stop: 90, frais: { spread: 0, glisse: 1, com: 0 }, t: 0 }); M.cloturer(p, 110, 1); pres(p.resultatR, 0.9);
  const q = M.activer({ sens: 1, type: 'limite', prix: 95, stop: 90 }, [0, 100, 101, 94, 96]); assert.equal(q.frais, undefined);
});
test('compte simulé : réglages figés au départ, limite touchée pendant un trade', () => {
  const d = { debut: 1, objectif: 10, reg: { risque: 0.3, pfJour: 5, pfTotal: 1 } }, t = [{ r: -3, passage: 1, defi: 1 }, { r: -0.33, passage: 2, defi: 1, limite: true }];
  assert.equal(P.etatDefi(t, d, { risque: 0.1, pfJour: 5, pfTotal: 10 }, 2).etat, 'perdu');
});
