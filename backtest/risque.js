// Gestion du risque du bureau : coupe-circuit du jour (le CEO refuse un nouveau trade) et test de solidité (Monte Carlo).
// Fonctions pures. Tests : node --test tests/risque.test.js
(function (racine) {
  // Réglages communs (clé bt.reglages.v1). pfOk = Kendji a remplacé les limites de propfirm par les siennes.
  const DEFAUTS = { capital: 10000, risque: 1, stopJour: 2, pfJour: 5, pfTotal: 10, pfOk: false, capitalOk: false };
  const positif = (x, d) => (Number.isFinite(+x) && +x > 0 ? +x : d);
  function reglages(r) {
    const o = r || {}, out = { pfOk: !!o.pfOk, capitalOk: !!o.capitalOk };
    for (const k of ['capital', 'risque', 'stopJour', 'pfJour', 'pfTotal']) out[k] = positif(o[k], DEFAUTS[k]);
    return out;
  }

  // Résultat d'une fiche en R. Trade encore ouvert : pas de résultat. Si Kendji a indiqué son vrai capital, l'argent perdu
  // compte d'abord (une position trop grosse coûte plus de 1 R). Sinon : résultat en R, puis argent, puis issue selon les règles.
  function resultatFiche(e, reg) {
    const pnl = e.reel && e.reel.pnl != null ? +e.reel.pnl : null, ouvert = !!(e.reel && e.reel.statut === 'ouvert');
    const argent = pnl != null && !ouvert ? pnl / (reg.capital * reg.risque / 100) : null;
    if (argent != null && reg.capitalOk) return { r: argent, estime: false };
    if (e.resultatPerso != null) return { r: +e.resultatPerso, estime: false };
    if (ouvert) return null;
    if (argent != null) return { r: argent, estime: true };
    if (e.resultatRegles != null) return { r: +e.resultatRegles, estime: true };
    return null;
  }
  // Une perte compte le jour où le trade est fermé
  const jourFiche = (e) => { const f = e.reel && String(e.reel.fermeture || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(f) ? f : e.date; };

  // La capture t (reel) montre-t-elle le trade déjà noté dans la fiche ? Dans le doute, on fait deux fiches :
  // mieux vaut compter une perte en double (corrigeable) que l'effacer.
  function memeTrade(fiche, t, sens) {
    const x = fiche.reel, heure = (v) => (String(v || '').length >= 16 ? String(v).slice(0, 16) : null);
    if (!x) {
      if (fiche.resultatPerso == null) return true; // fiche d'un check-up, pas encore remplie
      if (t.entree != null && t.stop != null && t.sortie != null && t.entree !== t.stop) return Math.abs((t.sortie - t.entree) * sens / Math.abs(t.entree - t.stop) - fiche.resultatPerso) <= 0.2;
      return t.pnl != null ? Math.sign(t.pnl) === Math.sign(fiche.resultatPerso) : false;
    }
    if (heure(x.ouverture) && heure(t.ouverture)) return heure(x.ouverture) === heure(t.ouverture);
    if (x.entree != null && t.entree != null) return Math.abs(x.entree - t.entree) <= Math.abs(x.entree) * 1e-4;
    if (x.statut === 'ouvert') return true;
    if (x.pnl != null && t.pnl != null) return x.pnl === t.pnl;
    return x.pnl == null && x.sortie == null && fiche.resultatPerso == null;
  }

  // Où en est la journée ? journal = fiches de Ronda (journal.trading.v1)
  function etatJour(journal, date, brut) {
    const reg = reglages(brut), jour = (journal || []).filter((e) => jourFiche(e) === date);
    const pris = jour.filter((e) => e.pris), connus = pris.map((e) => resultatFiche(e, reg)).filter(Boolean);
    const r = connus.reduce((s, x) => s + x.r, 0);
    const limite = Math.min(reg.stopJour, reg.pfJour / reg.risque); // la plus stricte des deux
    return { r, n: pris.length, estimes: connus.filter((x) => x.estime).length, sansResultat: pris.length - connus.length,
      aPreciser: jour.filter((e) => e.pris == null).length, limite, reste: Math.max(0, limite + r),
      bloque: r <= -limite + 1e-9, // un trade de plus, perdu à 1R, dépasserait-il la limite ?
      depasserait: r - 1 < -limite - 1e-9 && r > -limite + 1e-9, reg };
  }

  const nb = (x, d = 2) => Number(x).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: d });
  const enR = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${nb(Math.abs(x))} R`;
  function texteJour(e) {
    const l = [];
    if (e.bloque) l.push(`⛔ COUPE-CIRCUIT · ${enR(e.r)} aujourd’hui, ta limite est de −${nb(e.limite)} R.`, 'Pas de nouveau check-up d’entrée avant demain. Ferme MT5, on analysera à froid.', 'Si une fiche est fausse, corrige-la dans le journal de Ronda.');
    else {
      l.push(`🛡 Aujourd’hui : ${enR(e.r)} sur ${e.n} trade${e.n > 1 ? 's' : ''} pris. Il te reste ${nb(e.reste)} R avant ta limite de −${nb(e.limite)} R.`);
      if (e.depasserait) l.push(`⚠️ Un trade perdu à 1 R dépasserait ta limite. Si tu en prends un, ne risque pas plus de ${nb(Math.floor(e.reste * 10) / 10, 1)} R.`);
    }
    if (e.sansResultat) l.push(`❓ ${e.sansResultat} trade(s) pris sans résultat : donne-les à Ronda, je ne peux pas les compter.`);
    if (e.aPreciser) l.push(`❓ ${e.aPreciser} fiche(s) du jour où tu n’as pas dit si tu as pris le trade.`);
    if (e.estimes) l.push(`ℹ️ ${e.estimes} résultat(s) estimé(s), pas saisis par toi.`);
    return l.join('\n');
  }

  function hasard(graine) { let s = graine >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const courbeDe = (rs) => { let c = 0; return [0, ...rs.map((r) => (c += r))]; };
  function pireBaisse(rs) { let c = 0, pic = 0, d = 0; for (const r of rs) { c += r; if (c > pic) pic = c; if (pic - c > d) d = pic - c; } return d; }

  // Mélange l'ordre des trades `tirages` fois et mesure la pire baisse de chaque ordre
  function solidite(rs, brut, { tirages = 5000, graine = 1, garder = 40 } = {}) {
    if (!rs || rs.length < 10) return { insuffisant: true, n: rs ? rs.length : 0 };
    const reg = reglages(brut), al = hasard(graine), dd = [], courbes = []; let pire = null;
    for (let q = 0; q < tirages; q++) {
      const a = rs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(al() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      const d = pireBaisse(a); dd.push(d);
      if (q < garder) courbes.push(courbeDe(a));
      if (!pire || d > pire.d) pire = { d, ordre: a };
    }
    const limiteR = reg.pfTotal / reg.risque, touche = dd.filter((d) => d >= limiteR - 1e-9).length / tirages;
    dd.sort((x, y) => x - y);
    const c95 = dd[Math.min(tirages - 1, Math.floor(tirages * 0.95))];
    let risqueMax = c95 > 0 ? Math.floor(reg.pfTotal / c95 * 20) / 20 : null; // % par trade pour que 95 % des ordres restent SOUS la limite
    if (risqueMax && risqueMax * c95 >= reg.pfTotal - 1e-9) risqueMax = Math.round((risqueMax - 0.05) * 20) / 20;
    return { n: rs.length, total: rs.reduce((s, x) => s + x, 0), reelle: pireBaisse(rs), mediane: dd[Math.floor(tirages / 2)], c95, pire: pire.d,
      limiteR, touche, risqueMax,
      courbe: courbeDe(rs), courbes, courbePire: courbeDe(pire.ordre), reg };
  }

  const api = { DEFAUTS, reglages, resultatFiche, memeTrade, etatJour, texteJour, solidite, pireBaisse, enR, nb };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.Risque = api;
})(typeof window !== 'undefined' ? window : globalThis);
