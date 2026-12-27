// Plan de trading, frais, compte simulé, périodes et statistiques de la salle de backtest. Fonctions pures.
// Tests : node --test tests/plan.test.js
(function (racine) {
  // ---------- Frais ----------
  // Un « point » vaut 1 sur les indices et l'or ; un pip vaut 0,0001 sur le forex (0,01 avec le yen).
  const unite = (dec, prix) => (prix > 400 ? { nom: 'point', val: 1 } : dec >= 4 ? { nom: 'pip', val: 0.0001 } : dec === 3 || prix > 20 ? { nom: 'pip', val: 0.01 } : { nom: 'point', val: 0.01 });
  // Valeurs de départ, à remplacer par celles du courtier : elles ne viennent pas de PU Prime.
  const FRAIS = { US30: { spread: 3, glisse: 1, com: 0 }, US100: { spread: 2, glisse: 1, com: 0 }, EURUSD: { spread: 1.2, glisse: 0.2, com: 0 }, USDCAD: { spread: 1.6, glisse: 0.2, com: 0 }, USDJPY: { spread: 1.4, glisse: 0.2, com: 0 } };
  const fraisDe = (regles, actif) => { const f = { spread: 0, glisse: 0, com: 0, ...FRAIS[actif], ...(regles || {})[actif] }; for (const k of ['spread', 'glisse', 'com']) f[k] = Number.isFinite(+f[k]) && +f[k] >= 0 ? +f[k] : 0; return f; };
  const enPrix = (f, u) => ({ spread: f.spread * u.val, glisse: f.glisse * u.val, com: f.com * u.val });

  // ---------- Périodes ----------
  // On règle ses règles sur les premières séances (« construire ») et on les vérifie sur les dernières, jamais regardées.
  function periodes(jours, part = 0.7) { const n = jours.length < 4 ? jours.length : Math.round(jours.length * part); return { construire: jours.slice(0, n), verifier: jours.slice(n) }; }
  function auHasard(jours, deja, al = Math.random) { const libres = jours.filter((j) => !deja.has(j)), l = libres.length ? libres : jours; return l[Math.floor(al() * l.length)]; }

  // ---------- Statistiques par groupe ----------
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const CLES = {
    setup: ['Setup', (t) => t.setup || 'Sans setup'],
    regles: ['Règles respectées', (t) => (t.regles === true ? 'Oui' : t.regles === false ? 'Non' : 'Non précisé')],
    actif: ['Actif', (t) => (t.actif && t.actif.startsWith('MT5') ? t.actifNom || t.actif : t.actif)],
    heure: ['Heure d’entrée', (t) => String(t.heure || '').replace(/h.*$/, 'h')],
    sens: ['Sens', (t) => (t.sens > 0 ? 'Achat' : 'Vente')],
    jour: ['Jour', (t) => JOURS[new Date(`${t.seance}T12:00:00Z`).getUTCDay()] || '?'],
    periode: ['Période', (t) => ({ construire: 'Construction', verifier: 'Vérification' }[t.periode] || 'Libre')],
  };
  function parGroupe(trades, cle) {
    const m = new Map(), f = CLES[cle][1];
    for (const t of trades) { const k = f(t), g = m.get(k) || { nom: k, n: 0, g: 0, r: 0 }; g.n++; if (t.r > 0) g.g++; g.r += t.r; m.set(k, g); }
    return [...m.values()].map((g) => ({ ...g, reussite: g.g / g.n, moyenne: g.r / g.n })).sort((a, b) => (cle === 'heure' ? a.nom.localeCompare(b.nom) : b.n - a.n));
  }

  // ---------- Compte propfirm simulé ----------
  // defi = { debut: id, objectif: % } ; les trades portent `defi` et `passage` (une séance rejouée = un nouveau jour).
  // Pertes mesurées depuis le capital de départ (limite totale fixe), en % du capital : 1R = `risque` %.
  // Les réglages sont ceux du démarrage du compte : les changer ensuite ne réécrit pas le passé.
  function etatDefi(trades, defi, brut, passage) {
    const reg = { ...brut, ...(defi.reg || {}) };
    const l = trades.filter((t) => t.defi === defi.debut), jours = new Map(); let total = 0, etat = 'en cours', raison = '';
    const limJ = reg.pfJour / reg.risque, limT = reg.pfTotal / reg.risque, but = defi.objectif / reg.risque;
    for (const t of l) {
      const j = (jours.get(t.passage) || 0) + t.r; jours.set(t.passage, j); total += t.r;
      if (etat !== 'en cours') continue;
      if (t.limite) { etat = 'perdu'; raison = `limite de perte atteinte pendant un trade`; }
      else if (total <= -limT + 1e-9) { etat = 'perdu'; raison = `perte totale de ${reg.pfTotal} % atteinte`; }
      else if (j <= -limJ + 1e-9) { etat = 'perdu'; raison = `perte de ${reg.pfJour} % atteinte dans une séance`; }
      else if (total >= but - 1e-9) { etat = 'gagné'; raison = `objectif de ${defi.objectif} % atteint`; }
    }
    const jour = jours.get(passage) || 0;
    return { etat, raison, total, jour, n: l.length, seances: jours.size, resteJour: Math.max(0, limJ + jour), resteTotal: Math.max(0, limT + total), but, reste: Math.max(0, Math.min(limJ + jour, limT + total)) };
  }

  // ---------- Annonces ----------
  const HORAIRES = { USD: { tz: 'America/New_York', h: [510, 600] }, CAD: { tz: 'America/Toronto', h: [510] }, EUR: { tz: 'Europe/Berlin', h: [600] }, JPY: { tz: 'Asia/Tokyo', h: [530] }, GBP: { tz: 'Europe/London', h: [420] } };
  const formats = {};
  function heureA(tz, t) {
    const f = formats[tz] ||= new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const p = Object.fromEntries(f.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute };
  }
  // Vraies annonces quand le calendrier couvre la date, sinon les horaires habituels et les décisions de la Fed
  function annonces(cal, devises, t0, t1, fomc = []) {
    const out = [], deb = cal && cal.evenements && cal.evenements.length ? cal.debut || cal.evenements[0].t : Infinity;
    if (cal && cal.evenements) cal.evenements.forEach((e) => { if (e.t >= t0 && e.t <= t1 && e.impact >= 2 && devises.includes(e.dev)) out.push({ t: e.t, dev: e.dev, titre: e.titre, fort: e.impact >= 3, type: false }); });
    for (let t = Math.ceil(t0 / 600) * 600; t <= Math.min(t1, deb - 1); t += 600) {
      const j = new Date(t * 1000).getUTCDay(); if (j === 0 || j === 6) continue;
      for (const dev of devises) {
        const h = HORAIRES[dev]; if (!h) continue; const l = heureA(h.tz, t);
        if (h.h.includes(l.min)) out.push({ t, dev, titre: 'horaire habituel des annonces', fort: false, type: true });
        if (dev === 'USD' && fomc.includes(l.date) && l.min === 840) out.push({ t, dev, titre: 'Décision de la Fed', fort: true, type: false });
      }
    }
    return out.sort((a, b) => a.t - b.t);
  }

  const SETUPS = [{ nom: 'Cassure du rectangle + pullback', regles: '' }, { nom: 'Rejet d’une zone', regles: '' }, { nom: 'Suivi de tendance', regles: '' }];
  const api = { unite, FRAIS, fraisDe, enPrix, periodes, auHasard, CLES, parGroupe, etatDefi, annonces, SETUPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.BTPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
