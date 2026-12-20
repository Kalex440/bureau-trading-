// Moteur de la salle d'analyse : fonctions pures qui appliquent les règles de Kendji à de vraies bougies.
// Bougie = [heureUTC en secondes, ouverture, plus haut, plus bas, clôture], de la plus ancienne à la plus récente.
(function (racine) {
  const M = racine.BTMoteur || (typeof require !== 'undefined' ? require('./moteur.js') : null);
  const MIN_REF = 18 * 60 + 30, ATTENTE_MAX = 16; // comme le bot OPR : 16 bougies max pour la cassure puis le pullback

  // Regroupe des bougies de 15 min en bougies de `minutes` (60 = H1, 240 = H4), alignées sur l'heure UTC
  function regrouper(bars, minutes) {
    const pas = minutes * 60, out = [];
    for (const [t, o, h, l, c] of bars) {
      const d = Math.floor(t / pas) * pas, der = out[out.length - 1];
      if (der && der[0] === d) { der[2] = Math.max(der[2], h); der[3] = Math.min(der[3], l); der[4] = c; } else out.push([d, o, h, l, c]);
    }
    return out;
  }

  function ema(valeurs, n) {
    const k = 2 / (n + 1); let e = null; const out = [];
    for (const v of valeurs) { e = e === null ? v : v * k + e * (1 - k); out.push(e); }
    return out;
  }

  // Tendance : hausse si clôture > EMA20 > EMA50, baisse si clôture < EMA20 < EMA50, sinon neutre
  function tendance(bars) {
    if (bars.length < 50) return { sens: 0, mot: 'pas assez de données' };
    const c = bars.map((b) => b[4]), e20 = ema(c, 20), e50 = ema(c, 50), i = c.length - 1;
    const sens = c[i] > e20[i] && e20[i] > e50[i] ? 1 : c[i] < e20[i] && e20[i] < e50[i] ? -1 : 0;
    return { sens, mot: sens > 0 ? 'haussière' : sens < 0 ? 'baissière' : 'sans direction nette', ema20: e20[i], ema50: e50[i], prix: c[i] };
  }

  function atr(bars, n = 14) {
    if (bars.length < n + 1) return null;
    const tr = bars.slice(1).map((b, i) => Math.max(b[2] - b[3], Math.abs(b[2] - bars[i][4]), Math.abs(b[3] - bars[i][4])));
    const recent = tr.slice(-n).reduce((s, x) => s + x, 0) / n, moyen = tr.slice(-n * 10).reduce((s, x) => s + x, 0) / Math.min(tr.length, n * 10);
    return { valeur: recent, ratio: recent / moyen };
  }

  // Plus haut / plus bas de la veille (journée de La Réunion) par rapport à la dernière bougie
  function veille(bars) {
    if (!bars.length) return null;
    const auj = M.heureLocale(bars[bars.length - 1][0]).date;
    const avant = bars.filter((b) => M.heureLocale(b[0]).date < auj);
    if (!avant.length) return null;
    const jour = M.heureLocale(avant[avant.length - 1][0]).date, j = avant.filter((b) => M.heureLocale(b[0]).date === jour);
    return { date: jour, haut: Math.max(...j.map((b) => b[2])), bas: Math.min(...j.map((b) => b[3])) };
  }

  // Les trois unités de temps de la méthode de Kendji, calculées à partir des bougies de 15 min
  function confluence(bars15) {
    const t = { H4: tendance(regrouper(bars15, 240)), H1: tendance(regrouper(bars15, 60)), M15: tendance(bars15) };
    const sens = [t.H4.sens, t.H1.sens, t.M15.sens], hausse = sens.filter((s) => s > 0).length, baisse = sens.filter((s) => s < 0).length;
    const dir = hausse > baisse ? 1 : baisse > hausse ? -1 : 0;
    return { ...t, dir, score: Math.max(hausse, baisse), alignees: hausse === 3 || baisse === 3 };
  }

  // OPR du jour selon les règles du bot : rectangle de 18h30, clôture hors du rectangle, plan B,
  // pullback qui touche le bord cassé et clôture du bon côté (rejet). Stop derrière la bougie de rejet, TP1 1R, TP2 2R.
  function opr(bars, date) {
    const iRef = bars.findIndex((b) => { const l = M.heureLocale(b[0]); return l.date === date && l.min === MIN_REF; });
    if (iRef < 0) return { phase: 'attente', texte: 'La bougie de 18h30 n’est pas encore clôturée.' };
    const ref = bars[iRef], rect = { haut: ref[2], bas: ref[3], hauteur: ref[2] - ref[3] };
    const heure = (i) => M.texteHeure(M.heureLocale(bars[i][0] + 900).min);
    const res = { rect, iRef, phase: 'cassure', texte: 'Rectangle tracé : attends une clôture en dehors.', planB: false };
    let dir = 0, iCassure = -1, iSignal = -1;
    for (let i = iRef + 1; i < bars.length && i <= iRef + ATTENTE_MAX * 2; i++) {
      const c = bars[i][4];
      if (!dir) {
        if (c > rect.haut || c < rect.bas) { dir = c > rect.haut ? 1 : -1; iCassure = i; res.cassure = { sens: dir, heure: heure(i), i }; }
        else if (i - iRef >= ATTENTE_MAX) { res.phase = 'rien'; res.texte = 'Pas de cassure nette : pas de trade aujourd’hui selon tes règles.'; return res; }
        continue;
      }
      // plan B : clôture de l'autre côté du rectangle avant le pullback
      if (dir > 0 ? c < rect.bas : c > rect.haut) { dir = -dir; iCassure = i; res.planB = true; res.cassure = { sens: dir, heure: heure(i), i }; continue; }
      const [, , h, l] = bars[i], bord = dir > 0 ? rect.haut : rect.bas;
      const touche = dir > 0 ? l <= bord : h >= bord, rejet = dir > 0 ? c > bord : c < bord;
      if (touche && rejet) { iSignal = i; break; }
      if (i - iCassure >= ATTENTE_MAX) { res.phase = 'rien'; res.texte = 'Cassure sans pullback propre : pas de trade aujourd’hui selon tes règles.'; return res; }
    }
    if (!dir) return res;
    if (iSignal < 0) { res.phase = 'pullback'; res.texte = `Cassure du ${dir > 0 ? 'haut' : 'bas'} à ${res.cassure.heure}${res.planB ? ' (plan B)' : ''} : attends le retour sur le bord avec une bougie de rejet.`; return res; }
    const b = bars[iSignal], entree = b[4], stop = dir > 0 ? b[3] : b[2], R = Math.abs(entree - stop) || rect.hauteur / 2;
    const sig = { sens: dir, heure: heure(iSignal), i: iSignal, entree, stop: entree - dir * R, tp1: entree + dir * R, tp2: entree + dir * 2 * R, risque: R };
    res.signal = sig; res.phase = 'signal';
    // Que s'est-il passé depuis ? (même règle prudente que la salle de backtest)
    const pos = M.ouvrir({ sens: dir, entree, stop: sig.stop });
    for (let i = iSignal + 1; i < bars.length && !pos.ferme; i++) M.avancer(pos, bars[i]);
    sig.suite = pos.evenements.map((e) => ({ type: e.type, heure: M.texteHeure(M.heureLocale(e.t + 900).min), r: e.r, t: e.t, prix: e.prix }));
    sig.termine = !!pos.ferme; sig.resultatR = pos.resultatR;
    sig.latentR = M.latentR(pos, bars[bars.length - 1][4]);
    res.texte = `Signal ${dir > 0 ? 'd’achat' : 'de vente'} selon tes règles à ${sig.heure}${res.planB ? ' (plan B)' : ''}.`;
    return res;
  }

  // Synthèse : ce que disent les règles, sans jamais décider à la place de Kendji
  function verdict({ conf, oprRes }) {
    if (oprRes) {
      if (oprRes.phase === 'signal') {
        const s = oprRes.signal;
        if (s.termine) return { niveau: 'joue', texte: `Le signal du jour est déjà joué (${s.resultatR >= 0 ? '+' : ''}${s.resultatR.toFixed(2).replace('.', ',')} R).` };
        const avec = conf.H1.sens === s.sens && conf.H4.sens !== -s.sens;
        return avec ? { niveau: 'vert', texte: `Signal OPR ${s.sens > 0 ? 'à l’achat' : 'à la vente'}, dans le sens de la tendance H1.` }
          : { niveau: 'orange', texte: `Signal OPR ${s.sens > 0 ? 'à l’achat' : 'à la vente'}, mais contre la tendance H1 ou H4 : prudence.` };
      }
      if (oprRes.phase === 'rien') return { niveau: 'gris', texte: oprRes.texte };
      return { niveau: 'attente', texte: oprRes.texte };
    }
    if (conf.alignees) return { niveau: 'vert', texte: `H4, H1 et M15 sont alignés à la ${conf.dir > 0 ? 'hausse' : 'baisse'} : confluence complète.` };
    if (conf.score === 2 && conf.dir) return { niveau: 'orange', texte: `2 unités de temps sur 3 vont à la ${conf.dir > 0 ? 'hausse' : 'baisse'} : confluence partielle.` };
    return { niveau: 'gris', texte: 'Pas de confluence entre H4, H1 et M15 : rien à faire selon ta méthode.' };
  }

  // Tes règles OPR appliquées à la lettre sur toutes les séances disponibles (backtest automatique)
  function oprHistorique(bars) {
    const trades = [];
    for (const d of M.seances(bars)) { const r = opr(bars, d); if (r.phase === 'signal' && r.signal.termine) trades.push({ date: d, r: r.signal.resultatR, sens: r.signal.sens }); }
    return { ...M.statistiques(trades), seances: M.seances(bars).length, trades };
  }

  // Statistiques du journal de backtest pour un actif
  function backtestActif(journal, actif) { return M.statistiques(journal.filter((t) => t.actif === actif)); }

  // Réponse Twelve Data (time_series) → bougies. Les dates sont demandées en UTC.
  function lireTwelveData(json) {
    if (!json || json.status === 'error' || !Array.isArray(json.values)) throw new Error(json?.message || 'Réponse inattendue de Twelve Data');
    return json.values.map((v) => [Date.parse(v.datetime.replace(' ', 'T') + 'Z') / 1000, +v.open, +v.high, +v.low, +v.close])
      .filter((b) => b.every(Number.isFinite)).sort((a, b) => a[0] - b[0]);
  }

  const api = { oprHistorique, regrouper, ema, tendance, atr, veille, confluence, opr, verdict, backtestActif, lireTwelveData };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.ANMoteur = api;
})(typeof window !== 'undefined' ? window : globalThis);
