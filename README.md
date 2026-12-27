# Bureau de trading

Bureau de trading en 3D : des bots (simulés) tradent le forex, les indices et la crypto, avec un rapport détaillé par bot.

L'immeuble : rez-de-chaussée (salles de backtest et d'analyse, cliquables), étage 01 forex, étage 02 indices et or, étage 03 crypto (BTC, ETH, SOL, XRP), reliés par un ascenseur. À l'ouverture on voit tout l'immeuble ; un clic sur un étage (dans l'immeuble ou dans le menu) l'isole et les autres s'effacent ; bouton « Voir tout l'immeuble » pour revenir. À chaque niveau, les mascottes : l'ours et le taureau face à face sous la pancarte « Bear markets can't scare the bullish ».

## Cours réels

Les bots et leurs trades restent simulés, mais leurs prix suivent le vrai marché quand une source est branchée (ligne « Cours » à gauche) :

- Crypto (étage 03) : Binance, sans clé (CoinGecko en secours), toutes les 10 s.
- Forex (étage 01) et or (étage 02) : Twelve Data, avec la clé gratuite saisie dans la salle d'analyse (même clé), toutes les 3 min, seulement pour l'étage affiché, quand l'onglet est visible et le marché ouvert, pour rester dans les 800 requêtes par jour de l'offre gratuite.
- US30, US100, US500, GER40 : l'offre gratuite de Twelve Data ne fournit pas les indices ; on suit leurs ETF (DIA, QQQ, SPY, EWG) aux heures de la bourse de New York, convertis à l'échelle de l'indice par un facteur approximatif. Lien « caler sur mon MT5 » dans la ligne Cours : on tape le prix de son courtier et le facteur est recalculé (gardé dans le navigateur).
- Un cours réel est affiché tel quel, sans bruit ni lissage.

## Horaires des marchés

`backtest/marches.js` : forex du dimanche 17h au vendredi 17h (New York), indices US et or du dimanche 18h au vendredi 17h avec pause de 17h à 18h, GER40 de 8h à 22h (Francfort) en semaine, crypto 24 h/24. Jours fériés pris en compte : 25 décembre et 1er janvier. Marché fermé : les prix sont figés, les bots attendent la réouverture et aucun cours n'est redemandé. Tests : `node --test tests/marches.test.js`

En ligne : https://kalex440.github.io/bureau-trading-/

Bots, trades et résultats fictifs. Pas un conseil financier.

## Le Pont (étage 04)

Bouton « 04 Le Pont » (ou clic sur le dernier niveau de l'immeuble) : tous les bots des trois étages, plus les deux bots OPR, se réunissent sous la balustrade et le CEO fait son discours depuis la mezzanine.

- Rendez-vous chaque vendredi à 20h00 (heure de l'appareil) : un bandeau propose de rejoindre le Pont, une fois par semaine.
- Le discours (`pont/discours.js`) : bilan de la semaine tiré du journal de la salle de backtest (nombre de trades, gagnants, total en R), un message motivant adapté (bonne semaine, semaine difficile, semaine sans trade ou à l'équilibre), puis une leçon d'éducation financière qui change chaque semaine (18 leçons : règle du 1 %, drawdown, espérance, intérêts composés, levier, fonds d'urgence, inflation, corrélation, journal, revenge trading, propfirm, épargne automatique, frais, taille de position, échantillon, dettes, arnaques, investir ou trader).
- Voix du CEO (synthèse vocale du navigateur, en français), sous-titres, texte complet, applaudissements et confettis à la fin. Réécoutable à tout moment.
- Tests : `node --test tests/discours.test.js`

## Salle de backtest

Bouton « Salle de backtest » en haut du bureau (ou adresse `#backtest`) : rejoue de vraies bougies de 15 min une par une, sans montrer la suite. Écran façon plateforme de trading.

- **Cours** (`backtest/cours/*.json`) : US30, US100, EURUSD, USDCAD, USDJPY (Yahoo Finance, depuis octobre 2026). `.github/workflows/cours.yml` ajoute la semaine chaque samedi ; à la main : `node backtest/maj-cours.js`. Import possible d'un export MT5 en M15 (gardé dans le navigateur, heure d'été gérée).
- **Séance** : du départ choisi à la clôture de New York. L'été, New York ouvre à 17h30 à La Réunion : le rectangle et le départ sont avancés d'une heure. 🎲 = séance au hasard, date cachée.
- **Ordres** : marché, limite, stop ; stop et objectifs déplaçables à la souris. Stop et objectif dans la même bougie : le stop est compté.
- **Frais** (`backtest/plan.js`) : spread, glissement, commission, réglables par actif. Les valeurs de départ sont approximatives.
- **Plan et journal** : setups avec règles écrites, résultats par setup, heure, actif, sens, jour ; périodes « Construire » (70 % des séances) et « Vérifier ».
- **Compte propfirm simulé** : limites par séance et totale, réglages figés au démarrage du compte.
- **Annonces** : calendrier réel quand il couvre la date, sinon horaires habituels et décisions de la Fed.
- **Dessins** (`backtest/outils.js`) : 19 outils, gardés par actif (`bt.dessins.v1`) ; un dessin fait plus tard dans l'historique reste caché dans les séances plus anciennes.
- Tests : `node --test tests/*.test.js` et `python3 tests/salle.py` (navigateur).

## Coupe-circuit et test de solidité (`backtest/risque.js`)

- **Coupe-circuit** : avant chaque check-up d'entrée, le CEO additionne les trades pris du jour dans le journal de Ronda. À la limite (−2 R par défaut, ou la perte max/jour de la propfirm si elle est plus stricte), il refuse le check-up jusqu'au lendemain (minuit, heure de La Réunion) et les réglages sont verrouillés. Il ne bloque pas MT5 et ne voit que les trades notés dans le journal.
- **Test de solidité** (salle de backtest) : mélange 5 000 fois l'ordre des trades et compare la pire baisse à la perte max totale de la propfirm.
- Limites réglables dans la salle de backtest, partie « Ton compte ». Tests : `node --test tests/risque.test.js`

## Salle d'analyse

Bouton « Salle d'analyse » (ou adresse `#analyse`) : le check-up de 17h45 sur de vrais cours.

- Cours en direct via Twelve Data (clé gratuite saisie dans la salle, gardée seulement dans le navigateur) : EUR/USD, USD/CAD, USD/JPY, et les ETF DIA (US30) et QQQ (US100). Sans clé : mode démo sur l'historique.
- Par actif : tendance H4 / H1 / M15 (clôture et moyennes mobiles 20/50), OPR du jour (rectangle 18h30, cassure, plan B, pullback avec rejet, stop, TP1 1R, TP2 2R), repères de la veille, volatilité, et fiabilité (règles OPR rejouées sur l'historique + journal de la salle de backtest).
- Conversion des niveaux vers les prix MT5 en tapant le prix actuel de l'indice.
- Tests : `node --test tests/checkup.test.js`

## Alertes Telegram

Tâche GitHub Actions (`.github/workflows/alertes.yml`) lancée du lundi au vendredi à 16h45 (check-up) puis toutes les 15 min de 17h00 à 00h45, heure de La Réunion. GitHub retarde souvent ces lancements : pour l’heure pile, faire lancer la tâche par cron-job.org (voir plus bas). Elle envoie sur Telegram, avec une image à chaque fois : le check-up de 16h45 (« Point des marchés » : tableau H4/H1/M15, zone d'hier et synthèse par actif, résumé rapide, rappels et légende), puis pour US30 et US100 un graphique en bougies 15 min avec le rectangle de 18h30, la cassure, le signal OPR (entrée, stop, TP1, TP2) et la suite (✓ objectifs, ✕ stop). Le texte reste en légende. Chaque alerte n'est envoyée qu'une fois. Images : `alertes/graphique.js` (SVG converti en PNG par @resvg/resvg-js).

Secrets à créer dans Settings > Secrets and variables > Actions : `TWELVE_DATA_KEY`, `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`. Test : onglet Actions > Alertes Telegram > Run workflow.
Tests : `node --test tests/alertes.test.js`

### Envois à l'heure pile (cron-job.org)

GitHub retarde souvent les tâches planifiées de plusieurs heures. Pour recevoir le check-up à 16h45 pile, cron-job.org lance la tâche :
- clé GitHub « fine-grained », limitée au dépôt `bureau-trading-`, permission **Actions : Read and write** (à garder dans cron-job.org, jamais dans le code) ;
- requête POST vers `https://api.github.com/repos/Kalex440/bureau-trading-/actions/workflows/alertes.yml/dispatches`, en-têtes `Authorization: Bearer <clé>` et `Accept: application/vnd.github+json`, corps `{"ref":"main","inputs":{"test":"false"}}` ;
- tâche 1 : 16h45 du lundi au vendredi (fuseau Indian/Reunion) ; tâche 2 : toutes les 15 min de 17h00 à 00h45, pour l'OPR.

## Assistante et journal de trading

Bouton « ☕ Mon assistante » (ou clic sur l'assistante dans le bureau) : une discussion s'ouvre.

- Pose n’importe quelle question : Ronda répond via la fonction Supabase `tuteur` du site DCG (IA Mistral, 30 questions par jour partagées avec le panda), avec son contexte (actifs tradés, OPR, annonces du jour, journal récent). Envoie une capture d’écran de ton trade (bouton 📷, glisser-déposer ou Ctrl+V) : la lecture passe par la fonction Supabase `assistante` (`supabase/functions/assistante/index.ts`, clés IA dans les secrets du projet, 10 demandes par jour, compteur créé par `supabase/assistante.sql`). Elle utilise la connexion du site DCG (même adresse, même session). Elle remplit seule la fiche : lots, entrée, stop, TP, sortie, P&L, résultat en R, respect de la méthode OPR, observations et leçon ; le ressenti reste facultatif.

- À chaque connexion (une fois par visite), l'assistante part du coin café et pose une tasse sur « Ton bureau », avec un message d'accueil.
- Journal de trading tenu à jour (dans le navigateur, clé `journal.trading.v1`) : une fiche est créée à chaque check-up d'entrée avec le CEO (feu, % de conformité, niveaux), et les signaux OPR des 5 dernières séances sur US30 et US100 sont ajoutés et complétés avec leur issue selon les règles (vrais cours Twelve Data).
- Elle ne demande que ce qu'elle ne peut pas savoir : trade pris ou non, ressenti, résultat réel, leçon. Statistiques (réussite, total R, check-up ≥ 95 % comparé aux autres, signaux non pris) et export CSV.

## Les vrais bots (règles écrites, vrais cours)

Chaque bot applique sa règle écrite (`bots/strategies.js`) à de vraies bougies de 15 minutes :
- crypto : Binance (sans clé), environ 30 jours ;
- forex, or : Twelve Data, avec la clé enregistrée dans la salle d'analyse ;
- indices : Twelve Data via les ETF DIA (US30), QQQ (US100) et EWG (GER40), donc aux heures de New York.

Les bougies sont gardées dans le navigateur et complétées toutes les 15 minutes tant que la page est ouverte. Les positions affichées sont celles que la règle a réellement ouvertes. Le rapport de chaque bot montre sa règle, ses statistiques et ses derniers trades ; le bouton « Classement des bots » les compare. 1 R = 100 $ fictifs. Pas de spread ni de commission. Les règles « Setup 3.1 à 3.4 » sont provisoires.

## Calendrier économique (inspiré de Forex Factory et d'Investing.com)

- Tâche GitHub « Calendrier économique » (`.github/workflows/calendrier.yml`, deux fois par jour) : récupère le flux public de Forex Factory (semaine en cours et suivante) et garde les annonces d'impact fort et moyen dans `news/calendrier.json`. L'historique s'allonge semaine après semaine.
- Bouton « 📅 Calendrier » : seulement les annonces qui touchent les actifs tradés (USD, EUR, CAD, JPY pour US30, US100, EUR/USD, USD/CAD, USD/JPY) à l'heure de La Réunion, impact (🔴 fort, 🟠 moyen), prévision et précédent, compte à rebours jusqu'à la prochaine annonce forte.
- Telegram : le check-up de 16h45 liste les annonces de la soirée, et une alerte part 15 min avant chaque annonce 🔴.
- Filtre news des bots : annonces 🔴 réelles quand le calendrier couvre la date, sinon horaires types.
- 🧸 Ronda explique une annonce (bouton sur chaque ligne du calendrier) ou les annonces à venir, comme à un enfant de 5 ans : ce que ça mesure, pourquoi on la surveille, l'effet habituel si le chiffre est plus haut ou plus bas que prévu. Dans la discussion, écrire « explique les annonces » marche aussi. Utilise une des 10 demandes par jour de sa fonction Supabase.

Filtre news (activé par défaut, bouton dans le classement) : aucun bot n'ouvre de trade 15 min avant ou après les horaires habituels des annonces importantes : 8h30 et 10h00 à New York (USD, indices, or, crypto), décisions de la Fed à 14h00 et 14h30 (dates FOMC 2026-2027 dans `bots/strategies.js`), 10h00 à Francfort (EUR, GER40), 7h00 à Londres (GBP), 8h30 à Toronto (CAD), 8h50 à Tokyo (JPY). Le classement affiche le nombre de signaux évités par bot. Limite : ce sont des horaires types, pas un calendrier économique en direct (les jours sans annonce sont aussi filtrés, les annonces à d'autres heures ne le sont pas).

## Scanner, checklist OPR, niveaux clés, acheter-garder et labo OPR

- **🔎 Scanner avant-séance** (salle d'analyse, idéal vers 18h00) : pour tes 5 actifs, l'écart depuis la clôture d'hier, la position du prix par rapport à la zone d'hier, la volatilité et les tendances H4/H1/M15. Le bouton « 🧸 Ronda, pourquoi ça bouge ? » lui demande d'expliquer. Le check-up Telegram de 16h45 donne aussi l'écart et la position.
- **✅ Checklist OPR** : rectangle, cassure, pullback, rejet, tendance H1 dans le sens du trade, H4 pas contre, pas d'annonce 🔴. Elle s'affiche dans la salle d'analyse et dans le message Telegram du signal. Le message dit « SETUP VALIDE » seulement si tout est vert ; sinon « signal incomplet : tes règles disent de passer ».
- **Niveaux clés** : plus haut et plus bas d'hier, de l'avant-séance (avant 18h30), sur 52 semaines, et plus haut historique (bougies journalières Twelve Data : 1 crédit de plus par indice). Ils sont tracés sur les graphiques OPR Telegram et dans la salle d'analyse.
- **vs acheter-garder** (classement des bots) : ✅ si le bot (1 R = 1 % du compte) a gagné plus que si tu avais acheté l'actif au début de la période et attendu.
- **🧪 Labo OPR** (classement des bots et salle d'analyse) : ta règle rejouée en 12 variantes (rectangle 15 ou 30 min, TP2 à 1,5R, 2R ou 3R, avec ou sans filtre H1), classées par total de R.

## Indicateurs de la salle de backtest

Menu « Indicateurs » : liste façon TradingView, avec un œil pour afficher ou masquer chaque indicateur (réglages gardés dans le navigateur, clé `bt.indicateurs.v1`).

- SMA (20) et deux EMA (9 et 21), périodes réglables.
- Asian Session Range : plus haut et plus bas de la session de Tokyo, prolongés jusqu'à la session suivante.
- Order Block Finder : dernière bougie opposée avant une impulsion d'au moins 1,5 ATR en 3 bougies, zone gardée tant qu'aucune clôture ne la traverse (3 derniers blocs de chaque sens).
- Sessions : Tokyo, Londres et New York (heure d'été comprise), avec leur plus haut et plus bas.
- Bond Yield Spread : écart de taux US 10 ans − 2 ans (FRED, série T10Y2Y) dans un petit panneau, données dans `data/taux.json`, mises à jour chaque jour ouvré par `.github/workflows/taux.yml`.

Versions maison (`backtest/indicateurs.js`), pas le code des scripts TradingView ; tout est calculé seulement sur les bougies déjà jouées.
