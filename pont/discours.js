// Le Pont : discours du CEO du vendredi 20h00, devant tous les bots réunis.
// Il s'adapte à la semaine (bonne, mauvaise ou sans trade) et contient chaque semaine une leçon d'éducation financière.
// Fonctions pures, testées dans tests/discours.test.js.
(function (racine) {
  // Numéro de semaine ISO (lundi = premier jour) et lundi 0h de la semaine, en heure locale
  function semaineISO(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const j = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - j);
    const debutAnnee = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - debutAnnee) / 864e5 + 1) / 7);
  }
  function lundi(d) { const l = new Date(d); l.setHours(0, 0, 0, 0); l.setDate(l.getDate() - ((l.getDay() + 6) % 7)); return l; }

  // Bilan de la semaine à partir du journal de la salle de backtest (entrées { id: horodatage, r: résultat en R })
  function bilanSemaine(journal, maintenant = new Date()) {
    const debut = lundi(maintenant).getTime();
    const t = (journal || []).filter((e) => e && typeof e.r === 'number' && e.id >= debut && e.id <= maintenant.getTime());
    const total = Math.round(t.reduce((s, e) => s + e.r, 0) * 100) / 100;
    return { n: t.length, gagnants: t.filter((e) => e.r > 0).length, perdants: t.filter((e) => e.r < 0).length, totalR: total, meilleur: t.length ? Math.max(...t.map((e) => e.r)) : 0 };
  }

  const nb = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  const signeR = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${nb(Math.abs(x))} R`;

  // Leçons d'éducation financière, une par semaine (rotation)
  const LECONS = [
    { titre: 'La règle du 1 %', texte: ['Leçon du jour : la règle du 1 %.', 'Ne risquez jamais plus de 1 % de votre capital sur un seul trade.', 'Avec cette règle, dix pertes d’affilée ne coûtent qu’environ 9,6 % du compte : vous êtes blessés, mais encore dans la partie.', 'À 10 % par trade, les mêmes dix pertes en emportent plus de 65 %.', 'On ne devient pas rentable en gagnant gros, on le devient en restant en vie assez longtemps.'] },
    { titre: 'Les mathématiques du drawdown', texte: ['Leçon du jour : les mathématiques de la perte.', 'Perdez 10 %, et il vous faut 11 % pour revenir à zéro.', 'Perdez 25 %, il vous faut 33 %. Perdez 50 %, il vous faut doubler le compte, soit plus 100 %.', 'Plus le trou est profond, plus il est dur d’en sortir.', 'C’est pour ça que la première mission d’un trader n’est pas de gagner : c’est de protéger son capital.'] },
    { titre: 'L’espérance de gain', texte: ['Leçon du jour : l’espérance.', 'Une stratégie se juge sur une formule simple : taux de réussite multiplié par le gain moyen, moins taux d’échec multiplié par la perte moyenne.', 'Exemple : vous gagnez 40 % du temps avec un gain de 2 R, et vous perdez 60 % du temps avec une perte de 1 R.', 'Ça donne 0,4 fois 2, moins 0,6 fois 1 : plus 0,2 R par trade en moyenne.', 'On peut avoir tort plus d’une fois sur deux et gagner quand même. Ce qui compte, c’est le rapport entre les gains et les pertes.'] },
    { titre: 'Les intérêts composés', texte: ['Leçon du jour : les intérêts composés.', 'Mille euros placés à 7 % par an deviennent environ 1 970 euros en dix ans, et environ 3 870 euros en vingt ans, sans rien ajouter.', 'La règle de 72 donne le temps qu’il faut pour doubler : 72 divisé par le taux. À 7 %, il faut un peu plus de dix ans.', 'Le temps est votre meilleur allié, à condition de commencer tôt et de ne pas tout perdre en route.', 'Petit et régulier bat grand et occasionnel.'] },
    { titre: 'L’effet de levier', texte: ['Leçon du jour : l’effet de levier.', 'Le levier ne change pas votre analyse, il multiplie ses conséquences.', 'Avec un levier de 30 utilisé en entier, un mouvement de 1 % contre vous efface 30 % du capital.', 'Méfiez-vous des plateformes qui promettent un levier de 1 000 : c’est un accélérateur de ruine, pas un cadeau.', 'Le bon levier, c’est celui qui respecte votre règle de risque par trade.'] },
    { titre: 'Le fonds d’urgence', texte: ['Leçon du jour : le fonds d’urgence.', 'Avant d’investir ou de trader, mettez de côté trois à six mois de dépenses sur un compte disponible.', 'Ce matelas évite de vendre au pire moment, ou de trader sous pression parce qu’une facture tombe.', 'On ne trade bien qu’avec de l’argent dont on n’a pas besoin pour vivre.', 'La sérénité financière, c’est aussi un avantage sur le marché.'] },
    { titre: 'L’inflation', texte: ['Leçon du jour : l’inflation.', 'Avec 2 % d’inflation par an, mille euros qui dorment perdent environ 18 % de pouvoir d’achat en dix ans.', 'Ne rien faire de son argent, c’est déjà prendre une décision, et elle coûte.', 'L’objectif minimum d’un placement, c’est de battre l’inflation.', 'Mais chercher à battre l’inflation ne justifie jamais de prendre des risques que l’on ne comprend pas.'] },
    { titre: 'La corrélation', texte: ['Leçon du jour : la corrélation.', 'EUR/USD, USD/CAD et USD/JPY ont un point commun : le dollar.', 'Trois trades qui parient tous sur un dollar plus faible, ce ne sont pas trois trades : c’est un seul gros pari, trois fois plus lourd.', 'Avant d’ajouter une position, demandez-vous si elle dépend de la même chose que les autres.', 'Additionnez votre risque par devise, pas seulement par trade.'] },
    { titre: 'Le journal de trading', texte: ['Leçon du jour : le journal de trading.', 'Notez chaque trade : la raison de l’entrée, l’émotion du moment, et le résultat en R.', 'Au bout de trente trades, le journal dit ce que la mémoire cache, comme les heures où l’on perd, ou les setups que l’on force.', 'On ne progresse que sur ce que l’on mesure.', 'La salle de backtest de ce bureau garde votre journal : servez-vous-en.'] },
    { titre: 'Le revenge trading', texte: ['Leçon du jour : le revenge trading.', 'Après une perte, l’envie de « se refaire » tout de suite est l’une des plus coûteuses du métier.', 'Fixez-vous une règle simple : après deux pertes d’affilée, on ferme la plateforme pour la journée.', 'Le marché sera encore là demain. Le capital, pas forcément, si l’on trade en colère.', 'Un stop journalier protège le compte contre la personne la plus dangereuse pour lui : soi-même, un mauvais jour.'] },
    { titre: 'Les règles de la propfirm', texte: ['Leçon du jour : les règles de la propfirm.', 'Un compte financé se perd rarement sur un mauvais trade : il se perd sur une règle oubliée.', 'Connaissez par cœur la perte maximale journalière et la perte maximale totale, et gardez une marge de sécurité en dessous.', 'Si la limite du jour est de 5 %, arrêtez-vous bien avant, par exemple à 3 %.', 'Le premier objectif avec une propfirm, c’est de durer. Les profits viennent de la durée.'] },
    { titre: 'Se payer en premier', texte: ['Leçon du jour : se payer en premier.', 'Dès que le salaire arrive, mettez de côté une part fixe, même petite, avant toute autre dépense.', 'Un virement automatique de 10 % le jour de la paie fait plus pour un patrimoine que les meilleures intentions de fin de mois.', 'Ce qu’on ne voit pas sur son compte courant, on ne le dépense pas.', 'La richesse se construit avec des habitudes, pas avec des coups.'] },
    { titre: 'Les frais', texte: ['Leçon du jour : les frais.', 'Spread, commission, swap de nuit : chaque trade a un coût, gagnant ou perdant.', 'Plus on trade souvent, plus ces petits frais pèsent sur le résultat final.', 'Avant de multiplier les entrées, calculez ce que vos frais coûtent sur un mois.', 'Parfois, la meilleure façon d’améliorer ses résultats, c’est de trader moins, mais mieux.'] },
    { titre: 'La taille de position', texte: ['Leçon du jour : calculer sa taille de position.', 'La formule : nombre de lots égale risque en argent, divisé par la distance du stop en pips multipliée par la valeur du pip.', 'Exemple : vous acceptez de risquer 50 dollars, le stop est à 25 pips, et un lot vaut 10 dollars par pip.', 'Ça donne 50 divisé par 250 : 0,2 lot.', 'C’est le stop qui décide de la taille de la position, jamais l’envie de gagner plus.'] },
    { titre: 'La taille de l’échantillon', texte: ['Leçon du jour : la taille de l’échantillon.', 'Trois pertes d’affilée ne prouvent pas qu’une stratégie est mauvaise. Trois gains d’affilée ne prouvent pas qu’elle est bonne.', 'Il faut au moins trente trades, idéalement cent, pour commencer à juger un setup.', 'Changer de méthode à chaque mauvaise série, c’est la garantie de ne jamais savoir ce qui marche.', 'Soyez patients avec vos statistiques, et exigeants avec votre discipline.'] },
    { titre: 'Les dettes chères', texte: ['Leçon du jour : les dettes chères.', 'Rembourser un crédit à la consommation à 18 %, c’est comme obtenir un rendement garanti de 18 %.', 'Aucun placement sérieux ne promet ça sans risque.', 'Avant de chercher à faire fructifier son argent, il faut éliminer les dettes qui coûtent plus cher que ce qu’on pourrait gagner.', 'Et on ne trade jamais avec de l’argent emprunté.'] },
    { titre: 'Reconnaître une arnaque', texte: ['Leçon du jour : reconnaître une arnaque.', 'Gains garantis, levier énorme, dépôts uniquement en crypto, robot miracle qui ne perd jamais : ce sont des signaux d’alarme.', 'Avant de confier de l’argent à une plateforme, vérifiez qu’elle est régulée, et consultez la liste noire de l’AMF.', 'Si quelqu’un avait vraiment une machine à gagner, il ne vous la vendrait pas.', 'Le meilleur investissement reste votre propre compétence.'] },
    { titre: 'Investir et trader', texte: ['Leçon du jour : investir n’est pas trader.', 'Le trading cherche à profiter de mouvements à court terme. L’investissement mise sur la croissance d’actifs sur des années.', 'Beaucoup de particuliers construisent leur patrimoine avec des placements diversifiés et réguliers, sans trader du tout.', 'Les deux peuvent cohabiter : une base solide à long terme, et une petite part pour le trading que l’on maîtrise.', 'Ne mettez jamais tout votre avenir sur un seul écran.'] },
  ];

  function choisir(liste, graine) { return liste[((graine % liste.length) + liste.length) % liste.length]; }

  // Discours complet : tableau de phrases, dans l'ordre. infos = { semaine, bilan, botsPnl (simulé, facultatif) }
  function discours({ semaine, bilan, botsPnl } = {}) {
    const b = bilan || { n: 0, gagnants: 0, perdants: 0, totalR: 0, meilleur: 0 };
    const s = semaine || 1, lecon = choisir(LECONS, s);
    const phrases = [];
    phrases.push(choisir(['Mesdames et messieurs les bots, tout le monde sur le pont !', 'Tout le monde sur le pont ! Écrans en veille, regardez-moi.', 'Le bureau au complet, sur le pont ! Merci d’être là.'], s));
    phrases.push(`Semaine ${s} : c’est l’heure du bilan.`);
    if (b.n === 0) {
      phrases.push('Cette semaine, aucun trade n’a été noté dans la salle de backtest.');
      phrases.push(choisir(['Ne pas trader, c’est aussi une position. Mais un trader qui ne s’entraîne pas ne progresse pas.', 'Le marché récompense la préparation. La semaine prochaine, on rejoue au moins trois séances en salle de backtest.'], s));
    } else if (b.totalR > 0) {
      phrases.push(`En salle de backtest : ${b.n} trade${b.n > 1 ? 's' : ''}, ${b.gagnants} gagnant${b.gagnants > 1 ? 's' : ''}, pour un total de ${signeR(b.totalR)}.`);
      phrases.push(choisir(['Bravo. Une belle semaine, et elle est méritée.', 'Belle semaine ! Vous avez suivi le plan, et le plan a payé.', 'Une semaine dans le vert. Savourez, mais ne vous enflammez pas.'], s));
      phrases.push('Retenez ceci : une bonne semaine n’autorise pas à doubler la taille des positions. Ce qui a marché, c’est la discipline : gardez-la.');
    } else if (b.totalR < 0) {
      phrases.push(`En salle de backtest : ${b.n} trade${b.n > 1 ? 's' : ''}, ${b.perdants} perdant${b.perdants > 1 ? 's' : ''}, pour un total de ${signeR(b.totalR)}.`);
      phrases.push(choisir(['Une semaine difficile. Personne ici ne baisse la tête pour autant.', 'Oui, la semaine est dans le rouge. Et alors ? Les meilleurs traders du monde ont des semaines rouges.', 'Semaine compliquée. C’est précisément dans ces semaines-là qu’on construit un trader.'], s));
      phrases.push('Une perte contrôlée n’est pas un échec, c’est le prix du métier. Relisez votre journal, gardez des positions petites, et revenez lundi avec un plan.');
    } else {
      phrases.push(`En salle de backtest : ${b.n} trade${b.n > 1 ? 's' : ''}, pour un résultat à l’équilibre.`);
      phrases.push('Une semaine neutre, c’est une semaine où le capital a été protégé. C’est déjà une victoire.');
    }
    if (typeof botsPnl === 'number' && Math.abs(botsPnl) >= 0.01) phrases.push(`Côté bureau, nos bots affichent ${botsPnl >= 0 ? '+' : '−'}${nb(Math.abs(botsPnl))} dollars fictifs sur la séance. Simulé, mais la leçon est la même.`);
    phrases.push(...lecon.texte);
    phrases.push(choisir(['Allez, repos ce week-end. Lundi, on revient frais, préparés, et disciplinés.', 'Le week-end, on recharge les batteries. Lundi, même plan, même discipline.', 'Profitez du week-end. Le marché rouvre dimanche soir, et nous serons prêts.'], s));
    phrases.push('Rappel : ce bureau est un simulateur. Rien de tout cela n’est un conseil financier, et chaque décision vous appartient.');
    return { phrases, lecon: lecon.titre };
  }

  // Prochain vendredi 20h00 (heure locale), et dit si la réunion est en cours (de 20h00 à 20h30)
  function prochaineReunion(d = new Date()) {
    const v = new Date(d); v.setHours(20, 0, 0, 0); v.setDate(v.getDate() + ((5 - v.getDay() + 7) % 7));
    const enCours = d.getDay() === 5 && d >= v && d - v < 30 * 60000;
    if (!enCours && v <= d) v.setDate(v.getDate() + 7);
    return { date: v, enCours };
  }

  const api = { semaineISO, lundi, bilanSemaine, discours, prochaineReunion, LECONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.Pont = api;
})(typeof window !== 'undefined' ? window : globalThis);
