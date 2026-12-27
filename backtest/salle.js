// Salle de backtest : rejoue de vraies bougies de 15 min une par une, sans montrer la suite,
// pour que Kendji prenne ses positions comme en direct et tienne un journal de ses résultats.
(function () {
  const M = window.BTMoteur, RQ = window.Risque, PL = window.BTPlan, BI = window.BTIndicateurs;
  const CLE_JOURNAL = 'bt.journal.v1', CLE_REGLAGES = 'bt.reglages.v1', CLE_IMPORT = 'bt.import.v1';
  const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
  const ecrire = (cle, val) => { try { localStorage.setItem(cle, JSON.stringify(val)); return true; } catch { return false; } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nbFr = (x, d = 2) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const rFr = (r) => `${r > 0 ? '+' : ''}${nbFr(r, 2)} R`;

  // ---------- Styles ----------
  const css = document.createElement('style');
  css.textContent = `
#bt{--up:#089981;--down:#f7525f;--line:#2a2e39;--ink:#d8dbe3;--dim:#9a9eab;--neon:#5b8cff;position:fixed;inset:0;z-index:30;background:#000;color:var(--ink);overflow:hidden;font:14px/1.4 -apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,Ubuntu,sans-serif;display:grid;gap:4px;grid-template-columns:78px minmax(0,1fr) auto 52px;grid-template-rows:48px minmax(0,1fr) 40px;grid-template-areas:'haut haut haut haut' 'gauche graph pan rail' 'gauche bas pan rail'}
#bt[hidden],#bt [hidden]{display:none!important}
#bt .mono{font-family:inherit;font-variant-numeric:tabular-nums}
#bt button{font:inherit;color:inherit}
#bt svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round;display:block}
#bt :focus-visible{outline:2px solid var(--neon);outline-offset:1px}
#btGraph:focus-visible{outline:none}
.bt-haut{grid-area:haut;display:flex;align-items:center;gap:4px;padding:0 8px;overflow-x:auto;scrollbar-width:none;background:#0c0d10}
.bt-haut>*{flex:none}
.bt-t{background:none;border:0;border-radius:6px;min-width:36px;height:38px;padding:0 8px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}
.bt-t:hover{background:#22252e}.bt-t[aria-pressed=true],.bt-t[aria-expanded=true]{background:#343842;color:#fff}.bt-t:disabled{opacity:.35;cursor:default;background:none}
.bt-sep{width:1px;height:24px;background:#2f323c;margin:0 4px}
#bt select,#bt input[type=number],#bt input[type=text]{background:#1b1e27;color:var(--ink);border:1px solid #3a3e4b;border-radius:6px;padding:6px 8px;font:inherit;font-size:13px;min-height:36px}
#bt .bt-actif select{background:#262932;border-color:#262932;border-radius:99px;font-weight:600;font-size:15px;padding:6px 14px;color:#fff;max-width:210px}
#bt input[type=number]{width:120px;font-variant-numeric:tabular-nums}
.bt-pousse{margin-left:auto}
.bt-gauche,.bt-rail{background:#0c0d10;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 0;overflow-y:auto;scrollbar-width:none}
.bt-gauche{grid-area:gauche}.bt-rail{grid-area:rail}
.bt-gauche .bt-t,.bt-rail .bt-t{width:42px;height:39px;padding:0;flex:none}
.bt-gauche hr{width:34px;border:0;border-top:1px solid #2f323c;margin:2px 0;flex:none}
.bt-zone{grid-area:graph;position:relative;min-width:0;min-height:0;background:#151924;overflow:hidden}
#btGraph{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
.bt-leg{position:absolute;left:12px;top:10px;right:84px;pointer-events:none;font-size:13px}
.bt-leg button{pointer-events:auto}
.bt-l1{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:15px}
.bt-pill{font-size:12px;padding:2px 8px;border-radius:5px;background:#2f3341;color:#d8dbe3}.bt-pill.s{background:#3a2140;color:#ff9ad5}
.bt-ohlc{font-size:13px;display:inline-flex;gap:8px;flex-wrap:wrap}
.bt-ordres{display:flex;gap:8px;margin:8px 0 6px}
.bt-ordres button{background:#151924;border:1px solid;border-radius:6px;min-width:96px;min-height:46px;padding:3px 10px;cursor:pointer;line-height:1.25;font-size:12px}
.bt-ordres button b{display:block;font-size:14px}.bt-ordres button:disabled{opacity:.45;cursor:default}
.bt-ordres .v{color:var(--down)!important;border-color:var(--down)}.bt-ordres .a{color:#5b8cff!important;border-color:#2962ff}
.bt-ordres button:hover:enabled{background:#1f2431}
.bt-il{display:flex;align-items:center;gap:6px;height:30px}.bt-il.off{color:#7d818e}
.bt-il button{background:none;border:0;border-radius:5px;width:30px;height:28px;padding:2px;cursor:pointer;display:grid;place-items:center}.bt-il button:hover{background:#2a2e39}.bt-il svg{width:20px!important;height:20px!important}
.bt-plier{background:#151924;border:1px solid #2f323c;border-radius:5px;width:38px;height:28px;cursor:pointer;margin-top:4px}
.bt-flot{position:absolute;width:max-content;left:50%;bottom:40px;transform:translateX(-50%);display:flex;align-items:center;gap:6px;background:#0c0d10;border:1px solid #2a2e39;border-radius:8px;padding:5px 8px;box-shadow:0 6px 20px rgba(0,0,0,.45);max-width:calc(100% - 20px);z-index:2}.bt-flot button{white-space:nowrap;flex:none}.bt-flot select{min-width:0}
#btX{position:sticky;right:0;background:#0c0d10}
.bt-flot select{max-width:150px}
.bt-poi{cursor:grab;touch-action:none;color:#7d818e;padding:8px 4px;letter-spacing:-1px;user-select:none}
.bt-b{background:#262932;color:var(--ink);border:1px solid #3a3e4b;border-radius:6px;padding:7px 12px;font-size:13px;cursor:pointer;min-height:36px}
.bt-b:hover{background:#343842}.bt-b:disabled{opacity:.4;cursor:default}
#bt .bt-b.jaune{background:#2962ff;color:#fff;border-color:#2962ff;font-weight:600}
#bt .bt-b.achat{background:#2962ff;color:#fff;border-color:#2962ff;font-weight:700;flex:1;min-height:44px}
#bt .bt-b.vente{background:#d32f3d;color:#fff;border-color:#d32f3d;font-weight:700;flex:1;min-height:44px}
.bt-msg{position:absolute;left:50%;bottom:112px;width:max-content;transform:translateX(-50%);z-index:3;max-width:min(520px,calc(100% - 24px));background:#2f3341;color:#fff;border-radius:8px;padding:9px 14px;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.45);pointer-events:none}
.bt-msg:empty{display:none}
.bt-sel{position:absolute;right:84px;top:12px;z-index:2;display:flex;align-items:center;gap:4px;background:#0c0d10;border:1px solid #2a2e39;border-radius:8px;padding:4px 6px}.bt-sel[hidden]{display:none}
.bt-coul{width:26px;height:26px;border-radius:50%;border:2px solid #0c0d10;cursor:pointer;padding:0}
.bt-saisie{position:absolute;z-index:4}
.bt-menu{position:fixed;z-index:5;background:#1b1e27;border:1px solid #3a3e4b;border-radius:8px;padding:10px;box-shadow:0 10px 30px rgba(0,0,0,.5);min-width:250px}.bt-menu[hidden]{display:none}
.bt-menu label{display:flex;align-items:center;gap:8px;padding:5px 2px;min-height:38px}.bt-menu label input[type=number]{width:74px!important;margin-left:auto}
.bt-menu .bt-t{width:100%;justify-content:flex-start}
.bt-bas{grid-area:bas;background:#0c0d10;display:flex;align-items:center;gap:2px;padding:0 8px;overflow-x:auto;scrollbar-width:none;font-size:13px}
.bt-bas>*{flex:none}.bt-bas .bt-t{height:32px}
.bt-pan{grid-area:pan;width:330px;max-width:60vw;background:#101218;overflow-y:auto;padding:14px}.bt-pan.large{width:min(640px,50vw)}.bt-pan[hidden],.bt-pan section[hidden]{display:none}
.bt-pan h3{margin:0 0 12px;font-size:16px;color:#fff;font-weight:600}
.bt-champ{display:flex;flex-direction:column;gap:4px;margin-bottom:12px;font-size:12.5px;color:var(--dim)}
#bt .bt-champ input{width:100%;font-size:14px}
.bt-ligne{display:flex;gap:6px;flex-wrap:wrap}
.bt-choix{display:flex;flex-direction:column;gap:8px;margin-bottom:12px;font-size:13px}.bt-choix label{display:flex;gap:8px;align-items:flex-start}
.bt-pos{margin-top:12px;padding:10px;border-radius:6px;background:#1b1e27;border:1px solid var(--line);font-size:13px}
#bt .up{color:#22b89c}#bt .down{color:var(--down)}
.bt-tuiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-bottom:12px}
.bt-tuile{background:#1b1e27;border-radius:6px;padding:9px}.bt-tuile small{display:block;color:var(--dim);font-size:11px}.bt-tuile b{font-size:17px}
#btCourbe{width:100%;height:150px;display:block;margin-bottom:12px}
.bt-tab{overflow:auto}.bt-tab table{width:100%;border-collapse:collapse;font-size:12.5px}
.bt-tab th,.bt-tab td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);white-space:nowrap}.bt-tab th{color:var(--dim);font-weight:600;font-size:11px}
.bt-tab td.bt-pourquoi{white-space:normal;min-width:180px}
.bt-note{color:var(--dim);font-size:12px;margin:10px 0 0}
/* outils de dessin (backtest/outils.js) rangés à gauche */
#btBarreOutils .bt-outils{position:static;transform:none!important;display:flex;flex-wrap:wrap;justify-content:center;width:auto;max-width:none;margin:0;padding:0;border:0;border-radius:0;background:none;box-shadow:none;overflow:visible}
#btBarreOutils .bt-grip,#btBarreOutils i,#btBarreOutils [data-act=annuler]{display:none!important}
#btBarreOutils .bt-outils button,.bt-gauche .bt-t{width:36px;height:36px;color:#d8dbe3;border-radius:6px}
#btBarreOutils .bt-outils button[aria-pressed=true]{background:#2962ff;color:#fff}
#btBarreOutils .bt-outils svg{width:24px;height:24px;stroke-width:1.4}
.bt-duo{display:flex;flex-wrap:wrap;justify-content:center}
.bt-cadre,.bt-couche{position:absolute;inset:0}
#btCalque{touch-action:none!important;border-radius:0!important}
#bt .bt-style{left:auto;right:84px;top:12px;background:#0c0d10;z-index:3}
#bt .bt-style [data-s=ordre]{font-size:13px;background:#2962ff;color:#fff;padding:0 10px;white-space:nowrap}
.bt-seg{display:flex;border:1px solid #3a3e4b;border-radius:6px;overflow:hidden;margin-bottom:12px}.bt-seg button{flex:1;background:none;border:0;min-height:38px;padding:4px 6px;cursor:pointer;font-size:13px}.bt-seg button[aria-pressed=true]{background:#2962ff;color:#fff}
#bt .bt-champ select,#bt textarea{width:100%;font-size:14px}
#bt textarea{background:#1b1e27;color:var(--ink);border:1px solid #3a3e4b;border-radius:6px;padding:8px;font:inherit;font-size:13px;min-height:96px;resize:vertical}#bt textarea:read-only{opacity:.75}
.bt-regles{white-space:pre-wrap;font-size:12.5px;background:#1b1e27;border-left:3px solid #2962ff;border-radius:4px;padding:8px 10px;margin:-4px 0 12px;color:#c5c8d3}.bt-regles:empty{display:none}
.bt-case{display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:12px;min-height:30px}
.bt-pan h4{margin:18px 0 8px;font-size:13px;color:#fff}
.bt-defi{background:#1b1e27;border:1px solid var(--line);border-radius:8px;padding:12px;font-size:13px;margin-bottom:14px}
.bt-jauge{height:8px;border-radius:4px;background:#2f3341;overflow:hidden;margin:4px 0 8px}.bt-jauge i{display:block;height:100%}
.bt-tab td select,.bt-tab td button{min-height:30px!important;padding:3px 8px!important;font-size:12px!important}
.bt-voile{position:absolute;inset:0;z-index:9;background:rgba(0,0,0,.55);display:grid;place-items:center;padding:16px}
.bt-voile form{background:#1b1e27;border:1px solid #3a3e4b;border-radius:10px;padding:18px;width:min(400px,100%);display:flex;flex-direction:column;gap:12px}
.bt-voile p{margin:0;font-size:14px}.bt-voile input{width:100%}
@media (max-width:1100px){.bt-pan,.bt-pan.large{width:300px}}
@media (max-width:760px){
#bt{gap:3px;grid-template-columns:44px minmax(0,1fr);grid-template-rows:46px minmax(0,1fr) auto 38px 50px;grid-template-areas:'haut haut' 'gauche graph' 'pan pan' 'bas bas' 'rail rail'}
.bt-gauche .bt-t{width:38px;height:38px}.bt-rail{flex-direction:row;justify-content:space-around;padding:2px}
.bt-pan,.bt-pan.large{width:auto;max-width:none;max-height:44vh}
.bt-leg{left:8px;top:6px;right:72px;font-size:12px}.bt-l1{font-size:13px}.bt-ohlc{font-size:11.5px;gap:5px}.bt-pill.s,#btVar{display:none}
.bt-ordres button{min-width:80px}.bt-il{height:26px}
.bt-flot{left:6px!important;right:6px;width:auto;bottom:34px!important;top:auto!important;transform:none;max-width:none;overflow-x:auto;scrollbar-width:none}.bt-flot>*{flex:none}.bt-poi{display:none}#btSuivante{order:-2}#btLecture{order:-1}.bt-msg{bottom:96px}
#bt #btBarreOutils .bt-outils{flex-direction:column}#bt .bt-style{right:auto;left:6px;top:auto;bottom:94px;z-index:4;max-width:calc(100% - 12px);overflow-x:auto}#bt #btX{font-size:0;gap:0}#bt .bt-actif select{max-width:118px}.bt-haut{gap:1px}.bt-haut .bt-sep{margin:0 2px}
}`;
  document.head.append(css);

  // ---------- Structure ----------
  const salle = document.createElement('div');
  salle.id = 'bt'; salle.hidden = true; salle.setAttribute('role', 'dialog'); salle.setAttribute('aria-modal', 'true'); salle.setAttribute('aria-label', 'Salle de backtest');
  // Icônes dessinées pour la salle (grille de 28 px)
  const ico = (d) => `<svg viewBox="0 0 28 28" aria-hidden="true">${d}</svg>`;
  const pt = (x, y) => `<circle cx="${x}" cy="${y}" r="2"/>`;
  const IC = {
    curseur: '<path d="M14 4v8M14 16v8M4 14h8M16 14h8"/>', tendance: pt(6, 22) + pt(22, 6) + '<path d="M7.5 20.5l13-13"/>', rayon: pt(6, 21) + pt(14, 13) + '<path d="M7.5 19.5l5-5M15.500 11.500L24 3"/>',
    horizontale: pt(14, 14) + '<path d="M3 14h9M16 14h9"/>', verticale: pt(14, 14) + '<path d="M14 3v9M14 16v9"/>', rect: '<path d="M7 7h14v14H7z"/>' + pt(7, 7) + pt(21, 21), fibo: '<path d="M4 6h20M4 12h20M4 17h20M4 22h20"/>' + pt(5, 22) + pt(23, 6),
    long: '<path d="M4 6h20M4 16h20M4 22h20"/><path d="M14 14V8.500M11.500 11L14 8.500l2.500 2.500"/>', court: '<path d="M4 6h20M4 12h20M4 22h20"/><path d="M14 14v5.500M11.500 17l2.500 2.500 2.500-2.500"/>',
    pinceau: '<path d="M23 5L12.500 15.500M12.500 15.500c-3-1.500-5.500.5-5.500 3 0 2-1.500 3-3 3 5 2.500 11 .5 10.500-4 0-1-.8-1.700-2-2z"/>', texte: '<path d="M6 9V6h16v3M14 6v16M11 22h6"/>', mesure: '<path d="M5 18L18 5l5 5L10 23zM9 14l2 2M12 11l3 3M15 8l2 2"/>',
    zoom: '<circle cx="12" cy="12" r="7"/><path d="M17.500 17.500L23 23M12 9v6M9 12h6"/>', dezoom: '<circle cx="12" cy="12" r="7"/><path d="M17.500 17.500L23 23M9 12h6"/>', aimant: '<path d="M7 5v9a7 7 0 0014 0V5h-4v9a3 3 0 01-6 0V5zM7 10h4M17 10h4"/>',
    verrou: '<path d="M7 13h14v10H7zM10 13V9a4 4 0 018 0v4"/>', oeil: '<path d="M3 14c5-8 17-8 22 0-5 8-17 8-22 0z"/><circle cx="14" cy="14" r="3.500"/>', oeilNon: '<path d="M3 14c5-8 17-8 22 0-5 8-17 8-22 0zM6 23L22 5"/>', corbeille: '<path d="M5 8h18M11 8V5h6v3M7 8l1.500 15h11L21 8M12 12v7M16 12v7"/>',
    bougies: '<path d="M9 4v4M9 19v5M19 4v5M19 17v6M6 8h6v11H6zM16 9h6v8h-6z"/>', courbes: '<path d="M4 20l6-7 5 4 9-11M4 24h20"/>', annuler: '<path d="M10 6l-5 5 5 5M5 11h11a6 6 0 010 12h-3"/>', retablir: '<path d="M18 6l5 5-5 5M23 11H12a6 6 0 000 12h3"/>', plein: '<path d="M5 10V5h5M18 5h5v5M23 18v5h-5M10 23H5v-5"/>',
    plan: '<path d="M7 5h14v19H7zM11 3h6v4h-6zM10.500 12l1.500 1.500 2.500-3M10.500 18l1.500 1.500 2.500-3M17 12h1.500M17 18h1.500"/>', ordre: '<path d="M8 4v20M4 8l4-4 4 4M20 24V4M16 20l4 4 4-4"/>', journal: '<path d="M6 4h16v20H6zM10 9h8M10 14h8M10 19h5"/>', solidite: '<path d="M14 3l9 4v7c0 6-4 9-9 11-5-2-9-5-9-11V7zM10 14l3 3 5-6"/>', compte: '<path d="M4 8h20v14H4zM4 8l14-4v4M18 14h6v4h-6z"/>', plus: '<circle cx="14" cy="14" r="9"/><path d="M14 10v8M10 14h8"/>', fermer: '<path d="M7 7l14 14M21 7L7 21"/>',
  };
  const bouton = (id, ic, t, x = '') => `<button class="bt-t" type="button" id="${id}" aria-label="${t}" title="${t}" ${x}>${ico(IC[ic])}</button>`;
  const rail = (n, t) => `<button class="bt-t" type="button" data-pan="${n}" aria-pressed="false" aria-label="${t}" title="${t}">${ico(IC[n])}</button>`;
  const TF = [[15, '15m'], [30, '30m'], [60, '1h'], [240, '4h'], [1440, 'J']];
  const TYPES = [['bougies', 'Bougies'], ['creuses', 'Bougies creuses'], ['barres', 'Barres'], ['ligne', 'Ligne']];
  salle.innerHTML = `
<div class="bt-haut" role="toolbar" aria-label="Réglages du graphique">
  <span class="bt-actif"><select id="btActif" aria-label="Actif"></select></span>
  ${bouton('btImport', 'plus', 'Importer un historique MT5 (M15)')}
  <input id="btFichier" type="file" accept=".csv,.txt" hidden>
  <i class="bt-sep"></i>${TF.map(([v, t]) => `<button class="bt-t" type="button" data-tf="${v}" aria-pressed="false">${t}</button>`).join('')}
  <i class="bt-sep"></i>${bouton('btType', 'bougies', 'Type de graphique', 'aria-expanded="false"')}
  <button class="bt-t" type="button" id="btInd" aria-expanded="false">${ico(IC.courbes)}Indicateurs</button>
  <i class="bt-sep"></i>${bouton('btUndo', 'annuler', 'Annuler le dernier dessin')}${bouton('btRedo', 'retablir', 'Rétablir')}
  <span class="bt-pousse"></span>${bouton('btPlein', 'plein', 'Plein écran')}
  <button class="bt-t" id="btX" type="button" aria-label="Fermer la salle de backtest">${ico(IC.fermer)}Fermer</button>
</div>
<div class="bt-gauche">
  <div id="btBarreOutils"></div>
  <div class="bt-duo" role="toolbar" aria-label="Affichage">${bouton('btZoom', 'zoom', 'Zoomer')}${bouton('btDezoom', 'dezoom', 'Dézoomer')}${bouton('btAimant', 'aimant', 'Aimant : colle aux prix des bougies', 'aria-pressed="false"')}${bouton('btVerrou', 'verrou', 'Verrouiller les dessins', 'aria-pressed="false"')}${bouton('btCache', 'oeil', 'Cacher les dessins', 'aria-pressed="false"')}</div>
</div>
<div class="bt-zone">
  <canvas id="btGraph" tabindex="-1" role="img" aria-label="Graphique en bougies, rejoué bougie par bougie"></canvas>
  <div class="bt-leg">
    <div class="bt-l1"><b id="btNom"></b><span class="bt-pill">● Replay</span><span class="bt-pill s" id="btSource"></span><span class="bt-ohlc mono" id="btOhlc"></span></div>
    <div class="bt-ordres"><button class="v" type="button" id="btVente2"><b class="mono" id="btPrixV">—</b>VENDRE</button><button class="a" type="button" id="btAchat2"><b class="mono" id="btPrix">—</b>ACHETER</button></div>
    <div id="btLegInd"></div><button class="bt-plier" id="btPlier" type="button" aria-expanded="true" aria-label="Replier la liste des indicateurs">⌃</button>
  </div>
  <div class="bt-msg" id="btMsg" role="status" aria-live="polite"></div>
  <div class="bt-flot" id="btFlot" role="toolbar" aria-label="Replay">
    <span class="bt-poi" id="btPoi" title="Déplacer cette barre" aria-hidden="true">⠿</span>
    <select id="btSeance" aria-label="Séance"></select>
    <button class="bt-b" id="btMystere" type="button" hidden title="Afficher la vraie date">Date cachée 👁</button>
    <button class="bt-b" id="btHasard" type="button" title="Séance au hasard, date cachée" aria-label="Séance au hasard, date cachée">🎲</button>
    <select id="btDebut" aria-label="Heure de début"><option value="1065">17h45 (check-up)</option><option value="1110">18h30</option><option value="960">16h00</option><option value="0">minuit</option></select>
    <button class="bt-b jaune" id="btSuivante" type="button" title="Avance de 15 minutes (flèche → ou espace)">Suivante ▶</button>
    <button class="bt-b" id="btLecture" type="button" aria-pressed="false">▶▶ Lecture</button>
    <select id="btVitesse" aria-label="Vitesse de lecture"><option value="1200">lente</option><option value="600" selected>normale</option><option value="200">rapide</option></select>
    <button class="bt-b" id="btSeanceSuiv" type="button" title="Séance suivante" aria-label="Séance suivante">⏭</button>
  </div>
</div>
<div class="bt-bas">${[[1, '1J'], [5, '5J'], [30, '1M'], [0, 'Tout']].map(([n, t]) => `<button class="bt-t" type="button" data-periode="${n}">${t}</button>`).join('')}<i class="bt-sep"></i><button class="bt-t" type="button" id="btFin">Recentrer</button><span class="bt-pousse mono" id="btHeure"></span><i class="bt-sep"></i><button class="bt-t" type="button" id="btAuto" aria-pressed="true" title="Échelle des prix automatique">Auto</button></div>
<aside class="bt-pan" id="btPan" aria-label="Panneau">
  <section data-panneau="ordre"><h3>Ton ordre</h3>
    <div class="bt-seg" role="group" aria-label="Type d’ordre">${[['marche', 'Marché'], ['limite', 'Limite'], ['stop', 'Stop']].map(([k, t]) => `<button type="button" data-ordre="${k}" aria-pressed="${k === 'marche'}">${t}</button>`).join('')}</div>
    <label class="bt-champ" id="btPrixOrdreL" hidden>Prix de l’ordre<input type="number" id="btPrixOrdre" inputmode="decimal"></label>
    <label class="bt-champ">Setup<select id="btSetup"></select></label>
    <div class="bt-regles" id="btSetupRegles"></div>
    <label class="bt-case"><input type="checkbox" id="btRespect"> Toutes mes règles sont respectées</label>
    <div class="bt-choix" role="radiogroup" aria-label="Gestion de la position">
      <label><input type="radio" name="btGestion" value="opr" checked> <span><b>Gestion OPR</b><br><small style="color:var(--dim)">TP1 à 1R (moitié fermée, stop à l’entrée), TP2 à 2R</small></span></label>
      <label><input type="radio" name="btGestion" value="libre"> <span><b>Objectif unique</b> à <input type="number" id="btObjR" aria-label="Objectif en R" value="2" min="0.5" step="0.5" style="width:70px"> R</span></label>
    </div>
    <label class="bt-champ">Stop (prix)<input type="number" id="btStop" inputmode="decimal" placeholder="ex. 49650"></label>
    <div class="bt-ligne" style="margin:-4px 0 12px">
      <button class="bt-b" type="button" data-stop="bas">Bas de la bougie</button><button class="bt-b" type="button" data-stop="haut">Haut de la bougie</button>
      <button class="bt-b" type="button" data-stop="rbas">Bas du rectangle</button><button class="bt-b" type="button" data-stop="rhaut">Haut du rectangle</button>
    </div>
    <label class="bt-champ">Pourquoi ce trade ? (facultatif)<input type="text" id="btRaison" maxlength="200" placeholder="ex. cassure du haut puis pullback"></label>
    <div class="bt-ligne"><button class="bt-b vente" id="btVente" type="button">Vendre</button><button class="bt-b achat" id="btAchat" type="button">Acheter</button></div>
    <div class="bt-pos" id="btPos"></div>
  </section>
  <section data-panneau="plan" hidden><h3>Ton plan</h3>
    <p class="bt-note" style="margin:0 0 12px">Écris tes règles avant de tester : entrée, stop, sortie. Tu les reverras à chaque ordre.</p>
    <label class="bt-champ">Setup<select id="btPlanSetup"></select></label>
    <label class="bt-champ">Nom<input type="text" id="btPlanNom" maxlength="50"></label>
    <label class="bt-champ">Règles<textarea id="btPlanRegles" maxlength="1500" placeholder="Entrée : …&#10;Stop : …&#10;Sortie : …&#10;Je ne trade pas si : …"></textarea></label>
    <div class="bt-ligne"><button class="bt-b" id="btPlanPlus" type="button">＋ Nouveau setup</button><button class="bt-b" id="btPlanMoins" type="button">Supprimer</button></div>
    <h4>Quelles séances rejouer ?</h4>
    <div class="bt-seg" role="group" aria-label="Séances à rejouer">${[['tout', 'Toutes'], ['construire', 'Construire'], ['verifier', 'Vérifier']].map(([k, t]) => `<button type="button" data-mode="${k}">${t}</button>`).join('')}</div>
    <p class="bt-note" id="btModeNote" style="margin:0"></p>
  </section>
  <section data-panneau="journal" hidden><h3>Ton journal de backtest</h3>
    <div class="bt-tuiles" id="btTuiles"></div>
    <canvas id="btCourbe" role="img" aria-label="Courbe de résultats cumulés en R"></canvas>
    <div class="bt-ligne" style="margin-bottom:10px"><button class="bt-b" id="btExport" type="button">⬇ Exporter en CSV</button><button class="bt-b" id="btEffacer" type="button">Effacer le journal</button></div>
    <h4>Tes résultats par…</h4>
    <div class="bt-ligne" style="margin-bottom:8px"><select id="btGroupe" aria-label="Regrouper par">${Object.entries(PL.CLES).map(([k, [t]]) => `<option value="${k}">${t}</option>`).join('')}</select><select id="btFiltre" aria-label="Trades comptés"><option value="">Tous les trades</option><option value="construire">Construction seulement</option><option value="verifier">Vérification seulement</option></select></div>
    <div class="bt-tab" id="btGroupes"></div><p class="bt-note" id="btGroupeNote"></p>
    <h4>Tous tes trades</h4>
    <div class="bt-tab" id="btTab"></div>
  </section>
  <section data-panneau="solidite" hidden><h3>Test de solidité</h3>
    <p class="bt-note" style="margin:0 0 10px">Le même résultat, mais avec les trades dans un autre ordre : jusqu’où ton compte aurait-il pu descendre ?</p>
    <div class="bt-ligne" style="margin-bottom:10px;align-items:center">
      <select id="btSolSource" aria-label="Trades à tester"><option value="journal">Mon journal de backtest</option><option value="regles">Mes règles OPR (actif affiché)</option></select>
      <button class="bt-b jaune" id="btSolidite" type="button">🎲 Mélanger 5 000 fois</button>
    </div>
    <div id="btSolRes" aria-live="polite"></div>
    <canvas id="btSolGraph" role="img" aria-label="Courbes des trades mélangés" hidden style="width:100%;height:190px;display:none"></canvas>
  </section>
  <section data-panneau="compte" hidden><h3>Compte propfirm simulé</h3>
    <div class="bt-defi" id="btDefi"></div>
    <h3>Frais</h3>
    <label class="bt-case"><input type="checkbox" id="btFraisOn"> Compter les frais</label>
    <div id="btFrais"><label class="bt-champ"><span>Spread (<span data-u></span>)</span><input type="number" id="btSpread" min="0" step="0.1"></label>
      <label class="bt-champ"><span>Glissement au marché et au stop (<span data-u></span>)</span><input type="number" id="btGlisse" min="0" step="0.1"></label>
      <label class="bt-champ"><span>Commission aller-retour (<span data-u></span>)</span><input type="number" id="btCom" min="0" step="0.1"></label></div>
    <p class="bt-note" id="btFraisNote" style="margin:0 0 16px"></p>
    <h3>Ton compte</h3>
    <div>
      <label class="bt-champ">Capital ($)<input type="number" id="btCapital" min="100" step="100"></label>
      <label class="bt-champ">Risque par trade (%)<input type="number" id="btRisque" min="0.1" max="5" step="0.1"></label>
      <label class="bt-champ">Stop du jour (R)<input type="number" id="btStopJour" min="0.5" max="10" step="0.5"></label>
      <label class="bt-champ">Propfirm : perte max/jour (%)<input type="number" id="btPfJour" min="0.5" max="100" step="0.5"></label>
      <label class="bt-champ">Propfirm : perte max totale (%)<input type="number" id="btPfTotal" min="1" max="100" step="0.5"></label>
    </div>
    <p class="bt-note" id="btRegNote"></p>
    <h3 style="margin-top:18px">Import MT5</h3>
    <label class="bt-champ">Heure du serveur du courtier<select id="btDecalage"><option value="auto">Automatique (UTC+2 l’hiver, +3 l’été)</option><option value="0">UTC</option><option value="1">UTC+1</option><option value="2">UTC+2</option><option value="3">UTC+3</option></select></label>
    <div class="bt-ligne"><button class="bt-b" id="btImport2" type="button">⬆ Importer un export M15</button><button class="bt-b" id="btOublier" type="button" hidden>Supprimer cet historique</button></div>
    <p class="bt-note">Les cours fournis sont de vraies bougies de 15 min (Yahoo Finance). Ils diffèrent un peu de ceux de PU Prime. Quand la même bougie touche le stop et l’objectif, la salle compte le stop. Le journal reste dans ce navigateur. Ce n’est pas un conseil financier.</p>
  </section>
</aside>
<div class="bt-rail" role="toolbar" aria-label="Panneaux">${rail('ordre', 'Passer un ordre')}${rail('plan', 'Ton plan : setups et règles')}${rail('journal', 'Journal de backtest')}${rail('solidite', 'Test de solidité')}${rail('compte', 'Ton compte et la source des cours')}</div>
<div class="bt-menu" id="btMenuType" hidden>${TYPES.map(([v, t]) => `<button class="bt-t" type="button" data-type="${v}" aria-pressed="false">${t}</button>`).join('')}</div>
<div class="bt-menu" id="btMenuInd" hidden></div>`;
  document.body.append(salle);
  const $ = (s) => salle.querySelector(s);

  // ---------- État ----------
  const reglages = Object.assign({ actif: 'US30', ...RQ.DEFAUTS, debut: 1065 }, lire(CLE_REGLAGES, {}));
  let journal = lire(CLE_JOURNAL, []);
  const NOMS = { US30: 'US30 · Dow Jones', US100: 'US100 · Nasdaq', EURUSD: 'EURUSD · Euro / Dollar', USDCAD: 'USDCAD · Dollar US / Canadien', USDJPY: 'USDJPY · Dollar / Yen' };
  const donnees = {}; // clé → { nom, source, dec, bars }
  const objet = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  if (!Array.isArray(journal)) journal = [];
  const AFF = Object.assign({ tf: 15, type: 'bougies', panneau: innerWidth > 760 ? 'ordre' : null, legende: innerWidth > 760, rect: true, annonces: true, mode: 'tout' }, objet(lire('bt.affichage.v1', {})));
  if (!TF.some((t) => t[0] === AFF.tf)) AFF.tf = 15;
  if (!TYPES.some((t) => t[0] === AFF.type)) AFF.type = 'bougies';
  if (!['tout', 'construire', 'verifier'].includes(AFF.mode)) AFF.mode = 'tout';
  if (![null, 'ordre', 'plan', 'journal', 'solidite', 'compte'].includes(AFF.panneau)) AFF.panneau = 'ordre';
  const garderAff = () => ecrire('bt.affichage.v1', AFF);
  const IND = BI.lireReglages();
  let setups = lire('bt.setups.v1', null); setups = Array.isArray(setups) ? setups.filter((x) => x && typeof x.nom === 'string').map((x) => ({ nom: x.nom, regles: String(x.regles || '') })) : PL.SETUPS.map((x) => ({ ...x }));
  let defi = lire('bt.defi.v1', null); if (!defi || !defi.debut || !(defi.objectif > 0)) defi = null;
  const S = { actif: null, bars: [], dec: 0, date: null, cur: 0, pos: null, ordre: null, type: 'marche', raison: '', minuteur: null, jours: [], passage: 0, masque: false, charge: false };
  let calendrier = null;

  // ---------- Fenêtre de question (les fenêtres du navigateur sont parfois bloquées) ----------
  function fenetre(texte, defaut, oui = 'OK') {
    return new Promise((fin) => {
      const v = document.createElement('div'), avant = document.activeElement, champ = defaut !== null; v.className = 'bt-voile'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', texte);
      v.innerHTML = `<form><p>${esc(texte)}</p>${champ ? '<input type="text" maxlength="120">' : ''}<div class="bt-ligne" style="justify-content:flex-end"><button class="bt-b" type="button" data-non>Annuler</button><button class="bt-b jaune" type="submit">${esc(oui)}</button></div></form>`;
      const fermerV = (x) => { v.remove(); if (avant && avant.isConnected) avant.focus(); fin(x); };
      salle.append(v); const i = v.querySelector('input'); if (i) i.value = defaut;
      v.querySelector('form').onsubmit = (e) => { e.preventDefault(); fermerV(champ ? i.value : true); }; v.querySelector('[data-non]').onclick = () => fermerV(champ ? null : false);
      v.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermerV(champ ? null : false); } if (e.key === 'Tab') { const l = [...v.querySelectorAll('input,button')], k = l.indexOf(document.activeElement); e.preventDefault(); l[(k + (e.shiftKey ? l.length - 1 : 1)) % l.length].focus(); } };
      (i || v.querySelector('[type=submit]')).focus();
    });
  }
  const confirmer = (t, oui = 'Continuer') => fenetre(t, null, oui), demander = (t, d = '') => fenetre(t, d);

  // ---------- Cours ----------
  // Les imports MT5 sont gardés dans IndexedDB (un an de M15 ne tient pas dans localStorage)
  const base = () => new Promise((ok, ko) => { const q = indexedDB.open('bureau-backtest', 1); q.onupgradeneeded = () => q.result.createObjectStore('imports', { keyPath: 'cle' }); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
  async function stock(mode, f) { const db = await base(); return new Promise((ok, ko) => { const t = db.transaction('imports', mode), q = f(t.objectStore('imports')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ko(t.error); }); }
  const bonnes = (d) => d && Array.isArray(d.bars) && d.bars.length > 1 && Array.isArray(d.bars[0]) && typeof d.nom === 'string';
  async function chargerDonnees() {
    for (const [k, nom] of Object.entries(NOMS)) donnees[k] = { nom, bars: null };
    const imp = lire(CLE_IMPORT, null); if (bonnes(imp)) donnees[imp.cle] = imp;
    try { (await stock('readonly', (x) => x.getAll())).filter(bonnes).forEach((d) => { donnees[d.cle] = d; }); } catch { /* navigation privée : pas d'imports gardés */ }
  }
  async function charger(cle) {
    const d = donnees[cle]; if (d.bars) return d;
    let c = window.BT_COURS && window.BT_COURS[cle];
    if (!c) { try { const rep = await fetch(`backtest/cours/${cle}.json`, { cache: 'no-cache' }); if (rep.ok) c = await rep.json(); } catch { /* hors ligne */ } }
    if (!bonnes(c)) c = window.BT_DONNEES && window.BT_DONNEES[cle];
    if (!bonnes(c)) return null;
    return Object.assign(d, { bars: c.bars, dec: c.dec, source: c.source });
  }
  const estImport = (cle) => String(cle).startsWith('MT5');
  // Symbole reconnu dans le nom d'un import (« EURUSD_M15 » → EURUSD), pour les frais et les annonces
  const symbole = (cle) => (NOMS[cle] ? cle : Object.keys(window.Calendrier ? window.Calendrier.DEVISES : NOMS).find((k) => donnees[cle].nom.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(k)) || cle);
  const unite = () => PL.unite(S.dec, S.bars[0][4]);
  const fraisActifs = () => (reglages.fraisOn === false ? null : PL.enPrix(PL.fraisDe(reglages.frais, symbole(S.actif)), unite()));
  function remplirActifs() {
    $('#btActif').innerHTML = Object.entries(donnees).map(([k, d]) => `<option value="${esc(k)}">${esc(d.nom)}</option>`).join('');
  }
  let demande = 0;
  async function choisirActif(cle, apres) {
    if (!donnees[cle]) cle = 'US30';
    const n = ++demande; $('#btActif').value = cle; S.charge = true; ['#btAchat', '#btVente', '#btAchat2', '#btVente2', '#btSuivante', '#btLecture', '#btHasard', '#btSeanceSuiv'].forEach((q) => { $(q).disabled = true; }); if (!donnees[cle].bars) message('Chargement des cours…');
    const d = await charger(cle); if (n !== demande) return;
    S.charge = false; ['#btSuivante', '#btLecture', '#btHasard', '#btSeanceSuiv'].forEach((q) => { $(q).disabled = false; });
    if (!d) { message('Cours introuvables : vérifie ta connexion internet.'); if (S.actif) { $('#btActif').value = S.actif; majTout(); } return; }
    S.actif = cle; S.bars = d.bars; S.dec = d.dec; reglages.actif = cle; ecrire(CLE_REGLAGES, reglages);
    effacerSolidite(); $('#btSource').textContent = d.source; $('#btStop').value = ''; $('#btPrixOrdre').value = ''; $('#btOublier').hidden = !estImport(cle);
    $('#btStop').step = $('#btPrixOrdre').step = String(10 ** -S.dec); $('#btStop').placeholder = `ex. ${S.bars[0][4].toFixed(S.dec)}`;
    majFrais(); remplirSeances();
    if (apres) apres(); else choisirSeance(seanceLibre());
  }
  const dateTxt = (j) => new Date(j + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' });
  const dejaJouees = () => new Set(journal.filter((t) => t.actif === S.actif).map((t) => t.seance));
  function remplirSeances() {
    const tous = M.seances(S.bars, M.ouvertureNY), p = PL.periodes(tous); S.jours = AFF.mode === 'tout' ? tous : p[AFF.mode];
    $('#btSeance').innerHTML = S.jours.map((j) => `<option value="${j}">${dateTxt(j)}</option>`).join('');
    salle.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === AFF.mode));
    const bornes = (l) => (l.length ? `${l.length} séances, du ${dateTxt(l[0]).replace(/^\S+ /, '')} au ${dateTxt(l[l.length - 1]).replace(/^\S+ /, '')}` : 'aucune séance');
    $('#btModeNote').textContent = AFF.mode === 'tout' ? `Toutes : ${bornes(tous)}. Pour un test honnête, règle tes setups dans « Construire », puis vérifie-les dans « Vérifier ».`
      : AFF.mode === 'construire' ? `Construire : ${bornes(p.construire)}. Essaie, corrige, change tes règles ici.` : `Vérifier : ${bornes(p.verifier)}. Tes règles sont figées et le setup est obligatoire. Si tu les changes après, ce test ne compte plus.`;
  }
  const seanceLibre = () => { const d = dejaJouees(); return S.jours.find((j) => !d.has(j)) || S.jours[S.jours.length - 1]; };
  function choisirSeance(date, { masque = false } = {}) {
    S.pos = S.ordre = null; S.passage = Date.now(); S.masque = masque;
    $('#btSeance').hidden = masque; $('#btMystere').hidden = !masque;
    if (!date) { S.date = null; S.cur = S.bars.length - 1; G.recentrer(); outils.nouvelleSeance(); majTout(); message(S.jours.length || AFF.mode === 'tout' ? 'Aucune séance de New York dans cet historique : il faut un export en 15 minutes (M15).' : 'Pas assez de séances pour séparer construction et vérification.'); return; }
    S.date = date; $('#btSeance').value = date;
    const ref = M.ouvertureNY(date), avance = 1110 - ref, debut = +reglages.debut; // l'été, New York ouvre une heure plus tôt pour La Réunion
    S.cur = M.indexDepart(S.bars, date, debut > 900 ? debut - avance : debut); outils.nouvelleSeance(); G.recentrer(); majTout();
    message(masque ? 'Séance au hasard, date cachée : trade ce que tu vois.' : `Séance du ${dateTxt(date)} : la suite est cachée.${avance ? ' New York est encore à l’heure d’été : ouverture à 17h30, et le départ est avancé d’une heure.' : ''}`);
  }
  function auHasard() { if (!S.jours.length) return message('Aucune séance disponible.'); const d = dejaJouees(); if (S.date) d.add(S.date); choisirSeance(PL.auHasard(S.jours, d), { masque: true }); }

  // ---------- Replay ----------
  // La séance s'arrête à la clôture de New York (16h là-bas) : le replay n'entre jamais dans la journée suivante
  const finSeance = () => (S.date ? Date.parse(`${S.date}T00:00:00Z`) / 1000 - 4 * 3600 + (M.ouvertureNY(S.date) + 390) * 60 : Infinity);
  function suivante() {
    if (S.charge) return;
    if (S.date && S.cur < S.bars.length - 1 && S.bars[S.cur + 1][0] >= finSeance()) {
      arreterLecture(); const o = S.ordre; S.ordre = null; let t = 'Fin de la séance : New York ferme.';
      if (S.pos) { M.cloturer(S.pos, barre()[4], barre()[0], 'fin de séance'); t += ` Position fermée : ${rFr(S.pos.resultatR)}.`; message(t); enregistrer(); } else message(`${t}${o ? ' Ton ordre en attente est annulé.' : ''} Clique sur ⏭ pour la suivante.`);
      majTout(); return;
    }
    if (S.cur >= S.bars.length - 1) { arreterLecture(); message('Fin de l’historique disponible.'); return; }
    S.cur++; G.allerFin(); const b = barre();
    if (S.ordre) {
      const p = M.activer(S.ordre, b, S.cur);
      if (p && p.erreur) { S.ordre = null; arreterLecture(); message('Ordre annulé : le marché a sauté par-dessus ton stop.'); }
      else if (p) { S.ordre = null; S.pos = p; arreterLecture(); message(p.ferme ? `Ordre déclenché à ${prix(p.entree)}, puis stoppé dans la même bougie : ${rFr(p.resultatR)}` : `Ordre déclenché : ${p.sens > 0 ? 'achat' : 'vente'} à ${prix(p.entree)}.`); if (p.ferme) enregistrer(); else verifierDefi(b); }
    } else if (S.pos && !verifierDefi(b)) {
      const ev = M.avancer(S.pos, b);
      ev.forEach((e) => message(`${e.type === 'stop' ? '🛑' : e.type.startsWith('objectif') ? '🎯' : '↔'} ${e.type} touché à ${prix(e.prix)} : ${rFr(e.r)}`));
      if (ev.length) arreterLecture();
      if (S.pos.ferme) enregistrer();
    }
    majTout();
  }
  // Compte simulé : la perte en cours compte aussi, au pire prix de la bougie, et avant les objectifs.
  // Si le stop est plus proche que la limite, c'est lui qui joue.
  function verifierDefi(b) {
    const e = etatDefi(), p = S.pos; if (!e || e.etat !== 'en cours') return false;
    const en = (v) => p.resultatR + M.rDe(p, v) * p.restant, pire = p.sens > 0 ? b[3] : b[2] + (p.frais ? p.frais.spread : 0);
    if (en(p.stop) > -e.reste + 1e-9 || en(pire) > -e.reste + 1e-9) return false;
    const niveau = p.entree + p.sens * p.risque * (-e.reste - p.resultatR) / p.restant - (p.sens < 0 && p.frais ? p.frais.spread : 0);
    M.cloturer(p, niveau, b[0], 'limite du compte'); p.limite = true; arreterLecture(); message('⛔ Limite de perte du compte simulé atteinte : position fermée.'); enregistrer(); return true;
  }
  const etatDefi = () => (defi ? PL.etatDefi(journal, defi, RQ.reglages(reglages), S.passage) : null);
  function lecture() {
    if (S.minuteur) return arreterLecture();
    S.minuteur = setInterval(suivante, +$('#btVitesse').value); $('#btLecture').setAttribute('aria-pressed', 'true'); $('#btLecture').textContent = '⏸ Pause';
  }
  function arreterLecture() { clearInterval(S.minuteur); S.minuteur = null; $('#btLecture').setAttribute('aria-pressed', 'false'); $('#btLecture').textContent = '▶▶ Lecture'; }
  let effacerMsg = null;
  function message(t) { $('#btMsg').textContent = t; clearTimeout(effacerMsg); effacerMsg = setTimeout(() => { $('#btMsg').textContent = ''; }, Math.max(5000, t.length * 90)); }
  const prix = (p) => nbFr(p, S.dec);
  const barre = () => S.bars[S.cur];

  // ---------- Ordres ----------
  const nombre = (q) => parseFloat(String($(q).value).replace(',', '.'));
  function passerOrdre(sens) {
    if (S.charge || S.pos || S.ordre || !S.date) return;
    const refus = (t, q) => { message(t); ouvrirPanneau('ordre'); if (q) $(q).focus(); }, e = etatDefi();
    if (e && e.etat !== 'en cours') { message(`Compte simulé ${e.etat} : ${e.raison}. Relance un compte dans le panneau « Compte ».`); ouvrirPanneau('compte'); return; }
    if (AFF.mode === 'verifier' && !$('#btSetup').value) return refus('En vérification, choisis d’abord ton setup.', '#btSetup');
    const stop = nombre('#btStop'); if (!Number.isFinite(stop)) return refus('Indique d’abord ton stop (prix), ou utilise un des boutons sous le champ.', '#btStop');
    const F = fraisActifs(), b = barre(), o = { sens, stop, gestion: salle.querySelector('[name=btGestion]:checked').value, objectifR: nombre('#btObjR') || 2, ...(F ? { frais: F } : {}) };
    S.fiche = { setup: $('#btSetup').value, regles: $('#btRespect').checked, raison: $('#btRaison').value.trim(), ordre: S.type };
    if (S.type !== 'marche') {
      const p = nombre('#btPrixOrdre'), err = M.erreurOrdre({ sens, type: S.type, prix: p, stop }, b[4], F ? F.spread : 0); if (err) return refus(err, Number.isFinite(p) && /stop doit/.test(err) ? '#btStop' : '#btPrixOrdre');
      S.ordre = { ...o, type: S.type, prix: p }; message(`Ordre ${S.type} placé à ${prix(p)} : il attend que le prix vienne.`); majTout(); return;
    }
    const p = M.ouvrir({ ...o, entree: M.entreeMarche(sens, b[4], F), i: S.cur, t: b[0] });
    if (p.erreur) return refus(p.erreur, '#btStop');
    if (F) p.fraisR += F.glisse / p.risque;
    S.pos = p; message(`${sens > 0 ? 'Achat' : 'Vente'} à ${prix(p.entree)}, stop ${prix(stop)}.${p.fraisR > 0.3 ? ` ⚠️ Stop très serré : les frais prennent déjà ${nbFr(p.fraisR, 1)} R.` : ''}`); majTout();
  }
  function cloturerManuel() {
    if (!S.pos) return;
    const b = barre(); M.cloturer(S.pos, b[4], b[0]);
    message(`Position clôturée : ${rFr(S.pos.resultatR)}`); enregistrer(); majTout();
  }
  // Lignes tirées sur le graphique (stop, objectifs, ordre en attente)
  function deplacer(id, v) {
    let err = null; const o = S.ordre;
    if (S.pos) err = id === 'stop' ? M.deplacerStop(S.pos, v, barre()[4]) : M.deplacerObjectif(S.pos, +id.slice(3), v);
    else if (o) { const n = { ...o, [id === 'stop' ? 'stop' : 'prix']: v }; err = M.erreurOrdre(n, barre()[4], o.frais ? o.frais.spread : 0); if (!err) S.ordre = n; }
    message(err || (S.pos && id === 'stop' && S.pos.stopElargi ? '⚠️ Stop élargi : ta perte peut dépasser 1R. C’est noté dans ton journal.' : `${id === 'stop' ? 'Stop' : id === 'ordre' ? 'Ordre' : 'Objectif'} déplacé à ${prix(v)}.`)); majTout();
  }
  function enregistrer() {
    const p = S.pos, d = donnees[S.actif], f = S.fiche || {}, fin = p.evenements[p.evenements.length - 1], avant = etatDefi();
    journal.push({ id: Date.now(), actif: S.actif, actifNom: d.nom, seance: S.date || M.heureLocale(p.t).date, heure: M.texteHeure(M.heureLocale(p.t + 900).min),
      sens: p.sens, entree: p.entree, stop: p.stopInitial, gestion: p.gestion, sortie: p.evenements.map((e) => `${e.type} ${prix(e.prix)}`).join(' · '),
      fin: M.texteHeure(M.heureLocale(fin.t).min), r: Math.round(p.resultatR * 100) / 100, dec: S.dec, raison: f.raison || '',
      setup: f.setup || '', regles: !!f.regles, ordre: f.ordre, periode: AFF.mode === 'tout' ? '' : AFF.mode, passage: S.passage, t: p.t, tFin: fin.t, sortiePrix: fin.prix,
      frais: p.frais ? Math.round(p.fraisR * 100) / 100 : null, ...(p.stopElargi ? { elargi: true } : {}), ...(p.limite ? { limite: true } : {}), ...(avant && avant.etat === 'en cours' ? { defi: defi.debut } : {}) });
    if (!ecrire(CLE_JOURNAL, journal)) message('Le stockage du navigateur est plein : exporte ton journal en CSV.');
    S.pos = null; $('#btRaison').value = ''; $('#btRespect').checked = false; $('#btStop').value = '';
    const e = etatDefi(); if (avant && avant.etat === 'en cours' && e.etat !== 'en cours') message(e.etat === 'gagné' ? `🏆 Compte simulé réussi : ${e.raison}.` : `⛔ Compte simulé perdu : ${e.raison}.`);
  }
  function remplirStop(quoi) {
    const b = barre(), r = rectangleDuJour();
    const v = { bas: b[3], haut: b[2], rbas: r?.bas, rhaut: r?.haut }[quoi];
    if (v === undefined) { message('Le rectangle de l’ouverture n’est pas encore tracé.'); return; }
    $('#btStop').value = v.toFixed(S.dec);
  }

  // ---------- Affichage ----------
  function majTout() {
    const b = barre(); if (!b) return;
    const l = M.heureLocale(b[0] + 900); // heure de clôture de la dernière bougie visible
    const F = fraisActifs(); $('#btPrixV').textContent = prix(b[4]); $('#btPrix').textContent = prix(b[4] + (F ? F.spread : 0));
    $('#btHeure').textContent = S.masque ? `${M.texteHeure(l.min % 1440)} UTC+4` : `${new Date(l.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${M.texteHeure(l.min % 1440)} UTC+4`;
    ['#btAchat', '#btVente', '#btAchat2', '#btVente2'].forEach((q) => { $(q).disabled = S.charge || !!S.pos || !!S.ordre; });
    const valeurR = reglages.capital * reglages.risque / 100;
    if (S.pos) {
      const lat = M.latentR(S.pos, b[4]);
      $('#btPos').innerHTML = `<b class="${S.pos.sens > 0 ? 'up' : 'down'}">${S.pos.sens > 0 ? 'ACHAT' : 'VENTE'}</b> à <span class="mono">${prix(S.pos.entree)}</span><br>
        Stop <span class="mono">${prix(S.pos.stop)}</span>${S.pos.stop === S.pos.entree ? ' (à l’entrée)' : ''} · objectifs ${S.pos.objectifs.map((o) => `<span class="mono">${o.atteint ? '✅' : ''}${prix(o.prix)}</span>`).join(' / ')}${S.pos.frais ? ` · frais ${nbFr(S.pos.fraisR, 2)} R` : ''}<br>
        En cours : <b class="mono ${lat >= 0 ? 'up' : 'down'}">${rFr(lat)}</b> <span class="mono" style="color:var(--dim)">(${lat >= 0 ? '+' : ''}${nbFr(lat * valeurR, 0)} $)</span>
        <div class="bt-ligne" style="margin-top:8px"><input type="number" id="btNvStop" aria-label="Nouveau stop" step="${10 ** -S.dec}" value="${S.pos.stop.toFixed(S.dec)}"><button class="bt-b" id="btBougerStop" type="button">Déplacer le stop</button><button class="bt-b" id="btCloturer" type="button">Clôturer maintenant</button></div>`;
      $('#btBougerStop').onclick = () => { const v = nombre('#btNvStop'); if (Number.isFinite(v)) deplacer('stop', v); };
      $('#btCloturer').onclick = cloturerManuel;
    } else if (S.ordre) {
      const o = S.ordre; $('#btPos').innerHTML = `Ordre <b>${o.type}</b> en attente : <b class="${o.sens > 0 ? 'up' : 'down'}">${o.sens > 0 ? 'achat' : 'vente'}</b> à <span class="mono">${prix(o.prix)}</span>, stop <span class="mono">${prix(o.stop)}</span>.<div style="margin-top:8px"><button class="bt-b" id="btAnnulerOrdre" type="button">Annuler l’ordre</button></div>`;
      $('#btAnnulerOrdre').onclick = () => { S.ordre = null; message('Ordre annulé.'); majTout(); };
    } else $('#btPos').textContent = S.type === 'marche' ? 'Aucune position. Entrée à la clôture de la dernière bougie.' : 'Aucune position. L’ordre attendra que le prix vienne, jusqu’à la fin de la séance rejouée.';
    dessiner(); majJournal(); majDefi();
  }

  // ---------- Graphique (backtest/graphique.js) ----------
  const flot = $('#btFlot');
  const memo = {}; // calculs refaits à chaque nouvelle bougie seulement, pas à chaque mouvement de souris
  const garde = (nom, cles, f) => { const m = memo[nom]; if (m && m.c.every((x, i) => x === cles[i])) return m.v; const v = f(); memo[nom] = { c: cles, v }; return v; };
  const rectangleDuJour = () => (S.date ? garde('rect', [S.bars, S.cur, S.date], () => { const ref = M.ouvertureNY(S.date), z = M.rectangle(S.bars, S.cur, S.date, ref); return z && { ...z, nom: M.texteHeure(ref) }; }) : null);
  const DRAP = window.Calendrier ? window.Calendrier.DEVISES : {};
  // Annonces du jour et des deux jours d'avant. Leur horaire est connu d'avance : les montrer ne dévoile pas la suite.
  const annoncesDuJour = () => (S.date && AFF.annonces ? garde('ann', [S.actif, S.date, calendrier], () => {
    const j = Date.parse(`${S.date}T00:00:00Z`) / 1000 - 4 * 3600, l = PL.annonces(calendrier, DRAP[symbole(S.actif)] || ['USD'], j - 2 * 86400, j + 86400, window.BotsRegles ? window.BotsRegles.FOMC : []);
    return l.map((e, i) => ({ ...e, court: e.type ? e.dev : `${e.dev} · ${e.titre.length > 24 ? e.titre.slice(0, 23) + '…' : e.titre}`, rang: l.slice(0, i).filter((x) => e.t - x.t < 5400).length % 4 }));
  }) : []);
  const courtR = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  function niveaux() {
    const p = S.pos, o = S.ordre, VERT = '#089981', ROUGE = '#f23645', GRIS = '#4c525e', l = [];
    if (p) { l.push({ id: 'entree', prix: p.entree, nom: p.sens > 0 ? 'Achat' : 'Vente', coul: GRIS }, { id: 'stop', prix: p.stop, nom: 'Stop', coul: ROUGE, mobile: true }); p.objectifs.forEach((x, k) => { if (!x.atteint) l.push({ id: `obj${k}`, prix: x.prix, nom: `${courtR(x.r)}R`, coul: VERT, mobile: true }); }); }
    else if (o) { const rq = Math.abs(o.prix - o.stop); l.push({ id: 'ordre', prix: o.prix, nom: `${o.sens > 0 ? 'Achat' : 'Vente'} ${o.type}`, coul: '#2962ff', mobile: true }, { id: 'stop', prix: o.stop, nom: 'Stop', coul: ROUGE, mobile: true }, { id: 'but', prix: o.prix + o.sens * rq * (o.gestion === 'opr' ? 2 : o.objectifR), nom: `${courtR(o.gestion === 'opr' ? 2 : o.objectifR)}R`, coul: VERT }); }
    return l;
  }
  const cleDessins = () => (estImport(S.actif) ? `MT5:${donnees[S.actif].nom}` : S.actif);
  const G = window.BTGraphique.creer({
    canvas: $('#btGraph'), reglages: AFF, deplacer,
    donnees() {
      if (!S.bars.length) return null; const p = S.pos, o = S.ordre, i = estImport(S.actif), t0 = S.bars[S.cur][0];
      return { bars: S.bars, cur: S.cur, dec: S.dec, actif: i ? donnees[S.actif].nom.replace(' · MT5', '') : S.actif, nom: i ? 'Import MT5' : donnees[S.actif].nom.replace(/^.*· /, ''), rect: rectangleDuJour(), masque: S.masque ? S.date : null, annonces: annoncesDuJour(), niveaux: niveaux(),
        zone: p ? { t: p.t, sens: p.sens, entree: p.entree, stop: p.stop, but: p.objectifs[p.objectifs.length - 1].prix } : o ? { sens: o.sens, entree: o.prix, stop: o.stop, but: niveaux()[2].prix } : null,
        trades: garde('tr', [journal, journal.length, S.actif, t0], () => journal.filter((t) => t.actif === S.actif && t.t && t.tFin && t.tFin <= t0 && Number.isFinite(t.sortiePrix)).map((t) => ({ t: t.t, tFin: t.tFin, sens: t.sens, entree: t.entree, sortie: t.sortiePrix, r: t.r }))) };
    },
    indicateurs(v) { // les sessions et leurs ranges n'ont de sens que sous l'heure
      const court = AFF.tf <= 60, R = court ? IND : { ...IND, asie: { actif: false }, sessions: { actif: false } };
      BI.dessiner({ ...v, sansLegende: true, dateDe: (t) => new Date((t - 86400) * 1000).toISOString().slice(0, 10), redessiner: dessiner }, R); // écart de taux : connu seulement le lendemain
      return ['sma', 'ema1', 'ema2'].filter((k) => IND[k].actif).map((k) => { const c = BI.LISTE.find((x) => x.id === k), s = garde(k, [v.bars, IND[k].periode], () => (k === 'sma' ? BI.sma : BI.ema)(v.bars, IND[k].periode)); return [s[s.length - 1], c.coul === '#f59e0b' ? '#b26a00' : c.coul === '#5b8cff' ? '#2962ff' : c.coul]; }).filter((x) => x[0] !== null);
    },
    apres: (v) => outils.dessiner({ cle: cleDessins(), bars: v.bars, cur: v.cur, dec: S.dec, larg: v.larg, larg2: v.larg2, bas: v.bas, x: v.x, idx: v.idx, y: v.y, prix: v.prix, pas: v.tfs, temps: S.bars[S.cur][0] }),
    reserve: () => (flot.style.top ? 0 : flot.offsetHeight + 14),
    survol(b, avant) {
      const ref = avant ? avant[4] : b[1], d = b[4] - ref, c = d >= 0 ? 'up' : 'down';
      $('#btOhlc').innerHTML = [['O', 1], ['H', 2], ['B', 3], ['C', 4]].map(([l, k]) => `<span>${l}<span class="${c}">${prix(b[k])}</span></span>`).join('') + `<span id="btVar" class="${c}">${d >= 0 ? '+' : '−'}${prix(Math.abs(d))} (${nbFr(d / ref * 100, 2)} %)</span>`;
    },
    change: () => majBarres(),
  });
  const outils = window.BTOutils.installer($('#btGraph'), message, {
    barre: $('#btBarreOutils'), fond: $('#btGraph'), demander, confirmer: (t) => confirmer(t, 'Effacer'), change: () => majBarres(),
    utiliser(d) {
      if (S.pos || S.ordre) return message('Tu as déjà une position ou un ordre en cours.');
      const [e, obj, st] = d.pts, rr = Math.abs(obj.p - e.p) / Math.abs(e.p - st.p), sens = d.type === 'long' ? 1 : -1, F = fraisActifs(), act = barre()[4] + (sens > 0 && F ? F.spread : 0);
      choisirType(e.p === act ? 'marche' : (e.p < act) === (sens > 0) ? 'limite' : 'stop'); $('#btPrixOrdre').value = e.p.toFixed(S.dec); $('#btStop').value = st.p.toFixed(S.dec);
      $('#btObjR').value = Math.round(rr * 100) / 100; salle.querySelector('[name=btGestion][value=libre]').checked = true; ouvrirPanneau('ordre'); message(`Ordre ${sens > 0 ? 'd’achat' : 'de vente'} prérempli : vérifie-le, puis clique sur ${sens > 0 ? 'Acheter' : 'Vendre'}.`);
    },
  });
  function dessiner() { $('#btNom').textContent = S.actif ? `${donnees[S.actif].nom} · ${TF.find((t) => t[0] === AFF.tf)[1]}` : ''; G.dessiner(); }
  function majBarres() {
    if (typeof outils === 'undefined') return;
    salle.querySelectorAll('[data-tf]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.tf === AFF.tf)); salle.querySelectorAll('[data-type]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === AFF.type));
    $('#btUndo').disabled = !outils.peutAnnuler; $('#btRedo').disabled = !outils.peutRetablir; $('#btAuto').setAttribute('aria-pressed', G.vue.auto);
    $('#btAimant').setAttribute('aria-pressed', outils.options.aimant); $('#btVerrou').setAttribute('aria-pressed', outils.options.verrou); $('#btCache').setAttribute('aria-pressed', outils.options.cache);
  }
  const LIGNES = () => [...BI.LISTE.map((d) => ({ id: d.id, nom: d.periode ? `${d.nom} ${IND[d.id].periode}` : d.nom.replace(/ \(.*/, ''), long: d.nom, coul: d.coul, on: IND[d.id].actif, periode: d.periode ? IND[d.id].periode : 0 })),
    { id: 'rect', nom: 'Rectangle d’ouverture', long: 'Rectangle de l’ouverture (18h30)', coul: '#ffc107', on: AFF.rect }, { id: 'annonces', nom: 'Annonces', long: 'Annonces économiques', coul: '#ff6f61', on: AFF.annonces }];
  function majIndicateurs() {
    const l = LIGNES();
    $('#btLegInd').hidden = !AFF.legende; $('#btPlier').textContent = AFF.legende ? '⌃' : '⌄'; $('#btPlier').setAttribute('aria-expanded', AFF.legende);
    $('#btLegInd').innerHTML = l.map((d) => `<div class="bt-il ${d.on ? '' : 'off'}"><span style="color:${d.on ? d.coul : 'inherit'}">${d.nom}</span><button type="button" data-voir="${d.id}" aria-pressed="${d.on}" aria-label="Afficher ${d.nom}">${ico(d.on ? IC.oeil : IC.oeilNon)}</button></div>`).join('');
    $('#btMenuInd').innerHTML = l.map((d) => `<label><input type="checkbox" data-ind="${d.id}" ${d.on ? 'checked' : ''}> <span style="color:${d.coul}">━</span> ${d.long}${d.periode ? `<input type="number" data-n="${d.id}" aria-label="Période" min="2" max="400" value="${d.periode}">` : ''}</label>`).join('');
  }
  function basculer(k, on) { if (k in IND) { IND[k].actif = on; BI.ecrireReglages(IND); } else { AFF[k] = on; garderAff(); } majIndicateurs(); dessiner(); }
  function ouvrirPanneau(n) {
    AFF.panneau = n; garderAff(); $('#btPan').hidden = !n; $('#btPan').classList.toggle('large', n === 'journal' || n === 'solidite');
    salle.querySelectorAll('[data-panneau]').forEach((x) => { x.hidden = x.dataset.panneau !== n; }); salle.querySelectorAll('[data-pan]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pan === n));
    dessiner(); if (S.bars.length) majJournal(); dessinerSolidite();
  }

  function majJournal() {
    const filtre = $('#btFiltre').value, liste = filtre ? journal.filter((t) => t.periode === filtre) : journal, st = M.statistiques(liste), valeurR = reglages.capital * reglages.risque / 100;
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
      tuile('FRAIS PAYÉS', liste.some((t) => t.frais != null) ? `${nbFr(liste.reduce((q, t) => q + (t.frais || 0), 0), 2)} R` : '—'),
    ].join('');
    courbe(st.courbe);
    const cache = (t) => S.masque && t.passage === S.passage, parJour = $('#btGroupe').value === 'jour';
    const gr = PL.parGroupe(parJour ? liste.filter((t) => !cache(t)) : liste, $('#btGroupe').value), petit = gr.some((x) => x.n < 30), sans = liste.filter((t) => t.frais == null).length;
    $('#btGroupes').innerHTML = gr.length ? `<table><thead><tr><th>${PL.CLES[$('#btGroupe').value][0]}</th><th>Trades</th><th>Réussite</th><th>Total</th><th>Moyenne</th></tr></thead><tbody>${gr.map((x) => `<tr><td>${esc(x.nom)}</td><td class="mono">${x.n}</td><td class="mono">${Math.round(x.reussite * 100)} %</td><td class="mono ${x.r > 0 ? 'up' : x.r < 0 ? 'down' : ''}">${rFr(x.r)}</td><td class="mono">${rFr(x.moyenne)}</td></tr>`).join('')}</tbody></table>` : '';
    $('#btGroupeNote').textContent = `${gr.length && petit ? 'Sous 30 trades, un groupe ne prouve encore rien : c’est surtout du hasard.' : ''}${sans && sans < liste.length ? ` ${sans} anciens trades ne comptent pas les frais.` : ''}`;
    const choix = (t) => `<select data-setup="${t.id}" aria-label="Setup">${['', ...new Set([...setups.map((x) => x.nom), t.setup || ''])].filter((x, i, l) => l.indexOf(x) === i).map((n) => `<option value="${esc(n)}"${n === (t.setup || '') ? ' selected' : ''}>${esc(n || '—')}</option>`).join('')}</select>`;
    $('#btTab').innerHTML = liste.length ? `<table><thead><tr><th>Séance</th><th>Actif</th><th>Sens</th><th>Résultat</th><th>Setup</th><th>Règles</th><th></th><th>Entrée</th><th>Stop</th><th>Sortie</th><th>Pourquoi</th></tr></thead><tbody>${
      [...liste].reverse().slice(0, 200).map((t) => `<tr><td>${cache(t) ? 'Date cachée' : esc(t.seance.split('-').reverse().join('/'))} <span class="mono">${esc(t.heure)}</span></td><td>${esc(estImport(t.actif) ? (t.actifNom || t.actif).replace(' · MT5', '') : t.actif)}</td><td class="${t.sens > 0 ? 'up' : 'down'}">${t.sens > 0 ? 'Achat' : 'Vente'}</td><td class="mono ${t.r > 0 ? 'up' : t.r < 0 ? 'down' : ''}">${rFr(t.r)}</td><td>${choix(t)}</td><td><button class="bt-b" type="button" data-regles="${t.id}" aria-label="Règles respectées : ${t.regles === true ? 'oui' : t.regles === false ? 'non' : 'non précisé'}. Changer">${t.regles === true ? '✔ Oui' : t.regles === false ? '✘ Non' : '?'}</button></td><td>${t.t && !cache(t) ? `<button class="bt-b" type="button" data-revoir="${t.id}">Revoir</button>` : ''}</td><td class="mono">${nbFr(t.entree, t.dec)}</td><td class="mono">${nbFr(t.stop, t.dec)}${t.elargi ? ' ⚠️ élargi' : ''}</td><td>${esc(t.sortie)}</td><td class="bt-pourquoi">${esc(t.raison || '')}</td></tr>`).join('')
    }</tbody></table>${liste.length > 200 ? '<p class="bt-note">Les 200 derniers trades sont affichés ; l’export CSV les contient tous.</p>' : ''}` : '<p style="color:var(--dim);margin:0">Pas encore de trade : passe ton premier ordre dans une séance.</p>';
  }

  // ---------- Plan, frais et compte simulé ----------
  const garderSetups = () => ecrire('bt.setups.v1', setups);
  function majSetups(k) {
    const o = $('#btSetup').value, fige = AFF.mode === 'verifier'; if (k === undefined) k = Math.min(Math.max(0, +$('#btPlanSetup').value || 0), setups.length - 1);
    $('#btSetup').innerHTML = `<option value="">— choisis —</option>${setups.map((x) => `<option>${esc(x.nom)}</option>`).join('')}`; if (setups.some((x) => x.nom === o)) $('#btSetup').value = o;
    $('#btPlanSetup').innerHTML = setups.map((x, i) => `<option value="${i}">${esc(x.nom)}</option>`).join(''); if (setups.length) $('#btPlanSetup').value = String(k);
    const x = setups[k]; $('#btPlanNom').value = x ? x.nom : ''; $('#btPlanRegles').value = x ? x.regles : '';
    $('#btPlanNom').readOnly = $('#btPlanRegles').readOnly = fige || !x; $('#btPlanPlus').disabled = fige; $('#btPlanMoins').disabled = fige || !x; reglesDuSetup();
  }
  function reglesDuSetup() { const x = setups.find((y) => y.nom === $('#btSetup').value); $('#btSetupRegles').textContent = x ? x.regles.trim() || 'Pas encore de règles écrites pour ce setup : ajoute-les dans « Ton plan ».' : ''; }
  function majFrais() {
    if (!S.bars.length) return; const f = PL.fraisDe(reglages.frais, symbole(S.actif)), u = unite(), on = reglages.fraisOn !== false, perso = (reglages.frais || {})[symbole(S.actif)];
    $('#btFraisOn').checked = on; $('#btFrais').hidden = !on; $('#btSpread').value = f.spread; $('#btGlisse').value = f.glisse; $('#btCom').value = f.com; salle.querySelectorAll('[data-u]').forEach((x) => { x.textContent = `${u.nom}s`; });
    $('#btFraisNote').textContent = on ? `Pour ${donnees[S.actif].nom}. ${perso ? 'Tes valeurs.' : !PL.FRAIS[symbole(S.actif)] ? '⚠️ Aucun frais connu pour cet actif : saisis ceux de PU Prime, sinon il est testé sans frais.' : 'Valeurs de départ approximatives : remplace-les par celles que tu vois chez PU Prime.'}` : 'Sans frais, tes résultats sont trop optimistes.';
  }
  function majDefi() {
    const e = etatDefi(), z = $('#btDefi'), reg = { ...RQ.reglages(reglages), ...((defi && defi.reg) || {}) };
    if (!e) { z.innerHTML = `<p style="margin:0 0 10px">Trade comme en challenge : ${nbFr(reg.capital, 0)} $, ${nbFr(reg.risque, 2)} % par trade, perte maximale de ${nbFr(reg.pfJour, 1)} % par séance et ${nbFr(reg.pfTotal, 1)} % au total. Ces chiffres se règlent plus bas.</p><label class="bt-champ">Objectif de gain (%)<input type="number" id="btDefiObj" min="1" max="100" step="0.5" value="10"></label><button class="bt-b jaune" type="button" id="btDefiGo">Démarrer un compte</button>`; $('#btDefiGo').onclick = () => { defi = { debut: Date.now(), reg: { capital: reg.capital, risque: reg.risque, pfJour: reg.pfJour, pfTotal: reg.pfTotal }, objectif: Math.min(100, Math.max(1, nombre('#btDefiObj') || 10)) }; ecrire('bt.defi.v1', defi); message('Compte simulé démarré : tes prochains trades comptent.'); majDefi(); }; return; }
    const pc = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${nbFr(Math.abs(x) * reg.risque, 2)} %`, jauge = (v, c) => `<div class="bt-jauge"><i style="width:${Math.max(0, Math.min(100, v * 100))}%;background:${c}"></i></div>`;
    z.innerHTML = `<b class="${e.etat === 'gagné' ? 'up' : e.etat === 'perdu' ? 'down' : ''}">${e.etat === 'gagné' ? '🏆 Compte réussi' : e.etat === 'perdu' ? '⛔ Compte perdu' : 'Compte en cours'}</b> · <span class="mono">${nbFr(reg.capital * (1 + e.total * reg.risque / 100), 0)} $ (${pc(e.total)})</span><br><span style="color:var(--dim)">${e.raison ? esc(e.raison) + ' · ' : ''}${e.n} trade${e.n > 1 ? 's' : ''}, ${e.seances} séance${e.seances > 1 ? 's' : ''}</span>
      <div style="margin-top:10px">Objectif ${nbFr(defi.objectif, 1)} %</div>${jauge(e.total / e.but, '#089981')}<div>Perte de la séance, limite ${nbFr(reg.pfJour, 1)} %</div>${jauge(-e.jour * reg.risque / reg.pfJour, '#ff9800')}<div>Perte totale, limite ${nbFr(reg.pfTotal, 1)} %</div>${jauge(-e.total * reg.risque / reg.pfTotal, '#f23645')}
      <button class="bt-b" type="button" id="btDefiStop">${e.etat === 'en cours' ? 'Arrêter ce compte' : 'Nouveau compte'}</button>`;
    $('#btDefiStop').onclick = async () => { if (S.pos) return message('Ferme d’abord ta position.'); if (e.etat === 'en cours' && !await confirmer('Arrêter ce compte simulé ? Tes trades restent dans le journal.', 'Arrêter')) return; defi = null; ecrire('bt.defi.v1', null); majDefi(); };
  }
  async function revoir(id) {
    const t = journal.find((x) => String(x.id) === id); if (!t) return; if (!donnees[t.actif]) return message('Cet historique MT5 n’est plus dans le navigateur : réimporte-le pour revoir ce trade.');
    await changerAvecPosition(() => choisirActif(t.actif, () => {
      if (!S.jours.includes(t.seance)) { AFF.mode = 'tout'; garderAff(); remplirSeances(); majSetups(); }
      choisirSeance(t.seance); const i = S.bars.findIndex((b) => b[0] >= t.tFin); if (i >= 0) S.cur = i; if (innerWidth <= 760) ouvrirPanneau(null); majTout(); message(`Trade du ${dateTxt(t.seance)} : ${rFr(t.r)}. Entrée à la flèche, sortie au point.`);
    }));
  }

  function courbe(pts) {
    const cv = $('#btCourbe'), dpr = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const hi = Math.max(1, ...pts), lo = Math.min(-1, ...pts), y = (v) => 8 + (hi - v) / (hi - lo) * (H - 16), x = (k) => 40 + k / Math.max(1, pts.length - 1) * (W - 50);
    g.strokeStyle = '#2a2c35'; g.beginPath(); g.moveTo(40, y(0)); g.lineTo(W, y(0)); g.stroke();
    g.fillStyle = '#8e92a3'; g.font = '11px sans-serif'; g.textBaseline = 'middle'; g.fillText('0 R', 4, y(0)); g.fillText(`${nbFr(hi, 1)}`, 4, y(hi)); g.fillText(`${nbFr(lo, 1)}`, 4, y(lo));
    if (pts.length < 2) return;
    g.strokeStyle = pts[pts.length - 1] >= 0 ? '#089981' : '#f23645'; g.lineWidth = 2; g.beginPath();
    pts.forEach((v, k) => (k ? g.lineTo(x(k), y(v)) : g.moveTo(x(k), y(v)))); g.stroke(); g.lineWidth = 1;
  }

  // ---------- Test de solidité ----------
  let solidite = null;
  function effacerSolidite() { solidite = null; $('#btSolRes').innerHTML = ''; $('#btSolGraph').style.display = 'none'; }
  function testerSolidite() {
    const regles = $('#btSolSource').value === 'regles';
    // l'été, on décale d'une heure pour que la règle « 18h30 » tombe bien sur l'ouverture de New York
    const rs = regles ? window.ANMoteur.oprHistorique(S.bars.map((b) => (M.ete(M.heureLocale(b[0]).date) ? [b[0] + 3600, b[1], b[2], b[3], b[4]] : b))).trades.map((t) => t.r) : journal.map((t) => t.r);
    const z = RQ.solidite(rs, reglages), cv = $('#btSolGraph'); solidite = z.insuffisant ? null : z;
    cv.style.display = solidite ? 'block' : 'none'; cv.hidden = !solidite;
    if (!solidite) { $('#btSolRes').innerHTML = `<p style="margin:0">Il faut au moins 10 trades terminés, il y en a ${z.n}. ${regles ? 'Importe un historique plus long.' : 'Continue ton backtest, ou choisis « Mes règles OPR ».'}</p>`; return; }
    const pc = (r) => `${nbFr(r * reglages.risque, 1)} %`, tuile = (t, v, cls = '') => `<div class="bt-tuile"><small>${t}</small><b class="mono ${cls}">${v}</b></div>`;
    const pct = z.touche * 100, chance = pct === 0 ? '0 %' : pct < 1 ? '< 1 %' : pct > 99 && pct < 100 ? '> 99 %' : `${nbFr(pct, 0)} %`;
    $('#btSolRes').innerHTML = `<div class="bt-tuiles">${tuile('TRADES TESTÉS', z.n)}${tuile('RÉSULTAT', rFr(z.total), z.total >= 0 ? 'up' : 'down')}${tuile('PIRE BAISSE RÉELLE', `−${nbFr(z.reelle, 1)} R`)}${tuile('BAISSE TYPIQUE', `−${nbFr(z.mediane, 1)} R`)}${tuile('MAUVAIS CAS (5 %)', `−${nbFr(z.c95, 1)} R · ${pc(z.c95)}`)}${tuile('LIMITE PROPFIRM TOUCHÉE', chance, pct >= 5 ? 'down' : 'up')}</div>
      <p style="margin:0 0 8px">${pct >= 5 ? `⚠️ À ${nbFr(reglages.risque, 1)} % par trade, ${chance} des ordres descendent de ${nbFr(reglages.pfTotal, 1)} % ou plus.` : `À ${nbFr(reglages.risque, 1)} % par trade, la limite de ${nbFr(reglages.pfTotal, 1)} % est rarement touchée (${chance}).`}${z.risqueMax && z.risqueMax < reglages.risque ? ` Sur ces trades, il aurait fallu risquer ${nbFr(z.risqueMax, 2)} % au plus par trade pour rester dessous dans 95 % des cas.` : ''}</p>
      <p class="bt-note" style="margin:0 0 10px">Blanc : ton ordre réel. Orange : le pire. ${z.n < 100 ? `Seulement ${z.n} trades : c’est un ordre de grandeur. ` : ''}Baisse mesurée depuis le plus haut du compte${regles ? ', sans les frais' : ''}. Le futur peut être pire que le passé.${reglages.pfOk ? '' : ' Limites de propfirm par défaut : mets les tiennes dans « Ton compte ».'}</p>`;
    dessinerSolidite();
  }
  function dessinerSolidite() {
    const cv = $('#btSolGraph'), dpr = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!solidite || !W) return;
    cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const tout = [...solidite.courbes, solidite.courbe, solidite.courbePire].flat(), hi = Math.max(1, ...tout), lo = Math.min(-1, ...tout), n = solidite.n;
    const x = (k) => 44 + k / n * (W - 54), y = (v) => 10 + (hi - v) / (hi - lo) * (H - 20);
    g.strokeStyle = '#3a3d49'; g.beginPath(); g.moveTo(44, y(0)); g.lineTo(W, y(0)); g.stroke();
    g.fillStyle = '#8e92a3'; g.font = '11px sans-serif'; g.textBaseline = 'middle'; [hi, 0, lo].forEach((v) => g.fillText(nbFr(v, 0), 6, y(v)));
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
    if (S.masque && journal.some((t) => t.passage === S.passage)) return message('Affiche d’abord la date de cette séance : le fichier la contient.');
    const lignes = [['seance', 'actif', 'heure', 'sens', 'entree', 'stop', 'gestion', 'sortie', 'resultat_R', 'pourquoi', 'setup', 'regles_respectees', 'frais_R', 'periode', 'type_ordre']]
      .concat(journal.map((t) => [t.seance, t.actif, t.heure, t.sens > 0 ? 'achat' : 'vente', t.entree, t.stop, t.gestion, t.sortie, t.r, t.raison || '', t.setup || '', t.regles === true ? 'oui' : t.regles === false ? 'non' : '', t.frais ?? '', t.periode || '', t.ordre || '']));
    const csv = lignes.map((l) => l.map((v) => `"${(typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : String(v)).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'journal-backtest.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importer(fichier) {
    const dec = reglages.decalageMT5 ?? 'auto', bars = M.lireMT5(await fichier.text(), dec === 'auto' ? 'auto' : +dec);
    if (bars.length < 50) return message('Ce fichier ne ressemble pas à un export de bougies MT5 (date, heure, ouverture, plus haut, plus bas, clôture).');
    const ecarts = new Map(); bars.slice(1).forEach((b, i) => { const e = b[0] - bars[i][0]; ecarts.set(e, (ecarts.get(e) || 0) + 1); });
    const pas = [...ecarts].sort((a, b) => b[1] - a[1])[0][0]; if (pas !== 900) return message(`Ces bougies sont en ${pas >= 3600 ? `${nbFr(pas / 3600, 0)} h` : `${nbFr(pas / 60, 0)} min`} : il me faut un export en 15 minutes (M15).`);
    const decimales = Math.min(5, Math.max(...bars.slice(0, 200).flatMap((b) => b.slice(1).map((v) => (String(v).split('.')[1] || '').length)))), nom = fichier.name.replace(/\.(csv|txt)$/i, '').slice(0, 30);
    const d = { cle: `MT5:${nom}`, nom: `${nom} · MT5`, source: `Ton export MT5 (${nbFr(bars.length, 0)} bougies)`, dec: decimales, bars };
    donnees[d.cle] = d; let garde = true; try { await stock('readwrite', (x) => x.put(d)); } catch { garde = false; }
    remplirActifs(); await choisirActif(d.cle); if (!garde) message('Historique chargé, mais ce navigateur refuse de le garder : il faudra le réimporter la prochaine fois.');
  }

  // ---------- Événements ----------
  async function changerAvecPosition(action) {
    arreterLecture();
    if (S.pos && !await confirmer('Tu as une position ouverte. La clôturer au prix actuel et continuer ?', 'Clôturer')) return false;
    if (S.pos) cloturerManuel();
    await action(); return true;
  }
  function choisirType(k) { S.type = k; salle.querySelectorAll('[data-ordre]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ordre === k)); $('#btPrixOrdreL').hidden = k === 'marche'; if (S.bars.length) majTout(); }
  salle.querySelectorAll('[data-tf]').forEach((b) => (b.onclick = () => { AFF.tf = +b.dataset.tf; garderAff(); G.recentrer(); majBarres(); dessiner(); }));
  salle.querySelectorAll('[data-type]').forEach((b) => (b.onclick = () => { AFF.type = b.dataset.type; garderAff(); fermerMenus(); $('#btType').focus(); majBarres(); dessiner(); }));
  salle.querySelectorAll('[data-pan]').forEach((b) => (b.onclick = () => ouvrirPanneau(AFF.panneau === b.dataset.pan ? null : b.dataset.pan)));
  salle.querySelectorAll('[data-periode]').forEach((b) => (b.onclick = () => { G.periode(+b.dataset.periode); garderAff(); dessiner(); }));
  const menus = [['#btType', '#btMenuType'], ['#btInd', '#btMenuInd']];
  function fermerMenus() { let o = false; menus.forEach(([b, m]) => { if (!$(m).hidden) { o = true; if ($(m).contains(document.activeElement)) $(b).focus(); } $(m).hidden = true; $(b).setAttribute('aria-expanded', 'false'); }); return o; }
  menus.forEach(([b, m]) => { $(b).onclick = () => { const ouvre = $(m).hidden; fermerMenus(); if (!ouvre) return; $(m).hidden = false; $(b).setAttribute('aria-expanded', 'true'); const r = $(b).getBoundingClientRect(); $(m).style.top = `${r.bottom + 4}px`; $(m).style.left = `${Math.max(6, Math.min(r.left, innerWidth - 270))}px`; $(m).querySelector('button,input').focus(); }; });
  salle.addEventListener('pointerdown', (e) => { if (!e.target.closest('.bt-menu,#btType,#btInd')) fermerMenus(); });
  $('#btMenuInd').onchange = (e) => { const { ind, n } = e.target.dataset; if (ind) { basculer(ind, e.target.checked); $(`[data-ind=${ind}]`).focus(); } else if (n) { IND[n].periode = Math.min(400, Math.max(2, Math.round(+e.target.value) || IND[n].periode)); setTimeout(() => { const a = document.activeElement, q = a?.dataset?.ind ? `[data-ind=${a.dataset.ind}]` : a?.dataset?.n ? `[data-n=${a.dataset.n}]` : null; basculer(n, IND[n].actif); if (q) $(q).focus(); }, 0); } };
  $('#btLegInd').onclick = (e) => { const b = e.target.closest('[data-voir]'); if (b) { const k = b.dataset.voir; basculer(k, b.getAttribute('aria-pressed') !== 'true'); $(`[data-voir=${k}]`).focus(); } };
  $('#btPlier').onclick = () => { AFF.legende = !AFF.legende; garderAff(); majIndicateurs(); };
  $('#btUndo').onclick = () => outils.annuler(); $('#btRedo').onclick = () => outils.retablir(); $('#btZoom').onclick = () => G.zoomer(1.3); $('#btDezoom').onclick = () => G.zoomer(1 / 1.3);
  $('#btFin').onclick = () => G.recentrer(); $('#btAuto').onclick = () => G.auto();
  for (const [q, k] of [['#btAimant', 'aimant'], ['#btVerrou', 'verrou'], ['#btCache', 'cache']]) $(q).onclick = () => { outils.options[k] = !outils.options[k]; majBarres(); dessiner(); };
  $('#btPlein').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else salle.requestFullscreen?.().catch(() => message('Le plein écran est bloqué par ce navigateur.')); };
  if (!salle.requestFullscreen) $('#btPlein').hidden = true;
  $('#btAchat2').onclick = () => passerOrdre(1); $('#btVente2').onclick = () => passerOrdre(-1);
  // barre de replay déplaçable
  $('#btPoi').onpointerdown = (e) => {
    e.preventDefault(); const z = $('.bt-zone').getBoundingClientRect(), f = flot.getBoundingClientRect(), dx = e.clientX - f.left, dy = e.clientY - f.top; $('#btPoi').setPointerCapture(e.pointerId);
    $('#btPoi').onpointermove = (m) => { flot.style.transform = 'none'; flot.style.bottom = 'auto'; flot.style.left = `${Math.max(0, Math.min(z.width - f.width, m.clientX - z.left - dx))}px`; flot.style.top = `${Math.max(0, Math.min(z.height - f.height, m.clientY - z.top - dy))}px`; dessiner(); };
    $('#btPoi').onpointerup = $('#btPoi').onpointercancel = () => { $('#btPoi').onpointermove = null; };
  };
  const replacerFlot = () => { flot.style.cssText = ''; };
  $('#btPoi').ondblclick = () => { replacerFlot(); dessiner(); };
  $('#btSuivante').onclick = suivante;
  $('#btLecture').onclick = lecture;
  $('#btVitesse').onchange = () => { if (S.minuteur) { arreterLecture(); lecture(); } };
  $('#btSeanceSuiv').onclick = () => changerAvecPosition(() => { if (S.masque) return auHasard(); const i = S.jours.indexOf(S.date); if (i < S.jours.length - 1) choisirSeance(S.jours[i + 1]); else message('C’était la dernière séance disponible.'); });
  $('#btHasard').onclick = () => changerAvecPosition(auHasard);
  $('#btMystere').onclick = () => { S.masque = false; $('#btSeance').hidden = false; $('#btMystere').hidden = true; majTout(); message(`C’était la séance du ${dateTxt(S.date)}.`); $('#btSeance').focus(); };
  $('#btSeance').onchange = async (e) => { const v = e.target.value; if (!await changerAvecPosition(() => choisirSeance(v))) e.target.value = S.date; };
  $('#btActif').onchange = async (e) => { const v = e.target.value; if (!await changerAvecPosition(() => choisirActif(v))) e.target.value = S.actif; };
  $('#btDebut').onchange = async (e) => { const v = +e.target.value; if (await changerAvecPosition(() => { reglages.debut = v; ecrire(CLE_REGLAGES, reglages); choisirSeance(S.date, { masque: S.masque }); })) return; e.target.value = String(reglages.debut); };
  salle.querySelectorAll('[data-ordre]').forEach((b) => (b.onclick = () => choisirType(b.dataset.ordre)));
  salle.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { if (b.dataset.mode !== AFF.mode) changerAvecPosition(() => { AFF.mode = b.dataset.mode; garderAff(); remplirSeances(); majSetups(); choisirSeance(seanceLibre()); }); }));
  $('#btSetup').onchange = reglesDuSetup; $('#btPlanSetup').onchange = (e) => majSetups(+e.target.value);
  $('#btPlanNom').onchange = (e) => { const k = +$('#btPlanSetup').value, n = e.target.value.trim(), x = setups[k]; if (!x) return; if (!n || setups.some((y, i) => i !== k && y.nom === n)) { message(n ? 'Ce nom existe déjà.' : 'Donne un nom à ton setup.'); e.target.value = x.nom; return; } journal.forEach((t) => { if (t.setup === x.nom) t.setup = n; }); const choisi = $('#btSetup').value === x.nom; x.nom = n; garderSetups(); ecrire(CLE_JOURNAL, journal); majSetups(k); if (choisi) { $('#btSetup').value = n; reglesDuSetup(); } majJournal(); };
  $('#btPlanRegles').oninput = (e) => { const x = setups[+$('#btPlanSetup').value]; if (x && AFF.mode !== 'verifier') { x.regles = e.target.value; garderSetups(); reglesDuSetup(); } };
  $('#btPlanPlus').onclick = () => { let i = setups.length + 1; while (setups.some((x) => x.nom === `Setup ${i}`)) i++; setups.push({ nom: `Setup ${i}`, regles: '' }); garderSetups(); majSetups(setups.length - 1); $('#btPlanNom').focus(); $('#btPlanNom').select(); };
  $('#btPlanMoins').onclick = async () => { const k = +$('#btPlanSetup').value, x = setups[k]; if (x && await confirmer(`Supprimer le setup « ${x.nom} » et ses règles ? Tes trades gardent son nom.`, 'Supprimer')) { setups.splice(k, 1); garderSetups(); majSetups(0); } };
  $('#btGroupe').onchange = $('#btFiltre').onchange = majJournal;
  $('#btTab').onchange = (e) => { const t = journal.find((x) => String(x.id) === e.target.dataset.setup); if (t) { t.setup = e.target.value; ecrire(CLE_JOURNAL, journal); majJournal(); } };
  $('#btTab').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.revoir) return revoir(b.dataset.revoir); const t = journal.find((x) => String(x.id) === b.dataset.regles); if (t) { t.regles = t.regles !== true; ecrire(CLE_JOURNAL, journal); majJournal(); $(`[data-regles="${t.id}"]`)?.focus(); } };
  $('#btFraisOn').onchange = (e) => { reglages.fraisOn = e.target.checked; ecrire(CLE_REGLAGES, reglages); majFrais(); majTout(); };
  for (const [q, k] of [['#btSpread', 'spread'], ['#btGlisse', 'glisse'], ['#btCom', 'com']]) $(q).onchange = () => { const y = symbole(S.actif), v = nombre(q), f = PL.fraisDe(reglages.frais, y); if (v >= 0) { f[k] = v; reglages.frais = { ...reglages.frais, [y]: { spread: f.spread, glisse: f.glisse, com: f.com } }; ecrire(CLE_REGLAGES, reglages); } majFrais(); majTout(); };
  $('#btDecalage').value = String(reglages.decalageMT5 ?? 'auto'); $('#btDecalage').onchange = (e) => { reglages.decalageMT5 = e.target.value; ecrire(CLE_REGLAGES, reglages); };
  $('#btImport2').onclick = () => $('#btFichier').click();
  $('#btOublier').onclick = async () => { const c = S.actif; if (!await confirmer(`Supprimer « ${donnees[c].nom} » de ce navigateur ? Tes trades restent dans le journal.`, 'Supprimer')) return; changerAvecPosition(async () => { try { await stock('readwrite', (x) => x.delete(c)); } catch { /* rien à effacer */ } if (c === 'MT5') try { localStorage.removeItem(CLE_IMPORT); } catch { /* stockage bloqué */ } delete donnees[c]; remplirActifs(); await choisirActif('US30'); }); };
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
      ecrire(CLE_REGLAGES, reglages); if (S.bars.length) majTout(); majLimites(); if (solidite) testerSolidite();
    };
  }
  $('#btSolidite').onclick = testerSolidite;
  $('#btSolSource').onchange = effacerSolidite;
  $('#btExport').onclick = exporter;
  $('#btEffacer').onclick = async () => { if (journal.length && await confirmer(`Effacer les ${journal.length} trades du journal ? C’est définitif.`, 'Effacer')) { journal = []; ecrire(CLE_JOURNAL, journal); majTout(); } };
  $('#btImport').onclick = () => $('#btFichier').click();
  $('#btFichier').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) changerAvecPosition(() => importer(f)); };
  $('#btX').onclick = fermer;
  addEventListener('keydown', (e) => {
    if (salle.hidden || $('.bt-voile')) return;
    if (e.key === 'Escape' && fermerMenus()) { e.stopImmediatePropagation(); return; }
    if (outils.clavier(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.key === 'Escape') { e.stopImmediatePropagation(); if (!S.pos && !S.ordre) fermer(); else message('Tu as un trade en cours : utilise « Fermer » pour quitter.'); return; }
    const el = document.activeElement?.tagName;
    if (/INPUT|SELECT|TEXTAREA/.test(el) || (el === 'BUTTON' && e.key === ' ')) return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); suivante(); }
  }, true);
  addEventListener('storage', (e) => { if (e.key === CLE_JOURNAL) { const j = lire(CLE_JOURNAL, []); journal = Array.isArray(j) ? j : []; if (!salle.hidden && S.bars.length) majTout(); } }); // journal modifié dans un autre onglet
  addEventListener('resize', () => { if (!salle.hidden) { replacerFlot(); fermerMenus(); dessiner(); majJournal(); dessinerSolidite(); } });

  let pret = false;
  function ouvrir() {
    salle.hidden = false; $('#btDebut').value = String(reglages.debut); majLimites(); majIndicateurs(); majSetups(); majBarres(); ouvrirPanneau(AFF.panneau);
    if (!pret) {
      pret = true; chargerDonnees().then(() => { remplirActifs(); return choisirActif(reglages.actif); });
      if (window.BT_CALENDRIER) calendrier = window.BT_CALENDRIER; else fetch('news/calendrier.json', { cache: 'no-cache' }).then((x) => (x.ok ? x.json() : null)).then((j) => { calendrier = j; if (S.bars.length) dessiner(); }).catch(() => { /* sans calendrier : horaires habituels */ });
    } else if (S.bars.length) majTout();
    $('#btSuivante').focus();
  }
  function fermer() { arreterLecture(); if (document.fullscreenElement) document.exitFullscreen(); salle.hidden = true; document.getElementById('ouvrirBacktest')?.focus(); }
  window.ouvrirBacktest = ouvrir;
  if (location.hash === '#backtest') ouvrir();
})();
