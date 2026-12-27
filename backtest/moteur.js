// Moteur de la salle de backtest : fonctions pures, sans affichage.
// Bougie = [heureUTC en secondes, ouverture, plus haut, plus bas, clôture].
(function (racine) {
  const DECALAGE_REUNION = 4 * 3600; // La Réunion : UTC+4 toute l'année

  // Heure de La Réunion d'une bougie : { date: 'AAAA-MM-JJ', min: minutes depuis minuit }
  function heureLocale(t) {
    const d = new Date((t + DECALAGE_REUNION) * 1000);
    return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
  const texteHeure = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}h${String(min % 60).padStart(2, '0')}`;

  // Jours qui ont une bougie de 18h30 (heure de La Réunion), du plus ancien au plus récent
  function seances(bars, minRef = 18 * 60 + 30) {
    const jours = [];
    for (const b of bars) { const l = heureLocale(b[0]); if (l.min === minRef && jours[jours.length - 1] !== l.date) jours.push(l.date); }
    return jours;
  }

  // Index de la dernière bougie déjà clôturée à l'heure de départ (par défaut 17h45 : début du check-up)
  function indexDepart(bars, date, minDepart = 17 * 60 + 45) {
    let idx = -1;
    for (let i = 0; i < bars.length; i++) {
      const l = heureLocale(bars[i][0]);
      if (l.date > date || (l.date === date && l.min + 15 > minDepart)) break;
      idx = i;
    }
    return Math.max(idx, 0);
  }

  // Rectangle OPR : plus haut et plus bas de la bougie de 18h30 du jour, seulement si elle est déjà clôturée
  function rectangle(bars, curseur, date, minRef = 18 * 60 + 30) {
    for (let i = 0; i <= curseur && i < bars.length; i++) {
      const l = heureLocale(bars[i][0]);
      if (l.date === date && l.min === minRef) return { i, haut: bars[i][2], bas: bars[i][3] };
    }
    return null;
  }

  // Ouvre une position au prix de clôture de la bougie visible.
  // gestion 'opr' : TP1 à 1R (moitié fermée, stop remonté à l'entrée), TP2 à 2R. gestion 'libre' : un seul objectif à objectifR.
  function ouvrir({ sens, entree, stop, gestion = 'opr', objectifR = 2, tp2R = 2, i, t }) {
    const risque = (entree - stop) * sens;
    if (!(risque > 0)) return { erreur: sens > 0 ? 'Pour un achat, le stop doit être sous le prix d’entrée.' : 'Pour une vente, le stop doit être au-dessus du prix d’entrée.' };
    const niv = (r) => entree + sens * r * risque;
    return { sens, entree, stopInitial: stop, stop, risque, gestion, i, t,
      objectifs: gestion === 'opr' ? [{ r: 1, prix: niv(1), part: 0.5 }, { r: tp2R, prix: niv(tp2R), part: 0.5 }] : [{ r: objectifR, prix: niv(objectifR), part: 1 }],
      restant: 1, resultatR: 0, evenements: [] };
  }

  const rDe = (pos, prix) => ((prix - pos.entree) * pos.sens) / pos.risque;

  // Fait vivre la position sur une nouvelle bougie. Si le stop et un objectif sont touchés dans la même bougie,
  // on compte le stop d'abord (on ne sait pas lequel est arrivé en premier : hypothèse prudente).
  function avancer(pos, bar) {
    const [t, , haut, bas] = bar; const ev = [];
    const touche = (prix, versLeHaut) => (versLeHaut ? haut >= prix : bas <= prix);
    if (touche(pos.stop, pos.sens < 0)) {
      const r = rDe(pos, pos.stop) * pos.restant; pos.resultatR += r;
      ev.push({ t, type: pos.stop === pos.entree ? 'stop à l’entrée' : 'stop', prix: pos.stop, r }); pos.restant = 0;
    } else {
      for (const o of pos.objectifs) {
        if (o.atteint || !touche(o.prix, pos.sens > 0)) continue;
        o.atteint = true; const r = o.r * o.part; pos.resultatR += r; pos.restant = Math.max(0, pos.restant - o.part);
        ev.push({ t, type: `objectif ${o.r}R`, prix: o.prix, r });
        if (pos.gestion === 'opr' && o.r === 1) pos.stop = pos.entree; // TP1 sécurisé : stop à l'entrée
      }
    }
    pos.evenements.push(...ev);
    pos.ferme = pos.restant <= 1e-9;
    return ev;
  }

  // Clôture manuelle de ce qui reste au prix donné
  function cloturer(pos, prix, t) {
    if (pos.ferme) return;
    const r = rDe(pos, prix) * pos.restant; pos.resultatR += r;
    pos.evenements.push({ t, type: 'clôture manuelle', prix, r }); pos.restant = 0; pos.ferme = true;
  }

  // Résultat en cours (R réalisés + R latents sur la part restante)
  const latentR = (pos, prix) => pos.resultatR + (pos.ferme ? 0 : rDe(pos, prix) * pos.restant);

  function statistiques(trades) {
    const rs = trades.map((x) => x.r);
    let cumul = 0, pic = 0, dd = 0, serie = 0, pireSerie = 0; const courbe = [0];
    for (const r of rs) {
      cumul += r; courbe.push(cumul); pic = Math.max(pic, cumul); dd = Math.max(dd, pic - cumul);
      serie = r < 0 ? serie + 1 : 0; pireSerie = Math.max(pireSerie, serie);
    }
    const gagnants = rs.filter((r) => r > 0), perdants = rs.filter((r) => r < 0);
    const somme = (a) => a.reduce((s, x) => s + x, 0);
    return { n: rs.length, gagnants: gagnants.length, perdants: perdants.length, nuls: rs.length - gagnants.length - perdants.length,
      reussite: rs.length ? gagnants.length / rs.length : null, totalR: cumul, moyenneR: rs.length ? cumul / rs.length : null,
      facteurProfit: perdants.length ? somme(gagnants) / -somme(perdants) : null, drawdownR: dd, pireSerie, courbe };
  }

  // Import d'un export MT5 (Symbole > Barres > Exporter, ou historique enregistré) en bougies UTC.
  // decalageServeur : heures d'avance du serveur du courtier sur UTC (souvent +2 l'hiver, +3 l'été).
  function lireMT5(texte, decalageServeur = 2) {
    const bars = [];
    for (const ligne of texte.split(/\r?\n/)) {
      const m = ligne.match(/(\d{4})[.\-/](\d{2})[.\-/](\d{2})[\s,;\t]+(\d{1,2}):(\d{2})(?::(\d{2}))?[\s,;\t]+([-\d.]+)[\s,;\t]+([-\d.]+)[\s,;\t]+([-\d.]+)[\s,;\t]+([-\d.]+)/);
      if (!m) continue;
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000 - decalageServeur * 3600;
      const [o, h, l, c] = [m[7], m[8], m[9], m[10]].map(Number);
      if ([o, h, l, c].every(Number.isFinite)) bars.push([t, o, h, l, c]);
    }
    bars.sort((a, b) => a[0] - b[0]);
    return bars;
  }

  const api = { heureLocale, texteHeure, seances, indexDepart, rectangle, ouvrir, avancer, cloturer, latentR, rDe, statistiques, lireMT5 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.BTMoteur = api;
})(typeof window !== 'undefined' ? window : globalThis);
