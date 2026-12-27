// Indicateurs du graphique de la salle de backtest, façon TradingView :
// SMA, deux EMA, range de la session asiatique, order blocks, sessions (Tokyo, Londres, New York)
// et écart de taux US 10 ans − 2 ans (données FRED, mises à jour chaque jour par .github/workflows/taux.yml).
// Ce sont des versions maison des mêmes idées, pas le code des scripts TradingView d'origine.
// Règle d'or du backtest : chaque calcul n'utilise que les bougies déjà jouées (jusqu'à `cur`), jamais la suite.
(function (racine) {
  // ---------- Calculs (purs, testés dans tests/indicateurs.test.js) ----------
  function sma(bars, n) {
    const out = new Array(bars.length).fill(null); let s = 0;
    for (let i = 0; i < bars.length; i++) { s += bars[i][4]; if (i >= n) s -= bars[i - n][4]; if (i >= n - 1) out[i] = s / n; }
    return out;
  }
  function ema(bars, n) {
    const out = new Array(bars.length).fill(null), k = 2 / (n + 1); let e = null, s = 0;
    for (let i = 0; i < bars.length; i++) {
      const c = bars[i][4];
      if (i < n - 1) { s += c; continue; }
      if (i === n - 1) { s += c; e = s / n; } else e = c * k + e * (1 - k);
      out[i] = e;
    }
    return out;
  }
  function atr(bars, n = 14) {
    const out = new Array(bars.length).fill(null); let a = null;
    for (let i = 0; i < bars.length; i++) {
      const [, , h, l] = bars[i], pc = i ? bars[i - 1][4] : bars[i][4], tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
      a = a == null ? tr : (a * (n - 1) + tr) / n; if (i >= n - 1) out[i] = a;
    }
    return out;
  }
  // Minute locale (0–1439) et date d'un horodatage dans un fuseau, heure d'été comprise
  const formats = {};
  const vus = new Map(); // les mêmes heures reviennent à chaque affichage : on garde les réponses
  function heureFuseau(t, fuseau) {
    const cle = `${t}${fuseau}`, connu = vus.get(cle); if (connu) return connu; if (vus.size > 60000) vus.clear();
    const f = formats[fuseau] || (formats[fuseau] = new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
    const p = Object.fromEntries(f.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]));
    const l = { date: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute }; vus.set(cle, l); return l;
  }
  const SESSIONS = [
    { id: 'tokyo', nom: 'Tokyo', fuseau: 'Asia/Tokyo', debut: 9 * 60, fin: 18 * 60, coul: '#f472b6' },
    { id: 'londres', nom: 'Londres', fuseau: 'Europe/London', debut: 8 * 60, fin: 17 * 60, coul: '#60a5fa' },
    { id: 'newyork', nom: 'New York', fuseau: 'America/New_York', debut: 9 * 60 + 30, fin: 16 * 60, coul: '#fb923c' },
  ];
  // Blocs de session (début, fin, plus haut, plus bas) entre les index a et b inclus, sans dépasser cur
  function sessions(bars, a, b, cur, defs = SESSIONS) {
    const res = [];
    for (const s of defs) {
      let bloc = null;
      for (let i = Math.max(0, a); i <= Math.min(b, cur); i++) {
        const l = heureFuseau(bars[i][0], s.fuseau), dedans = l.min >= s.debut && l.min < s.fin;
        if (dedans && bloc && bloc.date === l.date) { bloc.fin = i; bloc.haut = Math.max(bloc.haut, bars[i][2]); bloc.bas = Math.min(bloc.bas, bars[i][3]); }
        else if (dedans) { if (bloc) res.push(bloc); bloc = { session: s, date: l.date, debut: i, fin: i, haut: bars[i][2], bas: bars[i][3] }; }
        else if (bloc) { res.push(bloc); bloc = null; }
      }
      if (bloc) res.push(bloc);
    }
    return res;
  }
  // Range asiatique : plus haut / plus bas de la session de Tokyo, prolongé jusqu'à la session suivante
  function rangesAsie(bars, a, b, cur) {
    const blocs = sessions(bars, Math.max(0, a - 40), b, cur, [SESSIONS[0]]);
    return blocs.map((x, k) => ({ ...x, jusqua: Math.min(cur, blocs[k + 1] ? blocs[k + 1].debut - 1 : cur) }));
  }
  // Order blocks : dernière bougie opposée avant une impulsion d'au moins `force` × ATR en `n` bougies.
  // Le bloc reste valable jusqu'à ce qu'une clôture le traverse (il est alors « mitigé »).
  function orderBlocks(bars, cur, { force = 1.5, n = 3, max = 3, recul = 300 } = {}) {
    const A = atr(bars), res = [];
    for (let j = Math.max(14, cur - recul); j <= cur - n; j++) {
      const [, o, h, l, c] = bars[j], a = A[j]; if (!a) continue;
      let mh = -Infinity, mb = Infinity;
      for (let k = j + 1; k <= j + n; k++) { mh = Math.max(mh, bars[k][4]); mb = Math.min(mb, bars[k][4]); }
      const haussier = c < o && mh - h >= force * a, baissier = c > o && l - mb >= force * a;
      if (!haussier && !baissier) continue;
      const ob = { type: haussier ? 'haussier' : 'baissier', i: j, haut: h, bas: l, fin: cur, mitige: false };
      for (let k = j + n + 1; k <= cur; k++) { const ck = bars[k][4]; if (haussier ? ck < l : ck > h) { ob.fin = k; ob.mitige = true; break; } }
      res.push(ob);
    }
    const actifs = (t) => res.filter((x) => x.type === t && !x.mitige).slice(-max);
    return [...actifs('haussier'), ...actifs('baissier')];
  }
  // Écart de taux à une date donnée (dernière valeur connue à cette date)
  function valeurTaux(serie, date) {
    if (!serie || !serie.length || date < serie[0][0]) return null;
    let lo = 0, hi = serie.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (serie[m][0] <= date) lo = m; else hi = m - 1; }
    return serie[lo][1];
  }

  // ---------- Réglages ----------
  const LISTE = [
    { id: 'sma', nom: 'SMA', periode: 20, coul: '#f59e0b' },
    { id: 'ema1', nom: 'EMA', periode: 9, coul: '#f23645' },
    { id: 'ema2', nom: 'EMA', periode: 21, coul: '#5b8cff' },
    { id: 'asie', nom: 'Asian Session Range', coul: '#22d3ee' },
    { id: 'ob', nom: 'Order Block Finder', coul: '#3ddc84' },
    { id: 'sessions', nom: 'Sessions (Tokyo, Londres, New York)', coul: '#fb923c' },
    { id: 'taux', nom: 'Bond Yield Spread (US 10 ans − 2 ans)', coul: '#e879f9' },
  ];
  const CLE = 'bt.indicateurs.v1';
  function lireReglages() { // premier passage : les deux EMA affichées, comme sur l'écran TradingView de Kendji
    let r = null; try { r = JSON.parse(localStorage.getItem(CLE)); } catch (e) { r = null; }
    if (!r || typeof r !== 'object') r = { ema1: { actif: true }, ema2: { actif: true } };
    const out = {}; LISTE.forEach((d) => { const x = r[d.id] || {}; out[d.id] = { actif: x.actif === true, periode: x.periode >= 2 && x.periode <= 400 ? Math.round(x.periode) : d.periode }; }); return out;
  }
  const ecrireReglages = (r) => { try { localStorage.setItem(CLE, JSON.stringify(r)); } catch (e) { /* stockage bloqué */ } };

  // ---------- Dessin ----------
  let tauxSerie = null, tauxEtat = 'attente';
  function chargerTaux(rappel) {
    if (tauxEtat !== 'attente') return; tauxEtat = 'chargement';
    fetch('data/taux.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      tauxSerie = j && Array.isArray(j.valeurs) ? j.valeurs.filter((v) => typeof v[1] === 'number') : null; tauxEtat = tauxSerie && tauxSerie.length ? 'pret' : 'vide'; rappel && rappel();
    }).catch(() => { tauxEtat = 'vide'; rappel && rappel(); });
  }
  const cache = {};
  function serieCachee(cle, bars, f) { const c = cache[cle]; if (c && c.bars === bars) return c.v; const v = f(); cache[cle] = { bars, v }; return v; }
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  // c : { g, bars, debut, cur, x(i absolu), y(prix), larg, haut (bas de la zone des prix), pas, dateDe(t), redessiner }
  function dessiner(c, R) {
    const { g, bars, debut, cur, x, y, larg, pas } = c, legende = [];
    g.save(); g.beginPath(); g.rect(0, 0, larg, c.haut); g.clip();
    // sessions (fond coloré + étiquette)
    if (R.sessions.actif) {
      for (const s of sessions(bars, debut, cur, cur)) {
        const x0 = x(s.debut) - pas / 2, x1 = x(s.fin) + pas / 2;
        g.fillStyle = rgba(s.session.coul, .07); g.fillRect(x0, y(s.haut), x1 - x0, y(s.bas) - y(s.haut));
        g.strokeStyle = rgba(s.session.coul, .55); g.lineWidth = 1; g.strokeRect(x0, y(s.haut), x1 - x0, y(s.bas) - y(s.haut));
        g.fillStyle = s.session.coul; g.font = '10px Space Grotesk, sans-serif'; g.textBaseline = 'bottom'; g.fillText(s.session.nom, x0 + 3, y(s.haut) - 2);
      }
      legende.push(['Sessions', '#fb923c']);
    }
    // range asiatique
    if (R.asie.actif) {
      for (const r of rangesAsie(bars, debut, cur, cur)) {
        if (r.jusqua < debut) continue;
        const x0 = x(r.debut) - pas / 2, xf = x(r.fin) + pas / 2, x1 = x(r.jusqua) + pas / 2;
        g.fillStyle = 'rgba(34,211,238,.10)'; g.fillRect(x0, y(r.haut), xf - x0, y(r.bas) - y(r.haut));
        g.strokeStyle = '#22d3ee'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(x0, y(r.haut)); g.lineTo(x1, y(r.haut)); g.moveTo(x0, y(r.bas)); g.lineTo(x1, y(r.bas)); g.stroke();
        g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x0, y(r.haut)); g.lineTo(x0, y(r.bas)); g.stroke(); g.setLineDash([]);
        // étiquettes à droite du range, pour ne pas chevaucher celles des sessions
        const xe = Math.min(x1, larg) - 3; g.fillStyle = '#22d3ee'; g.font = '10px Space Grotesk, sans-serif'; g.textAlign = 'right';
        g.textBaseline = 'bottom'; g.fillText('Asie haut', xe, y(r.haut) - 2); g.textBaseline = 'top'; g.fillText('Asie bas', xe, y(r.bas) + 2); g.textAlign = 'left';
      }
      legende.push(['Range Asie', '#22d3ee']);
    }
    // order blocks
    if (R.ob.actif) {
      for (const ob of orderBlocks(bars, cur)) {
        const coul = ob.type === 'haussier' ? '#3ddc84' : '#ff4d5e', x0 = Math.max(0, x(ob.i) - pas / 2), x1 = larg;
        g.fillStyle = rgba(coul, .14); g.fillRect(x0, y(ob.haut), x1 - x0, y(ob.bas) - y(ob.haut));
        g.strokeStyle = rgba(coul, .8); g.lineWidth = 1; g.strokeRect(x0, y(ob.haut), x1 - x0, y(ob.bas) - y(ob.haut));
        g.fillStyle = coul; g.font = '10px Space Grotesk, sans-serif'; g.textBaseline = 'middle'; g.fillText(ob.type === 'haussier' ? 'OB achat' : 'OB vente', x0 + 3, (y(ob.haut) + y(ob.bas)) / 2);
      }
      legende.push(['Order blocks', '#3ddc84']);
    }
    // moyennes mobiles
    for (const id of ['sma', 'ema1', 'ema2']) {
      const r = R[id]; if (!r.actif) continue;
      const def = LISTE.find((d) => d.id === id), n = Math.max(2, Math.min(400, Math.round(r.periode || def.periode)));
      const v = serieCachee(`${id}:${n}`, bars, () => (id === 'sma' ? sma(bars, n) : ema(bars, n)));
      g.strokeStyle = def.coul; g.lineWidth = 1.6; g.beginPath(); let ok = false;
      for (let i = debut; i <= cur; i++) { if (v[i] == null) continue; const px = x(i), py = y(v[i]); ok ? g.lineTo(px, py) : g.moveTo(px, py); ok = true; }
      g.stroke(); legende.push([`${def.nom} ${n}`, def.coul]);
    }
    g.restore();
    // écart de taux : petit panneau en bas du graphique
    if (R.taux.actif) {
      if (tauxEtat === 'attente') chargerTaux(c.redessiner);
      const h = 56, y0 = (c.basTaux ?? c.haut) - h - 4;
      g.fillStyle = 'rgba(14,15,20,.72)'; g.fillRect(0, y0, larg, h); g.strokeStyle = '#2a2c35'; g.strokeRect(0.5, y0 + .5, larg - 1, h - 1);
      g.font = '10px Space Grotesk, sans-serif'; g.textBaseline = 'top'; g.fillStyle = '#e879f9';
      if (tauxEtat !== 'pret') g.fillText(tauxEtat === 'vide' ? 'Écart de taux US 10 ans − 2 ans : données pas encore disponibles (mise à jour automatique chaque jour)' : 'Écart de taux : chargement…', 6, y0 + 6);
      else {
        const pts = []; for (let i = debut; i <= cur; i++) { const v = valeurTaux(tauxSerie, c.dateDe(bars[i][0])); if (v != null) pts.push([i, v]); }
        if (pts.length) {
          let lo = Math.min(0, ...pts.map((p) => p[1])), hi = Math.max(0, ...pts.map((p) => p[1])); if (hi - lo < .1) { hi += .05; lo -= .05; }
          const Y = (v) => y0 + 16 + (hi - v) / (hi - lo) * (h - 22);
          g.strokeStyle = '#3a3d48'; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(larg, Y(0)); g.stroke(); g.setLineDash([]);
          g.strokeStyle = '#e879f9'; g.lineWidth = 1.5; g.beginPath(); pts.forEach(([i, v], k) => (k ? g.lineTo(x(i), Y(v)) : g.moveTo(x(i), Y(v)))); g.stroke();
          const der = pts[pts.length - 1][1];
          g.fillStyle = '#e879f9'; g.fillText(`Écart de taux US 10 ans − 2 ans : ${der >= 0 ? '+' : ''}${der.toFixed(2).replace('.', ',')} %${der < 0 ? ' (courbe inversée)' : ''}`, 6, y0 + 4);
        } else g.fillText('Écart de taux : pas de donnée pour ces dates', 6, y0 + 6);
      }
      legende.push(['Écart de taux', '#e879f9']);
    }
    if (c.sansLegende) return;
    // légende en haut à gauche
    g.font = '11px Space Grotesk, sans-serif'; g.textBaseline = 'top'; let lx = 6;
    for (const [t, coul] of legende) { const w = g.measureText(t).width + 16; g.fillStyle = 'rgba(14,15,20,.8)'; g.fillRect(lx - 2, 4, w, 16); g.fillStyle = coul; g.fillRect(lx + 2, 9, 6, 6); g.fillStyle = '#d6d8e2'; g.fillText(t, lx + 11, 6); lx += w + 4; }
  }

  // ---------- Panneau « Indicateurs » (liste avec œil, façon TradingView) ----------
  function installer(bouton, conteneur, redessiner) {
    let R = lireReglages();
    const rendre = () => {
      conteneur.innerHTML = LISTE.map((d) => {
        const r = R[d.id];
        return `<div class="bi-ligne${r.actif ? '' : ' off'}"><span class="bi-pt" style="background:${d.coul}"></span><span class="bi-nom">${d.nom}</span>${d.periode ? `<input type="number" min="2" max="400" step="1" value="${r.periode}" data-p="${d.id}" aria-label="Période ${d.nom}">` : ''}<button type="button" class="bi-oeil" data-o="${d.id}" aria-pressed="${r.actif}" aria-label="${r.actif ? 'Masquer' : 'Afficher'} ${d.nom}">${r.actif ? '👁' : '<s>👁</s>'}</button></div>`;
      }).join('') + '<p class="bi-note">Versions maison des indicateurs TradingView, calculées seulement sur les bougies déjà jouées.</p>';
    };
    rendre();
    bouton.addEventListener('click', () => { conteneur.hidden = !conteneur.hidden; bouton.setAttribute('aria-expanded', String(!conteneur.hidden)); });
    conteneur.addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (!b) return; const r = R[b.dataset.o]; r.actif = !r.actif; ecrireReglages(R); rendre(); redessiner(); });
    conteneur.addEventListener('change', (e) => { const i = e.target.closest('[data-p]'); if (!i) return; const v = Math.round(+i.value); if (v >= 2 && v <= 400) { R[i.dataset.p].periode = v; ecrireReglages(R); redessiner(); } });
    const nb = () => LISTE.filter((d) => R[d.id].actif).length;
    return { reglages: () => R, actifs: nb, dessiner: (c) => dessiner(c, R) };
  }

  const api = { sma, ema, atr, heureFuseau, sessions, rangesAsie, orderBlocks, valeurTaux, SESSIONS, LISTE, installer, dessiner, lireReglages, ecrireReglages };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.BTIndicateurs = api;
})(typeof window !== 'undefined' ? window : globalThis);
