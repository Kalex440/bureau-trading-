// Tests du discours du Pont : node --test tests/discours.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../pont/discours.js');

const vendredi = new Date(2026, 11, 18, 20, 5); // vendredi 18 déc. 2026, 20h05 (heure locale)

test('semaine ISO et lundi de la semaine', () => {
  assert.equal(P.semaineISO(new Date(2026, 11, 18)), 51);
  assert.equal(P.semaineISO(new Date(2026, 0, 1)), 1);
  const l = P.lundi(vendredi); assert.equal(l.getDay(), 1); assert.equal(l.getDate(), 14);
});

test('bilan : seulement les trades de la semaine en cours', () => {
  const j = [{ id: new Date(2026, 11, 10).getTime(), r: 5 }, { id: new Date(2026, 11, 15, 18).getTime(), r: 2 }, { id: new Date(2026, 11, 16, 18).getTime(), r: -1 }, { id: new Date(2026, 11, 17, 18).getTime(), r: 1.5 }];
  const b = P.bilanSemaine(j, vendredi);
  assert.deepEqual(b, { n: 3, gagnants: 2, perdants: 1, totalR: 2.5, meilleur: 2 });
});

test('discours d’une bonne semaine : félicitations et mise en garde', () => {
  const d = P.discours({ semaine: 51, bilan: { n: 4, gagnants: 3, perdants: 1, totalR: 3.5, meilleur: 2 } });
  const t = d.phrases.join(' ');
  assert.match(t, /\+3,5 R/);
  assert.match(t, /discipline/);
  assert.match(t, /conseil financier/);
});

test('discours d’une mauvaise semaine : motivant, sans reproche', () => {
  const t = P.discours({ semaine: 51, bilan: { n: 3, gagnants: 1, perdants: 2, totalR: -2, meilleur: 1 } }).phrases.join(' ');
  assert.match(t, /−2 R/);
  assert.match(t, /perte contrôlée/);
});

test('semaine sans trade et leçon qui change chaque semaine', () => {
  const a = P.discours({ semaine: 10 }), b = P.discours({ semaine: 11 });
  assert.match(a.phrases.join(' '), /aucun trade/);
  assert.notEqual(a.lecon, b.lecon);
  assert.equal(P.LECONS.length >= 15, true);
});

test('chiffres des leçons vérifiés', () => {
  assert.ok(Math.abs((1 - 0.99 ** 10) * 100 - 9.6) < 0.05); // dix pertes à 1 %
  assert.ok((1 - 0.9 ** 10) * 100 > 65); // dix pertes à 10 %
  assert.ok(Math.abs(1000 * 1.07 ** 10 - 1967) < 1 && Math.abs(1000 * 1.07 ** 20 - 3870) < 1); // intérêts composés
  assert.ok(Math.abs((1 - 1 / 1.02 ** 10) * 100 - 18) < 0.1); // inflation 2 % sur 10 ans
  assert.ok(Math.abs(0.4 * 2 - 0.6 * 1 - 0.2) < 1e-9); // espérance
  assert.equal(50 / (25 * 10), 0.2); // taille de position
  assert.ok(Math.abs(1 / 0.9 - 1 - 0.111) < 0.001 && Math.abs(1 / 0.75 - 1 - 0.333) < 0.001); // drawdown
});

test('prochaine réunion : vendredi 20h00, en cours jusqu’à 20h30', () => {
  assert.equal(P.prochaineReunion(vendredi).enCours, true);
  const mercredi = new Date(2026, 11, 16, 10); const r = P.prochaineReunion(mercredi);
  assert.equal(r.enCours, false); assert.equal(r.date.getDay(), 5); assert.equal(r.date.getHours(), 20);
  const apres = P.prochaineReunion(new Date(2026, 11, 18, 21)); assert.equal(apres.date.getDate(), 25);
});
