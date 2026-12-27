// Calendrier économique (inspiré de Forex Factory et d'Investing.com) : annonces de la semaine avec leur impact.
// Source : flux public de Forex Factory (nfs.faireconomy.media/ff_calendar_thisweek.json), récupéré chaque jour
// par la tâche GitHub « Calendrier économique » et gardé dans news/calendrier.json (l'historique s'allonge semaine après semaine).
(function (racine) {
  const IMPACTS = { High: 3, Medium: 2, Low: 1, Holiday: 0 };
  const DRAPEAUX = { USD: '🇺🇸', EUR: '🇪🇺', GBP: '🇬🇧', JPY: '🇯🇵', CAD: '🇨🇦', AUD: '🇦🇺', NZD: '🇳🇿', CHF: '🇨🇭', CNY: '🇨🇳' };
  // Devises qui font bouger chaque actif du bureau
  const DEVISES = { EURUSD: ['USD', 'EUR'], USDCAD: ['USD', 'CAD'], USDJPY: ['USD', 'JPY'], GBPUSD: ['USD', 'GBP'], XAUUSD: ['USD'],
    US30: ['USD'], US100: ['USD'], US500: ['USD'], GER40: ['EUR', 'USD'], BTCUSD: ['USD'], ETHUSD: ['USD'], SOLUSD: ['USD'], XRPUSD: ['USD'] };

  // Un événement du flux Forex Factory → { t (secondes UTC), dev, titre, impact (0 à 3), prevision, precedent }
  function normaliser(e) {
    const t = Math.floor(Date.parse(e.date) / 1000); if (!Number.isFinite(t)) return null;
    return { t, dev: e.country, titre: e.title, impact: IMPACTS[e.impact] ?? 1, prevision: e.forecast || '', precedent: e.previous || '' };
  }
  // Fusionne de nouveaux événements dans l'historique (même titre, même devise, même heure = même annonce), triés par date
  function fusionner(anciens, nouveaux) {
    const m = new Map(); [...(anciens || []), ...(nouveaux || [])].forEach((e) => { if (e) m.set(`${e.t}|${e.dev}|${e.titre}`, e); });
    return [...m.values()].sort((a, b) => a.t - b.t);
  }
  // Période couverte par le calendrier : [début, fin] en secondes UTC (null si vide)
  function couverture(cal) {
    if (!cal || !cal.evenements || !cal.evenements.length) return null;
    return { debut: cal.debut || cal.evenements[0].t, fin: cal.fin || cal.evenements[cal.evenements.length - 1].t };
  }
  // Annonce à fort impact à moins de `marge` minutes de t pour cet actif ? (null si aucune, undefined si t hors du calendrier)
  function annonceProche(cal, actif, t, marge = 15, impactMin = 3) {
    const c = couverture(cal); if (!c || t < c.debut || t > c.fin + 6 * 3600) return undefined; // hors calendrier : on se rabat sur les horaires types
    const devs = DEVISES[actif] || ['USD'], ev = cal.evenements;
    let lo = 0, hi = ev.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (ev[mid].t < t - marge * 60) lo = mid + 1; else hi = mid; }
    for (let k = lo; k < ev.length && ev[k].t <= t + marge * 60; k++) if (ev[k].impact >= impactMin && devs.includes(ev[k].dev)) return ev[k];
    return null;
  }
  // Annonces entre deux instants (pour l'agenda du jour)
  function entre(cal, t0, t1, devs, impactMin = 2) {
    return (cal && cal.evenements ? cal.evenements : []).filter((e) => e.t >= t0 && e.t < t1 && e.impact >= impactMin && (!devs || devs.includes(e.dev)));
  }

  const api = { normaliser, fusionner, couverture, annonceProche, entre, DEVISES, DRAPEAUX, IMPACTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.Calendrier = api;
})(typeof window !== 'undefined' ? window : globalThis);
