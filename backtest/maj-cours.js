// Télécharge les bougies de 15 min (Yahoo Finance, 60 derniers jours) et les ajoute à l'historique de backtest/cours/.
// Chaque lancement allonge l'historique : les anciennes bougies sont gardées. Lancé chaque samedi par .github/workflows/cours.yml.
// À la main : node backtest/maj-cours.js [dossier contenant EURUSD.json, etc. déjà téléchargés]
const fs = require('fs'), path = require('path');
const DOSSIER = path.join(__dirname, 'cours');
const ACTIFS = {
  US30: { y: 'YM=F', nom: 'US30 · Dow Jones', dec: 0, source: 'Yahoo Finance, contrat à terme YM=F' },
  US100: { y: 'NQ=F', nom: 'US100 · Nasdaq', dec: 2, source: 'Yahoo Finance, contrat à terme NQ=F' },
  EURUSD: { y: 'EURUSD=X', nom: 'EURUSD · Euro / Dollar', dec: 5, source: 'Yahoo Finance, cours interbancaire' },
  USDCAD: { y: 'CAD=X', nom: 'USDCAD · Dollar US / Canadien', dec: 5, source: 'Yahoo Finance, cours interbancaire' },
  USDJPY: { y: 'JPY=X', nom: 'USDJPY · Dollar / Yen', dec: 3, source: 'Yahoo Finance, cours interbancaire' },
};
// Réponse Yahoo → [[t, o, h, l, c]…] : seulement les bougies complètes, alignées sur 15 min et déjà clôturées
function lireYahoo(j, dec, maintenant = Date.now() / 1000) {
  const r = j && j.chart && j.chart.result && j.chart.result[0]; if (!r || !r.timestamp) throw new Error('Réponse sans bougies');
  const q = r.indicators.quote[0], a = (x) => +x.toFixed(dec), out = [];
  r.timestamp.forEach((t, i) => {
    const b = [q.open[i], q.high[i], q.low[i], q.close[i]];
    if (t % 900 || t + 900 > maintenant || b.some((x) => !Number.isFinite(x) || x <= 0)) return;
    out.push([t, a(b[0]), a(Math.max(...b)), a(Math.min(...b)), a(b[3])]);
  });
  return out;
}
function fusionner(anciennes, nouvelles) { const m = new Map(); [...anciennes, ...nouvelles].forEach((b) => m.set(b[0], b)); return [...m.values()].sort((x, y) => x[0] - y[0]); }
async function principal() {
  let ok = 0; fs.mkdirSync(DOSSIER, { recursive: true });
  for (const [cle, a] of Object.entries(ACTIFS)) {
    try {
      let j;
      if (process.argv[2]) j = JSON.parse(fs.readFileSync(path.join(process.argv[2], `${cle}.json`), 'utf8'));
      else {
        const rep = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(a.y)}?interval=15m&range=60d`, { headers: { 'user-agent': 'Mozilla/5.0 (bureau-trading, GitHub Actions)' } });
        if (!rep.ok) throw new Error(`Yahoo a répondu ${rep.status}`); j = await rep.json();
      }
      const f = path.join(DOSSIER, `${cle}.json`), avant = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).bars : [];
      const bars = fusionner(avant, lireYahoo(j, a.dec));
      if (bars.length < 500) throw new Error('Trop peu de bougies, fichier gardé tel quel');
      fs.writeFileSync(f, JSON.stringify({ nom: a.nom, dec: a.dec, source: a.source, bars }) + '\n');
      console.log(`${cle} : ${avant.length} → ${bars.length} bougies, jusqu'au ${new Date(bars[bars.length - 1][0] * 1000).toISOString()}`); ok++;
    } catch (e) { console.error(`${cle} : ${e.message}`); }
  }
  if (!ok) process.exit(1);
}
if (require.main === module) principal();
module.exports = { lireYahoo, fusionner, ACTIFS };
