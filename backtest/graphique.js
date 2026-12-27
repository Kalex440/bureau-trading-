// Graphique de la salle de backtest : bougies, unités de temps, moyennes mobiles, zoom, réticule et outils de dessin.
// Le graphique ne reçoit que les bougies déjà jouées : rien de la suite n'est lu ni affiché.
// Tests des calculs : node --test tests/graphique.test.js
(function (racine) {
  const REUNION = 4 * 3600;

  // ---------- Calculs (sans affichage) ----------
  // Regroupe les bougies de 15 min (jusqu'à cur inclus) en bougies de tf minutes. La journée est celle de La Réunion.
  function agreger(bars, cur, tf) {
    if (tf <= 15) return bars.slice(0, cur + 1);
    const pas = tf * 60, dec = tf >= 1440 ? REUNION : 0, out = []; let cle = null;
    for (let i = 0; i <= cur && i < bars.length; i++) {
      const b = bars[i], k = Math.floor((b[0] + dec) / pas);
      if (k !== cle) { cle = k; out.push([k * pas - dec, b[1], b[2], b[3], b[4]]); continue; }
      const d = out[out.length - 1]; d[2] = Math.max(d[2], b[2]); d[3] = Math.min(d[3], b[3]); d[4] = b[4];
    }
    return out;
  }
  // Pas « rond » (1, 2, 2,5 ou 5 × une puissance de 10) pour l'échelle des prix
  function pasRond(brut) { const p = 10 ** Math.floor(Math.log10(brut)), r = brut / p; return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p; }
  // Position (nombre à virgule) d'une heure dans les bougies, et l'inverse ; au-delà de la dernière, on prolonge.
  function indexDe(A, t, tfs) {
    const n = A.length - 1; if (n < 0) return 0;
    if (t >= A[n][0]) return n + (t - A[n][0]) / tfs;
    if (t <= A[0][0]) return (t - A[0][0]) / tfs;
    let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (A[m][0] <= t) a = m; else b = m; }
    return a + (t - A[a][0]) / (A[b][0] - A[a][0]);
  }
  function tempsDe(A, i, tfs) {
    const n = A.length - 1; if (i >= n) return A[n][0] + (i - n) * tfs; if (i <= 0) return A[0][0] + i * tfs;
    const a = Math.floor(i); return A[a][0] + (i - a) * (A[a + 1][0] - A[a][0]);
  }
  const calculs = { agreger, pasRond, indexDe, tempsDe};
  if (typeof module !== 'undefined' && module.exports) { module.exports = calculs; return; }

  // ---------- Graphique ----------
  const C = { fond: '#151924', grille: '#222631', texte: '#b2b5be', fort: '#e6e8ee', haut: '#089981', bas: '#f23645', bleu: '#2962ff', reticule: '#8a8e9b', etiq: '#2f3341' };
  const POLICE = "-apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,Ubuntu,sans-serif";
  const MARGE = 14; // bougies vides à droite

  // o : { canvas, donnees(), reglages (tf, type, rect), indicateurs(vue), apres(vue) → dessins, survol(barre), change(), reserve(), deplacer(ligne, prix) }
  function creer(o) {
    const cv = o.canvas, R = o.reglages, V = { pas: 9, off: MARGE, auto: true, hi: 1, lo: 0 }, copie = document.createElement('canvas');
    let W = 0, H = 0, larg = 0, haut = 0, A = [], D = null, cle = '', souris = null, geste = null, lignes = [], tire = null; const doigts = new Map();
    const tfs = () => R.tf * 60;
    const X = (i) => larg - (A.length - 1 + V.off - i) * V.pas - V.pas / 2, I = (x) => A.length - 1 + V.off - (larg - x - V.pas / 2) / V.pas;
    const Y = (p) => (V.hi - p) / (V.hi - V.lo) * haut, P = (y) => V.hi - y / haut * (V.hi - V.lo);
    const xt = (t) => X(indexDe(A, t, tfs())), tx = (x) => tempsDe(A, I(x), tfs());
    const fmt = (p) => p.toLocaleString('fr-FR', { minimumFractionDigits: D.dec, maximumFractionDigits: D.dec });
    const loc = (t) => new Date((t + REUNION) * 1000);
    // date cachée : les jours deviennent J, J+1, J−1 autour de la séance
    const jourTxt = (d, long) => { if (!D.masque) return long ? `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })} '${String(d.getUTCFullYear()).slice(2)}` : null; const n = Math.round((Date.parse(d.toISOString().slice(0, 10)) - Date.parse(D.masque)) / 864e5); return n ? `J${n > 0 ? '+' : '−'}${Math.abs(n)}` : 'J'; };
    const hm = (d) => `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
    const borner = () => { V.pas = Math.min(60, Math.max(1.2, V.pas)); V.off = Math.min(larg / V.pas - 3, Math.max(4 - A.length, V.off)); };

    function calculer() {
      D = o.donnees(); if (!D || !D.bars.length) return false;
      const k = [D.actif, D.bars.length, D.cur, R.tf].join('|');
      if (k !== cle || calculer.bars !== D.bars) { cle = k; calculer.bars = D.bars; A = agreger(D.bars, D.cur, R.tf); }
      return true;
    }

    function dessiner() {
      const dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; if (!W || !calculer()) return;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = C.fond; g.fillRect(0, 0, W, H);
      g.font = `12px ${POLICE}`; larg = W - Math.max(64, Math.ceil(g.measureText(fmt(A[A.length - 1][4])).width) + 18); haut = H - 28; borner();
      const i0 = Math.max(0, Math.floor(I(0))), i1 = Math.min(A.length - 1, Math.ceil(I(larg)));
      if (V.auto && !tire) {
        let hi = -Infinity, lo = Infinity;
        for (let i = i0; i <= i1; i++) { hi = Math.max(hi, A[i][2]); lo = Math.min(lo, A[i][3]); }
        if (!tire) D.niveaux.forEach(({ prix: p }) => { hi = Math.max(hi, p); lo = Math.min(lo, p); });
        if (!Number.isFinite(hi)) { hi = A[A.length - 1][2]; lo = A[A.length - 1][3]; }
        const e = hi - lo || Math.abs(hi) * 0.001 || 1, hUtile = Math.max(0.3, 1 - (o.reserve() + 24) / haut); // place gardée en haut (légende) et en bas (barre de replay)
        const mh = haut > 420 ? 0.1 : 0.06, tot = e / Math.max(0.25, hUtile - mh); V.hi = hi + tot * mh; V.lo = V.hi - tot;
      }
      // grille, prix et heures
      const pasP = pasRond((V.hi - V.lo) / Math.max(2, haut / 62)); g.textBaseline = 'middle'; g.lineWidth = 1;
      const ligneV = (x) => { g.strokeStyle = C.grille; g.beginPath(); g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, haut); g.stroke(); };
      const prixAxe = [];
      for (let p = Math.ceil(V.lo / pasP) * pasP; p <= V.hi; p += pasP) { const y = Math.round(Y(p)) + 0.5; g.strokeStyle = C.grille; g.beginPath(); g.moveTo(0, y); g.lineTo(larg, y); g.stroke(); prixAxe.push([p, y]); }
      const jalons = [], place = (x) => jalons.every((j) => Math.abs(j[0] - x) >= 62), fin = Math.ceil(I(larg));
      const pasMin = [15, 30, 60, 180, 360, 720, 1440].find((m) => m / R.tf * V.pas >= 62) || 1440; let prec = null;
      const cand = []; for (let i = Math.max(0, i0 - 1); i <= fin; i++) { const d = loc(tempsDe(A, i, tfs())), j = d.toISOString().slice(0, 10); cand.push([X(i), d, prec !== null && prec !== j]); prec = j; }
      cand.filter((c) => c[2]).forEach(([x, d]) => { if (x > 0 && place(x)) jalons.push([x, jourTxt(d) || (d.getUTCDate() === 1 || V.pas * 1440 / R.tf < 40 ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : String(d.getUTCDate())), true]); });
      if (R.tf < 1440) cand.filter((c) => !c[2] && (c[1].getUTCHours() * 60 + c[1].getUTCMinutes()) % pasMin === 0).forEach(([x, d]) => { if (x > 0 && place(x)) jalons.push([x, hm(d), false]); });
      jalons.forEach(([x]) => ligneV(x));
      // filigrane
      g.textAlign = 'center'; g.fillStyle = 'rgba(178,181,190,.13)'; const tf = { 15: '15', 30: '30', 60: '1H', 240: '4H', 1440: '1J' }[R.tf];
      const gros = Math.min(96, larg / 8); g.font = `600 ${gros}px ${POLICE}`; g.fillText(`${D.actif}, ${tf}`, larg / 2, haut * 0.46); g.font = `600 ${gros * 0.46}px ${POLICE}`; g.fillText(D.nom, larg / 2, haut * 0.46 + gros * 0.95);
      g.textAlign = 'left'; g.save(); g.beginPath(); g.rect(0, 0, larg, haut); g.clip(); g.font = `12px ${POLICE}`;
      // rectangle de 18h30
      if (D.rect && R.rect) {
        const x0 = xt(D.bars[D.rect.i][0]) - V.pas / 2, y0 = Y(D.rect.haut), h0 = Y(D.rect.bas) - y0;
        g.fillStyle = 'rgba(255,193,7,.10)'; g.fillRect(x0, y0, larg - x0, h0); g.strokeStyle = 'rgba(255,193,7,.75)'; g.setLineDash([4, 3]); g.strokeRect(x0, y0, larg - x0 + 2, h0); g.setLineDash([]); g.fillStyle = '#ffc107'; g.fillText(D.rect.nom, x0 + 4, y0 - 9);
      }
      // annonces économiques
      D.annonces.forEach((e) => { const x = Math.round(xt(e.t)) + 0.5; if (x < 0 || x > larg) return; g.strokeStyle = e.fort ? 'rgba(255,111,97,.75)' : 'rgba(255,193,7,.35)'; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, haut); g.stroke(); g.setLineDash([]); g.fillStyle = e.fort ? '#ff6f61' : '#c79a1b'; g.font = `600 11px ${POLICE}`; g.fillText(e.court, x + 4, haut - o.reserve() - 12 - (e.rang || 0) * 14); });
      g.font = `12px ${POLICE}`;
      // bougies
      const lc = Math.max(1, Math.floor(V.pas * 0.72)), type = R.type;
      if (type === 'ligne') { g.strokeStyle = C.bleu; g.lineWidth = 2; g.beginPath(); for (let i = i0; i <= i1; i++) g[i === i0 ? 'moveTo' : 'lineTo'](X(i), Y(A[i][4])); g.stroke(); g.lineWidth = 1; }
      else for (let i = i0; i <= i1; i++) {
        const [, op, h, l, c] = A[i], up = c >= op, x = Math.round(X(i)) + 0.5, y1 = Math.round(Y(Math.max(op, c))), y2 = Math.max(y1 + 1, Math.round(Y(Math.min(op, c)))); g.strokeStyle = g.fillStyle = up ? C.haut : C.bas;
        g.beginPath();
        if (type === 'barres') { g.moveTo(x, Y(h)); g.lineTo(x, Y(l)); g.moveTo(x - lc / 2, Y(op)); g.lineTo(x, Y(op)); g.moveTo(x, Y(c)); g.lineTo(x + lc / 2, Y(c)); g.stroke(); continue; }
        g.moveTo(x, Y(h)); g.lineTo(x, y1); g.moveTo(x, y2); g.lineTo(x, Y(l)); g.stroke();
        if (type === 'creuses' && up && lc > 2) g.strokeRect(x - lc / 2, y1 + 0.5, lc, Math.max(1, y2 - y1 - 1)); else g.fillRect(x - lc / 2, y1, lc, y2 - y1);
      }
      const vue = { g, bars: A, debut: i0, cur: A.length - 1, x: X, y: Y, larg, larg2: W, haut, bas: haut, pas: V.pas, tfs: tfs(), basTaux: haut - o.reserve(), idx: I, prix: P, dec: D.dec };
      const der = o.indicateurs(vue) || []; g.font = `12px ${POLICE}`; g.lineWidth = 1; g.textBaseline = 'middle'; g.textAlign = 'left';
      // trades déjà pris (sorties comprises, seulement s'ils sont finis à cette heure)
      D.trades.forEach((t) => {
        const x = xt(t.t), y = Y(t.entree), x2 = xt(t.tFin), y2 = Y(t.sortie), c = t.r > 0 ? C.haut : t.r < 0 ? C.bas : C.texte; if (x2 < -20 || x > larg) return;
        g.strokeStyle = c; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]); fleche(g, x, y, t.sens); g.fillStyle = c; g.beginPath(); g.arc(x2, y2, 4, 0, 7); g.fill();
      });
      // position ouverte ou ordre en attente
      const etiq = []; lignes = [];
      if (D.zone) { const z = D.zone, x0 = z.t ? xt(z.t) : larg - 90; [[z.but, 'rgba(8,153,129,.13)'], [z.stop, 'rgba(242,54,69,.13)']].forEach(([q, c]) => { g.fillStyle = c; g.fillRect(x0, Math.min(Y(z.entree), Y(q)), larg - x0, Math.abs(Y(q) - Y(z.entree))); }); if (z.t) fleche(g, x0, Y(z.entree), z.sens); }
      D.niveaux.forEach((n) => {
        const p = tire && tire.id === n.id ? tire.prix : n.prix, y = Math.round(Y(p)) + 0.5, t = n.mobile ? `${n.nom} ⇕` : n.nom, w = g.measureText(t).width + 14;
        g.strokeStyle = n.coul; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(0, y); g.lineTo(larg, y); g.stroke(); g.setLineDash([]); g.fillStyle = n.coul; g.beginPath(); g.roundRect(larg - w - 6, y - 10, w, 20, 3); g.fill(); g.fillStyle = '#fff'; g.fillText(t, larg - w + 1, y); etiq.push([p, n.coul]);
        if (n.mobile) lignes.push({ id: n.id, y, x: larg - w - 6 });
      });
      g.restore();
      // échelle des prix
      g.fillStyle = C.texte; g.font = `12px ${POLICE}`; prixAxe.forEach(([p, y]) => { if (y > 8 && y < haut - 6) g.fillText(fmt(p), larg + 8, y); });
      const boite = (p, c, txt) => { const y = Math.min(haut - 10, Math.max(10, Y(p))); g.fillStyle = c; g.beginPath(); g.roundRect(larg + 2, y - 10, W - larg - 4, 20, 3); g.fill(); g.fillStyle = '#fff'; g.fillText(txt || fmt(p), larg + 8, y); };
      const dansEcran = (p) => p <= V.hi && p >= V.lo; der.forEach(([v, c]) => { if (dansEcran(v)) boite(v, c); }); etiq.forEach(([p, c]) => { if (dansEcran(p)) boite(p, c); });
      const b = A[A.length - 1], cd = b[4] >= b[1] ? C.haut : C.bas; if (dansEcran(b[4])) { g.strokeStyle = cd; g.setLineDash([1, 2]); g.beginPath(); g.moveTo(0, Math.round(Y(b[4])) + 0.5); g.lineTo(larg, Math.round(Y(b[4])) + 0.5); g.stroke(); g.setLineDash([]); boite(b[4], cd); }
      // échelle du temps
      g.textAlign = 'center'; jalons.forEach(([x, t, gras]) => { if (x < 16 || x > larg - 12) return; g.font = `${gras ? '600 ' : ''}12px ${POLICE}`; g.fillStyle = gras ? C.fort : C.texte; g.fillText(t, x, haut + 14); });
      copie.width = cv.width; copie.height = cv.height; copie.getContext('2d').drawImage(cv, 0, 0);
      reticule(); o.apres(vue);
    }
    const fleche = (g, x, y, s) => { g.fillStyle = s > 0 ? C.bleu : C.bas; g.beginPath(); g.moveTo(x, y + s * 5); g.lineTo(x - 6, y + s * 15); g.lineTo(x + 6, y + s * 15); g.fill(); };
    // Le réticule se dessine par-dessus une copie du graphique : la souris ne relance aucun calcul
    function reticule() {
      if (!W || !A.length) return; const dpr = Math.min(devicePixelRatio || 1, 2), g = cv.getContext('2d'), b = A[A.length - 1];
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(copie, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.textBaseline = 'middle'; g.lineWidth = 1; g.textAlign = 'center';
      const boite = (p, c) => { const y = Math.min(haut - 10, Math.max(10, Y(p))); g.fillStyle = c; g.beginPath(); g.roundRect(larg + 2, y - 10, W - larg - 4, 20, 3); g.fill(); g.fillStyle = '#fff'; g.fillText(fmt(p), larg + 8, y); };
      if (souris && souris.x < larg && souris.y < haut) {
        const i = Math.round(I(souris.x)), x = Math.round(X(i)) + 0.5, y = Math.round(souris.y) + 0.5, d = loc(tempsDe(A, i, tfs()));
        g.strokeStyle = C.reticule; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, haut); g.moveTo(0, y); g.lineTo(larg, y); g.stroke(); g.setLineDash([]);
        const t = `${jourTxt(d, true)}${R.tf < 1440 ? '   ' + hm(d) : ''}`; g.font = `600 12px ${POLICE}`;
        const w = g.measureText(t).width + 18, cx = Math.min(larg - w / 2, Math.max(w / 2, x)); g.fillStyle = C.etiq; g.beginPath(); g.roundRect(cx - w / 2, haut + 2, w, 23, 3); g.fill(); g.fillStyle = '#fff'; g.fillText(t, cx, haut + 14); g.textAlign = 'left'; boite(P(souris.y), C.etiq);
        o.survol(A[Math.min(A.length - 1, Math.max(0, i))], A[Math.min(A.length - 1, Math.max(0, i)) - 1]);
      } else o.survol(b, A[A.length - 2]);
      g.textAlign = 'left';
    }

    // ---------- Souris et doigts ----------
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const prise = (m) => lignes.find((l) => Math.abs(l.y - m.y) < 11 && m.x >= l.x && m.x <= larg);
    cv.addEventListener('pointerdown', (e) => {
      if (e.button || !D) return; const m = pos(e); doigts.set(e.pointerId, m); souris = m;
      if (doigts.size === 2) { tire = null; const [a, b] = [...doigts.values()]; geste = { t: 'pince', d: Math.hypot(a.x - b.x, a.y - b.y), pas: V.pas, i: I((a.x + b.x) / 2) }; return; }
      if (m.x >= larg) { geste = { t: 'prix', y: m.y, hi: V.hi, lo: V.lo }; return; } if (m.y >= haut) { geste = { t: 'temps', x: m.x, pas: V.pas }; return; }
      const l = prise(m); if (l) { tire = { id: l.id, prix: P(l.y) }; geste = { t: 'ligne' }; return; }
      geste = { t: 'glisser', x: m.x, y: m.y, off: V.off, hi: V.hi, lo: V.lo };
    });
    cv.addEventListener('pointermove', (e) => {
      if (!D) return; const m = pos(e); souris = m; if (doigts.has(e.pointerId)) doigts.set(e.pointerId, m); const G = geste;
      if (!G) { cv.style.cursor = m.x >= larg || prise(m) ? 'ns-resize' : m.y >= haut ? 'ew-resize' : 'crosshair'; reticule(); return; }
      if (G.t === 'pince' && doigts.size === 2) { const [a, b] = [...doigts.values()]; V.pas = G.pas * Math.hypot(a.x - b.x, a.y - b.y) / (G.d || 1); borner(); V.off += G.i - I((a.x + b.x) / 2); }
      else if (G.t === 'glisser') { V.off = G.off - (m.x - G.x) / V.pas; if (!V.auto) { const k = (m.y - G.y) / haut * (G.hi - G.lo); V.hi = G.hi + k; V.lo = G.lo + k; } }
      else if (G.t === 'prix') { const k = Math.exp((m.y - G.y) / 180), c = (G.hi + G.lo) / 2, h = (G.hi - G.lo) / 2 * k; if (Math.abs(m.y - G.y) > 2) { V.auto = false; V.hi = c + h; V.lo = c - h; o.change(); } }
      else if (G.t === 'temps') V.pas = G.pas * Math.exp((m.x - G.x) / 180);
      else if (G.t === 'ligne' && tire) { tire.prix = +P(Math.max(0, Math.min(haut, m.y))).toFixed(D.dec); G.bouge = true; }
      dessiner();
    });
    const lacher = (e) => {
      const G = geste, t = tire; doigts.delete(e.pointerId); geste = null; tire = null; if (e.pointerType === 'touch') souris = null; if (!D) return;
      if (G && G.t === 'ligne' && t && G.bouge && e.type === 'pointerup') o.deplacer(t.id, t.prix);
      dessiner();
    };
    cv.addEventListener('pointerup', lacher); cv.addEventListener('pointercancel', lacher);
    cv.addEventListener('pointerleave', () => { if (!geste) { souris = null; reticule(); } });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); if (!D) return; const m = pos(e); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) V.off += e.deltaX / V.pas; else { const i = I(m.x); V.pas *= Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) / 600); borner(); V.off += i - I(m.x); } dessiner(); }, { passive: false });
    cv.addEventListener('dblclick', (e) => { const m = pos(e); if (m.x >= larg) { V.auto = true; o.change(); dessiner(); } else if (m.y >= haut) api.recentrer(); });

    const api = {
      dessiner, vue: V,
      zoomer(k) { const i = A.length - 1 + V.off; V.pas *= k; borner(); V.off = Math.min(V.off, i - A.length + 1); dessiner(); },
      recentrer() { V.pas = 9; V.off = MARGE; V.auto = true; o.change(); dessiner(); },
      // trop de bougies pour l'écran : on passe à l'unité de temps au-dessus
      periode(jours) {
        if (!calculer()) return; const fin = D.bars[D.cur][0], debut = jours ? fin - jours * 86400 : 0, nb = D.bars.slice(0, D.cur + 1).filter((b) => b[0] >= debut).length * 15;
        while (R.tf < 1440 && nb / R.tf * 2 > larg) R.tf = { 15: 30, 30: 60, 60: 240, 240: 1440 }[R.tf];
        calculer(); const n = jours ? A.length - Math.max(0, Math.floor(indexDe(A, debut, tfs()))) : A.length;
        V.pas = larg / (Math.max(5, n) * 1.06); borner(); V.off = Math.min(MARGE, n * 0.06); V.auto = true; o.change(); dessiner();
      },
      allerFin() { if (V.off < 0) V.off = MARGE; },
      auto() { V.auto = !V.auto; o.change(); dessiner(); },
    };
    return api;
  }
  racine.BTGraphique = Object.assign({ creer }, calculs);
})(typeof window !== 'undefined' ? window : globalThis);
