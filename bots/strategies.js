// Les vraies règles des bots : chaque bot applique une règle écrite noir sur blanc, à de vraies bougies de 15 minutes.
// Bougie = [heureUTC en secondes, ouverture, plus haut, plus bas, clôture], de la plus ancienne à la plus récente.
// Une seule position à la fois par bot, entrée à la clôture de la bougie du signal, stop et objectif fixés à l'entrée.
// Règle prudente : si le stop et l'objectif sont touchés dans la même bougie, on compte le stop.
// Tests : node --test tests/strategies.test.js
(function (racine) {
  const AN = racine.ANMoteur || (typeof require !== 'undefined' ? require('../backtest/checkup-moteur.js') : null);
  const BT = racine.BTMoteur || (typeof require !== 'undefined' ? require('../backtest/moteur.js') : null);

  // ---------- indicateurs ----------
  function ema(v, n) { const k = 2 / (n + 1), o = new Array(v.length); let e = null; for (let i = 0; i < v.length; i++) { e = e === null ? v[i] : v[i] * k + e * (1 - k); o[i] = e; } return o; }
  function sma(v, n) { const o = new Array(v.length).fill(null); let s = 0; for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
  function ecartType(v, n, m) { const o = new Array(v.length).fill(null); for (let i = n - 1; i < v.length; i++) { let s = 0; for (let k = i - n + 1; k <= i; k++) s += (v[k] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return o; }
  function atr(bars, n = 14) {
    const o = new Array(bars.length).fill(null); let s = 0;
    for (let i = 1; i < bars.length; i++) {
      const tr = Math.max(bars[i][2] - bars[i][3], Math.abs(bars[i][2] - bars[i - 1][4]), Math.abs(bars[i][3] - bars[i - 1][4]));
      if (i <= n) { s += tr; if (i === n) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + tr) / n;
    }
    return o;
  }
  function rsi(c, n = 14) {
    const o = new Array(c.length).fill(null); let g = 0, p = 0;
    for (let i = 1; i < c.length; i++) {
      const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
      if (i <= n) { g += up; p += dn; if (i === n) { g /= n; p /= n; o[i] = p === 0 ? 100 : 100 - 100 / (1 + g / p); } }
      else { g = (g * (n - 1) + up) / n; p = (p * (n - 1) + dn) / n; o[i] = p === 0 ? 100 : 100 - 100 / (1 + g / p); }
    }
    return o;
  }

  // Heure locale d'une place (Tokyo, Londres, New York…), mise en cache par heure UTC
  const cacheTZ = {};
  function local(tz, t) {
    const h = t - (t % 3600), c = cacheTZ[tz] || (cacheTZ[tz] = new Map());
    let v = c.get(h);
    if (!v) {
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(h * 1000));
      const g = (x) => (f.find((p) => p.type === x) || {}).value;
      v = { date: `${g('year')}-${g('month')}-${g('day')}`, j: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday')), m: (+g('hour') % 24) * 60 + +g('minute') };
      c.set(h, v);
    }
    const dm = Math.floor((t % 3600) / 60);
    return { date: v.date, j: v.j, m: v.m + dm };
  }

  // ---------- contexte d'un actif : indicateurs et unités de temps supérieures (sans regarder le futur) ----------
  function contexte(bars, autres = {}) {
    const c = bars.map((b) => b[4]), memo = {};
    const ctx = {
      bars, c, n: bars.length, autres,
      atr: atr(bars, 14),
      ema: (n) => memo['e' + n] || (memo['e' + n] = ema(c, n)),
      rsi: (n) => memo['r' + n] || (memo['r' + n] = rsi(c, n)),
      tf(minutes) { // bougies de `minutes`, et pour chaque bougie de 15 min l'indice de la dernière bougie supérieure déjà clôturée
        const k = 'tf' + minutes; if (memo[k]) return memo[k];
        const B = AN.regrouper(bars, minutes), pas = minutes * 60, map = new Array(bars.length).fill(-1);
        let j = -1;
        for (let i = 0; i < bars.length; i++) { const fin = bars[i][0] + 900; while (j + 1 < B.length && B[j + 1][0] + pas <= fin) j++; map[i] = j; }
        const cc = B.map((b) => b[4]), m2 = {};
        return (memo[k] = { bars: B, c: cc, map, atr: atr(B, 14), ema: (n) => m2['e' + n] || (m2['e' + n] = ema(cc, n)), rsi: (n) => m2['r' + n] || (m2['r' + n] = rsi(cc, n)) });
      },
      // vrai si une bougie supérieure vient de se clôturer avec cette bougie de 15 min
      ferme(T, i) { return i > 0 && T.map[i] >= 0 && T.map[i] !== T.map[i - 1]; },
    };
    return ctx;
  }

  const croise = (a, b, i) => (a[i - 1] <= b[i - 1] && a[i] > b[i] ? 1 : a[i - 1] >= b[i - 1] && a[i] < b[i] ? -1 : 0);
  const plusHaut = (bars, de, a) => { let m = -Infinity; for (let k = Math.max(0, de); k <= a; k++) m = Math.max(m, bars[k][2]); return m; };
  const plusBas = (bars, de, a) => { let m = Infinity; for (let k = Math.max(0, de); k <= a; k++) m = Math.min(m, bars[k][3]); return m; };

  // ---------- familles de règles ----------
  // stop à k × ATR (de l'unité de temps donnée) ; objectif à rr × risque
  const viaATR = (sens, entree, a, k) => (a ? { sens, stop: entree - sens * k * a } : null);

  function croisementMM(T, rapide, lente, k = 1.5) {
    return (x, i) => { const U = T(x); if (!x.ferme(U, i) && U !== x) return null; const j = U === x ? i : U.map[i]; if (j < lente) return null;
      const s = croise(U.ema(rapide), U.ema(lente), j); return s ? viaATR(s, x.c[i], U.atr[j], k) : null; };
  }
  function filtreTendance(x, U, j) { const e20 = U.ema(20)[j], e50 = U.ema(50)[j], c = U.c[j]; return c > e20 && e20 > e50 ? 1 : c < e20 && e20 < e50 ? -1 : 0; }
  function pullback(T, rapide, lente, filtre) { // dans la tendance (rapide > lente), la bougie touche la moyenne rapide et clôture du bon côté
    return (x, i) => { const U = T(x); const j = U === x ? i : U.map[i]; if (U !== x && !x.ferme(U, i)) return null; if (j < lente + 2) return null;
      const r = U.ema(rapide), l = U.ema(lente), b = U.bars[j], tr = r[j] > l[j] ? 1 : r[j] < l[j] ? -1 : 0; if (!tr) return null;
      if (filtre && filtre(x, i) !== tr) return null;
      const touche = tr > 0 ? b[3] <= r[j] && b[4] > r[j] : b[2] >= r[j] && b[4] < r[j];
      if (!touche) return null; const a = U.atr[j] || 0, stop = tr > 0 ? b[3] - a * .2 : b[2] + a * .2;
      return { sens: tr, stop }; };
  }
  function cassureCanal(T, n, k = 2, seul) { // clôture au-delà du plus haut / plus bas des n bougies précédentes
    return (x, i) => { const U = T(x); const j = U === x ? i : U.map[i]; if (U !== x && !x.ferme(U, i)) return null; if (j < n + 1) return null;
      const h = plusHaut(U.bars, j - n, j - 1), l = plusBas(U.bars, j - n, j - 1), c = U.c[j];
      const s = c > h ? 1 : c < l ? -1 : 0; if (!s || (seul && s !== seul)) return null; return viaATR(s, x.c[i], U.atr[j], k); };
  }
  function rsiRetour(T, n, bas, haut, k = 1.5) {
    return (x, i) => { const U = T(x); const j = U === x ? i : U.map[i]; if (U !== x && !x.ferme(U, i)) return null; const r = U.rsi(n); if (j < n + 2 || r[j - 1] === null) return null;
      const s = r[j - 1] < bas && r[j] >= bas ? 1 : r[j - 1] > haut && r[j] <= haut ? -1 : 0; return s ? viaATR(s, x.c[i], U.atr[j], k) : null; };
  }
  // Cassure du range d'une fenêtre horaire (heure locale de la place) ; stop de l'autre côté du range
  function rangeSession(tz, debut, fin, jusqua, opts = {}) {
    return (x, i) => {
      const t = x.bars[i][0], L = local(tz, t + 900); // heure de clôture de la bougie
      if (L.m <= fin || L.m > jusqua) return null;
      if (opts.jours && !opts.jours.includes(L.j)) return null;
      let h = -Infinity, l = Infinity, vu = 0;
      for (let k = i; k >= 0 && k > i - 200; k--) { const Lk = local(tz, x.bars[k][0]); if (Lk.date !== L.date) break; if (Lk.m >= debut && Lk.m < fin) { h = Math.max(h, x.bars[k][2]); l = Math.min(l, x.bars[k][3]); vu++; } }
      if (!vu) return null;
      // une seule cassure par jour : la bougie précédente devait être encore dans le range (ou dans la fenêtre)
      const p = x.bars[i - 1], Lp = local(tz, p[0] + 900); if (Lp.date !== L.date) return null;
      if (Lp.m > fin && (p[4] > h || p[4] < l)) return null;
      for (let k = i - 1; k >= 0; k--) { const Lk = local(tz, x.bars[k][0] + 900); if (Lk.date !== L.date || Lk.m <= fin) break; if (x.bars[k][4] > h || x.bars[k][4] < l) return null; }
      const c = x.c[i], s = c > h ? 1 : c < l ? -1 : 0; if (!s) return null;
      const stop = s > 0 ? l : h, a = x.atr[i] || 0; if (a && Math.abs(c - stop) > a * (opts.maxATR || 6)) return null;
      return { sens: s, stop };
    };
  }
  // Range du week-end (crypto) : du samedi 0h au dimanche 24h (UTC), cassure le lundi
  function rangeWeekend() {
    return (x, i) => { const L = local('UTC', x.bars[i][0] + 900); if (L.j !== 1) return null;
      let h = -Infinity, l = Infinity; for (let k = i; k >= 0 && k > i - 400; k--) { const Lk = local('UTC', x.bars[k][0]); if (Lk.j === 0 || Lk.j === 6) { h = Math.max(h, x.bars[k][2]); l = Math.min(l, x.bars[k][3]); } else if (Lk.j === 5) break; }
      if (h === -Infinity) return null; const p = x.c[i - 1], c = x.c[i];
      if (local('UTC', x.bars[i - 1][0] + 900).j === 1 && (p > h || p < l)) return null;
      for (let k = i - 1; k >= 0; k--) { const Lk = local('UTC', x.bars[k][0] + 900); if (Lk.j !== 1) break; if (x.c[k] > h || x.c[k] < l) return null; }
      const s = c > h ? 1 : c < l ? -1 : 0; if (!s) return null; const stop = s > 0 ? l : h, a = x.atr[i] || 0; if (a && Math.abs(c - stop) > a * 10) return null; return { sens: s, stop }; };
  }
  // Confluence H4 / H1 / M15 (tendance = clôture et EMA 20 / 50 alignées), entrée quand les trois s'alignent
  function confluence3(x, i) {
    if (i < 2) return null; const H4 = x.tf(240), H1 = x.tf(60);
    const etat = (k) => { const j4 = H4.map[k], j1 = H1.map[k]; if (j4 < 50 || j1 < 50 || k < 50) return 0; const a = filtreTendance(x, H4, j4), b = filtreTendance(x, H1, j1), c = filtreTendance(x, x, k); return a && a === b && b === c ? a : 0; };
    const s = etat(i); if (!s || etat(i - 1) === s) return null; return viaATR(s, x.c[i], x.atr[i], 2);
  }
  function gapNY(seuil = .0025) { // écart d'ouverture à New York (ETF), joué en retour vers la clôture de la veille
    return (x, i) => { const L = local('America/New_York', x.bars[i][0]); if (L.m !== 9 * 60 + 45) return null; // 2e bougie de la séance (9h45)
      let k = i - 1; const Lk = local('America/New_York', x.bars[k][0]); if (Lk.m !== 9 * 60 + 30 || Lk.date !== L.date) return null;
      const veille = x.bars[k - 1]; if (!veille || local('America/New_York', veille[0]).date === L.date) return null;
      const ouv = x.bars[k][1], ref = veille[4], gap = (ouv - ref) / ref; if (Math.abs(gap) < seuil) return null;
      const c = x.c[i], s = gap > 0 ? -1 : 1; if ((c - ref) * -s <= 0) return null; // déjà comblé
      const risque = Math.abs(c - ref); return { sens: s, stop: c - s * risque, cible: ref }; };
  }
  function vwapSession(x, i) { // « VWAP » sans volume : moyenne des prix typiques depuis l'ouverture de New York
    const L = local('America/New_York', x.bars[i][0]); if (L.m < 10 * 60 || L.m > 15 * 60) return null;
    let s = 0, n = 0, sPrev = 0, nPrev = 0;
    for (let k = i; k >= 0; k--) { const Lk = local('America/New_York', x.bars[k][0]); if (Lk.date !== L.date || Lk.m < 9 * 60 + 30) break; const tp = (x.bars[k][2] + x.bars[k][3] + x.bars[k][4]) / 3; s += tp; n++; if (k < i) { sPrev += tp; nPrev++; } }
    if (n < 3 || !nPrev) return null; const v = s / n, vp = sPrev / nPrev, e50 = x.ema(50)[i];
    const sens = x.c[i - 1] <= vp && x.c[i] > v && x.c[i] > e50 ? 1 : x.c[i - 1] >= vp && x.c[i] < v && x.c[i] < e50 ? -1 : 0;
    return sens ? viaATR(sens, x.c[i], x.atr[i], 1.2) : null;
  }
  function momentum(T) { // trois clôtures de suite qui dépassent le plus haut (ou le plus bas) précédent, dans le sens de l'EMA 20
    return (x, i) => { const U = T(x); const j = U === x ? i : U.map[i]; if (U !== x && !x.ferme(U, i)) return null; if (j < 25) return null;
      const B = U.bars, e = U.ema(20); let s = 0;
      if ([0, 1, 2].every((d) => B[j - d][4] > B[j - d - 1][2] && B[j - d][4] > B[j - d][1]) && B[j][4] > e[j]) s = 1;
      else if ([0, 1, 2].every((d) => B[j - d][4] < B[j - d - 1][3] && B[j - d][4] < B[j - d][1]) && B[j][4] < e[j]) s = -1;
      if (!s) return null; if (j > 3 && [1, 2, 3].every((d) => B[j - 1 - d][4] > B[j - 2 - d][2]) && s > 0) return null; // pas déjà en cours
      return viaATR(s, x.c[i], U.atr[j], 1.5); };
  }
  function fadeExtremes(x, i) { // clôture hors des bandes de Bollinger (20 ; 2,5) puis retour à l'intérieur : on joue le retour
    const m = sma(x.c, 20), sd = x._sd || (x._sd = ecartType(x.c, 20, m)); if (i < 22 || sd[i - 1] === null) return null;
    const hi = (k) => m[k] + 2.5 * sd[k], lo = (k) => m[k] - 2.5 * sd[k], b = x.bars;
    if (x.c[i - 1] > hi(i - 1) && x.c[i] < hi(i)) return { sens: -1, stop: Math.max(b[i - 1][2], b[i][2]) + (x.atr[i] || 0) * .2 };
    if (x.c[i - 1] < lo(i - 1) && x.c[i] > lo(i)) return { sens: 1, stop: Math.min(b[i - 1][3], b[i][3]) - (x.atr[i] || 0) * .2 };
    return null;
  }
  function breakoutNews(x, i) { // bougie au moins 2,2 fois plus grande que l'ATR qui clôture au-delà du range des 16 dernières bougies
    if (i < 20 || !x.atr[i - 1]) return null; const b = x.bars[i]; if (b[2] - b[3] < 2.2 * x.atr[i - 1]) return null;
    const h = plusHaut(x.bars, i - 16, i - 1), l = plusBas(x.bars, i - 16, i - 1);
    return b[4] > h ? { sens: 1, stop: b[3] } : b[4] < l ? { sens: -1, stop: b[2] } : null;
  }
  function retest(n = 20, fenetre = 8) { // cassure d'un plus haut de n bougies, retour sur le niveau cassé dans les 8 bougies et clôture au-dessus
    return (x, i) => { if (i < n + fenetre + 2) return null; const b = x.bars;
      for (let k = i - 1; k >= i - fenetre; k--) {
        const h = plusHaut(b, k - n, k - 1), l = plusBas(b, k - n, k - 1);
        if (b[k][4] > h && b[k - 1][4] <= h) { if (b[i][3] <= h && b[i][4] > h && b[i - 1][3] > h) return { sens: 1, stop: b[i][3] - (x.atr[i] || 0) * .2 }; return null; }
        if (b[k][4] < l && b[k - 1][4] >= l) { if (b[i][2] >= l && b[i][4] < l && b[i - 1][2] < l) return { sens: -1, stop: b[i][2] + (x.atr[i] || 0) * .2 }; return null; }
      }
      return null; };
  }
  function rebondSupport(x, i) { // le prix touche le plus bas des 3 derniers jours (H1) et la bougie H1 clôture en hausse
    const U = x.tf(60); if (!x.ferme(U, i)) return null; const j = U.map[i]; if (j < 74) return null;
    const bas = plusBas(U.bars, j - 72, j - 1), b = U.bars[j]; if (b[3] > bas || b[4] <= b[1] || b[4] <= bas) return null;
    return { sens: 1, stop: b[3] - (U.atr[j] || 0) * .3 };
  }
  function forceRelative(sym, ref, seuil = .02, sensVoulu = 1) { // l'actif fait mieux (ou moins bien) que la référence sur 24 h
    return (x, i) => { const U = x.tf(60); if (!x.ferme(U, i)) return null; const j = U.map[i], R = x.autres[ref]; if (!R || j < 30) return null;
      const t = U.bars[j][0], RB = R.tf(60), jr = RB.bars.findIndex((b) => b[0] === t); if (jr < 24) return null;
      const perf = U.c[j] / U.c[j - 24] - 1, perfR = RB.c[jr] / RB.c[jr - 24] - 1, ecart = (perf - perfR) * sensVoulu;
      if (ecart < seuil || U.c[j] <= U.ema(20)[j]) return null;
      const deja = (() => { const p = U.c[j - 1] / U.c[j - 25] - 1, pr = RB.c[jr - 1] / RB.c[jr - 25] - 1; return (p - pr) * sensVoulu >= seuil; })(); if (deja) return null;
      return viaATR(1, x.c[i], U.atr[j], 2); };
  }
  function capitulation(x, i) { // remplace le funding : RSI H4 sous 30 qui repasse au-dessus (excès de baisse puis rebond)
    const U = x.tf(240); if (!x.ferme(U, i)) return null; const j = U.map[i], r = U.rsi(14); if (j < 16 || r[j - 1] === null) return null;
    return r[j - 1] < 30 && r[j] >= 30 ? viaATR(1, x.c[i], U.atr[j], 1.5) : null;
  }
  function plusHautHistorique(x, i) { // clôture H1 au-dessus du plus haut de toute la période disponible
    const U = x.tf(60); if (!x.ferme(U, i)) return null; const j = U.map[i]; if (j < 100) return null;
    const h = plusHaut(U.bars, 0, j - 1); return U.c[j] > h && U.c[j - 1] <= h ? viaATR(1, x.c[i], U.atr[j], 2) : null;
  }
  function swingD1(x, i) { // clôture journalière au-delà du plus haut / plus bas des 5 jours précédents
    const U = x.tf(1440); if (!x.ferme(U, i)) return null; const j = U.map[i]; if (j < 7) return null;
    const h = plusHaut(U.bars, j - 5, j - 1), l = plusBas(U.bars, j - 5, j - 1), c = U.c[j];
    const s = c > h ? 1 : c < l ? -1 : 0; return s ? viaATR(s, x.c[i], U.atr[j] || (h - l) / 3, 1.5) : null;
  }
  const filtreD1 = (x, i) => { const D = x.tf(1440), j = D.map[i]; if (j < 21) return 0; const e = D.ema(20)[j]; return D.c[j] > e ? 1 : D.c[j] < e ? -1 : 0; };
  const filtreH4 = (x, i) => { const U = x.tf(240), j = U.map[i]; if (j < 50) return 0; return filtreTendance(x, U, j); };
  const tf = (m) => (x) => (m === 15 ? x : x.tf(m));

  // OPR (tes règles) : rectangle de 18h30, cassure, pullback avec rejet, TP1 1R (moitié, stop à l'entrée), TP2 2R
  function simulerOPR(bars, actif, news, cal) {
    const trades = []; let ouvert = null, evites = 0;
    for (const d of BT.seances(bars)) {
      const r = AN.opr(bars, d); if (r.phase !== 'signal') continue; const s = r.signal;
      const tE = bars[s.i][0] + 900, fin = s.suite.length ? s.suite[s.suite.length - 1] : null;
      if (news && enNews(actif, tE, cal)) { evites++; continue; }
      const t = { tE, sens: s.sens, entree: s.entree, stop: s.stop, cible: s.tp2, risque: s.risque, r: s.termine ? s.resultatR : null };
      if (s.termine) { t.tS = (fin && fin.t ? fin.t + 900 : tE); t.sortie = fin ? fin.prix : s.entree; t.raison = fin ? fin.type : 'clôture'; trades.push(t); }
      else ouvert = { ...t, latentR: s.latentR };
    }
    return { trades, ouvert, evites };
  }

  // ---------- filtre « news » : pas de nouvelle entrée 15 min avant ou après une annonce importante ----------
  // Horaires habituels des annonces à fort impact (heure locale de chaque place, jours de semaine),
  // plus les décisions de la Fed (FOMC) : communiqué à 14h00 et conférence à 14h30 à New York.
  const FOMC = ['2026-01-28', '2026-03-18', '2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09',
    '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-11-17']; // federalreserve.gov (calendrier 2027 révisé le 12/11/2026)
  const ANNONCES = {
    USD: { tz: 'America/New_York', h: [8 * 60 + 30, 10 * 60], fomc: true }, // emploi (NFP), inflation (CPI, PPI), ventes au détail, PIB… ; ISM, confiance…
    CAD: { tz: 'America/Toronto', h: [8 * 60 + 30] },   // emploi, inflation canadiens
    EUR: { tz: 'Europe/Berlin', h: [10 * 60] },          // inflation, PIB, ZEW zone euro
    GBP: { tz: 'Europe/London', h: [7 * 60] },           // inflation, PIB, emploi britanniques
    JPY: { tz: 'Asia/Tokyo', h: [8 * 60 + 50] },         // PIB, Tankan japonais
  };
  const DEVISES = { EURUSD: ['USD', 'EUR'], USDCAD: ['USD', 'CAD'], USDJPY: ['USD', 'JPY'], GBPUSD: ['USD', 'GBP'], XAUUSD: ['USD'],
    US30: ['USD'], US100: ['USD'], US500: ['USD'], GER40: ['EUR', 'USD'], BTCUSD: ['USD'], ETHUSD: ['USD'], SOLUSD: ['USD'], XRPUSD: ['USD'] };
  const MARGE_NEWS = 15;
  const CAL = typeof module !== 'undefined' && module.exports ? require('../news/calendrier.js') : racine.Calendrier;
  function enNews(actif, t, cal) { // t = heure d'entrée (secondes UTC) ; renvoie le nom de l'annonce évitée, ou null
    if (cal && CAL) { // vrai calendrier (Forex Factory) quand il couvre cette date ; sinon horaires types
      const e = CAL.annonceProche(cal, actif, t, MARGE_NEWS, 3);
      if (e !== undefined) return e ? `${e.dev} ${e.titre}` : null;
    }
    for (const dev of DEVISES[actif] || ['USD']) {
      const a = ANNONCES[dev], l = local(a.tz, t); if (l.j === 0 || l.j === 6) continue;
      const heures = a.h.slice(); if (a.fomc && FOMC.includes(l.date)) heures.push(14 * 60, 14 * 60 + 30);
      for (const h of heures) if (Math.abs(l.m - h) <= MARGE_NEWS) return `${dev} ${Math.floor(h / 60)}h${String(h % 60).padStart(2, '0')}${a.fomc && h >= 14 * 60 ? ' (Fed)' : ''}`;
    }
    return null;
  }

  // ---------- moteur : une position à la fois ----------
  function simuler(bars, strat, autres = {}, opts = {}) {
    if (strat.opr) return simulerOPR(bars, strat.actif, opts.news, opts.calendrier);
    const x = contexte(bars, autres), trades = [], rr = strat.rr || 2, maxB = strat.maxBougies || 96;
    let pos = null, evites = 0;
    for (let i = 60; i < bars.length; i++) {
      const b = bars[i];
      if (pos) {
        const s = pos.sens, toucheStop = s > 0 ? b[3] <= pos.stop : b[2] >= pos.stop, toucheCible = pos.cible !== null && (s > 0 ? b[2] >= pos.cible : b[3] <= pos.cible);
        let sortie = null, raison = '';
        if (toucheStop) { sortie = pos.stop; raison = pos.suivi ? 'stop suiveur' : 'stop'; }
        else if (toucheCible) { sortie = pos.cible; raison = 'objectif'; }
        else if (i - pos.i >= maxB) { sortie = b[4]; raison = 'durée max'; }
        if (sortie !== null) { trades.push({ tE: pos.tE, tS: b[0] + 900, sens: s, entree: pos.entree, stop: pos.stop0, cible: pos.cible, risque: pos.risque, sortie, r: Math.round((sortie - pos.entree) * s / pos.risque * 100) / 100, raison }); pos = null; }
        else if (strat.suiveur) { const a = x.tf(60).atr[x.tf(60).map[i]] || x.atr[i]; if (a) { const n = s > 0 ? b[4] - strat.suiveur * a : b[4] + strat.suiveur * a; if ((n - pos.stop) * s > 0) { pos.stop = n; pos.suivi = true; } } }
        if (pos) continue;
      }
      let sig = null; try { sig = strat.signal(x, i); } catch (e) { sig = null; }
      if (!sig || !sig.sens) continue;
      const entree = b[4], risque = Math.abs(entree - sig.stop);
      if (!(risque > 0) || risque > entree * .08 || (x.atr[i] && risque < x.atr[i] * .25)) continue;
      if (opts.news && enNews(strat.actif, b[0] + 900, opts.calendrier)) { evites++; continue; } // annonce importante : on n'entre pas
      const cible = strat.suiveur ? null : sig.cible !== undefined ? sig.cible : entree + sig.sens * rr * risque;
      pos = { i, tE: b[0] + 900, sens: sig.sens, entree, stop: sig.stop, stop0: sig.stop, cible, risque };
    }
    const ouvert = pos ? { tE: pos.tE, sens: pos.sens, entree: pos.entree, stop: pos.stop, cible: pos.cible, risque: pos.risque, latentR: Math.round((bars[bars.length - 1][4] - pos.entree) * pos.sens / pos.risque * 100) / 100 } : null;
    return { trades, ouvert, evites };
  }

  // ---------- les bots du bureau : leur actif et leur règle ----------
  const NY = 'America/New_York', LON = 'Europe/London', TOK = 'Asia/Tokyo';
  const S = (actif, regle, signal, o = {}) => ({ actif, regle, signal, ...o });
  const BOTS = {
    // Étage 01 · forex
    '0:Setup 3.1': S('EURUSD', 'Provisoire (dis-moi ta vraie règle) : ta méthode des 3 unités de temps. Entrée quand H4, H1 et M15 s’alignent (clôture et EMA 20/50 dans le même sens). Stop 2 ATR, objectif 2R.', confluence3, { provisoire: true }),
    '0:Setup 3.2': S('USDCAD', 'Provisoire (dis-moi ta vraie règle) : analyse H1, entrée M30. Tendance H1 (EMA 20 au-dessus/en dessous de l’EMA 50), entrée sur une bougie M30 qui touche l’EMA 20 et clôture du bon côté. Objectif 2R.', pullback(tf(30), 20, 50, (x, i) => { const U = x.tf(60), j = U.map[i]; return j < 50 ? 0 : (U.ema(20)[j] > U.ema(50)[j] ? 1 : -1); }), { provisoire: true }),
    '0:Setup 3.3': S('USDJPY', 'Provisoire (dis-moi ta vraie règle) : tendance H4, cassure H1 du plus haut / plus bas des 10 dernières heures dans le sens de H4. Stop 1,5 ATR H1, objectif 2R.', (x, i) => { const s = filtreH4(x, i); if (!s) return null; const r = cassureCanal(tf(60), 10, 1.5)(x, i); return r && r.sens === s ? r : null; }, { provisoire: true }),
    '0:Setup 3.4': S('GBPUSD', 'Provisoire (dis-moi ta vraie règle) : ta règle OPR appliquée au GBP/USD (rectangle de 18h30, cassure, pullback avec rejet, TP1 1R puis TP2 2R).', null, { opr: true, provisoire: true }),
    '0:Cassure H1': S('EURUSD', 'Clôture H1 au-delà du plus haut ou du plus bas des 20 dernières heures. Stop 2 ATR H1, objectif 2R.', cassureCanal(tf(60), 20, 2)),
    '0:Retour M30': S('USDCAD', 'Tendance M30 (EMA 20 / 50), entrée sur le retour vers l’EMA 20 avec clôture du bon côté. Stop sous la bougie, objectif 2R.', pullback(tf(30), 20, 50)),
    '0:Confluence H4': S('USDJPY', 'Tendance H4 (clôture et EMA 20/50 alignées), entrée quand le prix H1 recroise son EMA 20 dans le sens H4. Stop 1,5 ATR H1, objectif 2R.', (x, i) => { const s = filtreH4(x, i); if (!s) return null; const r = croisementMM(tf(60), 1, 20, 1.5); const U = x.tf(60); if (!x.ferme(U, i)) return null; const j = U.map[i]; if (j < 22) return null; const c = croise(U.c, U.ema(20), j); return c === s ? viaATR(s, x.c[i], U.atr[j], 1.5) : null; }),
    '0:Range Asie': S('GBPUSD', 'Range de la séance de Tokyo (9h – 15h à Tokyo), cassure à la clôture M15 pendant Londres (jusqu’à 12h à Londres). Stop de l’autre côté du range, objectif 1,5R.', rangeSession(TOK, 9 * 60, 15 * 60, 21 * 60), { rr: 1.5 }),
    '0:Londres open': S('EURUSD', 'Range de la première heure de Londres (8h – 9h à Londres), cassure jusqu’à 12h. Stop de l’autre côté, objectif 1,5R.', rangeSession(LON, 8 * 60, 9 * 60, 12 * 60), { rr: 1.5 }),
    '0:NY open': S('USDCAD', 'Range de l’ouverture de New York (8h – 9h30 à New York), cassure jusqu’à 12h. Stop de l’autre côté, objectif 1,5R.', rangeSession(NY, 8 * 60, 9 * 60 + 30, 12 * 60), { rr: 1.5 }),
    '0:Tendance D1': S('USDJPY', 'Seulement dans le sens du journalier (clôture D1 au-dessus/en dessous de l’EMA 20), entrée sur un retour H1 vers l’EMA 20. Objectif 2R.', pullback(tf(60), 20, 50, filtreD1)),
    '0:Scalp M15': S('GBPUSD', 'Croisement EMA 9 / 21 en M15, dans le sens de l’EMA 50. Stop 1 ATR, objectif 1R, sortie au bout de 4 h.', (x, i) => { const s = croise(x.ema(9), x.ema(21), i); if (!s) return null; const e = x.ema(50)[i]; return (s > 0 ? x.c[i] > e : x.c[i] < e) ? viaATR(s, x.c[i], x.atr[i], 1) : null; }, { rr: 1, maxBougies: 16 }),
    '0:Moyenne 50': S('EURUSD', 'Clôture H1 qui croise la moyenne mobile exponentielle 50. Stop 1,5 ATR H1, objectif 2R.', (x, i) => { const U = x.tf(60); if (!x.ferme(U, i)) return null; const j = U.map[i]; if (j < 52) return null; const s = croise(U.c, U.ema(50), j); return s ? viaATR(s, x.c[i], U.atr[j], 1.5) : null; }),
    '0:RSI 30/70': S('USDCAD', 'RSI 14 en H1 : achat quand il repasse au-dessus de 30, vente quand il repasse sous 70. Stop 1,5 ATR H1, objectif 1,5R.', rsiRetour(tf(60), 14, 30, 70), { rr: 1.5 }),
    // Étage 02 · indices et or (indices suivis par les ETF : heures de New York)
    '1:Gap NY': S('US30', 'Écart d’ouverture à New York d’au moins 0,25 % : on joue le retour vers la clôture de la veille à 9h45 (heure de New York). Objectif = clôture de la veille, stop à la même distance.', gapNY(), { maxBougies: 24 }),
    '1:Cassure 9h30': S('US100', 'Range de la première bougie de New York (9h30 – 9h45), cassure jusqu’à 11h30. Stop de l’autre côté, objectif 2R.', rangeSession(NY, 9 * 60 + 30, 9 * 60 + 45, 11 * 60 + 30)),
    '1:Or tendance': S('XAUUSD', 'Tendance H4 de l’or, entrée sur un retour H1 vers l’EMA 20 dans ce sens. Objectif 2R.', pullback(tf(60), 20, 50, filtreH4)),
    '1:Pullback EMA': S('GER40', 'Tendance M15 (EMA 20 / 50), entrée sur le retour vers l’EMA 20 avec clôture du bon côté. Objectif 2R.', pullback(tf(15), 20, 50)),
    '1:Ouverture DAX': S('GER40', 'Range des 30 premières minutes de cotation de l’ETF allemand EWG à New York, cassure jusqu’à 12h. Note : l’ouverture de Francfort n’est pas visible avec cette donnée. Objectif 1,5R.', rangeSession(NY, 9 * 60 + 30, 10 * 60, 12 * 60), { rr: 1.5 }),
    '1:VWAP': S('US100', '« VWAP » de la séance de New York (sans volume : moyenne des prix depuis 9h30) : achat quand le prix repasse au-dessus dans le sens de l’EMA 50, vente l’inverse. Stop 1,2 ATR, objectif 1,5R.', vwapSession, { rr: 1.5 }),
    '1:Range 1h': S('US30', 'Range de la première heure de New York (9h30 – 10h30), cassure jusqu’à 14h. Stop de l’autre côté, objectif 1,5R.', rangeSession(NY, 9 * 60 + 30, 10 * 60 + 30, 14 * 60), { rr: 1.5 }),
    '1:Momentum': S('XAUUSD', 'Trois clôtures M15 de suite au-delà du plus haut (ou plus bas) précédent, dans le sens de l’EMA 20. Stop 1,5 ATR, objectif 1,5R.', momentum(tf(15)), { rr: 1.5 }),
    '1:Fade extrêmes': S('GER40', 'Clôture hors des bandes de Bollinger (20 ; 2,5) puis retour à l’intérieur : on joue le retour. Stop derrière l’extrême, objectif 1,5R.', fadeExtremes, { rr: 1.5 }),
    '1:Breakout news': S('US30', 'Bougie M15 au moins 2,2 fois plus grande que l’ATR qui clôture au-delà du range des 4 dernières heures. Stop à l’autre bout de la bougie, objectif 1,5R.', breakoutNews, { rr: 1.5 }),
    '1:Swing D1': S('US100', 'Clôture journalière au-delà du plus haut ou du plus bas des 5 jours précédents. Stop 1,5 ATR journalier, objectif 2R. Peu de signaux.', swingD1, { maxBougies: 400 }),
    '1:Scalp 5 min': S('XAUUSD', 'Croisement EMA 9 / 21 (sur des bougies de 15 min : l’offre gratuite ne donne pas le 5 min). Stop 1 ATR, objectif 1R, sortie au bout de 4 h.', (x, i) => { const s = croise(x.ema(9), x.ema(21), i); return s ? viaATR(s, x.c[i], x.atr[i], 1) : null; }, { rr: 1, maxBougies: 16 }),
    '1:ATR stop': S('GER40', 'Croisement EMA 20 / 50 en H1, puis stop suiveur à 3 ATR H1 (pas d’objectif fixe : on laisse courir).', croisementMM(tf(60), 20, 50, 3), { suiveur: 3, maxBougies: 400 }),
    '1:Retest': S('US100', 'Cassure du plus haut (ou plus bas) des 20 dernières bougies M15, retour sur le niveau cassé dans les 2 h et clôture du bon côté. Objectif 2R.', retest(20, 8)),
    '1:OPR US100': S('US100', 'Tes règles OPR : rectangle de la bougie de 18h30 (La Réunion), clôture en dehors, pullback qui touche le bord avec une bougie de rejet, stop derrière, TP1 à 1R (moitié + stop à l’entrée), TP2 à 2R.', null, { opr: true }),
    '1:OPR US30': S('US30', 'Tes règles OPR : rectangle de la bougie de 18h30 (La Réunion), clôture en dehors, pullback qui touche le bord avec une bougie de rejet, stop derrière, TP1 à 1R (moitié + stop à l’entrée), TP2 à 2R.', null, { opr: true }),
    // Étage 03 · crypto (24 h/24)
    '2:Halving cycle': S('BTCUSD', 'Le vrai cycle du halving dure des années : ici, version courte. Achats seulement, dans la tendance H4 (clôture et EMA 20/50), sur un retour H1 vers l’EMA 20. Objectif 2R.', (x, i) => { const r = pullback(tf(60), 20, 50, filtreH4)(x, i); return r && r.sens > 0 ? r : null; }),
    '2:Cassure ATH': S('ETHUSD', 'Clôture H1 au-dessus du plus haut de toute la période disponible (achat seulement). Stop 2 ATR H1, objectif 2R.', plusHautHistorique),
    '2:Rebond support': S('SOLUSD', 'Le prix touche le plus bas des 3 derniers jours et la bougie H1 clôture en hausse : achat. Stop sous la mèche, objectif 2R.', rebondSupport),
    '2:Funding négatif': S('XRPUSD', 'Données de funding non disponibles : remplacé par l’excès de baisse. RSI 14 en H4 sous 30 qui repasse au-dessus : achat. Stop 1,5 ATR H4, objectif 2R.', capitulation, { maxBougies: 300 }),
    '2:Pullback EMA 21': S('BTCUSD', 'Tendance H1 (EMA 21 au-dessus/en dessous de l’EMA 55), entrée sur le retour vers l’EMA 21. Objectif 2R.', pullback(tf(60), 21, 55)),
    '2:Range week-end': S('ETHUSD', 'Range du week-end (samedi et dimanche, UTC), cassure à la clôture M15 le lundi. Stop de l’autre côté, objectif 1,5R.', rangeWeekend(), { rr: 1.5, maxBougies: 192 }),
    '2:Ouverture Asie': S('SOLUSD', 'Range de la première heure de Tokyo (9h – 10h à Tokyo), cassure jusqu’à 13h. Stop de l’autre côté, objectif 1,5R.', rangeSession(TOK, 9 * 60, 10 * 60, 13 * 60), { rr: 1.5 }),
    '2:Momentum': S('XRPUSD', 'Trois clôtures H1 de suite au-delà du plus haut (ou plus bas) précédent, dans le sens de l’EMA 20. Stop 1,5 ATR H1, objectif 1,5R.', momentum(tf(60)), { rr: 1.5 }),
    '2:Dominance BTC': S('BTCUSD', 'Le BTC fait au moins 2 % de mieux que l’ETH sur 24 h (l’ETH sert de repère pour les altcoins) et reste au-dessus de son EMA 20 H1 : achat BTC. Objectif 2R.', forceRelative('BTCUSD', 'ETHUSD', .02, 1)),
    '2:Alt season': S('ETHUSD', 'L’ETH fait au moins 2 % de mieux que le BTC sur 24 h et reste au-dessus de son EMA 20 H1 : achat ETH. Objectif 2R.', forceRelative('ETHUSD', 'BTCUSD', .02, 1)),
    '2:Scalp 5 min': S('BTCUSD', 'Croisement EMA 9 / 21 (sur des bougies de 15 min). Stop 1 ATR, objectif 1R, sortie au bout de 4 h.', (x, i) => { const s = croise(x.ema(9), x.ema(21), i); return s ? viaATR(s, x.c[i], x.atr[i], 1) : null; }, { rr: 1, maxBougies: 16 }),
    '2:Swing H4': S('ETHUSD', 'Croisement EMA 20 / 50 en H4. Stop 1,5 ATR H4, objectif 2,5R.', croisementMM(tf(240), 20, 50, 1.5), { rr: 2.5, maxBougies: 400 }),
    '2:RSI 30/70': S('SOLUSD', 'RSI 14 en H1 : achat quand il repasse au-dessus de 30, vente quand il repasse sous 70. Stop 1,5 ATR H1, objectif 1,5R.', rsiRetour(tf(60), 14, 30, 70), { rr: 1.5 }),
    '2:Retest': S('XRPUSD', 'Cassure du plus haut (ou plus bas) des 20 dernières bougies M15, retour sur le niveau cassé dans les 2 h et clôture du bon côté. Objectif 2R.', retest(20, 8)),
  };

  // Lance tous les bots sur les bougies disponibles. series = { EURUSD: [...], ... }. Renvoie { 'etage:setup': { strat, trades, ouvert, stats } }.
  function lancerTous(series, opts = {}) {
    const ctxAutres = {}; Object.entries(series).forEach(([k, b]) => { if (b && b.length > 60) ctxAutres[k] = contexte(b); });
    const out = {};
    for (const [cle, strat] of Object.entries(BOTS)) {
      const b = series[strat.actif]; if (!b || b.length < 80) continue;
      const r = simuler(b, strat, ctxAutres, opts);
      out[cle] = { strat, ...r, stats: BT.statistiques(r.trades), debut: b[0][0], fin: b[b.length - 1][0] + 900, achatGarde: (b[b.length - 1][4] / b[0][1] - 1) * 100 }; // % gagné en achetant au début et en gardant
    }
    return out;
  }

  const api = { BOTS, simuler, lancerTous, contexte, ema, atr, rsi, local, croise, enNews, FOMC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.BotsRegles = api;
})(typeof window !== 'undefined' ? window : globalThis);
