// Salle de backtest : rejoue de vraies bougies de 15 min une par une, sans montrer la suite,
// pour que Kendji prenne ses positions comme en direct et tienne un journal de ses résultats.
(function () {
  const M = window.BTMoteur, RQ = window.Risque;
  const CLE_JOURNAL = 'bt.journal.v1', CLE_REGLAGES = 'bt.reglages.v1', CLE_IMPORT = 'bt.import.v1';
  const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
  const ecrire = (cle, val) => { try { localStorage.setItem(cle, JSON.stringify(val)); return true; } catch { return false; } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nbFr = (x, d = 2) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const rFr = (r) => `${r > 0 ? '+' : ''}${nbFr(r, 2)} R`;

  // ---------- Styles ----------
  const css = document.createElement('style');
  css.textContent = `
#bt{position:fixed;inset:0;z-index:30;background:#0b0c10;color:var(--ink);overflow:auto;font:14px/1.45 'Space Grotesk',system-ui,sans-serif}
#bt[hidden]{display:none}
#bt .mono{font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums}
.bt-tete{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;padding:10px 16px;background:#111217;border-bottom:1px solid var(--line)}
.bt-tete h2{margin:0;font-size:17px}.bt-tete h2 span{color:var(--neon)}
.bt-tete label{display:flex;gap:6px;align-items:center;color:var(--dim);font-size:12px}
#bt select,#bt input[type=number],#bt input[type=text]{background:#16171d;color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px;min-height:36px}
#bt input[type=number]{width:120px;font-family:'JetBrains Mono',monospace}
.bt-b{background:#16171d;color:var(--ink);border:1px solid var(--line);border-radius:9px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer;min-height:38px}
.bt-b:hover{border-color:#4a4d5a}.bt-b:disabled{opacity:.4;cursor:default}
.bt-b:focus-visible,#bt select:focus-visible,#bt input:focus-visible{outline:2px solid var(--neon);outline-offset:2px}
.bt-b.jaune{background:var(--neon);color:#111;border-color:var(--neon);font-weight:700}
.bt-b.achat{background:var(--up);color:#06210f;border-color:var(--up);font-weight:700;flex:1}
.bt-b.vente{background:var(--down);color:#2a0509;border-color:var(--down);font-weight:700;flex:1}
.bt-x{margin-left:auto}
.bt-corps{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:14px;padding:14px 16px}
.bt-carte{background:#121318;border:1px solid var(--line);border-radius:14px;padding:14px}
.bt-carte h3{margin:0 0 10px;font-size:12px;letter-spacing:.1em;color:var(--dim);font-weight:600}
.bt-info{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:baseline;margin-bottom:8px}
.bt-info b{font-size:20px}.bt-info small{color:var(--dim)}
#btGraph{width:100%;height:420px;display:block;border-radius:10px;background:#0e0f14}
.bt-ctrl{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;align-items:center}
.bt-ctrl .bt-aide{color:var(--dim);font-size:12px;margin-left:auto}
.bt-champ{display:flex;flex-direction:column;gap:4px;margin-bottom:10px;font-size:12px;color:var(--dim)}
.bt-ligne{display:flex;gap:6px;flex-wrap:wrap}
.bt-ligne .bt-b{padding:6px 9px;font-size:12px;min-height:32px}
.bt-choix{display:flex;flex-direction:column;gap:6px;margin-bottom:10px;font-size:13px}
.bt-choix label{display:flex;gap:8px;align-items:flex-start}
.bt-pos{margin-top:12px;padding:10px;border-radius:10px;background:#0e0f14;border:1px solid var(--line);font-size:13px}
.bt-pos b.up,.up{color:var(--up)}.bt-pos b.down,.down{color:var(--down)}
.bt-msg{min-height:20px;margin-top:8px;font-size:13px;color:var(--neon)}
.bt-bas{padding:0 16px 24px}
.bt-tuiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-bottom:12px}
.bt-tuile{background:#0e0f14;border:1px solid var(--line);border-radius:10px;padding:10px}
.bt-tuile small{display:block;color:var(--dim);font-size:11px;letter-spacing:.06em}.bt-tuile b{font-size:19px}
#btCourbe{width:100%;height:150px;display:block;margin-bottom:12px}
.bt-tab{overflow:auto}
.bt-tab table{width:100%;border-collapse:collapse;font-size:12.5px}
.bt-tab th,.bt-tab td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
.bt-tab th{color:var(--dim);font-weight:600;font-size:11px;letter-spacing:.05em}
.bt-tab td.bt-pourquoi{white-space:normal;min-width:180px;color:#c9ccd8}
.bt-note{color:var(--dim);font-size:12px;margin:10px 0 0}
.bt-ind{margin-top:8px;background:#0e0f14;border:1px solid var(--line);border-radius:10px;padding:6px 8px;max-width:460px}
.bt-ind[hidden]{display:none}
.bi-ligne{display:flex;align-items:center;gap:8px;padding:5px 4px;border-bottom:1px solid #1c1e26;font-size:13px}
.bi-ligne.off .bi-nom{color:var(--dim)}
.bi-pt{width:10px;height:10px;border-radius:50%;flex:none}
.bi-nom{flex:1}
.bi-ligne input{width:64px!important;min-height:28px!important;padding:3px 6px!important}
.bi-oeil{background:none;border:1px solid var(--line);border-radius:8px;color:var(--ink);cursor:pointer;min-width:38px;min-height:30px;font-size:14px}
.bi-oeil[aria-pressed=true]{border-color:#a78bfa;background:rgba(167,139,250,.15)}
.bi-note{margin:6px 2px 2px;color:var(--dim);font-size:11px}
@media (max-width:900px){.bt-corps{grid-template-columns:1fr}#btGraph{height:320px}.bt-ctrl .bt-aide{display:none}}`;
  document.head.append(css);

  // ---------- Structure ----------
  const salle = document.createElement('div');
  salle.id = 'bt'; salle.hidden = true; salle.setAttribute('role', 'dialog'); salle.setAttribute('aria-modal', 'true'); salle.setAttribute('aria-label', 'Salle de backtest');
  salle.innerHTML = `
<div class="bt-tete">
  <h2>🧪 Salle de <span>backtest</span></h2>
  <label>Actif <select id="btActif"></select></label>
  <label>Séance <select id="btSeance"></select></label>
  <label>Début <select id="btDebut"><option value="1065">17h45 (check-up)</option><option value="1110">18h30</option><option value="960">16h00</option><option value="0">minuit</option></select></label>
  <button class="bt-b" id="btImport" type="button">⬆ Importer un historique MT5</button>
  <input id="btFichier" type="file" accept=".csv,.txt" hidden>
  <button class="bt-b bt-x" id="btX" type="button" aria-label="Fermer la salle de backtest">✕ Fermer</button>
</div>
<div class="bt-corps">
  <section class="bt-carte" aria-label="Graphique">
    <div class="bt-info"><b class="mono" id="btPrix">—</b><span id="btHeure" class="mono"></span><small id="btSource"></small></div>
    <canvas id="btGraph" role="img" aria-label="Graphique en bougies de 15 minutes, rejoué bougie par bougie"></canvas>
    <div class="bt-ctrl">
      <button class="bt-b jaune" id="btSuivante" type="button">Bougie suivante ▶</button>
      <button class="bt-b" id="btLecture" type="button" aria-pressed="false">▶▶ Lecture</button>
      <label style="color:var(--dim);font-size:12px;display:flex;gap:6px;align-items:center">Vitesse <select id="btVitesse"><option value="1200">lente</option><option value="600" selected>normale</option><option value="200">rapide</option></select></label>
      <button class="bt-b" id="btSeanceSuiv" type="button">Séance suivante ⏭</button>
      <label style="font-size:12px;display:flex;gap:6px;align-items:center"><input type="checkbox" id="btRect" checked> Rectangle 18h30</label>
      <button class="bt-b" id="btIndBtn" type="button" aria-expanded="false" aria-controls="btInd">📈 Indicateurs</button>
      <span class="bt-aide">Raccourci : flèche → ou barre d’espace</span>
    </div>
    <div class="bt-ind" id="btInd" hidden aria-label="Indicateurs"></div>
    <div class="bt-msg" id="btMsg" aria-live="polite"></div>
  </section>
  <aside class="bt-carte" aria-label="Passer un ordre">
    <h3>TON ORDRE</h3>
    <div class="bt-choix" role="radiogroup" aria-label="Gestion de la position">
      <label><input type="radio" name="btGestion" value="opr" checked> <span><b>Gestion OPR</b><br><small style="color:var(--dim)">TP1 à 1R (moitié fermée, stop à l’entrée), TP2 à 2R</small></span></label>
      <label><input type="radio" name="btGestion" value="libre"> <span><b>Objectif unique</b> à <input type="number" id="btObjR" value="2" min="0.5" step="0.5" style="width:70px"> R</span></label>
    </div>
    <label class="bt-champ">Stop (prix)
      <input type="number" id="btStop" inputmode="decimal" placeholder="ex. 49650">
    </label>
    <div class="bt-ligne" style="margin:-4px 0 12px">
      <button class="bt-b" type="button" data-stop="bas">Bas de la bougie</button>
      <button class="bt-b" type="button" data-stop="haut">Haut de la bougie</button>
      <button class="bt-b" type="button" data-stop="rbas">Bas du rectangle</button>
      <button class="bt-b" type="button" data-stop="rhaut">Haut du rectangle</button>
    </div>
    <label class="bt-champ">Pourquoi ce trade ? (facultatif)
      <input type="text" id="btRaison" maxlength="200" placeholder="ex. cassure du haut puis pullback avec mèche de rejet">
    </label>
    <div class="bt-ligne"><button class="bt-b achat" id="btAchat" type="button">Acheter</button><button class="bt-b vente" id="btVente" type="button">Vendre</button></div>
    <div class="bt-pos" id="btPos">Aucune position. Entrée au prix de clôture de la dernière bougie.</div>
    <h3 style="margin-top:16px">TON COMPTE</h3>
    <div class="bt-ligne" style="gap:10px">
      <label class="bt-champ" style="margin:0">Capital ($)<input type="number" id="btCapital" min="100" step="100"></label>
      <label class="bt-champ" style="margin:0">Risque par trade (%)<input type="number" id="btRisque" min="0.1" max="5" step="0.1" style="width:90px"></label>
      <label class="bt-champ" style="margin:0">Stop du jour (R)<input type="number" id="btStopJour" min="0.5" max="10" step="0.5" style="width:90px"></label>
      <label class="bt-champ" style="margin:0">Propfirm : perte max/jour (%)<input type="number" id="btPfJour" min="0.5" max="100" step="0.5"></label>
      <label class="bt-champ" style="margin:0">Propfirm : perte max totale (%)<input type="number" id="btPfTotal" min="1" max="100" step="0.5"></label>
    </div>
    <p class="bt-note" id="btRegNote"></p>
  </aside>
</div>
<div class="bt-bas">
  <section class="bt-carte" aria-label="Journal de backtest">
    <h3>TON JOURNAL DE BACKTEST</h3>
    <div class="bt-tuiles" id="btTuiles"></div>
    <canvas id="btCourbe" role="img" aria-label="Courbe de résultats cumulés en R"></canvas>
    <div class="bt-ligne" style="margin-bottom:10px"><button class="bt-b" id="btExport" type="button">⬇ Exporter en CSV</button><button class="bt-b" id="btEffacer" type="button">Effacer le journal</button></div>
    <div class="bt-tab" id="btTab"></div>
    <h3 style="margin-top:18px">TEST DE SOLIDITÉ</h3>
    <p class="bt-note" style="margin:0 0 10px">Le même résultat, mais avec les trades dans un autre ordre : jusqu’où ton compte aurait-il pu descendre ?</p>
    <div class="bt-ligne" style="margin-bottom:10px;align-items:center">
      <select id="btSolSource" aria-label="Trades à tester"><option value="journal">Mon journal de backtest</option><option value="regles">Mes règles OPR (actif affiché)</option></select>
      <button class="bt-b jaune" id="btSolidite" type="button">🎲 Mélanger 5 000 fois</button>
    </div>
    <div id="btSolRes" aria-live="polite"></div>
    <canvas id="btSolGraph" role="img" aria-label="Courbes des trades mélangés" hidden style="width:100%;height:190px;display:none"></canvas>
    <p class="bt-note">Les cours fournis sont de vraies bougies de 15 min (contrats à terme Dow Jones et Nasdaq, Yahoo Finance) sur le dernier mois. Ils diffèrent un peu des prix de PU Prime : pour travailler sur tes prix exacts et sur plus d’historique, importe un export MT5. Si le stop et un objectif sont touchés dans la même bougie, la salle compte le stop (hypothèse prudente). Le journal reste dans ce navigateur. Ce n’est pas un conseil financier.</p>
  </section>
</div>`;
  document.body.append(salle);
  const $ = (s) => salle.querySelector(s);
  const outils = window.BTOutils.installer($('#btGraph'), message);
  const indic = window.BTIndicateurs.installer($('#btIndBtn'), $('#btInd'), () => dessiner());

  // ---------- État ----------
  const reglages = Object.assign({ actif: 'US30', ...RQ.DEFAUTS, debut: 1065, decalage: 2 }, lire(CLE_REGLAGES, {}));
  let journal = lire(CLE_JOURNAL, []);
  const donnees = {}; // nom → { nom, source, dec, bars }
  const S = { actif: null, bars: [], dec: 0, date: null, cur: 0, pos: null, raison: '', minuteur: null };

  function chargerDonnees() {
    Object.assign(donnees, window.BT_DONNEES || {});
    const imp = lire(CLE_IMPORT, null); if (imp && imp.bars?.length) donnees[imp.cle] = imp;
  }
  function remplirActifs() {
    $('#btActif').innerHTML = Object.entries(donnees).map(([k, d]) => `<option value="${esc(k)}">${esc(d.nom)}</option>`).join('');
  }
  function choisirActif(cle) {
    if (!donnees[cle]) cle = Object.keys(donnees)[0];
    const d = donnees[cle]; S.actif = cle; S.bars = d.bars; S.dec = d.dec; reglages.actif = cle; ecrire(CLE_REGLAGES, reglages);
    effacerSolidite();
    $('#btActif').value = cle; $('#btSource').textContent = d.source;
    const jours = M.seances(S.bars);
    $('#btSeance').innerHTML = jours.map((j) => `<option value="${j}">${new Date(j + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' })}</option>`).join('');
    const deja = new Set(journal.filter((t) => t.actif === cle).map((t) => t.seance));
    const libre = jours.find((j) => !deja.has(j)) || jours[jours.length - 1];
    $('#btStop').step = String(10 ** -S.dec);
    choisirSeance(libre);
  }
  function choisirSeance(date) {
    if (!date) { S.date = null; S.cur = S.bars.length - 1; dessiner(); return; }
    S.date = date; $('#btSeance').value = date; S.pos = null;
    S.cur = M.indexDepart(S.bars, date, +reglages.debut);
    message(`Séance du ${$('#btSeance').selectedOptions[0]?.textContent} : la suite est cachée, avance bougie par bougie.`);
    majTout();
  }

  // ---------- Replay ----------
  function suivante() {
    if (S.cur >= S.bars.length - 1) { arreterLecture(); message('Fin de l’historique disponible.'); return; }
    S.cur++;
    if (S.pos) {
      const ev = M.avancer(S.pos, S.bars[S.cur]);
      ev.forEach((e) => message(`${e.type === 'stop' ? '🛑' : e.type.startsWith('objectif') ? '🎯' : '↔'} ${e.type} touché à ${prix(e.prix)} : ${rFr(e.r)}`));
      if (ev.length) arreterLecture();
      if (S.pos.ferme) enregistrer();
    }
    majTout();
  }
  function lecture() {
    if (S.minuteur) return arreterLecture();
    S.minuteur = setInterval(suivante, +$('#btVitesse').value); $('#btLecture').setAttribute('aria-pressed', 'true'); $('#btLecture').textContent = '⏸ Pause';
  }
  function arreterLecture() { clearInterval(S.minuteur); S.minuteur = null; $('#btLecture').setAttribute('aria-pressed', 'false'); $('#btLecture').textContent = '▶▶ Lecture'; }
  function message(t) { $('#btMsg').textContent = t; }
  const prix = (p) => nbFr(p, S.dec);
  const barre = () => S.bars[S.cur];

  // ---------- Ordres ----------
  function passerOrdre(sens) {
    if (S.pos) return;
    const stop = parseFloat(String($('#btStop').value).replace(',', '.'));
    if (!Number.isFinite(stop)) { message('Indique d’abord ton stop (prix), ou utilise un des boutons sous le champ.'); $('#btStop').focus(); return; }
    const gestion = salle.querySelector('[name=btGestion]:checked').value;
    const b = barre();
    const p = M.ouvrir({ sens, entree: b[4], stop, gestion, objectifR: parseFloat($('#btObjR').value) || 2, i: S.cur, t: b[0] });
    if (p.erreur) { message(p.erreur); return; }
    S.pos = p; S.raison = $('#btRaison').value.trim();
    message(`${sens > 0 ? 'Achat' : 'Vente'} à ${prix(p.entree)}, stop ${prix(stop)} (risque ${prix(p.risque)} points).`);
    majTout();
  }
  function cloturerManuel() {
    if (!S.pos) return;
    const b = barre(); M.cloturer(S.pos, b[4], b[0]);
    message(`Position clôturée à ${prix(b[4])} : ${rFr(S.pos.resultatR)}`);
    enregistrer(); majTout();
  }
  function enregistrer() {
    const p = S.pos, d = donnees[S.actif];
    const fin = p.evenements[p.evenements.length - 1];
    journal.push({ id: Date.now(), actif: S.actif, actifNom: d.nom, seance: S.date || M.heureLocale(p.t).date, heure: M.texteHeure(M.heureLocale(p.t + 900).min),
      sens: p.sens, entree: p.entree, stop: p.stopInitial, gestion: p.gestion, sortie: p.evenements.map((e) => `${e.type} ${prix(e.prix)}`).join(' · '),
      fin: fin ? M.texteHeure(M.heureLocale(fin.t || barre()[0]).min) : '', r: Math.round(p.resultatR * 100) / 100, dec: S.dec, raison: S.raison });
    ecrire(CLE_JOURNAL, journal); S.pos = null; $('#btRaison').value = '';
  }
  function remplirStop(quoi) {
    const b = barre(), r = M.rectangle(S.bars, S.cur, S.date);
    const v = { bas: b[3], haut: b[2], rbas: r?.bas, rhaut: r?.haut }[quoi];
    if (v === undefined) { message('Le rectangle de 18h30 n’est pas encore tracé.'); return; }
    $('#btStop').value = v.toFixed(S.dec);
  }

  // ---------- Affichage ----------
  function majTout() {
    const b = barre(); if (!b) return;
    const l = M.heureLocale(b[0] + 900); // heure de clôture de la dernière bougie visible
    $('#btPrix').textContent = prix(b[4]);
    $('#btHeure').textContent = `${new Date(l.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} · ${M.texteHeure(l.min % 1440)} (La Réunion)`;
    $('#btAchat').disabled = $('#btVente').disabled = !!S.pos;
    const valeurR = reglages.capital * reglages.risque / 100;
    if (S.pos) {
      const lat = M.latentR(S.pos, b[4]);
      $('#btPos').innerHTML = `<b class="${S.pos.sens > 0 ? 'up' : 'down'}">${S.pos.sens > 0 ? 'ACHAT' : 'VENTE'}</b> à <span class="mono">${prix(S.pos.entree)}</span><br>
        Stop <span class="mono">${prix(S.pos.stop)}</span>${S.pos.stop === S.pos.entree ? ' (à l’entrée)' : ''} · objectifs ${S.pos.objectifs.map((o) => `<span class="mono">${o.atteint ? '✅' : ''}${prix(o.prix)}</span>`).join(' / ')}<br>
        En cours : <b class="mono ${lat >= 0 ? 'up' : 'down'}">${rFr(lat)}</b> <span class="mono" style="color:var(--dim)">(${lat >= 0 ? '+' : ''}${nbFr(lat * valeurR, 0)} $)</span>
        <div style="margin-top:8px"><button class="bt-b" id="btCloturer" type="button">Clôturer maintenant</button></div>`;
      $('#btCloturer').onclick = cloturerManuel;
    } else $('#btPos').textContent = 'Aucune position. Entrée au prix de clôture de la dernière bougie.';
    dessiner(); majJournal();
  }

  function dessiner() {
    const cv = $('#btGraph'), dpr = Math.min(devicePixelRatio || 1, 2);
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const droite = 74, bas = 22, larg = W - droite, n = Math.max(20, Math.floor(larg / 10)), vide = Math.round(n * 0.15); // place libre à droite pour dessiner la suite
    const debut = Math.max(0, S.cur - n + vide + 1), vis = S.bars.slice(debut, S.cur + 1);
    if (!vis.length) return;
    const rect = $('#btRect').checked && S.date ? M.rectangle(S.bars, S.cur, S.date) : null;
    let hi = Math.max(...vis.map((b) => b[2])), lo = Math.min(...vis.map((b) => b[3]));
    const niveaux = [];
    if (S.pos) { niveaux.push([S.pos.entree, '#eceef4', 'entrée'], [S.pos.stop, '#ff4d5e', 'stop']); S.pos.objectifs.forEach((o) => niveaux.push([o.prix, '#3ddc84', `${o.r}R`])); }
    niveaux.forEach(([p]) => { hi = Math.max(hi, p); lo = Math.min(lo, p); });
    const marge = (hi - lo) * 0.08 || 1; hi += marge; lo -= marge;
    const y = (p) => 8 + (hi - p) / (hi - lo) * (H - bas - 16), pas = larg / n;
    const x = (k) => (k + 0.5) * pas;
    // grille et prix
    g.font = '11px JetBrains Mono, monospace'; g.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) { const p = lo + (hi - lo) * k / 4, yy = y(p); g.strokeStyle = '#1c1e26'; g.beginPath(); g.moveTo(0, yy); g.lineTo(larg, yy); g.stroke(); g.fillStyle = '#8e92a3'; g.fillText(prix(p), larg + 6, yy); }
    // rectangle 18h30
    if (rect && rect.i >= debut) {
      const x0 = x(rect.i - debut) - pas / 2;
      g.fillStyle = 'rgba(255,210,31,.10)'; g.fillRect(x0, y(rect.haut), larg - x0, y(rect.bas) - y(rect.haut));
      g.strokeStyle = 'rgba(255,210,31,.7)'; g.setLineDash([4, 3]); g.strokeRect(x0, y(rect.haut), larg - x0, y(rect.bas) - y(rect.haut)); g.setLineDash([]);
      g.fillStyle = '#ffd21f'; g.fillText('18h30', x0 + 4, y(rect.haut) - 8);
    }
    // bougies
    vis.forEach((b, k) => {
      const [, o, h, l, c] = b, up = c >= o, cx = x(k), col = up ? '#3ddc84' : '#ff4d5e';
      g.strokeStyle = col; g.beginPath(); g.moveTo(cx, y(h)); g.lineTo(cx, y(l)); g.stroke();
      g.fillStyle = col; const yo = y(Math.max(o, c)), hc = Math.max(1, Math.abs(y(o) - y(c))); g.fillRect(cx - pas * 0.35, yo, pas * 0.7, hc);
    });
    // indicateurs (SMA, EMA, range Asie, order blocks, sessions, écart de taux), calculés sur les bougies déjà jouées
    indic.dessiner({ g, bars: S.bars, debut, cur: S.cur, x: (i) => x(i - debut), y, larg, haut: H - bas, pas, dateDe: (t) => new Date(t * 1000).toISOString().slice(0, 10), redessiner: dessiner });
    // heures (La Réunion) et changement de jour
    g.fillStyle = '#8e92a3'; g.textBaseline = 'alphabetic';
    let dernierJour = null;
    vis.forEach((b, k) => {
      const l = M.heureLocale(b[0]);
      if (dernierJour && l.date !== dernierJour) { g.strokeStyle = '#2a2c35'; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(x(k) - pas / 2, 0); g.lineTo(x(k) - pas / 2, H - bas); g.stroke(); g.setLineDash([]); }
      dernierJour = l.date;
      if (l.min % 120 === 0) g.fillText(M.texteHeure(l.min), x(k) - 14, H - 6);
    });
    // niveaux de la position
    niveaux.forEach(([p, col, txt]) => {
      const yy = y(p); g.strokeStyle = col; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(0, yy); g.lineTo(larg, yy); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.fillRect(larg, yy - 9, droite, 18); g.fillStyle = '#0b0c10'; g.textBaseline = 'middle'; g.fillText(`${txt} ${prix(p)}`.slice(0, 11), larg + 3, yy);
    });
    // dernier prix
    const der = vis[vis.length - 1][4]; g.fillStyle = '#ffd21f'; g.fillRect(larg, y(der) - 9, droite, 18); g.fillStyle = '#111'; g.textBaseline = 'middle'; g.fillText(prix(der), larg + 6, y(der));
    // dessins, sur leur calque
    outils.dessiner({ cle: S.actif === 'MT5' ? `MT5:${donnees.MT5.nom}` : S.actif, bars: S.bars, cur: S.cur, dec: S.dec, larg, larg2: W, bas: H - bas,
      x: (i) => x(i - debut), idx: (px) => px / pas - 0.5 + debut, y, prix: (py) => hi - (py - 8) / (H - bas - 16) * (hi - lo) });
  }

  function majJournal() {
    const st = M.statistiques(journal), valeurR = reglages.capital * reglages.risque / 100;
    const tuile = (t, v, cls = '') => `<div class="bt-tuile"><small>${t}</small><b class="mono ${cls}">${v}</b></div>`;
    $('#btTuiles').innerHTML = [
      tuile('TRADES', st.n),
      tuile('RÉUSSITE', st.reussite === null ? '—' : `${Math.round(st.reussite * 100)} %`),
      tuile('RÉSULTAT', rFr(st.totalR), st.totalR >= 0 ? 'up' : 'down'),
      tuile('EN DOLLARS', `${st.totalR >= 0 ? '+' : ''}${nbFr(st.totalR * valeurR, 0)} $`, st.totalR >= 0 ? 'up' : 'down'),
      tuile('MOYENNE / TRADE', st.moyenneR === null ? '—' : rFr(st.moyenneR)),
      tuile('PIRE BAISSE', st.n ? `−${nbFr(st.drawdownR, 2)} R` : '—'),
      tuile('PERTES D’AFFILÉE', st.pireSerie),
      tuile('FACTEUR DE PROFIT', st.facteurProfit === null ? '—' : nbFr(st.facteurProfit, 2)),
    ].join('');
    courbe(st.courbe);
    $('#btTab').innerHTML = journal.length ? `<table><thead><tr><th>Séance</th><th>Actif</th><th>Heure</th><th>Sens</th><th>Entrée</th><th>Stop</th><th>Sortie</th><th>Résultat</th><th>Pourquoi</th></tr></thead><tbody>${
      [...journal].reverse().map((t) => `<tr><td>${esc(t.seance.split('-').reverse().join('/'))}</td><td>${esc(t.actif)}</td><td class="mono">${esc(t.heure)}</td><td class="${t.sens > 0 ? 'up' : 'down'}">${t.sens > 0 ? 'Achat' : 'Vente'}</td><td class="mono">${nbFr(t.entree, t.dec)}</td><td class="mono">${nbFr(t.stop, t.dec)}</td><td>${esc(t.sortie)}</td><td class="mono ${t.r > 0 ? 'up' : t.r < 0 ? 'down' : ''}">${rFr(t.r)}</td><td class="bt-pourquoi">${esc(t.raison || '')}</td></tr>`).join('')
    }</tbody></table>` : '<p style="color:var(--dim);margin:0">Pas encore de trade : passe ton premier ordre dans une séance.</p>';
  }

  function courbe(pts) {
    const cv = $('#btCourbe'), dpr = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const hi = Math.max(1, ...pts), lo = Math.min(-1, ...pts), y = (v) => 8 + (hi - v) / (hi - lo) * (H - 16), x = (k) => 40 + k / Math.max(1, pts.length - 1) * (W - 50);
    g.strokeStyle = '#2a2c35'; g.beginPath(); g.moveTo(40, y(0)); g.lineTo(W, y(0)); g.stroke();
    g.fillStyle = '#8e92a3'; g.font = '11px JetBrains Mono, monospace'; g.textBaseline = 'middle'; g.fillText('0 R', 4, y(0)); g.fillText(`${nbFr(hi, 1)}`, 4, y(hi)); g.fillText(`${nbFr(lo, 1)}`, 4, y(lo));
    if (pts.length < 2) return;
    g.strokeStyle = pts[pts.length - 1] >= 0 ? '#3ddc84' : '#ff4d5e'; g.lineWidth = 2; g.beginPath();
    pts.forEach((v, k) => (k ? g.lineTo(x(k), y(v)) : g.moveTo(x(k), y(v)))); g.stroke(); g.lineWidth = 1;
  }

  // ---------- Test de solidité ----------
  let solidite = null;
  function effacerSolidite() { solidite = null; $('#btSolRes').innerHTML = ''; $('#btSolGraph').style.display = 'none'; }
  function testerSolidite() {
    const regles = $('#btSolSource').value === 'regles';
    const rs = regles ? window.ANMoteur.oprHistorique(S.bars).trades.map((t) => t.r) : journal.map((t) => t.r);
    const z = RQ.solidite(rs, reglages), cv = $('#btSolGraph'); solidite = z.insuffisant ? null : z;
    cv.style.display = solidite ? 'block' : 'none'; cv.hidden = !solidite;
    if (!solidite) { $('#btSolRes').innerHTML = `<p style="margin:0">Il faut au moins 10 trades terminés, il y en a ${z.n}. ${regles ? 'Importe un historique plus long.' : 'Continue ton backtest, ou choisis « Mes règles OPR ».'}</p>`; return; }
    const pc = (r) => `${nbFr(r * reglages.risque, 1)} %`, tuile = (t, v, cls = '') => `<div class="bt-tuile"><small>${t}</small><b class="mono ${cls}">${v}</b></div>`;
    const pct = z.touche * 100, chance = pct === 0 ? '0 %' : pct < 1 ? '< 1 %' : pct > 99 && pct < 100 ? '> 99 %' : `${nbFr(pct, 0)} %`;
    $('#btSolRes').innerHTML = `<div class="bt-tuiles">${tuile('TRADES TESTÉS', z.n)}${tuile('RÉSULTAT', rFr(z.total), z.total >= 0 ? 'up' : 'down')}${tuile('PIRE BAISSE RÉELLE', `−${nbFr(z.reelle, 1)} R`)}${tuile('BAISSE TYPIQUE', `−${nbFr(z.mediane, 1)} R`)}${tuile('MAUVAIS CAS (5 %)', `−${nbFr(z.c95, 1)} R · ${pc(z.c95)}`)}${tuile('LIMITE PROPFIRM TOUCHÉE', chance, pct >= 5 ? 'down' : 'up')}</div>
      <p style="margin:0 0 8px">${pct >= 5 ? `⚠️ À ${nbFr(reglages.risque, 1)} % par trade, ${chance} des ordres descendent de ${nbFr(reglages.pfTotal, 1)} % ou plus.` : `À ${nbFr(reglages.risque, 1)} % par trade, la limite de ${nbFr(reglages.pfTotal, 1)} % est rarement touchée (${chance}).`}${z.risqueMax && z.risqueMax < reglages.risque ? ` Sur ces trades, il aurait fallu risquer ${nbFr(z.risqueMax, 2)} % au plus par trade pour rester dessous dans 95 % des cas.` : ''}</p>
      <p class="bt-note" style="margin:0 0 10px">Blanc : ton ordre réel. Orange : le pire. ${z.n < 100 ? `Seulement ${z.n} trades : c’est un ordre de grandeur. ` : ''}Baisse mesurée depuis le plus haut du compte, sans spread ni commission. Le futur peut être pire que le passé.${reglages.pfOk ? '' : ' Limites de propfirm par défaut : mets les tiennes dans « Ton compte ».'}</p>`;
    dessinerSolidite();
  }
  function dessinerSolidite() {
    const cv = $('#btSolGraph'), dpr = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!solidite || !W) return;
    cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const tout = [...solidite.courbes, solidite.courbe, solidite.courbePire].flat(), hi = Math.max(1, ...tout), lo = Math.min(-1, ...tout), n = solidite.n;
    const x = (k) => 44 + k / n * (W - 54), y = (v) => 10 + (hi - v) / (hi - lo) * (H - 20);
    g.strokeStyle = '#3a3d49'; g.beginPath(); g.moveTo(44, y(0)); g.lineTo(W, y(0)); g.stroke();
    g.fillStyle = '#8e92a3'; g.font = '11px JetBrains Mono, monospace'; g.textBaseline = 'middle'; [hi, 0, lo].forEach((v) => g.fillText(nbFr(v, 0), 6, y(v)));
    const trait = (c, col, ep) => { g.strokeStyle = col; g.lineWidth = ep; g.beginPath(); c.forEach((v, k) => (k ? g.lineTo(x(k), y(v)) : g.moveTo(x(k), y(v)))); g.stroke(); };
    solidite.courbes.forEach((c) => trait(c, 'rgba(142,146,163,.28)', 1)); trait(solidite.courbePire, '#ff9a4d', 2); trait(solidite.courbe, '#eceef4', 2); g.lineWidth = 1;
  }

  // Limites : une fois le coupe-circuit déclenché, elles ne se desserrent plus avant demain
  function majLimites() {
    const e = RQ.etatJour(lire('journal.trading.v1', []), M.heureLocale(Math.floor(Date.now() / 1000)).date, reglages);
    ['#btRisque', '#btStopJour', '#btPfJour', '#btCapital'].forEach((q) => { $(q).disabled = e.bloque; });
    $('#btRegNote').textContent = e.bloque ? `⛔ Coupe-circuit déclenché (${RQ.enR(e.r)} aujourd’hui) : ces réglages sont verrouillés jusqu’à demain.`
      : `Le CEO refuse tout check-up d’entrée à −${nbFr(e.limite, 1)} R dans la journée, d’après le journal de Ronda.${reglages.pfOk ? '' : ' Remplace les limites de propfirm par les tiennes.'}${reglages.capitalOk ? '' : ' Indique aussi ton vrai capital : tes pertes seront alors comptées en argent réel, même si ta position était trop grosse.'}`;
  }

  function exporter() {
    const lignes = [['seance', 'actif', 'heure', 'sens', 'entree', 'stop', 'gestion', 'sortie', 'resultat_R', 'pourquoi']]
      .concat(journal.map((t) => [t.seance, t.actif, t.heure, t.sens > 0 ? 'achat' : 'vente', t.entree, t.stop, t.gestion, t.sortie, t.r, t.raison || '']));
    const csv = lignes.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'journal-backtest.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importer(fichier) {
    const decalage = prompt('Décalage horaire du serveur MT5 de ton courtier par rapport à UTC (PU Prime : souvent 2 l’hiver, 3 l’été) :', String(reglages.decalage));
    if (decalage === null) return;
    const dec = parseFloat(decalage.replace(',', '.')); if (!Number.isFinite(dec)) return message('Décalage non compris : indique un nombre, par exemple 2.');
    const bars = M.lireMT5(await fichier.text(), dec);
    if (bars.length < 50) return message('Ce fichier ne ressemble pas à un export de bougies MT5 (date, heure, ouverture, plus haut, plus bas, clôture).');
    const pas = bars[1][0] - bars[0][0];
    if (pas !== 900) message('Attention : ces bougies ne sont pas en 15 minutes. Le rectangle de 18h30 ne sera juste qu’en M15.');
    const decimales = Math.min(5, Math.max(...bars.slice(0, 200).flatMap((b) => b.slice(1).map((v) => (String(v).split('.')[1] || '').length))));
    const nom = fichier.name.replace(/\.(csv|txt)$/i, '').slice(0, 30);
    const d = { cle: 'MT5', nom: `${nom} · MT5`, source: `Ton export MT5 (${bars.length} bougies)`, dec: decimales, bars };
    reglages.decalage = dec; donnees.MT5 = d;
    if (!ecrire(CLE_IMPORT, d)) message('Historique chargé, mais trop gros pour être gardé : il faudra le réimporter la prochaine fois.');
    remplirActifs(); choisirActif('MT5');
  }

  // ---------- Événements ----------
  function changerAvecPosition(action) {
    if (S.pos && !confirm('Tu as une position ouverte. La clôturer au prix actuel et continuer ?')) return false;
    if (S.pos) cloturerManuel();
    arreterLecture(); action(); return true;
  }
  $('#btSuivante').onclick = suivante;
  $('#btLecture').onclick = lecture;
  $('#btVitesse').onchange = () => { if (S.minuteur) { arreterLecture(); lecture(); } };
  $('#btSeanceSuiv').onclick = () => changerAvecPosition(() => { const o = $('#btSeance'); if (o.selectedIndex < o.options.length - 1) choisirSeance(o.options[o.selectedIndex + 1].value); else message('C’était la dernière séance disponible.'); });
  $('#btSeance').onchange = (e) => { const v = e.target.value; if (!changerAvecPosition(() => choisirSeance(v))) e.target.value = S.date; };
  $('#btActif').onchange = (e) => { const v = e.target.value; if (!changerAvecPosition(() => choisirActif(v))) e.target.value = S.actif; };
  $('#btDebut').onchange = (e) => { reglages.debut = +e.target.value; ecrire(CLE_REGLAGES, reglages); changerAvecPosition(() => choisirSeance(S.date)); };
  $('#btRect').onchange = dessiner;
  $('#btAchat').onclick = () => passerOrdre(1);
  $('#btVente').onclick = () => passerOrdre(-1);
  salle.querySelectorAll('[data-stop]').forEach((b) => (b.onclick = () => remplirStop(b.dataset.stop)));
  const CHAMPS = { '#btCapital': 'capital', '#btRisque': 'risque', '#btStopJour': 'stopJour', '#btPfJour': 'pfJour', '#btPfTotal': 'pfTotal' };
  for (const [q, cle] of Object.entries(CHAMPS)) {
    $(q).value = reglages[cle];
    $(q).onchange = () => {
      const saisi = parseFloat(String($(q).value).replace(',', '.'));
      if (!(saisi > 0)) { $(q).value = reglages[cle]; return; } // valeur invalide : on garde l'ancienne
      const v = saisi, min = +$(q).min || 0, max = +$(q).max || Infinity;
      reglages[cle] = Math.min(max, Math.max(min, v)); $(q).value = reglages[cle];
      if (cle.startsWith('pf')) reglages.pfOk = true;
      if (cle === 'capital') reglages.capitalOk = true;
      ecrire(CLE_REGLAGES, reglages); majTout(); majLimites(); if (solidite) testerSolidite();
    };
  }
  $('#btSolidite').onclick = testerSolidite;
  $('#btSolSource').onchange = effacerSolidite;
  $('#btExport').onclick = exporter;
  $('#btEffacer').onclick = () => { if (journal.length && confirm(`Effacer les ${journal.length} trades du journal ? C’est définitif.`)) { journal = []; ecrire(CLE_JOURNAL, journal); majTout(); } };
  $('#btImport').onclick = () => $('#btFichier').click();
  $('#btFichier').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importer(f); };
  $('#btX').onclick = fermer;
  addEventListener('keydown', (e) => {
    if (salle.hidden) return;
    if (outils.clavier(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.key === 'Escape') { e.stopImmediatePropagation(); fermer(); return; }
    if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName) && document.activeElement.type !== 'checkbox' && document.activeElement.type !== 'radio') return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); suivante(); }
  }, true);
  addEventListener('resize', () => { if (!salle.hidden) { dessiner(); majJournal(); dessinerSolidite(); } });

  let pret = false;
  function ouvrir() {
    salle.hidden = false; majLimites();
    if (!pret) { pret = true; chargerDonnees(); remplirActifs(); choisirActif(reglages.actif); } else majTout();
    $('#btSuivante').focus();
  }
  function fermer() { arreterLecture(); salle.hidden = true; document.getElementById('ouvrirBacktest')?.focus(); }
  window.ouvrirBacktest = ouvrir;
  if (location.hash === '#backtest') ouvrir();
})();
