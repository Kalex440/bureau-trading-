// Salle d'analyse : le check-up de 17h45 de Kendji sur de vrais cours.
// Applique ses règles (confluence H4/H1/M15, OPR de 18h30) et dit ce qu'elles disent, sans décider à sa place.
(function () {
  const M = window.BTMoteur, A = window.ANMoteur;
  const CLE_API = 'an.cle.v1', CLE_REG = 'an.reglages.v1', CLE_BT_REG = 'bt.reglages.v1', CLE_JOURNAL = 'bt.journal.v1';
  const lire = (cle, d) => { try { return JSON.parse(localStorage.getItem(cle)) ?? d; } catch { return d; } };
  const ecrire = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* stockage plein ou bloqué */ } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nb = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const rFr = (r) => `${r > 0 ? '+' : ''}${nb(r, 2)} R`;

  const ACTIFS = [
    { cle: 'US30', nom: 'US30 · Dow Jones', symbole: 'DIA', source: 'ETF DIA, qui suit le Dow Jones', opr: true, dec: 2, demo: 'US30' },
    { cle: 'US100', nom: 'US100 · Nasdaq 100', symbole: 'QQQ', source: 'ETF QQQ, qui suit le Nasdaq 100', opr: true, dec: 2, demo: 'US100' },
    { cle: 'EURUSD', nom: 'EUR/USD', symbole: 'EUR/USD', source: 'Twelve Data', opr: false, dec: 5 },
    { cle: 'USDCAD', nom: 'USD/CAD', symbole: 'USD/CAD', source: 'Twelve Data', opr: false, dec: 5 },
    { cle: 'USDJPY', nom: 'USD/JPY', symbole: 'USD/JPY', source: 'Twelve Data', opr: false, dec: 3 },
  ];
  const reg = Object.assign({ actifs: ACTIFS.map((a) => a.cle), auto: false, mt5: {} }, lire(CLE_REG, {}));

  const css = document.createElement('style');
  css.textContent = `
#an{position:fixed;inset:0;z-index:30;background:#0b0c10;color:var(--ink);overflow:auto;font:14px/1.45 'Space Grotesk',system-ui,sans-serif}
#an[hidden]{display:none}
#an .mono{font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums}
.an-tete{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;padding:10px 16px;background:#111217;border-bottom:1px solid var(--line)}
.an-tete h2{margin:0;font-size:17px}.an-tete h2 span{color:var(--neon)}
.an-b{background:#16171d;color:var(--ink);border:1px solid var(--line);border-radius:9px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer;min-height:38px;text-decoration:none;display:inline-flex;align-items:center}
.an-b:hover{border-color:#4a4d5a}.an-b:disabled{opacity:.45;cursor:default}
.an-b.jaune{background:var(--neon);color:#111;border-color:var(--neon);font-weight:700}
.an-b:focus-visible,#an input:focus-visible{outline:2px solid var(--neon);outline-offset:2px}
#an input[type=text],#an input[type=number],#an input[type=password]{background:#16171d;color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px;min-height:36px}
.an-x{margin-left:auto}
.an-zone{padding:14px 16px}
.an-carte{background:#121318;border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:14px}
.an-carte h3{margin:0 0 10px;font-size:12px;letter-spacing:.1em;color:var(--dim);font-weight:600}
.an-routine{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.an-etape{border:1px solid var(--line);border-radius:999px;padding:5px 12px;font-size:12.5px;color:var(--dim)}
.an-etape.fait{color:var(--ink)}.an-etape.maintenant{border-color:var(--neon);color:var(--neon);font-weight:700}
.an-reglages{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;align-items:end}
.an-reglages label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dim)}
.an-coches{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px}
.an-coches label{flex-direction:row;align-items:center;gap:6px;color:var(--ink)}
.an-msg{margin:8px 0 0;font-size:13px;color:var(--neon);min-height:18px}
.an-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px}
.an-fiche{background:#121318;border:1px solid var(--line);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px}
.an-fiche header{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.an-fiche h4{margin:0;font-size:16px}.an-fiche small{color:var(--dim);font-size:11.5px}
.an-prix{font-size:20px;font-weight:700;text-align:right}
.an-verdict{border-radius:10px;padding:9px 11px;font-size:13.5px;font-weight:600;border:1px solid}
.an-verdict.vert{background:rgba(61,220,132,.1);border-color:rgba(61,220,132,.5);color:#8ff0b8}
.an-verdict.orange{background:rgba(255,159,26,.1);border-color:rgba(255,159,26,.5);color:#ffc46b}
.an-verdict.gris,.an-verdict.joue{background:#16171d;border-color:var(--line);color:#c9ccd8}
.an-verdict.attente{background:rgba(255,210,31,.07);border-color:rgba(255,210,31,.4);color:var(--neon)}
.an-fiche canvas{width:100%;height:170px;display:block;border-radius:8px;background:#0e0f14}
.an-tf{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.an-tf div{background:#0e0f14;border:1px solid var(--line);border-radius:8px;padding:6px 8px;font-size:12.5px}
.an-tf b{display:block;font-size:11px;color:var(--dim);letter-spacing:.06em}
.up{color:var(--up)}.down{color:var(--down)}.neutre{color:#c9ccd8}
.an-bloc{font-size:13px;border-top:1px solid var(--line);padding-top:9px}
.an-bloc b.t{display:block;font-size:11px;letter-spacing:.08em;color:var(--dim);margin-bottom:4px;font-weight:600}
.an-check{list-style:none;margin:6px 0 0;padding:0;font-size:13px;display:grid;gap:3px}
.an-check small{color:var(--dim)}
.an-valide{margin-top:8px;padding:6px 10px;border-radius:8px;font-weight:800;font-size:13px}
.an-valide.oui{background:rgba(61,220,132,.15);color:#3ddc84}.an-valide.non{background:rgba(255,184,0,.12);color:#ffb800}
.an-scan{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0 14px}
.an-scan th,.an-scan td{padding:6px 8px;border-bottom:1px solid #2a2d38;text-align:left;white-space:nowrap}
.an-scan th{color:var(--dim);font-weight:600}
.an-scanbox{overflow-x:auto;background:#15171e;border:1px solid #2a2d38;border-radius:12px;padding:10px 12px;margin-bottom:14px}
.an-ronda{margin-top:8px;background:#1d1f27;color:var(--ink);border:1px solid var(--neon);border-radius:10px;min-height:40px;padding:0 12px;font:inherit;font-weight:700;cursor:pointer}
.an-labo{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}
.an-labo td{padding:3px 4px;border-bottom:1px solid #2a2d38}
.an-niveaux{display:grid;grid-template-columns:auto 1fr auto;gap:3px 12px;margin-top:6px;font-size:13px}
.an-niveaux span:nth-child(3n+3){color:var(--dim)}
.an-mt5{display:flex;gap:6px;align-items:center;margin-top:8px;font-size:12px;color:var(--dim)}
.an-mt5 input{width:110px}
.an-note{color:var(--dim);font-size:12px;margin:4px 0 0}
@media (max-width:700px){.an-grille{grid-template-columns:1fr}}`;
  document.head.append(css);

  const salle = document.createElement('div');
  salle.id = 'an'; salle.hidden = true; salle.setAttribute('role', 'dialog'); salle.setAttribute('aria-modal', 'true'); salle.setAttribute('aria-label', 'Salle d’analyse');
  salle.innerHTML = `
<div class="an-tete">
  <h2>🔎 Salle d’<span>analyse</span></h2>
  <span class="mono" id="anHeure"></span>
  <button class="an-b jaune" id="anMaj" type="button">↻ Actualiser</button>
  <small id="anDerniere" style="color:var(--dim)"></small>
  <button class="an-b an-x" id="anX" type="button" aria-label="Fermer la salle d’analyse">✕ Fermer</button>
</div>
<div class="an-zone">
  <section class="an-carte" aria-label="Ta routine">
    <h3>TA ROUTINE DU SOIR (HEURE DE LA RÉUNION)</h3>
    <div class="an-routine" id="anRoutine"></div>
  </section>
  <section class="an-carte" aria-label="Réglages">
    <h3>RÉGLAGES</h3>
    <div class="an-reglages">
      <label>Ta clé Twelve Data (gratuite, gardée seulement dans ce navigateur)
        <input type="password" id="anCle" autocomplete="off" spellcheck="false" placeholder="colle ta clé ici">
      </label>
      <div class="an-coches" id="anActifs" role="group" aria-label="Actifs à analyser"></div>
      <label style="flex-direction:row;align-items:center;gap:8px;color:var(--ink)"><input type="checkbox" id="anAuto"> Actualiser toutes les 15 min</label>
    </div>
    <p class="an-note">Pas encore de clé ? Crée un compte gratuit sur <a href="https://twelvedata.com" target="_blank" rel="noopener" style="color:var(--neon)">twelvedata.com</a>, puis copie la clé de ton tableau de bord. Sans clé, la salle tourne en <b>mode démo</b> sur la dernière séance de l’historique (US30 et US100).</p>
    <p class="an-msg" id="anMsg" aria-live="polite"></p>
  </section>
  <div id="anScanner"></div>
  <div class="an-grille" id="anFiches"></div>
  <p class="an-note" style="margin-top:14px">Ce que la salle calcule : tendance par unité de temps (clôture au-dessus ou en dessous des moyennes mobiles exponentielles 20 et 50), rectangle OPR de la bougie de 18h30, cassure par clôture, plan B, pullback avec bougie de rejet, stop derrière cette bougie, TP1 à 1R et TP2 à 2R. Les indices sont suivis par les ETF DIA et QQQ (heures de la bourse de New York) : tape le prix de ton MT5 dans chaque fiche pour convertir les niveaux. Pense aussi au <a href="https://www.forexfactory.com/calendar" target="_blank" rel="noopener" style="color:var(--neon)">calendrier économique</a> avant une annonce. La salle te dit ce que disent tes règles : la décision et le risque restent les tiens. Ce n’est pas un conseil financier.</p>
</div>`;
  document.body.append(salle);
  const $ = (s) => salle.querySelector(s);

  const etat = { donnees: {}, demo: false, minuteur: null, horloge: null, enCours: false };

  // ---------- Routine ----------
  function routine() {
    const l = M.heureLocale(Math.floor(Date.now() / 1000)), m = l.min;
    $('#anHeure').textContent = `${M.texteHeure(m)} à La Réunion`;
    const etapes = [[1065, '17h45 · check-up'], [1110, '18h30 · bougie de référence'], [1125, '18h45 · rectangle tracé'], [1140, 'ensuite · cassure puis pullback'], [1440, 'fin de séance']];
    let maintenant = etapes.findIndex(([t], i) => m >= t && (i === etapes.length - 1 || m < etapes[i + 1][0]));
    $('#anRoutine').innerHTML = etapes.slice(0, 4).map(([t, txt], i) => `<span class="an-etape ${i === maintenant ? 'maintenant' : m >= t ? 'fait' : ''}">${txt}</span>`).join('')
      + (m < 1065 ? '<span class="an-etape">tu es en avance : le check-up commence à 17h45</span>' : '');
  }

  // ---------- Données ----------
  async function charger() {
    if (etat.enCours) return; etat.enCours = true; $('#anMaj').disabled = true;
    const cle = $('#anCle').value.trim(); ecrire(CLE_API, cle);
    const choisis = ACTIFS.filter((a) => reg.actifs.includes(a.cle));
    etat.donnees = {}; etat.demo = !cle;
    try {
      if (!cle) {
        for (const a of choisis.filter((x) => x.demo)) etat.donnees[a.cle] = { bars: window.BT_DONNEES[a.demo].bars, dec: window.BT_DONNEES[a.demo].dec, source: `${window.BT_DONNEES[a.demo].source} · démo` };
        message('Mode démo : dernière séance de l’historique (US30 et US100). Ajoute ta clé pour les cours en direct et le forex.');
      } else {
        let i = 0;
        for (const a of choisis) {
          message(`Chargement de ${a.nom} (${++i}/${choisis.length})…`);
          try {
            const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(a.symbole)}&interval=15min&outputsize=1500&timezone=UTC&apikey=${encodeURIComponent(cle)}`;
            const rep = await fetch(url); const json = await rep.json();
            etat.donnees[a.cle] = { bars: A.lireTwelveData(json), dec: a.dec, source: a.source };
            if (a.opr) { // bougies journalières pour le plus haut 52 semaines et le plus haut historique (1 crédit de plus)
              await new Promise((r) => setTimeout(r, 400));
              try { etat.donnees[a.cle].jours = A.lireTwelveData(await (await fetch(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(a.symbole)}&interval=1day&outputsize=5000&timezone=UTC&apikey=${encodeURIComponent(cle)}`)).json()); } catch { /* niveaux longs indisponibles */ }
            }
          } catch (e) { etat.donnees[a.cle] = { erreur: traduire(e.message) }; }
          if (i < choisis.length) await new Promise((r) => setTimeout(r, 400));
        }
        const erreurs = Object.values(etat.donnees).filter((d) => d.erreur).length;
        message(erreurs ? `${erreurs} actif(s) non chargé(s) : regarde le message dans leur fiche.` : '');
      }
      $('#anDerniere').textContent = `mis à jour à ${M.texteHeure(M.heureLocale(Math.floor(Date.now() / 1000)).min)}`;
    } finally { etat.enCours = false; $('#anMaj').disabled = false; afficher(); }
  }
  function traduire(m) {
    if (/credits|limit/i.test(m)) return 'Limite de Twelve Data atteinte (8 requêtes par minute, 800 par jour) : réessaie dans une minute.';
    if (/api ?key|apikey/i.test(m)) return 'Clé Twelve Data refusée : vérifie que tu l’as copiée en entier.';
    if (/fetch|network/i.test(m)) return 'Pas de connexion à Twelve Data : vérifie ta connexion internet.';
    return m;
  }
  function message(t) { $('#anMsg').textContent = t; }

  // ---------- Fiches ----------
  function afficher() {
    const capital = lire(CLE_BT_REG, {}).capital || 10000, risque = lire(CLE_BT_REG, {}).risque || 1, valeurR = capital * risque / 100;
    const journal = lire(CLE_JOURNAL, []);
    const fiches = ACTIFS.filter((a) => etat.donnees[a.cle]).map((a) => fiche(a, etat.donnees[a.cle], valeurR, journal));
    $('#anFiches').innerHTML = fiches.map((f) => f.html).join('') || '<p class="an-note">Coche au moins un actif dans les réglages.</p>';
    $('#anScanner').innerHTML = scannerA();
    fiches.forEach((f) => f.apres && f.apres());
  }

  // ---------- Scanner A : avant la séance, ce qui a bougé depuis hier ----------
  const pctFr = (x) => (x === null || x === undefined ? '—' : `${x >= 0 ? '+' : '−'}${nb(Math.abs(x) * 100, 2)} %`);
  const flecheTxt = (t) => (t.sens > 0 ? '↗' : t.sens < 0 ? '↘' : '→');
  function donneesScanner() {
    return ACTIFS.filter((a) => etat.donnees[a.cle] && etat.donnees[a.cle].bars).map((a) => ({ a, sc: A.scanner(etat.donnees[a.cle].bars) })).filter((x) => x.sc);
  }
  function scannerA() {
    const l = donneesScanner(); if (!l.length) return '';
    return `<div class="an-scanbox"><b class="t">🔎 SCANNER AVANT-SÉANCE</b> <small style="color:var(--dim)">idéal vers 18h00, avant la bougie de 18h30</small>
      <table class="an-scan"><thead><tr><th>Actif</th><th>Depuis hier</th><th>Prix / hier</th><th>Volatilité</th><th>H4 H1 M15</th></tr></thead><tbody>
      ${l.map(({ a, sc }) => `<tr><td><b>${esc(a.cle)}</b></td><td class="${sc.ecart >= 0 ? 'up' : 'down'}">${pctFr(sc.ecart)}</td><td>${esc(sc.position || '—')}</td><td>${sc.volatilite ? (sc.volatilite > 1.3 ? '<b class="down">forte</b>' : sc.volatilite < 0.7 ? 'calme' : 'normale') + ` (${nb(sc.volatilite, 1)}×)` : '—'}</td><td>${flecheTxt(sc.conf.H4)} ${flecheTxt(sc.conf.H1)} ${flecheTxt(sc.conf.M15)}</td></tr>`).join('')}
      </tbody></table>
      <button class="an-ronda" type="button" id="anPourquoi">🧸 Ronda, pourquoi ça bouge ?</button></div>`;
  }
  function demanderPourquoi() {
    const l = donneesScanner(); if (!l.length || !window.demanderRonda) return;
    fermer(); // le chat de Ronda s'ouvre dans le bureau
    const lignes = l.map(({ a, sc }) => `- ${a.cle} : ${pctFr(sc.ecart)} depuis la clôture d'hier, ${sc.position || ''}, volatilité ${sc.volatilite ? nb(sc.volatilite, 1) + '× la normale' : 'inconnue'}, tendances H4 ${sc.conf.H4.mot}, H1 ${sc.conf.H1.mot}`).join('\n');
    window.demanderRonda(`Avant ma séance (OPR à 18h30, heure de La Réunion), voici mon scanner :\n${lignes}\nEn 2 phrases par actif, explique simplement ce qui peut faire bouger chacun aujourd'hui (annonces du calendrier, dollar, actualité générale que tu connais), en restant prudente si tu n'es pas sûre. Termine par une phrase sur l'actif le plus « agité » à surveiller. Pas de conseil d'achat ou de vente.`, 'Pourquoi mes actifs bougent aujourd’hui ? 🔎');
  }
  salle.addEventListener('click', (e) => { if (e.target.closest('#anPourquoi')) demanderPourquoi(); });

  function newsSite(cle) {
    const C = window.Calendrier, cal = window.CAL_ECO;
    if (!C || !cal) return null;
    return (t) => { const ev = C.annonceProche(cal, cle, t, 15, 3); return ev ? `${ev.dev} ${ev.titre}` : null; };
  }

  function fiche(a, d, valeurR, journal) {
    if (d.erreur) return { html: `<article class="an-fiche"><header><div><h4>${esc(a.nom)}</h4></div></header><div class="an-verdict orange">${esc(d.erreur)}</div></article>` };
    const bars = d.bars, der = bars[bars.length - 1], dec = d.dec, px = (p) => nb(p, dec);
    const date = M.heureLocale(der[0]).date, conf = A.confluence(bars);
    const o = a.opr ? A.opr(bars, date) : null, v = A.verdict({ conf, oprRes: o });
    const vol = A.atr(bars), ve = A.veille(bars);
    const jours = d.jours || (etat.demo ? A.regrouper(bars, 1440) : null), cles = A.niveauxCles(bars, jours);
    const ratio = reg.mt5[a.cle] > 0 ? reg.mt5[a.cle] / der[4] : null;
    const conv = (p) => (ratio ? ` <span class="mono" style="color:var(--dim)">≈ ${nb(p * ratio, 1)} MT5</span>` : '');
    const fleche = (t) => `<span class="${t.sens > 0 ? 'up' : t.sens < 0 ? 'down' : 'neutre'}">${t.sens > 0 ? '↗' : t.sens < 0 ? '↘' : '→'} ${esc(t.mot)}</span>`;
    const id = `anG${a.cle}`;
    let blocOPR = '';
    if (o) {
      const s = o.signal;
      blocOPR = `<div class="an-bloc"><b class="t">OPR DU JOUR</b>${esc(o.texte)}
        ${o.rect ? `<div class="an-niveaux"><span>Rectangle</span><span class="mono">${px(o.rect.bas)} – ${px(o.rect.haut)}</span><span>${nb(o.rect.hauteur, dec)} de haut</span></div>` : ''}
        ${s ? `<div class="an-niveaux">
          <span>Entrée</span><span class="mono">${px(s.entree)}${conv(s.entree)}</span><span>${s.heure}</span>
          <span class="down">Stop</span><span class="mono">${px(s.stop)}${conv(s.stop)}</span><span>−1 R = −${nb(valeurR, 0)} $</span>
          <span class="up">TP1 1R</span><span class="mono">${px(s.tp1)}${conv(s.tp1)}</span><span>moitié, stop à l’entrée</span>
          <span class="up">TP2 2R</span><span class="mono">${px(s.tp2)}${conv(s.tp2)}</span><span>le reste</span></div>
          <p class="an-note">${ratio || etat.demo ? `Pour risquer ${nb(valeurR, 0)} $ sur ${nb(s.risque * (ratio || 1), ratio ? 1 : dec)} points de stop : ${nb(valeurR / (s.risque * (ratio || 1)), 2)} $ par point.` : 'Tape ton prix MT5 ci-dessous pour avoir les niveaux et la mise par point sur ton compte.'}${s.suite.length ? ` Depuis : ${s.suite.map((e) => `${esc(e.type)} à ${e.heure} (${rFr(e.r)})`).join(', ')}.` : ''}${!s.termine ? ` En cours : ${rFr(s.latentR)}.` : ''}</p>` : ''}
        ${a.opr ? (() => { const ck = A.checklistOPR(bars, date, { news: newsSite(a.cle), conf }); return `<ul class="an-check" aria-label="Checklist OPR">${ck.items.map((i) => `<li>${i.ok === true ? '✅' : i.ok === false ? '❌' : '⏳'} ${esc(i.label)}${i.ok !== true && i.detail ? ` <small>(${esc(i.detail)})</small>` : ''}</li>`).join('')}</ul>
          ${ck.signal ? `<div class="an-valide ${ck.valide ? 'oui' : 'non'}">${ck.valide ? `✅ SETUP VALIDE (${ck.score}/${ck.total})` : `⚠️ Setup incomplet (${ck.score}/${ck.total}) : tes règles disent de passer`}</div>` : ''}`; })() : ''}
        ${a.opr ? `<label class="an-mt5">Prix ${esc(a.cle)} sur ton MT5 maintenant <input type="number" step="0.1" data-mt5="${a.cle}" value="${reg.mt5[a.cle] || ''}" placeholder="ex. ${a.cle === 'US30' ? '49702' : '26398'}"></label>` : ''}
      </div>`;
    }
    const lab = a.opr ? A.labo(bars) : null, rangOff = lab ? lab.findIndex((v) => v.officielle) + 1 : 0;
    const auto = a.opr ? A.oprHistorique(bars) : null, perso = A.backtestActif(journal, a.cle);
    const blocBT = `<div class="an-bloc"><b class="t">FIABILITÉ</b>
      ${auto ? `Tes règles OPR appliquées à la lettre sur les ${auto.seances} dernières séances : <b>${auto.n}</b> trade(s), ${auto.reussite === null ? '—' : Math.round(auto.reussite * 100) + ' % gagnants'}, total <b class="${auto.totalR >= 0 ? 'up' : 'down'}">${rFr(auto.totalR)}</b>, pire baisse −${nb(auto.drawdownR, 1)} R.<br>` : ''}
      ${lab ? `<details style="margin:6px 0"><summary>🧪 Labo OPR : ta règle est ${rangOff}<sup>e</sup> sur ${lab.length} variantes</summary>
        <table class="an-labo">${lab.slice(0, 5).concat(rangOff > 5 ? [lab[rangOff - 1]] : []).map((v) => `<tr${v.officielle ? ' style="color:var(--neon)"' : ''}><td>${lab.indexOf(v) + 1}.</td><td>${esc(v.nom)}${v.officielle ? ' (ta règle)' : ''}</td><td>${v.n} tr.</td><td>${v.reussite === null ? '—' : Math.round(v.reussite * 100) + ' %'}</td><td class="${v.totalR >= 0 ? 'up' : 'down'}">${rFr(v.totalR)}</td></tr>`).join('')}</table>
        <p class="an-note">Même période, mêmes bougies. Peu de séances : un classement peut changer vite, ne change pas ta règle sur un seul test.</p></details>` : ''}
      ${perso.n ? `Ton journal de la salle de backtest : ${perso.n} trade(s), ${Math.round(perso.reussite * 100)} % gagnants, total <b class="${perso.totalR >= 0 ? 'up' : 'down'}">${rFr(perso.totalR)}</b>.` : `Pas encore de trade de backtest sur ${esc(a.cle)} dans ton journal.`}
    </div>`;
    const html = `<article class="an-fiche" aria-label="${esc(a.nom)}">
      <header><div><h4>${esc(a.nom)}</h4><small>${esc(d.source)} · dernière bougie ${M.texteHeure(M.heureLocale(der[0] + 900).min)}</small></div><div class="an-prix mono">${px(der[4])}</div></header>
      <div class="an-verdict ${v.niveau}">${v.niveau === 'vert' ? '🟢' : v.niveau === 'orange' ? '🟠' : v.niveau === 'attente' ? '⏳' : '⚪'} ${esc(v.texte)}</div>
      <canvas id="${id}" role="img" aria-label="Bougies de 15 minutes de ${esc(a.nom)} depuis 16h00"></canvas>
      <div class="an-tf"><div><b>H4</b>${fleche(conf.H4)}</div><div><b>H1</b>${fleche(conf.H1)}</div><div><b>M15</b>${fleche(conf.M15)}</div></div>
      ${blocOPR}
      <div class="an-bloc"><b class="t">REPÈRES</b>
        ${ve ? `Hier : plus haut <span class="mono">${px(ve.haut)}</span>, plus bas <span class="mono">${px(ve.bas)}</span>. ` : ''}
        ${cles.filter((n) => n.type !== 'veille').length ? `<div class="an-niveaux">${cles.filter((n) => n.type !== 'veille').map((n) => `<span>${esc(n.nom)}</span><span class="mono">${px(n.prix)}</span><span>${n.prix >= der[4] ? `à ${pctFr(n.prix / der[4] - 1)}` : `à ${pctFr(n.prix / der[4] - 1)}`}</span>`).join('')}</div>` : ''}
        ${vol ? `Volatilité ${vol.ratio > 1.3 ? '<b class="down">forte</b>' : vol.ratio < 0.7 ? '<b>faible</b>' : 'normale'} (${nb(vol.ratio, 1)} × la moyenne récente).` : ''}
      </div>
      ${blocBT}
    </article>`;
    return { html, apres: () => mini(salle.querySelector('#' + id), bars, o, dec, cles) };
  }

  function mini(cv, bars, o, dec, cles = []) {
    if (!cv) return; const dpr = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vis = bars.slice(-36), droite = 62, larg = W - droite, pas = larg / vis.length;
    const niv = []; if (o?.rect) niv.push(o.rect.haut, o.rect.bas); if (o?.signal) niv.push(o.signal.stop, o.signal.tp2);
    let hi = Math.max(...vis.map((b) => b[2]), ...niv), lo = Math.min(...vis.map((b) => b[3]), ...niv); const m = (hi - lo) * 0.06 || 1; hi += m; lo -= m;
    const y = (p) => 6 + (hi - p) / (hi - lo) * (H - 22), x = (k) => (k + 0.5) * pas, i0 = bars.length - vis.length;
    g.font = '10px JetBrains Mono, monospace'; g.textBaseline = 'middle';
    if (o?.rect) {
      const iR = bars.findIndex((b) => b[2] === o.rect.haut && b[3] === o.rect.bas && M.heureLocale(b[0]).min === 1110);
      const x0 = iR >= i0 ? x(iR - i0) - pas / 2 : 0;
      g.fillStyle = 'rgba(255,210,31,.1)'; g.fillRect(x0, y(o.rect.haut), larg - x0, y(o.rect.bas) - y(o.rect.haut));
      g.strokeStyle = 'rgba(255,210,31,.7)'; g.setLineDash([4, 3]); g.strokeRect(x0, y(o.rect.haut), larg - x0, y(o.rect.bas) - y(o.rect.haut)); g.setLineDash([]);
    }
    vis.forEach(([, op, h, l, c], k) => { const col = c >= op ? '#3ddc84' : '#ff4d5e'; g.strokeStyle = col; g.beginPath(); g.moveTo(x(k), y(h)); g.lineTo(x(k), y(l)); g.stroke(); g.fillStyle = col; g.fillRect(x(k) - pas * 0.35, y(Math.max(op, c)), pas * 0.7, Math.max(1, Math.abs(y(op) - y(c)))); });
    if (o?.signal) [[o.signal.entree, '#eceef4'], [o.signal.stop, '#ff4d5e'], [o.signal.tp1, '#3ddc84'], [o.signal.tp2, '#3ddc84']].forEach(([p, col]) => { g.strokeStyle = col; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(0, y(p)); g.lineTo(larg, y(p)); g.stroke(); g.setLineDash([]); });
    // niveaux clés visibles : veille (violet), avant-séance (cyan), 52 semaines / historique (or)
    const COUL = { veille: '#c084fc', avant: '#22d3ee', long: '#fbbf24' };
    let yl = -99; cles.filter((n) => n.prix <= hi && n.prix >= lo).sort((p, q) => q.prix - p.prix).forEach((n) => { g.strokeStyle = COUL[n.type]; g.globalAlpha = 0.8; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(0, y(n.prix)); g.lineTo(larg, y(n.prix)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; g.fillStyle = COUL[n.type]; yl = Math.max(y(n.prix) - 6, yl + 11); g.fillText(n.nom.replace('Plus haut', 'PH').replace('Plus bas', 'PB'), 4 + (yl > y(n.prix) + 2 ? 90 : 0), yl); });
    g.fillStyle = '#8e92a3'; [hi - m, lo + m].forEach((p) => g.fillText(nb(p, dec), larg + 4, y(p)));
    vis.forEach((b, k) => { const l = M.heureLocale(b[0]); if (l.min % 120 === 0) g.fillText(M.texteHeure(l.min), x(k) - 12, H - 7); });
  }

  // ---------- Réglages et ouverture ----------
  $('#anActifs').innerHTML = ACTIFS.map((a) => `<label><input type="checkbox" value="${a.cle}" ${reg.actifs.includes(a.cle) ? 'checked' : ''}> ${esc(a.nom.split(' · ')[0])}</label>`).join('');
  $('#anActifs').onchange = () => { reg.actifs = [...salle.querySelectorAll('#anActifs input:checked')].map((i) => i.value); ecrire(CLE_REG, reg); };
  $('#anCle').value = lire(CLE_API, '');
  $('#anAuto').checked = reg.auto;
  $('#anAuto').onchange = () => { reg.auto = $('#anAuto').checked; ecrire(CLE_REG, reg); planifier(); };
  $('#anFiches').addEventListener('change', (e) => { const k = e.target.dataset?.mt5; if (!k) return; reg.mt5[k] = parseFloat(String(e.target.value).replace(',', '.')) || 0; ecrire(CLE_REG, reg); afficher(); });
  $('#anMaj').onclick = charger;
  $('#anCle').onchange = charger; // la clé est enregistrée et utilisée dès qu'on la colle
  $('#anX').onclick = fermer;
  addEventListener('keydown', (e) => { if (!salle.hidden && e.key === 'Escape') { e.stopImmediatePropagation(); fermer(); } }, true);
  addEventListener('resize', () => { if (!salle.hidden) afficher(); });
  function planifier() { clearInterval(etat.minuteur); etat.minuteur = null; if (reg.auto && !salle.hidden) etat.minuteur = setInterval(charger, 15 * 60 * 1000); }
  function ouvrir() {
    salle.hidden = false; routine(); clearInterval(etat.horloge); etat.horloge = setInterval(routine, 30000);
    planifier(); charger(); $('#anMaj').focus();
  }
  function fermer() { salle.hidden = true; clearInterval(etat.horloge); clearInterval(etat.minuteur); document.getElementById('ouvrirAnalyse')?.focus(); }
  window.ouvrirAnalyse = ouvrir;
  if (location.hash === '#analyse') ouvrir();
})();
