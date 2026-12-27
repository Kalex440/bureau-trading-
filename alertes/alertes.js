// Alertes Telegram du bureau de trading, lancées par GitHub Actions toutes les 15 min pendant la séance.
// Applique les règles de Kendji (OPR de 18h30, tendances H4/H1/M15) aux vrais cours de Twelve Data
// et envoie un message à chaque nouvel événement. Ce que disent les règles, jamais un conseil.
const fs = require('fs');
const path = require('path');
const M = require('../backtest/moteur.js');
const A = require('../backtest/checkup-moteur.js');
const G = require('./graphique.js');

const ACTIFS = [
  { cle: 'US30', nom: 'US30', symbole: 'DIA', opr: true, dec: 2, suivi: 'ETF DIA' },
  { cle: 'US100', nom: 'US100', symbole: 'QQQ', opr: true, dec: 2, suivi: 'ETF QQQ' },
  { cle: 'EURUSD', nom: 'EUR/USD', symbole: 'EUR/USD', opr: false, dec: 5 },
  { cle: 'USDCAD', nom: 'USD/CAD', symbole: 'USD/CAD', opr: false, dec: 5 },
  { cle: 'USDJPY', nom: 'USD/JPY', symbole: 'USD/JPY', opr: false, dec: 3 },
];
const CHECKUP = 16 * 60 + 45; // check-up envoyé à 16h45 pile (heure de La Réunion)
const FICHIER_ETAT = path.join(__dirname, 'etat.json');

const nb = (x, d) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x) => `${x >= 0 ? '+' : '−'}${nb(Math.abs(x) * 100, 2)} %`;
const fleche = (t) => (t.sens > 0 ? '↗' : t.sens < 0 ? '↘' : '→');

// Événements nouveaux pour un actif OPR, à partir de ses bougies du jour. `deja` = clés déjà envoyées.
function evenementsOPR(a, bars, date, deja) {
  const o = A.opr(bars, date), conf = A.confluence(bars), out = [], d = a.dec;
  const ajoute = (cle, texte) => { const k = `${date}:${a.cle}:${cle}`; if (!deja.has(k)) out.push({ cle: k, texte }); };
  if (!o.rect) return out;
  ajoute('rect', `📐 <b>${a.nom}</b> · rectangle de 18h30 tracé : ${nb(o.rect.bas, d)} – ${nb(o.rect.haut, d)} (${a.suivi}). Attends une clôture en dehors.`);
  if (o.cassure) ajoute(`cassure:${o.cassure.sens}`, `⚡ <b>${a.nom}</b> · ${o.planB ? 'plan B : ' : ''}cassure du ${o.cassure.sens > 0 ? 'haut' : 'bas'} à ${o.cassure.heure}. Attends le retour sur le bord avec une bougie de rejet.`);
  if (o.phase === 'rien') ajoute('rien', `⚪ <b>${a.nom}</b> · ${o.texte}`);
  if (o.signal) {
    const s = o.signal, v = A.verdict({ conf, oprRes: { ...o, signal: { ...s, termine: false } } });
    const rel = (p) => pct((p - s.entree) / s.entree);
    ajoute('signal', [
      `${v.niveau === 'vert' ? '🟢' : '🟠'} <b>${a.nom}</b> · signal ${s.sens > 0 ? 'd’ACHAT' : 'de VENTE'} selon tes règles OPR (${s.heure})`,
      `Entrée ${nb(s.entree, d)} · Stop ${nb(s.stop, d)} (${rel(s.stop)})`,
      `TP1 1R ${nb(s.tp1, d)} (${rel(s.tp1)}) · TP2 2R ${nb(s.tp2, d)} (${rel(s.tp2)})`,
      `Prix de l’${a.suivi} : reporte les écarts en % sur ton MT5.`,
      v.niveau === 'vert' ? '✅ Dans le sens de la tendance H1.' : '⚠️ Contre la tendance H1 ou H4 : prudence.',
      'Vérifie sur ton MT5 avant d’agir. Pas un conseil financier.',
    ].join('\n'));
    s.suite.forEach((e) => ajoute(`suite:${e.type}`, `${e.type.startsWith('objectif') ? '🎯' : '🛑'} <b>${a.nom}</b> · ${e.type} touché à ${e.heure} (${e.r >= 0 ? '+' : ''}${nb(e.r, 2)} R).`));
  }
  return out;
}

// Résumé du check-up de 16h45 : tendances, repères d'hier, rappel des horaires
function resumeCheckup(donnees, date) {
  const lignes = [`🕠 <b>Check-up de 16h45</b> · ${date.split('-').reverse().join('/')}`];
  for (const a of ACTIFS) {
    const d = donnees[a.cle];
    if (!d || d.erreur) { lignes.push(`• ${a.nom} : ${d ? d.erreur : 'non chargé'}`); continue; }
    const c = A.confluence(d.bars), ve = A.veille(d.bars), vol = A.atr(d.bars);
    lignes.push(`• <b>${a.nom}</b> H4 ${fleche(c.H4)} H1 ${fleche(c.H1)} M15 ${fleche(c.M15)}${c.alignees ? ` · confluence ${c.dir > 0 ? 'haussière' : 'baissière'} 3/3` : ''}`
      + `${ve ? ` · hier ${nb(ve.bas, a.dec)}–${nb(ve.haut, a.dec)}` : ''}${vol && vol.ratio > 1.3 ? ' · volatilité forte' : ''}`);
  }
  lignes.push('Bougie de référence à 18h30, rectangle tracé à 18h45. Pense au calendrier économique.');
  return lignes.join('\n');
}

async function chargerActif(a, cle) {
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(a.symbole)}&interval=15min&outputsize=900&timezone=UTC&apikey=${encodeURIComponent(cle)}`;
  try { return { bars: A.lireTwelveData(await (await fetch(url)).json()) }; } catch (e) { return { erreur: e.message.slice(0, 120) }; }
}

async function envoyer(texte) {
  const r = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: texte, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
  const j = await r.json(); if (!j.ok) throw new Error(`Telegram a refusé le message : ${j.description}`);
}

// Envoie une image avec sa légende. Si l'image n'a pas pu être créée ou est refusée, envoie le texte seul.
async function envoyerPhoto(fabriquerSvg, legende) {
  let image = null;
  try { image = G.png(fabriquerSvg()); } catch (e) { console.error(`Image non créée : ${e.message}`); }
  if (!image || legende.length > 1024) return envoyer(legende);
  const f = new FormData();
  f.append('chat_id', process.env.TELEGRAM_CHAT_ID); f.append('caption', legende); f.append('parse_mode', 'HTML');
  f.append('photo', new Blob([image], { type: 'image/png' }), 'graphique.png');
  const r = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/sendPhoto`, { method: 'POST', body: f });
  const j = await r.json(); if (!j.ok) { console.error(`Photo refusée (${j.description}), envoi du texte.`); return envoyer(legende); }
}

// Regroupe les nouveaux événements d'un actif dans un seul message : le graphique du moment + les textes en légende
function messagesOPR(a, bars, date, evts) {
  if (!evts.length) return [];
  const msgs = [], legende = [];
  for (const e of evts) {
    if ([...legende, e.texte].join('\n\n').length > 1000 && legende.length) { msgs.push({ cles: [], texte: legende.join('\n\n') }); legende.length = 0; }
    legende.push(e.texte);
  }
  msgs.push({ cles: [], texte: legende.join('\n\n'), image: () => G.svgOPR(a, bars, date) });
  msgs[msgs.length - 1].cles = evts.map((e) => e.cle);
  return msgs;
}

async function principal() {
  const manquants = ['TWELVE_DATA_KEY', 'TELEGRAM_TOKEN', 'TELEGRAM_CHAT_ID'].filter((v) => !process.env[v]);
  if (manquants.length) { // pas encore configuré : on attend sans échouer (sauf lors d'un test manuel)
    if (process.env.TEST === 'true') throw new Error(`Secret manquant dans GitHub : ${manquants.join(', ')}`);
    console.log(`Alertes en attente de configuration (secrets manquants : ${manquants.join(', ')}).`); return;
  }
  const maintenant = M.heureLocale(Math.floor(Date.now() / 1000)), date = maintenant.date;
  let etat = { envoyes: [] }; try { etat = JSON.parse(fs.readFileSync(FICHIER_ETAT, 'utf8')); } catch { /* première exécution */ }
  const deja = new Set(etat.envoyes.filter((k) => k.startsWith(date)));
  const test = process.env.TEST === 'true';

  const donnees = {};
  for (const [i, a] of ACTIFS.entries()) { donnees[a.cle] = await chargerActif(a, process.env.TWELVE_DATA_KEY); if (i < ACTIFS.length - 1) await new Promise((r) => setTimeout(r, 1500)); }

  const messages = [];
  if (test) messages.push({ cles: [], texte: '✅ <b>Alertes du bureau de trading branchées.</b> Tu recevras le check-up à 16h45 puis les étapes de l’OPR (rectangle, cassure, signal, TP et stop), avec un graphique à chaque fois, du lundi au vendredi.' });
  if ((maintenant.min >= CHECKUP && !deja.has(`${date}:checkup`)) || test) messages.push({ cles: test ? [] : [`${date}:checkup`], texte: resumeCheckup(donnees, date), image: () => G.svgCheckup(ACTIFS, donnees, date) });
  for (const a of ACTIFS.filter((x) => x.opr)) {
    const d = donnees[a.cle]; if (!d.bars || !d.bars.length) continue;
    const ouvert = M.heureLocale(d.bars[d.bars.length - 1][0]).date === date; // marché déjà ouvert aujourd'hui ?
    const msgs = ouvert ? messagesOPR(a, d.bars, date, evenementsOPR(a, d.bars, date, deja)) : [];
    if (test && !msgs.length) { // aperçu : graphique de la dernière séance disponible
      const derniere = M.seances(d.bars).pop();
      if (derniere) messages.push({ cles: [], texte: `🖼 <b>${a.nom}</b> · aperçu du graphique OPR (séance du ${derniere.split('-').reverse().join('/')}).`, image: () => G.svgOPR(a, d.bars, derniere) });
    }
    messages.push(...msgs);
  }
  for (const m of messages) { if (m.image) await envoyerPhoto(m.image, m.texte); else await envoyer(m.texte); m.cles.forEach((k) => deja.add(k)); }
  fs.writeFileSync(FICHIER_ETAT, JSON.stringify({ envoyes: [...deja] }));
  console.log(`${date} ${M.texteHeure(maintenant.min)} : ${messages.length} message(s) envoyé(s).`);
}

if (require.main === module) principal().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { evenementsOPR, messagesOPR, resumeCheckup, ACTIFS, principal };
