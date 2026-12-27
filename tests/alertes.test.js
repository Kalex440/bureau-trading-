// Tests des alertes Telegram : node --test tests/alertes.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { evenementsOPR, resumeCheckup, ACTIFS } = require('../alertes/alertes.js');

const T1830 = Date.UTC(2026, 11, 1, 14, 30) / 1000;
const b = (k, o, h, l, c) => [T1830 + k * 900, o, h, l, c];
const US30 = ACTIFS[0];
// 60 bougies avant 18h30 pour que les tendances soient calculables
const avant = Array.from({ length: 60 }, (_, k) => b(k - 60, 100, 101, 99, 100));

test('étapes OPR envoyées une seule fois chacune', () => {
  const bars = [...avant, b(0, 100, 110, 100, 105), b(1, 105, 114, 104, 113), b(2, 113, 115, 109, 112)];
  const ev = evenementsOPR(US30, bars, '2026-12-01', new Set());
  assert.deepEqual(ev.map((e) => e.cle.split(':').slice(2).join(':')), ['rect', 'cassure:1', 'signal']);
  assert.match(ev[2].texte, /d’ACHAT/); assert.match(ev[2].texte, /Stop 109,00/); assert.match(ev[2].texte, /Pas un conseil financier/);
  // deuxième passage : rien de nouveau
  assert.equal(evenementsOPR(US30, bars, '2026-12-01', new Set(ev.map((e) => e.cle))).length, 0);
});

test('suite du signal : TP1 puis TP2 annoncés', () => {
  const bars = [...avant, b(0, 100, 110, 100, 105), b(1, 105, 114, 104, 113), b(2, 113, 115, 109, 112), b(3, 112, 116, 111, 115), b(4, 115, 119, 114, 118)];
  const ev = evenementsOPR(US30, bars, '2026-12-01', new Set());
  assert.deepEqual(ev.slice(-2).map((e) => e.texte.includes('🎯')), [true, true]);
});

test('avant 18h30 : aucun message OPR', () => {
  assert.equal(evenementsOPR(US30, avant, '2026-12-01', new Set()).length, 0);
});

test('résumé du check-up avec un actif en erreur', () => {
  const t = resumeCheckup({ US30: { bars: avant }, US100: { erreur: 'limite atteinte' } }, '2026-12-01');
  assert.match(t, /Check-up de 16h45/); assert.match(t, /US100 : limite atteinte/); assert.match(t, /USD\/JPY : non chargé/);
});

test('calendrier : agenda de la soirée et alerte 15 min avant une annonce forte', () => {
  const { agendaSoir, alertesNews } = require('../alertes/alertes.js'), C = require('../news/calendrier.js');
  const now = Math.floor(Date.now() / 1000);
  const ev = C.fusionner([], [
    { t: now + 10 * 60, dev: 'USD', titre: 'Non-Farm Employment Change', impact: 3, prevision: '150K', precedent: '120K' },
    { t: now + 2 * 3600, dev: 'EUR', titre: 'German ZEW', impact: 2, prevision: '', precedent: '' },
    { t: now + 3600, dev: 'AUD', titre: 'Cash Rate', impact: 3, prevision: '', precedent: '' }]);
  const cal = { debut: now - 3600, fin: now + 86400, evenements: ev };
  const a = agendaSoir(cal, now).join('\n');
  assert.match(a, /Non-Farm Employment Change · prév\. 150K · préc\. 120K/); assert.match(a, /German ZEW/); assert.doesNotMatch(a, /Cash Rate/);
  const deja = new Set(), m = alertesNews(cal, '2026-12-28', deja);
  assert.equal(m.length, 1); assert.match(m[0].texte, /Annonce dans 10 min/);
  m[0].cles.forEach((k) => deja.add(k)); assert.equal(alertesNews(cal, '2026-12-28', deja).length, 0); // une seule fois
  assert.deepEqual(agendaSoir({ evenements: [] }, now), []);
});

test('image du check-up : synthèse et résumé rapide de tous les actifs', () => {
  const { svgCheckup } = require('../alertes/graphique.js');
  const serie = (pas) => Array.from({ length: 900 }, (_, k) => { const p = 100 + k * pas; return b(k - 900, p, p + 0.02, p - 0.02, p); });
  const svg = svgCheckup(ACTIFS, { US30: { bars: serie(0) }, US100: { bars: serie(0.05) }, EURUSD: { bars: serie(-0.05) }, USDCAD: { erreur: 'limite <atteinte>' } }, '2026-12-28');
  assert.match(svg, /Point des marchés – 28\/12\/2026 à 16h45/);
  for (const a of ACTIFS) assert.ok(svg.includes(a.nom), a.nom);
  assert.equal(svg.match(/>3\/3</g).length, 3); // US100, EUR/USD et la légende
  assert.match(svg, />partagée</); assert.match(svg, /limite &lt;atteinte&gt;/); assert.match(svg, /non chargé/);
  assert.doesNotMatch(svg, /NaN|undefined/);
});
