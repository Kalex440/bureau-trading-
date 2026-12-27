// Images des alertes Telegram : graphique OPR (bougies 15 min, rectangle de 18h30, cassure, entrée, stop, objectifs)
// et tableau visuel du check-up de 16h45. Dessinés en SVG puis convertis en PNG avec @resvg/resvg-js.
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
function svgOPR(a, bars, date, o = A.opr(bars, date), jours = null) {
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
  // niveaux clés (veille, avant-séance, 52 semaines, plus haut historique) calculés comme le jour `date`
  const jusque = bars.filter((b) => M.heureLocale(b[0]).date <= date);
  const cles = A.niveauxCles(jusque, jours ? jours.filter((b) => M.heureLocale(b[0]).date < date) : null);
  niveaux.push(...cles.filter((n) => n.type !== 'long').map((n) => n.prix));
  let lo = Math.min(...vue.map((b) => b[3]), ...niveaux), hi = Math.max(...vue.map((b) => b[2]), ...niveaux);
  const marge = (hi - lo || hi * 0.002) * 0.1; lo -= marge; hi += marge;
  const clesVues = cles.filter((n) => n.type !== 'long' || (n.prix >= lo && n.prix <= hi + (hi - lo) * 0.15));
  if (clesVues.some((n) => n.prix > hi)) hi = Math.max(...clesVues.map((n) => n.prix)) + marge * 0.5;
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

  // niveaux clés : traits pointillés avec leur nom à droite
  const COUL_NIV = { veille: '#c084fc', avant: '#22d3ee', long: C.or };
  let dernierY = -99;
  clesVues.slice().sort((p, q) => q.prix - p.prix).forEach((n) => {
    const y = Y(n.prix), yt = Math.max(y + 4, dernierY + 15); dernierY = yt;
    out.push(`<line x1="${gx}" y1="${y}" x2="${dx}" y2="${y}" stroke="${COUL_NIV[n.type]}" stroke-width="1.4" stroke-dasharray="3 5" stroke-opacity="0.85"/>`);
    out.push(txt(gx + 4, yt - 6, `${n.nom} ${nb(n.prix, a.dec)}`, { taille: 12, coul: COUL_NIV[n.type] }));
  });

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

// --- Tableau visuel du check-up de 16h45 (modèle choisi par Kendji le 27/12/2026)
function svgCheckup(actifs, donnees, date) {
  const B = { fond: '#030b1c', panneau: '#07152d', tete: '#0a2247', bord: '#2b6cb8', trait: '#1c4a80', bleu: '#3b9dff', vert: '#12a63a', rouge: '#dc1f2e', jaune: '#ffb000', gris: '#475569', sombre: '#1a1300' };
  const W = 1200, L = 24, R = W - 24, lh = 94, yT = 122, yL = yT + 66, yB = yL + actifs.length * lh, yP = yB + 20, hP = 282, yG = yP + hP + 20, H = yG + 100 + 24;
  const col = [L, 250, 402, 554, 706, 990, R], mil = (j) => (col[j] + col[j + 1]) / 2;
  const boite = (x, y, w, h, bord, fond = B.panneau) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${fond}" stroke="${bord}" stroke-width="2.5"/>`;
  const m = (x, y, s, taille, coul = C.blanc, gras = true) => txt(x, y, s, { taille, coul, gras, ancre: 'middle' });
  // flèche dessinée (pointe vers la droite, puis tournée) : hausse, baisse ou neutre
  const fleche = (x, y, sens, e = 1) => sens
    ? `<path transform="translate(${x} ${y}) rotate(${sens > 0 ? -45 : 45}) scale(${e})" d="M-18 -5 H2 V-14 L20 0 L2 14 V5 H-18 Z" fill="${sens > 0 ? C.hausse : C.baisse}"/>`
    : `<path transform="translate(${x} ${y}) scale(${e})" d="M-22 0 L-8 -12 V-4 H8 V-12 L22 0 L8 12 V4 H-8 V12 Z" fill="#cbd5e1"/>`;
  const coche = (x, y, coul = C.blanc) => `<path d="M${x - 9} ${y} l6 7 l12 -14" stroke="${coul}" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const croix = (x, y) => `<path d="M${x - 7} ${y - 7} l14 14 M${x + 7} ${y - 7} l-14 14" stroke="${C.blanc}" stroke-width="4.5" stroke-linecap="round"/>`;
  const agenda = (x, y, e = 1) => `<g transform="translate(${x} ${y}) scale(${e})" fill="none" stroke="${C.blanc}" stroke-width="3"><rect x="-17" y="-14" width="34" height="31" rx="4"/><path d="M-17 -4 H17 M-9 -19 V-10 M9 -19 V-10"/><path d="M-9 4 h3 M-1.500 4 h3 M6 4 h3 M-9 11 h3 M-1.500 11 h3 M6 11 h3" stroke-width="4"/></g>`;

  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`, `<rect width="${W}" height="${H}" fill="${B.fond}"/>`];
  out.push(boite(L, 24, R - L, 78, B.bord, B.tete), m(W / 2 + 28, 76, `Point des marchés – ${date.split('-').reverse().join('/')} à 16h45`, 36), agenda(116, 64, 1.25));

  // tableau
  out.push(boite(L, yT, R - L, yB - yT, B.bord), `<path d="M${L + 2} ${yL} V${yT + 14} q0 -12 12 -12 H${R - 14} q12 0 12 12 V${yL} Z" fill="${B.tete}"/>`);
  ['Instrument', 'H4', 'H1', 'M15', 'Zone d’hier', 'Synthèse'].forEach((s, j) => out.push(m(mil(j), yT + 42, s, 23)));
  for (let j = 1; j < 6; j++) out.push(`<path d="M${col[j]} ${yT} V${yB}" stroke="${B.trait}" stroke-width="2"/>`);
  const listes = { hausse: [], baisse: [], surveiller: [] };
  actifs.forEach((a, k) => {
    const y = yL + k * lh, d = donnees[a.cle];
    out.push(`<path d="M${L} ${y} H${R}" stroke="${B.trait}" stroke-width="2"/>`);
    out.push(txt(L + 22, y + (a.suivi ? 46 : 57), a.nom, { taille: 30, gras: true }));
    if (a.suivi) out.push(txt(L + 22, y + 72, `prix ${a.suivi}`, { taille: 15, coul: '#9db4d6' }));
    if (!d || d.erreur || !d.bars?.length) {
      const e = String(d?.erreur || 'non chargé');
      out.push(`<rect x="${col[1] + 2}" y="${y + 2}" width="${R - col[1] - 4}" height="${lh - 4}" rx="11" fill="${B.panneau}"/>`, txt(col[1] + 22, y + 55, e.length > 80 ? `${e.slice(0, 79)}…` : e, { taille: 17, coul: '#fca5a5' }));
      return;
    }
    const c = A.confluence(d.bars), ve = A.veille(d.bars), vol = A.atr(d.bars);
    ['H4', 'H1', 'M15'].forEach((u, j) => {
      const s = c[u].sens;
      out.push(fleche(mil(j + 1), y + 34, s), m(mil(j + 1), y + 78, s > 0 ? 'Hausse' : s < 0 ? 'Baisse' : 'Neutre', 19));
    });
    const fort = vol && vol.ratio > 1.3;
    out.push(m(mil(4), y + (fort ? 46 : 55), ve ? `${nb(ve.bas, a.dec)} – ${nb(ve.haut, a.dec)}` : '—', 22));
    if (fort) out.push(m(mil(4), y + 74, 'Volatilité forte', 16, B.jaune));
    const x = col[5] + 9, w = R - col[5] - 18, fond = c.alignees ? (c.dir > 0 ? B.vert : B.rouge) : B.jaune;
    out.push(`<rect x="${x}" y="${y + 9}" width="${w}" height="${lh - 18}" rx="13" fill="${fond}"/>`);
    if (c.alignees) {
      out.push(c.dir > 0 ? coche(x + 32, y + lh / 2) : croix(x + 32, y + lh / 2), m(x + w / 2 + 20, y + 43, c.dir > 0 ? 'Hausse' : 'Baisse', 21), m(x + w / 2 + 20, y + 69, '3/3', 21));
      listes[c.dir > 0 ? 'hausse' : 'baisse'].push(a.nom);
    } else { out.push(m(x + w / 2, y + 43, 'Tendance', 20, B.sombre), m(x + w / 2, y + 69, 'partagée', 20, B.sombre)); listes.surveiller.push(a.nom); }
  });

  // résumé rapide
  const pw = 590, xi = L + pw + 18, wi = R - xi;
  out.push(boite(L, yP, pw, hP, B.vert), `<path d="M${L} ${yP + 66} H${L + pw}" stroke="${B.vert}" stroke-width="2"/>`);
  out.push(`<g fill="${C.hausse}"><rect x="${L + 24}" y="${yP + 38}" width="8" height="14"/><rect x="${L + 36}" y="${yP + 30}" width="8" height="22"/><rect x="${L + 48}" y="${yP + 20}" width="8" height="32"/></g>`, txt(L + 74, yP + 45, 'Résumé rapide', { taille: 27, gras: true }));
  [['Haussiers', listes.hausse, B.vert, C.blanc], ['Baissiers', listes.baisse, B.rouge, C.blanc], ['À surveiller', listes.surveiller, B.jaune, B.sombre]].forEach(([nom, l, fond, coul], k) => {
    const y = yP + 104 + k * 70, x = L + 226, w = pw - 242, s = l.length ? l.join(' – ') : 'Aucun';
    out.push(k < 2 ? `<circle cx="${L + 36}" cy="${y}" r="18" fill="${fond}"/>${k ? croix(L + 36, y) : coche(L + 36, y)}` : `<path d="M${L + 36} ${y - 18} l20 35 h-40 Z" fill="${fond}" stroke="${fond}" stroke-width="4" stroke-linejoin="round"/>${m(L + 36, y + 14, '!', 23, B.sombre)}`);
    out.push(txt(L + 68, y + 7, `${nom} :`, { taille: 19, gras: true }));
    // la liste passe sur deux lignes au-delà de trois actifs
    const lignes = l.length > 3 ? [l.slice(0, 3).join(' – '), l.slice(3).join(' – ')] : [s];
    out.push(`<rect x="${x}" y="${y - 28}" width="${w}" height="56" rx="13" fill="${l.length ? fond : B.gris}"/>`);
    lignes.forEach((t, i) => out.push(m(x + w / 2, y + 7 + (lignes.length > 1 ? (i ? 13 : -11) : 0), t, lignes.length > 1 ? 17 : l.length > 2 ? 18 : 20, l.length ? coul : C.blanc)));
  });

  // informations importantes
  out.push(boite(xi, yP, wi, hP, B.bleu), `<path d="M${xi} ${yP + 66} H${R}" stroke="${B.bleu}" stroke-width="2"/>`);
  out.push(`<circle cx="${xi + 38}" cy="${yP + 34}" r="18" fill="${C.blanc}"/>`, m(xi + 38, yP + 43, 'i', 25, B.tete), txt(xi + 72, yP + 45, 'Informations importantes', { taille: 27, gras: true }));
  const ix = xi + 38, tx = xi + 78, info = (y, a1, a2) => out.push(txt(tx, y - 5, a1, { taille: 19, gras: true }), txt(tx, y + 20, a2, { taille: 18 }));
  out.push(`<g fill="none" stroke="${C.blanc}" stroke-width="3" stroke-linecap="round"><circle cx="${ix}" cy="${yP + 104}" r="17"/><path d="M${ix} ${yP + 94} V${yP + 104} L${ix + 7} ${yP + 109}"/><path d="M${ix - 16} ${yP + 166} v-8 h8 M${ix + 8} ${yP + 158} h8 v8 M${ix + 16} ${yP + 182} v8 h-8 M${ix - 8} ${yP + 190} h-8 v-8"/></g>`, agenda(ix, yP + 244));
  info(yP + 104, '18h30', 'Attendre la bougie de référence.'); info(yP + 174, '18h45', 'Rectangle de référence tracé.'); info(yP + 244, 'Calendrier économique', 'À vérifier avant toute prise de position.');

  // légende
  const g = yG + 38, leg = (x, s) => txt(x, g + 6, s, { taille: 17 });
  out.push(boite(L, yG, R - L, 100, B.bord), txt(L + 22, g + 7, 'Légende', { taille: 20, gras: true }));
  out.push(fleche(176, g, 1, 0.8), leg(200, 'Hausse'), fleche(312, g, -1, 0.8), leg(336, 'Baisse'), fleche(450, g, 0, 0.8), leg(478, 'Neutre / sans direction claire'));
  out.push(`<rect x="796" y="${g - 18}" width="64" height="36" rx="9" fill="#1257a8"/>`, m(828, g + 7, '3/3', 20), leg(872, 'Les 3 unités de temps alignées'));
  out.push(txt(L + 22, yG + 80, 'Ce que disent tes règles, pas un conseil financier. Vérifie les prix sur ton MT5.', { taille: 15, coul: '#9db4d6' }));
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
