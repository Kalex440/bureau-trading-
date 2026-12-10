# Bureau de trading

Bureau de trading en 3D : des bots (simulés) tradent le forex et les indices, avec un rapport détaillé par bot.

En ligne : https://kalex440.github.io/bureau-trading-/

Simulation : cours, trades et résultats fictifs. Pas un conseil financier.

## Salle de backtest

Bouton « Salle de backtest » en haut du bureau (ou adresse `#backtest`) : rejoue de vraies bougies de 15 min une par une, sans montrer la suite, pour prendre ses positions comme en direct.

- Données fournies : contrats à terme Dow Jones (YM) et Nasdaq 100 (NQ), Yahoo Finance, du 11/11 au 10/12/2026 (`backtest/donnees.js`).
- Import d'un export MT5 (date, heure, ouverture, plus haut, plus bas, clôture) pour travailler sur les prix exacts du courtier.
- Ordres avec gestion OPR (TP1 1R moitié + stop à l'entrée, TP2 2R) ou objectif unique, journal et statistiques en R, export CSV.
- Tests du moteur : `node --test tests/moteur.test.js`
