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
  assert.match(t, /Check-up de 17h45/); assert.match(t, /US100 : limite atteinte/); assert.match(t, /USD\/JPY : non chargé/);
});
