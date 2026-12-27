// Outils de dessin de la salle de backtest (mêmes outils que la barre de favoris TradingView de Kendji).
// Les dessins vivent sur un calque posé au-dessus du graphique. Un point = { t: heure UTC (s), p: prix }.
(function (racine) {
  // ---------- Calculs purs (testés par tests/outils.test.js) ----------
  let PAS = 900; // durée d'une bougie affichée (la salle la change avec l'unité de temps)
  const FIBO = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

  // Index de bougie ↔ heure. Après la dernière bougie connue (ou avant la première), on prolonge de 15 min en 15 min.
  function tDe(bars, i) {
    const n = bars.length - 1;
    if (i <= 0) return bars[0][0] + i * PAS;
    if (i >= n) return bars[n][0] + (i - n) * PAS;
    const k = Math.floor(i); return bars[k][0] + (i - k) * PAS;
  }
  function idxDe(bars, t) {
    const n = bars.length - 1;
    if (t <= bars[0][0]) return (t - bars[0][0]) / PAS;
    if (t >= bars[n][0]) return n + (t - bars[n][0]) / PAS;
    let a = 0, b = n;
    while (b - a > 1) { const m = (a + b) >> 1; if (bars[m][0] <= t) a = m; else b = m; }
    return a + Math.min(1, (t - bars[a][0]) / PAS);
  }
  function distance(px, py, [x1, y1, x2, y2]) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    const k = l2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
    return Math.hypot(px - x1 - k * dx, py - y1 - k * dy);
  }
  // Prolonge le segment a→b au-delà de b, jusqu'au bord du cadre
  function prolonger(x1, y1, x2, y2, larg, haut) {
    const dx = x2 - x1, dy = y2 - y1; if (!dx && !dy) return [x2, y2];
    const k = Math.min(dx > 0 ? (larg - x1) / dx : dx < 0 ? -x1 / dx : Infinity, dy > 0 ? (haut - y1) / dy : dy < 0 ? -y1 / dy : Infinity);
    return k > 1 ? [x1 + k * dx, y1 + k * dy] : [x2, y2];
  }
  const niveauxFibo = (p1, p2) => FIBO.map((r) => ({ r, p: p2 + (p1 - p2) * r }));
  // Droite des moindres carrés sur les clôtures de i0 à i1, sans jamais dépasser la dernière bougie visible
  function regression(bars, i0, i1, cur) {
    const a = Math.max(0, Math.round(Math.min(i0, i1))), b = Math.min(cur, Math.round(Math.max(i0, i1))), n = b - a + 1;
    if (n < 2) return null;
    let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (let k = 0; k < n; k++) { const c = bars[a + k][4]; sx += k; sy += c; sxy += k * c; sxx += k * k; }
    const pente = (n * sxy - sx * sy) / (n * sxx - sx * sx), base = (sy - pente * sx) / n;
    let e = 0; for (let k = 0; k < n; k++) e += (bars[a + k][4] - base - pente * k) ** 2;
    return { a, b, debut: base, fin: base + pente * (n - 1), ecart: Math.sqrt(e / n) };
  }
  // Copie des bougies choisies, en écart par rapport à l'ouverture de la première
  function copierBarres(bars, i0, i1, cur) {
    const a = Math.max(0, Math.round(Math.min(i0, i1))), b = Math.min(cur, Math.round(Math.max(i0, i1)));
    if (b < a) return [];
    const ref = bars[a][1]; return bars.slice(a, b + 1).map((x) => x.slice(1, 5).map((v) => v - ref));
  }
  function duree(s) {
    const m = Math.round(Math.abs(s) / 60), j = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), r = m % 60;
    return [j && `${j} j`, h && `${h} h`, r && `${r} min`].filter(Boolean).join(' ') || '0 min';
  }
  const calculs = { tDe, idxDe, distance, prolonger, niveauxFibo, regression, copierBarres, duree };
  if (typeof module !== 'undefined' && module.exports) { module.exports = calculs; return; }

  // ---------- Les 19 outils, dans l'ordre de la barre TradingView ----------
  // n = nombre de points à placer (0 : tracé libre, Infinity : on termine soi-même)
  const o = (x, y) => `<circle cx="${x}" cy="${y}" r="1.9"/>`;
  const OUTILS = {
    long: { nom: 'Position longue', n: 1, svg: `${o(5, 6)}<path d="M7 6h14M5 15h16M7 22h14"/>${o(5, 22)}<path d="M12 8.5v4h3"/>` },
    court: { nom: 'Position courte', n: 1, svg: `${o(5, 6)}<path d="M7 6h14M5 11h16M7 22h14"/>${o(5, 22)}<path d="M15.5 14.4c-3-1.2-4.500.8-2.200 1.900s1.300 3-1.800 1.900"/>` },
    fleche: { nom: 'Flèche', n: 2, svg: `${o(5, 22)}<path d="M6.500 20.500L20 7"/><path d="M21 6l-6.500 2.500 4 4z" fill="currentColor"/>` },
    ligne: { nom: 'Ligne de tendance', n: 2, svg: `${o(5, 22)}<path d="M6.500 20.500l14-14"/>${o(22, 5)}` },
    hligne: { nom: 'Ligne horizontale', n: 1, svg: `<path d="M3 14h9M16 14h9"/>${o(14, 14)}` },
    rect: { nom: 'Rectangle', n: 2, svg: `<path d="M8 6h12M8 22h12M6 8v12M22 8v12"/>${o(6, 6)}${o(22, 6)}${o(6, 22)}${o(22, 22)}` },
    cercle: { nom: 'Cercle', n: 2, svg: `<circle cx="13" cy="14" r="9"/>${o(13, 14)}${o(22, 14)}` },
    regression: { nom: 'Tendance par régression', n: 2, svg: `<path d="M5 11L22 4v13L5 24zM5 17.500l17-7"/>${o(5, 17.5)}${o(22, 10.5)}` },
    hrayon: { nom: 'Rayon horizontal', n: 1, svg: `${o(5, 14)}<path d="M7 14h18"/>` },
    fibo: { nom: 'Retracement de Fibonacci', n: 2, svg: `<path d="M4 5h20M4 11h16M4 17h20M8 23h16"/>${o(22, 11)}${o(6, 23)}` },
    chemin: { nom: 'Chemin', n: Infinity, svg: `<path d="M3 20l6-6.500M12 13.500l3 4M18 17.500L25 9M20 9h5v5"/>${o(10.5, 12)}${o(16.5, 19)}` },
    texte: { nom: 'Texte', n: 1, svg: '<path d="M6 9V5.500h16V9M14 5.500v17M11 22.500h6"/>' },
    rayon: { nom: 'Rayon', n: 2, svg: `${o(5, 22)}<path d="M6.500 20.500l6-6M15.500 11.500L24 3"/>${o(14, 13)}` },
    dates: { nom: 'Plage de dates', n: 2, svg: `<path d="M5 4v16M23 8v16M5 14h15"/><path d="M22 14l-4-2.500v5z" fill="currentColor"/>${o(5, 22)}${o(23, 6)}` },
    pinceau: { nom: 'Pinceau', n: 0, svg: '<path d="M4 23c3-1 2.500-10 8-10 3 0 4.500 2 4.500 4.500C16.500 22 12 23 4 23zM17 7c-1.500 2.500 0 5 2.500 4.500L25 6"/>' },
    plagePrix: { nom: 'Plage de prix', n: 2, svg: `<path d="M4 5h16M8 23h16M14 23V9"/><path d="M14 6.500l-2.500 4h5z" fill="currentColor"/>${o(22, 5)}${o(6, 23)}` },
    vligne: { nom: 'Ligne verticale', n: 1, svg: `<path d="M14 3v9M14 16v9"/>${o(14, 14)}` },
    barres: { nom: 'Motif de barres', n: 3, svg: '<path d="M7 5v4M7 19v4M5 9h4v10H5zM14 5v18"/><path d="M13 8h2v11h-2z" fill="currentColor"/><path d="M21 5v7M21 16v4"/><path d="M21 15l-2.500-4h5z" fill="currentColor"/>' },
    canal: { nom: 'Canal parallèle', n: 3, svg: `${o(4, 18)}<path d="M5.500 16.500l10-10"/>${o(17, 5)}<path d="M11 25l4-4M18 18l7-7"/>${o(16.5, 19.5)}` },
  };
  const AIDE = { 1: 'un clic pour le placer.', 2: 'clique le point de départ, puis le point d’arrivée (ou glisse).', 0: 'garde appuyé et dessine.' };
  const AIDES = {
    chemin: 'un clic par point, puis double-clic (ou Entrée) pour terminer.',
    canal: 'deux clics pour la ligne, un troisième pour la largeur.',
    barres: 'deux clics pour choisir les bougies à copier, un troisième pour poser la copie.',
  };
  const COULEURS = ['#4d8dff', '#ffd21f', '#3ddc84', '#ff4d5e', '#eceef4', '#c58bff'];

  const css = document.createElement('style');
  css.textContent = `
.bt-cadre{position:relative}
#btCalque{position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y;border-radius:10px}
#btCalque.actif{touch-action:none;cursor:crosshair}
.bt-outils{position:absolute;left:50%;bottom:32px;transform:translateX(-50%);z-index:1;display:flex;align-items:center;max-width:calc(100% - 12px);overflow-x:auto;background:#131419;border:1px solid var(--line);border-radius:9px;padding:3px;box-shadow:0 4px 16px rgba(0,0,0,.5);scrollbar-width:none}
.bt-outils::-webkit-scrollbar{display:none}
.bt-outils button{flex:none;width:30px;height:30px;padding:0;border:0;border-radius:6px;background:none;color:#b8bccb;cursor:pointer;display:grid;place-items:center;font-size:15px}
.bt-outils button:hover{background:#23252e;color:#fff}.bt-outils button[aria-pressed=true]{background:var(--neon);color:#111}
.bt-outils button:disabled{opacity:.35;cursor:default}
.bt-outils button:focus-visible,.bt-style button:focus-visible{outline:2px solid var(--neon);outline-offset:-2px}
.bt-outils svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.500;stroke-linecap:round;stroke-linejoin:round}
.bt-outils .bt-grip{cursor:grab;touch-action:none;color:#666a7a;width:20px}
.bt-outils i{flex:none;width:1px;height:20px;background:var(--line);margin:0 3px}
.bt-style{position:absolute;top:8px;left:8px;z-index:1;display:flex;gap:4px;align-items:center;background:#131419;border:1px solid var(--line);border-radius:9px;padding:5px}
.bt-style[hidden]{display:none}
.bt-style button{min-width:26px;height:26px;border-radius:6px;border:2px solid transparent;background:none;color:var(--ink);cursor:pointer;font-size:14px;padding:0 4px}
.bt-style button[data-c]{background:var(--c)}.bt-style button[aria-pressed=true]{border-color:#fff}
@media (max-width:900px){.bt-outils{position:static;transform:none;max-width:100%;margin-bottom:8px}.bt-outils .bt-grip{display:none}.bt-outils button{width:40px;height:40px}.bt-style button{min-width:34px;height:34px}}`;
  document.head.append(css);

  // Dessins relus : on écarte ceux qui sont abîmés, sinon la salle ne s'ouvrirait plus
  function nettoyer(brut) {
    const out = {}, nb = (x) => Number.isFinite(x); if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return out;
    for (const [k, l] of Object.entries(brut)) if (Array.isArray(l)) out[k] = l.filter((d) => {
      if (!d || !Object.hasOwn(OUTILS, d.type) || !nb(d.vu) || !Array.isArray(d.pts) || !d.pts.every((q) => q && nb(q.t) && nb(q.p))) return false;
      const n = { long: 3, court: 3, chemin: 2, pinceau: 2, barres: 1 }[d.type] || OUTILS[d.type].n;
      return d.pts.length >= n && (d.couleur == null || /^#[0-9a-f]{6}$/i.test(d.couleur)) && (d.type !== 'barres' || (Array.isArray(d.bougies) && d.bougies.every((b) => Array.isArray(b) && b.length === 4 && b.every(nb))));
    });
    return out;
  }

  // ---------- Installation sur le graphique ----------
  // canvas : le graphique ; message(texte) : ligne d'information de la salle
  // o (facultatif) : { barre: élément où ranger les outils, fond: graphique qui reçoit les gestes hors dessin,
  //   demander(texte, defaut) et confirmer(texte) : promesses, utiliser(d) : envoie une position dessinée vers l'ordre }
  function installer(canvas, message, o = {}) {
    const demander = o.demander || ((t, d) => Promise.resolve(prompt(t, d))), confirmer = o.confirmer || ((t) => Promise.resolve(confirm(t)));
    const options = { aimant: false, verrou: false, cache: false };
    const CLE = 'bt.dessins.v1', CLE_BARRE = 'bt.outils.pos.v1';
    const lire = (cle, def) => { try { return JSON.parse(localStorage.getItem(cle)) ?? def; } catch { return def; } };
    const tous = nettoyer(lire(CLE, {})); // actif → dessins
    let v = null, outil = null, trace = null, choisi = null, glisse = null, couleur = COULEURS[0], passe = [], futur = [];
    const zones = new WeakMap(); // dessin → formes cliquables du dernier affichage

    const cadre = document.createElement('div'); cadre.className = 'bt-cadre';
    canvas.before(cadre);
    const barre = document.createElement('div'); barre.className = 'bt-outils';
    barre.setAttribute('role', 'toolbar'); barre.setAttribute('aria-label', 'Outils de dessin');
    barre.innerHTML = `<button type="button" class="bt-grip" tabindex="-1" title="Déplacer la barre" aria-label="Déplacer la barre">⠿</button>${
      Object.entries(OUTILS).map(([k, d]) => `<button type="button" data-outil="${k}" aria-pressed="false" title="${d.nom}" aria-label="${d.nom}"><svg viewBox="0 0 28 28" aria-hidden="true">${d.svg}</svg></button>`).join('')
    }<i></i><button type="button" data-act="annuler" title="Annuler (Ctrl+Z)" aria-label="Annuler le dernier dessin">↶</button><button type="button" data-act="vider" title="Effacer tous les dessins" aria-label="Effacer tous les dessins">🗑</button>`;
    const zone = document.createElement('div'); zone.style.position = 'relative';
    const calque = document.createElement('canvas'); calque.id = 'btCalque'; calque.setAttribute('aria-hidden', 'true');
    const style = document.createElement('div'); style.className = 'bt-style'; style.hidden = true;
    style.setAttribute('role', 'toolbar'); style.setAttribute('aria-label', 'Dessin sélectionné');
    const NOMS = ['bleu', 'jaune', 'vert', 'rouge', 'blanc', 'violet'];
    style.innerHTML = COULEURS.map((c, k) => `<button type="button" data-c="${c}" style="--c:${c}" aria-label="Couleur ${NOMS[k]}"></button>`).join('')
      + '<button type="button" data-s="texte" aria-label="Modifier le texte">✎</button><button type="button" data-s="suppr" aria-label="Supprimer ce dessin" title="Supprimer (Suppr)">🗑</button>';
    if (o.utiliser) style.insertAdjacentHTML('beforeend', '<button type="button" data-s="ordre">Mettre dans l’ordre</button>');
    zone.append(canvas, calque, style); if (o.barre) { zone.className = 'bt-couche'; zone.style.position = ''; barre.setAttribute('aria-orientation', 'vertical'); o.barre.append(barre); cadre.append(zone); } else cadre.append(barre, zone);

    // ---------- Liste des dessins ----------
    const liste = () => (tous[v.cle] ||= []);
    // Un dessin fait plus tard dans l'historique reste caché : sinon il dévoilerait la suite en rejouant une séance
    const maintenant = () => v.temps ?? v.bars[v.cur][0]; // heure de la dernière bougie de 15 min jouée
    const visibles = () => (options.cache ? [] : liste().filter((d) => d.vu <= maintenant()));
    const nf = (x) => x.toLocaleString('fr-FR', { minimumFractionDigits: v.dec, maximumFractionDigits: v.dec });
    const memoriser = () => { passe.push(JSON.stringify(liste())); if (passe.length > 50) passe.shift(); futur = []; };
    function sauver() {
      o.change && o.change();
      try { localStorage.setItem(CLE, JSON.stringify(tous)); } catch { message('Dessin affiché, mais la mémoire du navigateur est pleine : il ne sera pas gardé.'); }
    }
    function choisir(d) {
      choisi = d; style.hidden = !d;
      if (d) {
        style.querySelectorAll('[data-c]').forEach((b) => { b.hidden = d.type === 'long' || d.type === 'court'; b.setAttribute('aria-pressed', String(b.dataset.c === d.couleur)); });
        style.querySelector('[data-s=texte]').hidden = d.type !== 'texte'; const bo = style.querySelector('[data-s=ordre]'); if (bo) bo.hidden = d.type !== 'long' && d.type !== 'court';
      }
      afficher();
    }
    function armer(k) {
      outil = k; trace = null; if (k) choisi = null; style.hidden = !choisi;
      barre.querySelectorAll('[data-outil]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.outil === k)));
      calque.classList.toggle('actif', !!k);
      if (k) message(`${OUTILS[k].nom} : ${AIDES[k] || AIDE[OUTILS[k].n]} Échap pour annuler.`);
      afficher(); o.change && o.change();
    }
    function ajouter(d) {
      memoriser(); d.couleur ??= couleur; d.vu = maintenant(); liste().push(d); sauver();
      armer(null); message(''); choisir(d);
    }
    function supprimer() { glisse = null; if (!choisi) return; memoriser(); liste().splice(liste().indexOf(choisi), 1); sauver(); choisir(null); }
    function annuler() {
      glisse = null; if (trace) { trace = null; return afficher(); }
      if (!passe.length) return message('Rien à annuler.');
      futur.push(JSON.stringify(liste())); tous[v.cle] = JSON.parse(passe.pop()); sauver(); choisir(null);
    }
    function retablir() { if (!futur.length) return message('Rien à rétablir.'); glisse = null; passe.push(JSON.stringify(liste())); tous[v.cle] = JSON.parse(futur.pop()); sauver(); choisir(null); }
    async function vider() {
      const n = liste().length; if (!n) return message('Aucun dessin à effacer sur cet actif.');
      const cle = v.cle; if (!await confirmer(`Effacer ${n > 1 ? `les ${n} dessins` : 'le dessin'} de cet actif, toutes séances confondues ?`) || v.cle !== cle) return;
      memoriser(); tous[v.cle] = []; sauver(); choisir(null); message('Dessins effacés. ↶ pour les récupérer.');
    }

    // ---------- Affichage ----------
    const X = (t) => v.x(idxDe(v.bars, t)), Y = (p) => v.y(p);
    function afficher() {
      if (!v) return;
      const dpr = Math.min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight; if (!W) return;
      if (calque.width !== Math.round(W * dpr) || calque.height !== Math.round(H * dpr)) { calque.width = Math.round(W * dpr); calque.height = Math.round(H * dpr); }
      const g = calque.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      if (choisi && !visibles().includes(choisi)) { choisi = null; style.hidden = true; }
      visibles().forEach((d) => peindre(g, d, d === choisi));
      if (trace) peindre(g, { type: trace.type, couleur, brouillon: true, pts: trace.libre ? trace.pts : [...trace.pts, trace.curseur] }, true);
    }

    function peindre(g, d, actif) {
      const { larg, bas: H } = v, c = d.couleur || couleur, P = d.pts.map((q) => [X(q.t), Y(q.p)]), formes = [], etiquettes = [];
      const [a, b] = P; const [qa, qb] = d.pts;
      g.save(); g.beginPath(); g.rect(0, 0, larg, H); g.clip();
      g.strokeStyle = g.fillStyle = c; g.lineWidth = actif ? 2 : 1.5; g.lineJoin = g.lineCap = 'round'; g.font = '11px JetBrains Mono, monospace'; g.textBaseline = 'middle';
      const trait = (x1, y1, x2, y2, tirets) => { g.setLineDash(tirets || []); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]); formes.push([x1, y1, x2, y2]); };
      const fond = (x1, y1, x2, y2, col = c, al = 0.13) => { g.globalAlpha = al; g.fillStyle = col; g.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); g.globalAlpha = 1; g.fillStyle = c; formes.push({ x1: Math.min(x1, x2), x2: Math.max(x1, x2), y1: Math.min(y1, y2), y2: Math.max(y1, y2) }); };
      const pointe = (x1, y1, x2, y2) => { const w = Math.atan2(y2 - y1, x2 - x1), l = 11; g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - l * Math.cos(w - 0.42), y2 - l * Math.sin(w - 0.42)); g.lineTo(x2 - l * Math.cos(w + 0.42), y2 - l * Math.sin(w + 0.42)); g.fill(); };
      const bulle = (txt, x, y, col = c) => {
        const w = g.measureText(txt).width + 12; x = Math.max(2, Math.min(larg - w - 2, x - w / 2)); y = Math.max(11, Math.min(H - 11, y));
        g.fillStyle = col; g.fillRect(x, y - 9, w, 18); g.fillStyle = '#0b0c10'; g.fillText(txt, x + 6, y); g.fillStyle = c;
      };
      const complet = d.pts.length >= 2;

      if (d.type === 'hligne') { trait(0, a[1], larg, a[1]); etiquettes.push(qa.p); }
      else if (d.type === 'hrayon') { trait(a[0], a[1], larg, a[1]); etiquettes.push(qa.p); }
      else if (d.type === 'vligne') trait(a[0], 0, a[0], H);
      else if (d.type === 'texte') {
        g.font = '600 14px Space Grotesk, system-ui, sans-serif'; const txt = d.texte || 'Texte'; g.fillText(txt, a[0], a[1]);
        formes.push({ x1: a[0] - 4, x2: a[0] + g.measureText(txt).width + 4, y1: a[1] - 11, y2: a[1] + 11 });
      } else if ((d.type === 'long' || d.type === 'court') && d.pts.length === 3) {
        const [obj, stop] = [P[1], P[2]], ratio = Math.abs(d.pts[1].p - qa.p) / (Math.abs(qa.p - d.pts[2].p) || 1e-9);
        fond(a[0], a[1], obj[0], obj[1], '#3ddc84', 0.2); fond(a[0], a[1], stop[0], stop[1], '#ff4d5e', 0.2);
        g.strokeStyle = '#eceef4'; trait(a[0], a[1], obj[0], a[1]);
        const m = (a[0] + obj[0]) / 2, s = (y) => (y < a[1] ? -12 : 12);
        bulle(`Objectif ${nf(d.pts[1].p)} (${nf(Math.abs(d.pts[1].p - qa.p))})`, m, obj[1] + s(obj[1]), '#3ddc84');
        bulle(`Stop ${nf(d.pts[2].p)} (${nf(Math.abs(d.pts[2].p - qa.p))})`, m, stop[1] + s(stop[1]), '#ff4d5e');
        bulle(`${d.type === 'long' ? 'Achat' : 'Vente'} ${nf(qa.p)} · ${ratio.toFixed(2).replace('.', ',')} R`, m, a[1], '#eceef4');
      } else if (d.type === 'barres' && d.bougies) barres(d.bougies, qa);
      else if (d.type === 'pinceau' || d.type === 'chemin') {
        for (let k = 1; k < P.length; k++) trait(...P[k - 1], ...P[k]);
        if (d.type === 'chemin' && P.length > 1) pointe(...P[P.length - 2], ...P[P.length - 1]);
      } else if (complet) {
        const gauche = Math.min(a[0], b[0]), dr = Math.max(a[0], b[0]);
        if (d.type === 'ligne' || d.type === 'fleche') { trait(...a, ...b); if (d.type === 'fleche') pointe(...a, ...b); }
        else if (d.type === 'rayon') trait(...a, ...prolonger(...a, ...b, larg, H));
        else if (d.type === 'rect') { fond(...a, ...b); g.strokeRect(gauche, Math.min(a[1], b[1]), dr - gauche, Math.abs(b[1] - a[1])); }
        else if (d.type === 'cercle') { const r = Math.hypot(b[0] - a[0], b[1] - a[1]); g.beginPath(); g.arc(a[0], a[1], r, 0, 7); g.globalAlpha = 0.13; g.fill(); g.globalAlpha = 1; g.stroke(); formes.push({ cx: a[0], cy: a[1], r }); }
        else if (d.type === 'fibo') {
          trait(...a, ...b, [3, 4]); const cols = ['#8e92a3', '#ff4d5e', '#ff9a4d', '#3ddc84', '#ffd21f', '#4d8dff', '#8e92a3'], nv = niveauxFibo(qa.p, qb.p);
          nv.forEach((n, k) => {
            const yy = Y(n.p); if (k) { g.globalAlpha = 0.08; g.fillStyle = cols[k]; g.fillRect(gauche, Math.min(yy, Y(nv[k - 1].p)), dr - gauche, Math.abs(yy - Y(nv[k - 1].p))); g.globalAlpha = 1; }
            g.strokeStyle = cols[k]; trait(gauche, yy, dr, yy); g.fillStyle = cols[k]; g.fillText(`${String(n.r).replace('.', ',')} (${nf(n.p)})`, dr + 6 + 120 > larg ? gauche + 4 : dr + 6, yy - (dr + 126 > larg ? 7 : 0));
          });
        } else if (d.type === 'dates') {
          fond(gauche, 0, dr, H, c, 0.1); trait(a[0], 0, a[0], H); trait(b[0], 0, b[0], H); trait(a[0], b[1], b[0], b[1]); pointe(a[0], b[1], b[0], b[1]);
          bulle(`${Math.abs(Math.round(idxDe(v.bars, qb.t) - idxDe(v.bars, qa.t)))} bougies · ${duree(qb.t - qa.t)}`, (a[0] + b[0]) / 2, b[1] + 16);
        } else if (d.type === 'plagePrix') {
          const e = qb.p - qa.p, m = (a[0] + b[0]) / 2, sg = e > 0 ? '+' : e < 0 ? '−' : '';
          fond(...a, ...b); trait(gauche, a[1], dr, a[1]); trait(gauche, b[1], dr, b[1]); trait(m, a[1], m, b[1]); pointe(m, a[1], m, b[1]);
          bulle(`${sg}${nf(Math.abs(e))} (${sg}${(Math.abs(e) / Math.abs(qa.p) * 100).toFixed(2).replace('.', ',')} %)`, m, b[1] + (b[1] < a[1] ? -13 : 13));
        } else if (d.type === 'regression') {
          const r = regression(v.bars, idxDe(v.bars, qa.t), idxDe(v.bars, qb.t), v.cur);
          if (r) {
            const x1 = v.x(r.a), x2 = v.x(r.b), l = (k, t) => trait(x1, Y(r.debut + k * r.ecart), x2, Y(r.fin + k * r.ecart), t);
            g.globalAlpha = 0.12; g.beginPath(); g.moveTo(x1, Y(r.debut + 2 * r.ecart)); g.lineTo(x2, Y(r.fin + 2 * r.ecart)); g.lineTo(x2, Y(r.fin - 2 * r.ecart)); g.lineTo(x1, Y(r.debut - 2 * r.ecart)); g.fill(); g.globalAlpha = 1;
            l(2); l(0, [5, 4]); l(-2); P[0] = [x1, Y(r.debut)]; P[1] = [x2, Y(r.fin)];
          } else trait(...a, ...b, [3, 4]);
        } else if (d.type === 'canal') {
          trait(...a, ...b);
          if (P[2]) {
            const pente = b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0]), h = P[2][1] - (a[1] + pente * (P[2][0] - a[0]));
            g.globalAlpha = 0.12; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(b[0], b[1] + h); g.lineTo(a[0], a[1] + h); g.fill(); g.globalAlpha = 1;
            trait(a[0], a[1] + h, b[0], b[1] + h); trait(a[0], a[1] + h / 2, b[0], b[1] + h / 2, [5, 4]);
          }
        } else if (d.type === 'barres') {
          fond(gauche, 0, dr, H, c, 0.12);
          if (d.pts.length === 3) barres(copierBarres(v.bars, idxDe(v.bars, qa.t), idxDe(v.bars, qb.t), v.cur), d.pts[2]);
        }
      }
      function barres(liste, q) {
        const i0 = idxDe(v.bars, q.t), w = v.x(1) - v.x(0); let hi = -Infinity, lo = Infinity; g.globalAlpha = 0.75;
        liste.forEach(([op, h, l, cl], k) => {
          const x = v.x(i0 + k), y1 = Y(q.p + Math.max(op, cl)), y2 = Y(q.p + Math.min(op, cl)); hi = Math.max(hi, h); lo = Math.min(lo, l);
          g.beginPath(); g.moveTo(x, Y(q.p + h)); g.lineTo(x, y1); g.moveTo(x, y2); g.lineTo(x, Y(q.p + l)); g.lineWidth = 1; g.stroke();
          g.strokeRect(x - w * 0.35, y1, w * 0.7, Math.max(1, y2 - y1)); if (cl < op) g.fillRect(x - w * 0.35, y1, w * 0.7, Math.max(1, y2 - y1));
        });
        g.globalAlpha = 1; if (liste.length) formes.push({ x1: v.x(i0) - w / 2, x2: v.x(i0 + liste.length) - w / 2, y1: Y(q.p + hi), y2: Y(q.p + lo) });
      }
      // poignées
      if (actif && d.type !== 'pinceau') P.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fillStyle = '#0b0c10'; g.fill(); g.strokeStyle = d.type === 'long' || d.type === 'court' ? '#eceef4' : c; g.lineWidth = 2; g.stroke(); });
      g.restore();
      etiquettes.forEach((p) => { const y = Y(p); if (y < 0 || y > H) return; g.fillStyle = c; g.fillRect(larg, y - 9, v.larg2 - larg, 18); g.fillStyle = '#0b0c10'; g.font = '11px JetBrains Mono, monospace'; g.textBaseline = 'middle'; g.fillText(nf(p), larg + 6, y); });
      if (!d.brouillon) zones.set(d, { formes, poignees: P });
    }

    // ---------- Souris et doigt ----------
    const pos = (e) => { const r = calque.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const point = ([x, y], fin) => {
      const i = v.idx(Math.max(0, Math.min(v.larg, x))); let p = v.prix(Math.max(0, Math.min(v.bas, y)));
      const b = options.aimant && !fin && v.bars[Math.round(i)], k = Math.round(i) <= v.cur; // aimant : colle au prix le plus proche de la bougie
      if (b && k) { const q = b.slice(1, 5).reduce((m, z) => (Math.abs(v.y(z) - y) < Math.abs(v.y(m) - y) ? z : m)); if (Math.abs(v.y(q) - y) < 30) p = q; }
      return { t: tDe(v.bars, fin ? i : Math.round(i)), p: +p.toFixed(v.dec) };
    };
    function viser([x, y], marge) {
      if (options.verrou || x > v.larg || y > v.bas) return null;
      if (choisi && choisi.type !== 'pinceau') { const k = zones.get(choisi)?.poignees.findIndex(([a, b]) => Math.hypot(a - x, b - y) < marge + 4) ?? -1; if (k >= 0) return { d: choisi, k }; }
      const vis = visibles();
      for (let i = vis.length - 1; i >= 0; i--) {
        if (zones.get(vis[i])?.formes.some((f) => (Array.isArray(f) ? distance(x, y, f) < marge : f.r !== undefined ? Math.hypot(x - f.cx, y - f.cy) < f.r + marge : x > f.x1 - marge && x < f.x2 + marge && y > f.y1 - marge && y < f.y2 + marge))) return { d: vis[i], k: -1 };
      }
      return null;
    }
    function poser(q) {
      const type = outil, n = OUTILS[type].n;
      if (n === 1) {
        if (type === 'texte') { armer(null); const cle = v.cle; demander('Ton texte :', '').then((x) => { const t = (x || '').trim().slice(0, 120); if (t && v.cle === cle) ajouter({ type, pts: [q], texte: t }); }); return; }
        if (type === 'long' || type === 'court') {
          const s = type === 'long' ? 1 : -1, risque = Math.max(10 ** -v.dec, Math.abs(v.prix(0) - v.prix(v.bas)) * 0.1), t = tDe(v.bars, Math.round(idxDe(v.bars, q.t)) + 12), ar = (p) => +p.toFixed(v.dec);
          return ajouter({ type, pts: [q, { t, p: ar(q.p + s * 2 * risque) }, { t, p: ar(q.p - s * risque) }] });
        }
        return ajouter({ type, pts: [q] });
      }
      if (!trace) { trace = { type, pts: [q], curseur: q, libre: n === 0 }; return afficher(); }
      trace.pts.push(q); trace.curseur = q;
      if (trace.pts.length < n) return afficher();
      if (type === 'barres') {
        const bougies = copierBarres(v.bars, idxDe(v.bars, trace.pts[0].t), idxDe(v.bars, trace.pts[1].t), v.cur);
        if (!bougies.length) { armer(null); return message('Choisis des bougies déjà affichées.'); }
        return ajouter({ type, pts: [q], bougies });
      }
      ajouter({ type, pts: trace.pts });
    }
    function finirChemin() { if (trace?.type !== 'chemin') return false; const pts = trace.pts; if (pts.length < 2) armer(null); else ajouter({ type: 'chemin', pts }); return true; }

    let appui = null; const relais = new Set(); // doigts confiés au graphique
    const relayer = (e) => { if (!o.fond) return; const E = e instanceof WheelEvent ? WheelEvent : e instanceof PointerEvent ? PointerEvent : MouseEvent; o.fond.dispatchEvent(new E(e.type, e)); };
    if (o.fond) {
      calque.addEventListener('wheel', (e) => { e.preventDefault(); relayer(e); }, { passive: false });
      calque.addEventListener('pointerleave', relayer); calque.addEventListener('mousedown', (e) => e.preventDefault());
    }
    calque.addEventListener('pointerdown', (e) => {
      if (!v || e.button) return;
      document.activeElement?.blur?.(); // rend la main aux raccourcis du replay
      const m = pos(e), marge = e.pointerType === 'touch' ? 14 : 6;
      if (relais.size) { relais.add(e.pointerId); calque.setPointerCapture(e.pointerId); return relayer(e); } // deuxième doigt : pincement
      if (outil && !(o.fond && (m[0] > v.larg || m[1] > v.bas))) {
        e.preventDefault(); calque.setPointerCapture(e.pointerId);
        if (trace?.type === 'chemin') { const q = trace.pts[trace.pts.length - 1]; if (Math.hypot(X(q.t) - m[0], Y(q.p) - m[1]) < marge + 4) return void finirChemin(); }
        appui = m; poser(point(m, OUTILS[outil].n === 0)); if (!trace) appui = null; return;
      }
      const cible = outil ? null : viser(m, marge); choisir(cible?.d || null);
      if (!cible && o.fond) { relais.add(e.pointerId); calque.setPointerCapture(e.pointerId); return relayer(e); }
      if (cible) { e.preventDefault(); calque.setPointerCapture(e.pointerId); glisse = { ...cible, depart: point(m), pts: structuredClone(cible.d.pts), bouge: false }; }
    });
    // Au doigt, le navigateur ferait défiler la page pendant qu'on déplace un dessin
    calque.addEventListener('touchmove', (e) => { if (glisse || outil) e.preventDefault(); }, { passive: false });
    calque.addEventListener('pointermove', (e) => {
      if (!v) return; const m = pos(e); if (!glisse) relayer(e); if (relais.size) return;
      if (trace) {
        const q = point(m, trace.libre);
        if (trace.libre) { const z = trace.pts[trace.pts.length - 1]; if (Math.hypot(X(z.t) - m[0], Y(z.p) - m[1]) > 3) trace.pts.push(q); } else trace.curseur = q;
        return afficher();
      }
      if (!glisse) { if (!outil) { const c = viser(m, 6); calque.style.cursor = c ? (c.k >= 0 ? 'grab' : 'pointer') : o.fond ? o.fond.style.cursor : ''; } return; }
      const q = point(m), { d, k, depart, pts } = glisse;
      if (!glisse.bouge) { if (q.t === depart.t && q.p === depart.p) return; memoriser(); glisse.bouge = true; }
      if (k >= 0) {
        if ((d.type === 'long' || d.type === 'court') && k) { // l'objectif et le stop restent chacun de leur côté
          const haut = (d.type === 'long') === (k === 1), pas = 10 ** -v.dec;
          d.pts[k].p = haut ? Math.max(q.p, d.pts[0].p + pas) : Math.min(q.p, d.pts[0].p - pas);
          d.pts[1].t = d.pts[2].t = Math.max(q.t, tDe(v.bars, idxDe(v.bars, d.pts[0].t) + 1));
        } else if (d.type === 'long' || d.type === 'court') { d.pts[0] = { t: Math.min(q.t, tDe(v.bars, idxDe(v.bars, d.pts[1].t) - 1)), p: Math.max(Math.min(q.p, Math.max(d.pts[1].p, d.pts[2].p) - 10 ** -v.dec), Math.min(d.pts[1].p, d.pts[2].p) + 10 ** -v.dec) }; }
        else d.pts[k] = q;
      } else {
        const di = idxDe(v.bars, q.t) - idxDe(v.bars, depart.t), dp = q.p - depart.p;
        d.pts = pts.map((z) => ({ t: tDe(v.bars, idxDe(v.bars, z.t) + di), p: +(z.p + dp).toFixed(v.dec) }));
      }
      afficher();
    });
    const lacher = (e) => {
      if (relais.has(e.pointerId)) { relais.delete(e.pointerId); return relayer(e); }
      if (trace?.libre) { const pts = trace.pts; if (pts.length > 1 && e.type === 'pointerup') ajouter({ type: 'pinceau', pts }); else { trace = null; afficher(); } }
      else if (trace && appui && e.type === 'pointerup') { const m = pos(e); if (Math.hypot(m[0] - appui[0], m[1] - appui[1]) > 8) poser(point(m)); }
      if (glisse?.bouge) { glisse.d.vu = maintenant(); sauver(); }
      appui = glisse = null;
    };
    calque.addEventListener('pointerup', lacher); calque.addEventListener('pointercancel', lacher);
    calque.addEventListener('dblclick', (e) => { if (choisi?.type === 'texte') modifierTexte(); else if (!choisi) relayer(e); });
    async function modifierTexte() { const d = choisi, t = (await demander('Ton texte :', d.texte) || '').trim().slice(0, 120); if (t && t !== d.texte && liste().includes(d)) { memoriser(); d.texte = t; sauver(); afficher(); } }

    // ---------- Barres ----------
    barre.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !v) return;
      if (b.dataset.outil) armer(outil === b.dataset.outil ? null : b.dataset.outil);
      else if (b.dataset.act === 'annuler') annuler(); else if (b.dataset.act === 'vider') vider();
    });
    style.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !choisi) return;
      if (b.dataset.c) { memoriser(); couleur = choisi.couleur = b.dataset.c; sauver(); choisir(choisi); }
      else if (b.dataset.s === 'suppr') supprimer(); else if (b.dataset.s === 'ordre') o.utiliser(choisi); else modifierTexte();
    });
    // La barre se déplace avec sa poignée, et retrouve sa place à la prochaine visite
    const flottante = () => getComputedStyle(barre).position === 'absolute';
    function placer(f) {
      if (!f || !flottante()) { barre.style.cssText = ''; return; }
      const x = f.x * Math.max(0, cadre.clientWidth - barre.offsetWidth), y = f.y * Math.max(0, cadre.clientHeight - barre.offsetHeight);
      Object.assign(barre.style, { left: `${x}px`, top: `${y}px`, bottom: 'auto', transform: 'none' });
    }
    const grip = barre.querySelector('.bt-grip'); let place = lire(CLE_BARRE, null), prise = null;
    grip.addEventListener('pointerdown', (e) => { const r = barre.getBoundingClientRect(); prise = [e.clientX - r.left, e.clientY - r.top]; grip.setPointerCapture(e.pointerId); e.preventDefault(); });
    grip.addEventListener('pointermove', (e) => {
      if (!prise) return; const r = cadre.getBoundingClientRect(), borne = (x) => Math.max(0, Math.min(1, x || 0));
      place = { x: borne((e.clientX - r.left - prise[0]) / (r.width - barre.offsetWidth)), y: borne((e.clientY - r.top - prise[1]) / (r.height - barre.offsetHeight)) }; placer(place);
    });
    const poserBarre = () => { if (prise) { prise = null; try { localStorage.setItem(CLE_BARRE, JSON.stringify(place)); } catch { /* sans mémoire, la barre revient à sa place */ } } };
    grip.addEventListener('pointerup', poserBarre); grip.addEventListener('pointercancel', poserBarre);

    return {
      // Appelé par la salle à chaque affichage du graphique
      options, annuler, retablir, vider,
      get actif() { return outil; }, get peutAnnuler() { return passe.length > 0; }, get peutRetablir() { return futur.length > 0; },
      // Nouvelle séance : « Annuler » ne doit pas toucher un dessin fait ailleurs dans l'historique
      nouvelleSeance() { passe = []; futur = []; glisse = trace = null; if (v) armer(null); choisi = null; style.hidden = true; },
      dessiner(vue) { PAS = vue.pas || 900; if (v && v.cle !== vue.cle) { passe = []; futur = []; choisi = trace = null; style.hidden = true; } v = vue; placer(place); afficher(); },
      // Renvoie true si la touche a servi aux dessins (la salle ne doit alors rien en faire)
      clavier(e) {
        if (!v || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) && !/checkbox|radio/.test(document.activeElement.type)) return false;
        if (e.key === 'Escape' && (outil || choisi)) { if (outil) { armer(null); message(''); } else choisir(null); return true; }
        if ((e.key === 'Delete' || e.key === 'Backspace') && choisi) { supprimer(); return true; }
        if (e.key === 'Enter' && trace?.pts.length > 1 && finirChemin()) return true;
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { annuler(); return true; }
        if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { retablir(); return true; }
        return false;
      },
    };
  }
  racine.BTOutils = { ...calculs, installer };
})(typeof window !== 'undefined' ? window : globalThis);
