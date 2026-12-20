// Images des alertes Telegram : graphique OPR (bougies 15 min, rectangle de 18h30, cassure, entrée, stop, objectifs)
// et tableau visuel du check-up de 17h45. Dessinés en SVG puis convertis en PNG avec @resvg/resvg-js.
const path = require('path');
const M = require('../backtest/moteur.js');
const A = require('../backtest/checkup-moteur.js');

const C = { fond: '#0b1020', carte: '#121a30', grille: '#1f2a47', texte: '#e8ecf7', doux: '#8b94ad', hausse: '#22c55e', baisse: '#ef4444', neutre: '#64748b', rect: '#3b82f6', or: '#fbbf24', blanc: '#ffffff' };
const POLICE = 'DejaVu Sans';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nb = (x, d) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x) => `${x >= 0 ? '+' : '−'}${nb(Math.abs(x) * 100, 2)} %`;
const heure = (t) => M.texteHeure(M.heureLocale(t).min);
const txt = (x, y, s, { taille = 16, coul = C.texte, gras = false, ancre = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-family="${POLICE}" font-size="${taille}" fill="${coul}"${gras ? ' font-weight="bold"' : ''} text-anchor="${ancre}">${esc(s)}</text>`;
const pastille = (x, y, w, h, fond, s, coul = C.blanc, taille = 15) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fond}"/>${txt(x + w / 2, y + h / 2 + taille * 0.36, s, { taille, coul, gras: true, ancre: 'middle' })}`;

// --- Graphique OPR d'un actif pour la journée `date`
function svgOPR(a, bars, date, o = A.opr(bars, date)) {
  const W = 1200, H = 760, gx = 30, dx = W - 120, gy = 130, dy = H - 95;
  // fenêtre : de 17h00 (heure de La Réunion) à la dernière bougie du jour, 44 bougies au plus
  let debut = bars.findIndex((b) => { const l = M.heureLocale(b[0]); return l.date === date && l.min >= 17 * 60; });
  if (debut < 0) debut = Math.max(0, bars.length - 32);
  let fin = bars.length - 1;
  while (fin > debut && M.heureLocale(bars[fin][0]).date > date) fin--;
  if (fin - debut > 43) debut = fin - 43;
  const vue = bars.slice(debut, fin + 1), n = Math.max(vue.length, 24);
  const s = o.signal, niveaux = [];
  if (o.rect) niveaux.push(o.rect.haut, o.rect.bas);
  if (s) niveaux.push(s.stop, s.tp2, s.entree);
  let lo = Math.min(...vue.map((b) => b[3]), ...niveaux), hi = Math.max(...vue.map((b) => b[2]), ...niveaux);
  const marge = (hi - lo || hi * 0.002) * 0.1; lo -= marge; hi += marge;
  const pas = (dx - gx) / n, X = (i) => gx + (i - debut + 0.5) * pas, Y = (p) => gy + ((hi - p) / (hi - lo)) * (dy - gy);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`, `<rect width="${W}" height="${H}" fill="${C.fond}"/>`];

  // en-tête : actif, date, état de l'OPR
  const [statut, coulStatut] = !o.rect ? ['En attente de 18h30', C.neutre]
    : s ? (s.suite?.some((e) => e.type.startsWith('stop')) && !s.suite.some((e) => e.type.startsWith('objectif')) ? ['Stop touché', C.baisse]
      : s.suite?.some((e) => e.type === 'objectif 2R') ? ['TP2 atteint', C.hausse]
        : s.suite?.some((e) => e.type === 'objectif 1R') ? ['TP1 atteint', C.hausse]
          : [s.sens > 0 ? 'Signal ACHAT' : 'Signal VENTE', s.sens > 0 ? C.hausse : C.baisse])
      : o.phase === 'rien' ? ['Pas de trade', C.neutre]
        : o.cassure ? [`Cassure ${o.cassure.sens > 0 ? 'du haut' : 'du bas'}`, C.or] : ['Rectangle tracé', C.rect];
  out.push(txt(gx, 52, a.nom, { taille: 36, gras: true }));
  out.push(txt(gx + 18 + a.nom.length * 27, 52, `OPR du ${date.split('-').reverse().join('/')}`, { taille: 20, coul: C.doux }));
  out.push(pastille(W - 300, 22, 270, 42, coulStatut, statut, C.blanc, 18));
  out.push(txt(gx, 88, `Bougies 15 min · heure de La Réunion · prix de l’${a.suivi || a.nom}`, { taille: 15, coul: C.doux }));

  // grille et axe des prix
  for (let k = 0; k <= 5; k++) {
    const p = lo + ((hi - lo) * k) / 5, y = Y(p);
    out.push(`<line x1="${gx}" y1="${y}" x2="${dx}" y2="${y}" stroke="${C.grille}" stroke-width="1"/>`, txt(dx + 10, y + 5, nb(p, a.dec), { taille: 13, coul: C.doux }));
  }
  vue.forEach((b, k) => { const l = M.heureLocale(b[0]); if (l.min % 60 === 0) out.push(`<line x1="${X(debut + k)}" y1="${gy}" x2="${X(debut + k)}" y2="${dy}" stroke="${C.grille}" stroke-dasharray="2 4"/>`, txt(X(debut + k), dy + 24, M.texteHeure(l.min), { taille: 13, coul: C.doux, ancre: 'middle' })); });

  // rectangle de 18h30, prolongé jusqu'au bord droit
  if (o.rect) {
    const x0 = X(o.iRef) - pas / 2;
    out.push(`<rect x="${x0}" y="${Y(o.rect.haut)}" width="${dx - x0}" height="${Math.max(2, Y(o.rect.bas) - Y(o.rect.haut))}" fill="${C.rect}" fill-opacity="0.16" stroke="${C.rect}" stroke-opacity="0.7" stroke-dasharray="6 4"/>`);
    out.push(txt(x0 + 6, Y(o.rect.haut) - 8, `Rectangle 18h30 · ${nb(o.rect.bas, a.dec)} – ${nb(o.rect.haut, a.dec)}`, { taille: 14, coul: '#93c5fd', gras: true }));
  }

  // bougies
  vue.forEach((b, k) => {
    const [, op, h, l, c] = b, x = X(debut + k), coul = c >= op ? C.hausse : C.baisse;
    out.push(`<line x1="${x}" y1="${Y(h)}" x2="${x}" y2="${Y(l)}" stroke="${coul}" stroke-width="1.5"/>`);
    const y1 = Y(Math.max(op, c)), hb = Math.max(1.5, Math.abs(Y(op) - Y(c)));
    out.push(`<rect x="${x - pas * 0.32}" y="${y1}" width="${pas * 0.64}" height="${hb}" fill="${coul}" rx="1.5"/>`);
  });

  // cassure
  if (o.cassure && o.cassure.i >= debut && o.cassure.i <= fin) {
    const b = bars[o.cassure.i], x = X(o.cassure.i), up = o.cassure.sens > 0, y = up ? Y(b[2]) - 16 : Y(b[3]) + 16;
    out.push(`<path d="M${x} ${y + (up ? 8 : -8)} l-9 ${up ? 12 : -12} h18 z" fill="${C.or}" transform="rotate(${up ? 180 : 0} ${x} ${y})"/>`);
    out.push(pastille(x - 52, up ? y - 44 : y + 14, 104, 26, C.or, o.planB ? 'Plan B' : 'Cassure', '#1a1300', 13));
  }

  // signal : entrée, stop, objectifs
  if (s) {
    const x0 = X(s.i) - pas / 2, rel = (p) => pct((p - s.entree) / s.entree);
    const etiquettes = [];
    const ligne = (p, coul, nom, tiret) => {
      out.push(`<line x1="${x0}" y1="${Y(p)}" x2="${dx}" y2="${Y(p)}" stroke="${coul}" stroke-width="2"${tiret ? ' stroke-dasharray="8 5"' : ''}/>`);
      etiquettes.push({ y: Y(p) - 12, coul, t: `${nom} ${nb(p, a.dec)}${nom === 'Entrée' ? '' : ` (${rel(p)})`}` });
    };
    const poserEtiquettes = () => { // écarte les étiquettes trop proches pour qu'elles restent lisibles
      etiquettes.sort((u, v) => u.y - v.y);
      for (let k = 1; k < etiquettes.length; k++) etiquettes[k].y = Math.max(etiquettes[k].y, etiquettes[k - 1].y + 22);
      etiquettes.forEach((e) => out.push(`<rect x="${dx - 250}" y="${e.y - 10}" width="246" height="20" rx="4" fill="${C.fond}" fill-opacity="0.85"/>`, txt(dx - 8, e.y + 5, e.t, { taille: 13, coul: e.coul, gras: true, ancre: 'end' })));
    };
    out.push(`<rect x="${x0}" y="${Math.min(Y(s.entree), Y(s.tp2))}" width="${dx - x0}" height="${Math.abs(Y(s.tp2) - Y(s.entree))}" fill="${C.hausse}" fill-opacity="0.08"/>`);
    out.push(`<rect x="${x0}" y="${Math.min(Y(s.entree), Y(s.stop))}" width="${dx - x0}" height="${Math.abs(Y(s.stop) - Y(s.entree))}" fill="${C.baisse}" fill-opacity="0.10"/>`);
    ligne(s.tp2, C.hausse, 'TP2 2R', true); ligne(s.tp1, C.hausse, 'TP1 1R', true); ligne(s.stop, C.baisse, 'Stop', false); ligne(s.entree, C.blanc, 'Entrée', false); poserEtiquettes();
    const xe = X(s.i), up = s.sens > 0;
    out.push(`<circle cx="${xe}" cy="${Y(s.entree)}" r="7" fill="${up ? C.hausse : C.baisse}" stroke="${C.blanc}" stroke-width="2"/>`);
    out.push(pastille(xe - 45, up ? Y(bars[s.i][3]) + 14 : Y(bars[s.i][2]) - 40, 90, 26, up ? C.hausse : C.baisse, up ? 'ACHAT' : 'VENTE', C.blanc, 13));
    (s.suite || []).forEach((e) => {
      const i = bars.findIndex((b) => b[0] === e.t); if (i < debut || i > fin) return;
      const ok = e.type.startsWith('objectif'), x = X(i), y = Y(e.prix);
      out.push(`<circle cx="${x}" cy="${y}" r="11" fill="${ok ? C.hausse : C.baisse}" stroke="${C.blanc}" stroke-width="2"/>`);
      out.push(ok ? `<path d="M${x - 5} ${y} l3.5 4 l6.5 -8" stroke="${C.blanc}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="M${x - 4.5} ${y - 4.5} l9 9 M${x + 4.5} ${y - 4.5} l-9 9" stroke="${C.blanc}" stroke-width="2.6" stroke-linecap="round"/>`);
    });
  }

  // dernier prix
  const der = vue[vue.length - 1];
  if (der) out.push(`<line x1="${gx}" y1="${Y(der[4])}" x2="${dx}" y2="${Y(der[4])}" stroke="${C.doux}" stroke-dasharray="1 4"/>`, `<rect x="${dx + 4}" y="${Y(der[4]) - 12}" width="96" height="24" rx="4" fill="${der[4] >= der[1] ? C.hausse : C.baisse}"/>`, txt(dx + 52, Y(der[4]) + 5, nb(der[4], a.dec), { taille: 13, coul: C.blanc, gras: true, ancre: 'middle' }));

  out.push(txt(gx, H - 22, `Dernière bougie : ${der ? heure(der[0]) : '—'} · Ce que disent tes règles, pas un conseil financier. Vérifie sur ton MT5.`, { taille: 14, coul: C.doux }));
  out.push('</svg>');
  return out.join('');
}

// --- Tableau visuel du check-up de 17h45
function svgCheckup(actifs, donnees, date) {
  const W = 1200, lh = 118, H = 125 + actifs.length * lh + 50;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`, `<rect width="${W}" height="${H}" fill="${C.fond}"/>`];
  out.push(txt(40, 58, 'Check-up de 17h45', { taille: 36, gras: true }), txt(40, 92, `${date.split('-').reverse().join('/')} · tendances H4 / H1 / M15 et repères d’hier`, { taille: 17, coul: C.doux }));
  const fleche = (t) => (t.sens > 0 ? ['↗', C.hausse] : t.sens < 0 ? ['↘', C.baisse] : ['→', C.neutre]);
  actifs.forEach((a, k) => {
    const y = 125 + k * lh, d = donnees[a.cle];
    out.push(`<rect x="30" y="${y}" width="${W - 60}" height="${lh - 14}" rx="14" fill="${C.carte}"/>`);
    out.push(txt(56, y + 46, a.nom, { taille: 26, gras: true }));
    if (!d || d.erreur || !d.bars?.length) { out.push(txt(56, y + 78, d?.erreur || 'non chargé', { taille: 15, coul: C.baisse })); return; }
    const c = A.confluence(d.bars), ve = A.veille(d.bars), vol = A.atr(d.bars);
    out.push(txt(56, y + 78, a.suivi ? `suivi via ${a.suivi}` : 'forex', { taille: 14, coul: C.doux }));
    ['H4', 'H1', 'M15'].forEach((u, j) => {
      const [f, coul] = fleche(c[u]), x = 260 + j * 112;
      out.push(`<rect x="${x}" y="${y + 22}" width="100" height="60" rx="12" fill="${coul}" fill-opacity="0.18" stroke="${coul}" stroke-opacity="0.6"/>`);
      out.push(txt(x + 50, y + 44, u, { taille: 14, coul: C.doux, ancre: 'middle' }), txt(x + 50, y + 74, f, { taille: 26, coul, gras: true, ancre: 'middle' }));
    });
    // badge de confluence
    if (c.alignees) out.push(pastille(608, y + 28, 170, 32, c.dir > 0 ? C.hausse : C.baisse, `Confluence ${c.dir > 0 ? '↗' : '↘'} 3/3`, C.blanc, 14));
    else if (c.score === 2 && c.dir) out.push(pastille(608, y + 28, 170, 32, C.or, `Partielle ${c.dir > 0 ? '↗' : '↘'} 2/3`, '#1a1300', 14));
    else out.push(pastille(608, y + 28, 170, 32, C.neutre, 'Pas de confluence', C.blanc, 14));
    // mini-courbe des 8 dernières heures avec la zone d'hier
    const der = d.bars.slice(-32), x0 = 800, x1 = W - 60, y0 = y + 14, y1 = y + lh - 40;
    const cl = der.map((b) => b[4]); let lo = Math.min(...cl), hi = Math.max(...cl);
    if (ve) { lo = Math.min(lo, ve.bas); hi = Math.max(hi, ve.haut); }
    const m = (hi - lo || hi * 0.001) * 0.08; lo -= m; hi += m;
    const Xs = (i) => x0 + (i / (der.length - 1)) * (x1 - x0), Ys = (p) => y0 + ((hi - p) / (hi - lo)) * (y1 - y0);
    if (ve) out.push(`<rect x="${x0}" y="${Ys(ve.haut)}" width="${x1 - x0}" height="${Math.max(1, Ys(ve.bas) - Ys(ve.haut))}" fill="${C.rect}" fill-opacity="0.12"/>`);
    const coulC = cl[cl.length - 1] >= cl[0] ? C.hausse : C.baisse;
    out.push(`<polyline points="${cl.map((p, i) => `${Xs(i).toFixed(1)},${Ys(p).toFixed(1)}`).join(' ')}" fill="none" stroke="${coulC}" stroke-width="2.5" stroke-linejoin="round"/>`);
    out.push(txt(x0, y + lh - 20, ve ? `hier ${nb(ve.bas, a.dec)} – ${nb(ve.haut, a.dec)}` : '', { taille: 13, coul: '#93c5fd' }));
    out.push(txt(x1, y + lh - 20, nb(cl[cl.length - 1], a.dec), { taille: 13, coul: C.texte, gras: true, ancre: 'end' }));
    if (vol && vol.ratio > 1.3) out.push(txt(693, y + 88, '⚠ volatilité forte', { taille: 13, coul: C.or, gras: true, ancre: 'middle' }));
  });
  out.push(txt(40, H - 28, 'Bougie de référence à 18h30, rectangle tracé à 18h45. Pense au calendrier économique.', { taille: 15, coul: C.doux }));
  out.push('</svg>');
  return out.join('');
}

// SVG → PNG. Renvoie null si le moteur de rendu n'est pas installé (les alertes partent alors en texte seul).
function png(svg) {
  let Resvg, polices = [];
  try { ({ Resvg } = require('@resvg/resvg-js')); } catch { return null; }
  try { const dir = path.join(path.dirname(require.resolve('dejavu-fonts-ttf/package.json')), 'ttf'); polices = ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'].map((f) => path.join(dir, f)); } catch { /* polices système */ }
  return new Resvg(svg, { font: { fontFiles: polices, loadSystemFonts: !polices.length, defaultFontFamily: POLICE }, fitTo: { mode: 'original' } }).render().asPng();
}

module.exports = { svgOPR, svgCheckup, png };
