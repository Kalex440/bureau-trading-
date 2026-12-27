// Récupère le calendrier de la semaine (et de la semaine prochaine si publié) et l'ajoute à news/calendrier.json.
const fs = require('fs'), path = require('path'), C = require('./calendrier.js');
const FICHIER = path.join(__dirname, 'calendrier.json');
const FLUX = ['https://nfs.faireconomy.media/ff_calendar_thisweek.json', 'https://nfs.faireconomy.media/ff_calendar_nextweek.json'];
(async () => {
  let cal = { evenements: [] }; try { cal = JSON.parse(fs.readFileSync(FICHIER, 'utf8')); } catch { /* premier lancement */ }
  let nouveaux = [], debutSemaine = null;
  for (const url of FLUX) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'bureau-trading (calendrier perso)' } });
      if (!r.ok) { console.log(`${url} : ${r.status}`); continue; }
      const l = (await r.json()).map(C.normaliser).filter(Boolean);
      if (l.length && url.includes('thisweek')) debutSemaine = Math.min(...l.map((e) => e.t));
      nouveaux = nouveaux.concat(l); console.log(`${url} : ${l.length} annonces`);
    } catch (e) { console.log(`${url} : ${e.message}`); }
  }
  if (!nouveaux.length) { console.log('Rien de nouveau.'); return; }
  const evenements = C.fusionner(cal.evenements, nouveaux).filter((e) => e.impact >= 2 || e.impact === 0); // fort et moyen impact, jours fériés
  const debut = Math.min(cal.debut || Infinity, debutSemaine || Infinity, evenements[0].t);
  const fin = Math.max(cal.fin || 0, ...nouveaux.map((e) => e.t));
  fs.writeFileSync(FICHIER, JSON.stringify({ maj: new Date().toISOString(), source: 'Forex Factory (flux public)', debut, fin, evenements }));
  console.log(`${evenements.length} annonces gardées, du ${new Date(debut * 1000).toISOString().slice(0, 10)} au ${new Date(fin * 1000).toISOString().slice(0, 10)}.`);
})();
