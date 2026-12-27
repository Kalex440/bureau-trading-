// Récupère l'écart de taux US 10 ans − 2 ans (série FRED T10Y2Y, quotidienne, en points de %) et le garde dans data/taux.json.
// Lancé chaque jour par .github/workflows/taux.yml. Utilisable aussi à la main : node data/maj-taux.js [fichier.csv]
const fs = require('fs'), path = require('path');
const SORTIE = path.join(__dirname, 'taux.json');
function lireCsv(texte) {
  return texte.trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).filter(([d, v]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && v && v !== '.' && Number.isFinite(+v)).map(([d, v]) => [d, Math.round(+v * 100) / 100]);
}
async function principal() {
  let texte;
  if (process.argv[2]) texte = fs.readFileSync(process.argv[2], 'utf8');
  else {
    const debut = new Date(Date.now() - 800 * 864e5).toISOString().slice(0, 10);
    const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=T10Y2Y&cosd=${debut}`, { headers: { 'user-agent': 'bureau-trading (GitHub Actions)' } });
    if (!r.ok) throw new Error(`FRED a répondu ${r.status}`);
    texte = await r.text();
  }
  const valeurs = lireCsv(texte);
  if (valeurs.length < 20) throw new Error('Trop peu de valeurs reçues, fichier gardé tel quel');
  fs.writeFileSync(SORTIE, JSON.stringify({ serie: 'T10Y2Y', nom: 'Écart de taux US 10 ans − 2 ans (%)', source: 'FRED, Federal Reserve Bank of St. Louis', maj: new Date().toISOString(), valeurs }) + '\n');
  console.log(`${valeurs.length} valeurs, dernière : ${valeurs[valeurs.length - 1].join(' → ')}`);
}
if (require.main === module) principal().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { lireCsv };
