// Horaires des marchés : dit si un actif cote en ce moment (week-ends, pause quotidienne, jours fériés).
// Heures de référence de New York et de Francfort (Intl gère l'heure d'été). Jours fériés : seulement 25 déc. et 1er janv.
// Tests : node --test tests/marches.test.js
(function (racine) {
  const JOURS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const TYPE = {
    BTCUSD: 'crypto', ETHUSD: 'crypto', SOLUSD: 'crypto', XRPUSD: 'crypto',
    EURUSD: 'fx', USDCAD: 'fx', USDJPY: 'fx', GBPUSD: 'fx',
    XAUUSD: 'cme', US30: 'cme', US100: 'cme', US500: 'cme',
    GER40: 'dax',
  };
  const NOM = { crypto: 'crypto (24 h/24)', fx: 'forex', cme: 'indices US et or', dax: 'DAX' };

  // Jour de la semaine (0 = dimanche), minutes depuis minuit et date « MM-JJ » dans un fuseau donné
  function heureLocale(tz, d) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
    const v = (t) => (f.find((x) => x.type === t) || {}).value;
    return { j: JOURS.indexOf(v('weekday')), m: (+v('hour') % 24) * 60 + +v('minute'), md: `${v('month')}-${v('day')}` };
  }
  const ferie = (md) => md === '12-25' || md === '01-01';

  // Forex : du dimanche 17h au vendredi 17h (New York)
  function fxOuvert(d) {
    const { j, m, md } = heureLocale('America/New_York', d);
    if (ferie(md)) return false;
    if (j === 6) return false;
    if (j === 5 && m >= 17 * 60) return false;
    if (j === 0 && m < 17 * 60) return false;
    return true;
  }
  // Indices US et or (contrats CME, suivis par les CFD) : du dimanche 18h au vendredi 17h (New York), pause de 17h à 18h
  function cmeOuvert(d) {
    const { j, m, md } = heureLocale('America/New_York', d);
    if (ferie(md)) return false;
    if (j === 6) return false;
    if (j === 5 && m >= 17 * 60) return false;
    if (j === 0) return m >= 18 * 60;
    return !(m >= 17 * 60 && m < 18 * 60);
  }
  // GER40 : du lundi au vendredi, de 8h à 22h (Francfort)
  function daxOuvert(d) {
    const { j, m, md } = heureLocale('Europe/Berlin', d);
    if (ferie(md)) return false;
    return j >= 1 && j <= 5 && m >= 8 * 60 && m < 22 * 60;
  }
  // Bourse de New York (pour les ETF DIA, QQQ, SPY, EWG) : du lundi au vendredi, de 9h30 à 16h
  function nyseOuvert(d) {
    const { j, m, md } = heureLocale('America/New_York', d);
    if (ferie(md)) return false;
    return j >= 1 && j <= 5 && m >= 9 * 60 + 30 && m < 16 * 60;
  }

  // Session de trading d'une place (Sydney, Tokyo, Londres, New York) : de 8h à 17h heure locale, du lundi au vendredi, hors fériés.
  // Renvoie { ouvert, raison } ; raison = 'week-end', 'férié' ou 'hors séance' quand la session est fermée.
  function session(tz, d = new Date()) {
    const { j, m, md } = heureLocale(tz, d);
    if (ferie(md)) return { ouvert: false, raison: 'férié' };
    if (j === 0 || j === 6) return { ouvert: false, raison: 'week-end' };
    if (m < 8 * 60 || m >= 17 * 60) return { ouvert: false, raison: 'hors séance' };
    return { ouvert: true, raison: '' };
  }

  function ouvert(actif, d = new Date()) {
    const t = TYPE[actif];
    if (t === 'crypto') return true;
    if (t === 'fx') return fxOuvert(d);
    if (t === 'cme') return cmeOuvert(d);
    if (t === 'dax') return daxOuvert(d);
    return true;
  }
  const type = (actif) => TYPE[actif] || 'autre';
  const nomType = (actif) => NOM[TYPE[actif]] || actif;

  const api = { ouvert, nyseOuvert, session, type, nomType, heureLocale };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.Marches = api;
})(typeof window !== 'undefined' ? window : globalThis);
