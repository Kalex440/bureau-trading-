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

  // Ouverture de New York (9h30 là-bas) à l'heure de La Réunion : 18h30 l'hiver, 17h30 quand les États-Unis sont à l'heure d'été
  const fNY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' }), cacheNY = {};
  const ete = (date) => (cacheNY[date] ??= +fNY.format(new Date(`${date}T16:00:00Z`)) % 24 === 12);
  const ouvertureNY = (date) => (ete(date) ? 17 * 60 + 30 : 18 * 60 + 30);

  // Jours qui ont une bougie de 18h30 (heure de La Réunion), du plus ancien au plus récent
  function seances(bars, minRef = 18 * 60 + 30) {
    const jours = [];
    for (const b of bars) { const l = heureLocale(b[0]); if (l.min === (typeof minRef === 'function' ? minRef(l.date) : minRef) && jours[jours.length - 1] !== l.date) jours.push(l.date); }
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
    for (let i = Math.min(curseur, bars.length - 1); i >= 0; i--) { // à rebours : rapide même avec des années d'historique
      const l = heureLocale(bars[i][0]); if (l.date < date) break;
      if (l.date === date && l.min === minRef) return { i, haut: bars[i][2], bas: bars[i][3] };
    }
    return null;
  }

  // Ouvre une position au prix de clôture de la bougie visible.
  // gestion 'opr' : TP1 à 1R (moitié fermée, stop remonté à l'entrée), TP2 à 2R. gestion 'libre' : un seul objectif à objectifR.
  // frais (facultatif, en unités de prix) : { spread, glisse, com }. Les bougies sont au prix vendeur (bid), comme dans MT5 :
  // un achat entre à bid + spread et sort au bid ; une vente entre au bid et sort à bid + spread.
  function ouvrir({ sens, entree, stop, gestion = 'opr', objectifR = 2, tp2R = 2, i, t, frais }) {
    const risque = (entree - stop) * sens;
    if (!(risque > 0)) return { erreur: sens > 0 ? 'Pour un achat, le stop doit être sous le prix d’entrée.' : 'Pour une vente, le stop doit être au-dessus du prix d’entrée.' };
    const niv = (r) => entree + sens * r * risque;
    return { sens, entree, stopInitial: stop, stop, risque, gestion, i, t,
      objectifs: gestion === 'opr' ? [{ r: 1, prix: niv(1), part: 0.5 }, { r: tp2R, prix: niv(tp2R), part: 0.5 }] : [{ r: objectifR, prix: niv(objectifR), part: 1 }],
      restant: 1, resultatR: frais ? -frais.com / risque : 0, evenements: [],
      ...(frais ? { frais, fraisR: (frais.com + frais.spread) / risque } : {}) };
  }

  const rDe = (pos, prix) => ((prix - pos.entree) * pos.sens) / pos.risque;

  // Fait vivre la position sur une nouvelle bougie. Si le stop et un objectif sont touchés dans la même bougie,
  // on compte le stop d'abord (on ne sait pas lequel est arrivé en premier : hypothèse prudente).
  function avancer(pos, bar) {
    const [t, , haut, bas] = bar; const ev = [];
    const F = pos.frais, ecart = F && pos.sens < 0 ? F.spread : 0; // une vente se referme au prix acheteur
    const touche = (prix, versLeHaut) => (versLeHaut ? haut + ecart >= prix : bas + ecart <= prix);
    if (touche(pos.stop, pos.sens < 0)) {
      // avec les frais : si le marché ouvre au-delà du stop, on sort à l'ouverture (trou de cotation), plus le glissement
      const sortie = F ? (pos.sens > 0 ? Math.min(pos.stop, bar[1]) : Math.max(pos.stop, bar[1] + ecart)) - pos.sens * F.glisse : pos.stop;
      if (F) pos.fraisR += F.glisse / pos.risque * pos.restant;
      const r = rDe(pos, sortie) * pos.restant; pos.resultatR += r;
      ev.push({ t, type: pos.stop === pos.entree ? 'stop à l’entrée' : 'stop', prix: sortie, r }); pos.restant = 0;
    } else {
      for (const o of pos.objectifs) {
        if (o.atteint || o.pause || !touche(o.prix, pos.sens > 0)) continue;
        o.atteint = true; const r = (o.rExact ?? o.r) * o.part; pos.resultatR += r; pos.restant = Math.max(0, pos.restant - o.part);
        ev.push({ t, type: `objectif ${o.r}R`, prix: o.prix, r });
        if (pos.gestion === 'opr' && o === pos.objectifs[0] && (pos.entree - pos.stop) * pos.sens > 0) pos.stop = pos.entree; // TP1 sécurisé : stop à l'entrée
      }
    }
    pos.evenements.push(...ev);
    pos.ferme = pos.restant <= 1e-9;
    return ev;
  }

  // Ordre au marché, à la clôture de la bougie visible, frais compris
  const entreeMarche = (sens, prix, F) => (F ? prix + (sens > 0 ? F.spread + F.glisse : -F.glisse) : prix);

  // Ordre en attente : { sens, type: 'limite' | 'stop', prix, stop, … }. Renvoie la position si la bougie l'a déclenché, sinon null.
  // On ne connaît pas le trajet dans la bougie : si elle touche aussi le stop, il est compté ; un objectif, lui, ne l'est jamais.
  function activer(ordre, bar, i) {
    const F = ordre.frais || { spread: 0, glisse: 0, com: 0 }, { sens, prix } = ordre, e = sens > 0 ? F.spread : 0;
    const [t, o, h, b] = bar, ouv = o + e, haut = h + e, bas = b + e; let entree;
    if (ordre.type === 'limite') { if (sens > 0 ? bas > prix : haut < prix) return null; entree = sens > 0 ? Math.min(prix, ouv) : Math.max(prix, ouv); }
    else { if (sens > 0 ? haut < prix : bas > prix) return null; entree = (sens > 0 ? Math.max(prix, ouv) : Math.min(prix, ouv)) + sens * F.glisse; }
    const pos = ouvrir({ ...ordre, entree, i, t }); if (pos.erreur) return pos;
    if (ordre.type === 'stop' && ordre.frais) pos.fraisR += F.glisse / pos.risque;
    const x = sens < 0 ? F.spread : 0; if (sens > 0 ? b > pos.stop : h + x < pos.stop) return pos;
    pos.objectifs.forEach((q) => { q.pause = true; }); avancer(pos, [t, entree - x, h, b, bar[4]]); return pos;
  }
  // Un ordre doit être du bon côté du prix actuel, et son stop du bon côté de l'ordre
  function erreurOrdre({ sens, type, prix, stop }, bid, spread = 0) {
    const actuel = bid + (sens > 0 ? spread : 0), dessous = prix < actuel;
    if (!Number.isFinite(prix)) return 'Indique le prix de ton ordre.';
    if ((sens > 0) === (type === 'limite') ? !dessous : !(prix > actuel)) return `Un ${sens > 0 ? 'achat' : 'ordre de vente'} ${type} se place ${(sens > 0) === (type === 'limite') ? 'sous' : 'au-dessus du'} ${(sens > 0) === (type === 'limite') ? 'le prix actuel' : 'prix actuel'}.`;
    if (!((prix - stop) * sens > 0)) return sens > 0 ? 'Pour un achat, le stop doit être sous le prix d’entrée.' : 'Pour une vente, le stop doit être au-dessus du prix d’entrée.';
    return null;
  }
  // Déplace le stop (jamais au-delà du prix actuel). Le risque de départ, donc le R, ne change pas.
  function deplacerStop(pos, prix, bid) {
    const sortie = bid + (pos.sens < 0 && pos.frais ? pos.frais.spread : 0);
    if (!((sortie - prix) * pos.sens > 0)) return 'Le stop doit rester du bon côté du prix actuel.';
    if ((pos.stop - prix) * pos.sens > 1e-9) pos.stopElargi = true;
    pos.stop = prix; return null;
  }
  function deplacerObjectif(pos, k, prix) {
    const r = rDe(pos, prix), o = pos.objectifs[k], av = pos.objectifs[k - 1], ap = pos.objectifs[k + 1];
    if (!o || o.atteint || !(r > 0) || (av && r <= av.r) || (ap && r >= ap.r)) return 'Cet objectif doit rester au-delà de l’entrée, et dans l’ordre.';
    o.prix = prix; o.r = Math.round(r * 100) / 100; o.rExact = r; return null;
  }

  // Clôture manuelle de ce qui reste au prix donné
  function cloturer(pos, prix, t, type = 'clôture manuelle') {
    if (pos.ferme) return;
    if (pos.frais && pos.sens < 0) prix += pos.frais.spread;
    if (pos.frais && type !== 'limite du compte') { prix -= pos.sens * pos.frais.glisse; pos.fraisR += pos.frais.glisse / pos.risque * pos.restant; } // sortie au marché
    const r = rDe(pos, prix) * pos.restant; pos.resultatR += r;
    pos.evenements.push({ t, type, prix, r }); pos.restant = 0; pos.ferme = true;
  }

  // Résultat en cours (R réalisés + R latents sur la part restante)
  const latentR = (pos, prix) => pos.resultatR + (pos.ferme ? 0 : rDe(pos, prix + (pos.frais && pos.sens < 0 ? pos.frais.spread : 0)) * pos.restant);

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
  // decalageServeur : heures d'avance du serveur du courtier sur UTC, ou 'auto' : +2 l'hiver et +3 l'été, aux dates de New York.
  function lireMT5(texte, decalageServeur = 2) {
    const bars = [];
    for (const ligne of texte.split(/\r?\n/)) {
      const m = ligne.match(/(\d{4})[.\-/](\d{2})[.\-/](\d{2})[\s,;\t]+(\d{1,2}):(\d{2})(?::(\d{2}))?[\s,;\t]+([-\d.]+)[\s,;\t]+([-\d.]+)[\s,;\t]+([-\d.]+)[\s,;\t]+([-\d.]+)/);
      if (!m) continue;
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000 - (decalageServeur === 'auto' ? (ete(`${m[1]}-${m[2]}-${m[3]}`) ? 3 : 2) : decalageServeur) * 3600;
      const [o, h, l, c] = [m[7], m[8], m[9], m[10]].map(Number);
      if ([o, h, l, c].every(Number.isFinite)) bars.push([t, o, h, l, c]);
    }
    bars.sort((a, b) => a[0] - b[0]);
    return bars;
  }

  const api = { ete, ouvertureNY, entreeMarche, activer, erreurOrdre, deplacerStop, deplacerObjectif, heureLocale, texteHeure, seances, indexDepart, rectangle, ouvrir, avancer, cloturer, latentR, rDe, statistiques, lireMT5 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.BTMoteur = api;
})(typeof window !== 'undefined' ? window : globalThis);
