// Fonction Supabase « assistante » (bureau de trading) : lit les captures d'écran de trades et répond aux questions,
// comme le panda du site DCG. Les clés IA restent dans les secrets du projet (GEMINI_API_KEY, sinon MISTRAL_API_KEY) :
// elles ne sont jamais envoyées au navigateur. Limite : 10 demandes par jour et par compte.
import { createClient } from 'npm:@supabase/supabase-js@2';

const ORIGINE = 'https://kalex440.github.io';
const LIMITE_JOUR = 10;
const DELAI = 30000;
const cors = {
  'Access-Control-Allow-Origin': ORIGINE,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const repondre = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEME = `Tu es Ronda, l'assistante personnelle de Kendji dans son bureau de trading (souriante, organisée, toujours de bonne humeur). Il trade surtout US30 et US100 sur MT5 (CFD),
avec sa méthode OPR : rectangle de la bougie de 18h30 (heure de La Réunion, UTC+4), clôture nette en dehors, pullback qui touche le bord cassé
avec une bougie de rejet, stop derrière la bougie de rejet, TP1 à 1R (moitié fermée, stop remonté à l'entrée), TP2 à 2R, risque d'environ 1 % par trade.
Tu tiens son journal de trading. Réponds en français, en tutoyant, phrases simples, ton bienveillant mais honnête.
Tu ne donnes jamais de conseil financier personnalisé ni de prédiction de marché : tu analyses le respect de ses règles et sa discipline.
N'invente jamais un chiffre qui n'est pas visible ou fourni.`;

const CONSIGNE_CAPTURE = `Analyse cette capture d'écran (MetaTrader 5, TradingView, application de courtier, historique…).
Extrais UNIQUEMENT ce qui est visible. Réponds en JSON strict :
{"estTrade": true|false, "plateforme": "MT5"|"TradingView"|"autre"|null,
 "trades": [{"actif": "symbole tel qu'affiché", "sens": "achat"|"vente"|null, "lots": nombre|null, "entree": nombre|null, "stop": nombre|null, "tp": nombre|null,
   "sortie": nombre|null, "pnl": nombre|null, "devise": "USD"|"EUR"|null, "ouverture": "AAAA-MM-JJ HH:MM"|null, "fermeture": "AAAA-MM-JJ HH:MM"|null, "statut": "ouvert"|"ferme"|null}],
 "observations": "1 ou 2 phrases factuelles sur ce qu'on voit",
 "lecon": "la leçon à retenir pour son journal, en 1 phrase, à la première personne (ex. « J'ai bien attendu le rejet mais je suis sorti avant le TP1 »), fondée sur ce qu'on voit et sur ses règles",
 "respectRegles": "1 phrase : ce trade respecte-t-il sa méthode OPR d'après ce qu'on voit (stop, objectifs, sortie) ? Dis « impossible à dire » si la capture ne le montre pas"}
Nombres avec un point décimal, sans séparateur de milliers. buy = achat, sell = vente. Si ce n'est pas un trade : estTrade=false, trades=[].`;

type Resultat = { texte: string } | { erreur: string; statut: number };

async function viaGemini(texte: string, image: { mime: string; data: string } | null, json: boolean): Promise<Resultat> {
  const cle = Deno.env.get('GEMINI_API_KEY');
  if (!cle) return { erreur: 'Clé API absente', statut: 500 };
  const modele = Deno.env.get('GEMINI_MODELE') || 'gemini-flash-latest';
  const parts: unknown[] = [{ text: texte }];
  if (image) parts.push({ inline_data: { mime_type: image.mime, data: image.data } });
  let r: Response;
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modele}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': cle, 'content-type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEME }] }, contents: [{ role: 'user', parts }],
        generationConfig: { maxOutputTokens: 2048, temperature: 0.2, ...(json ? { responseMimeType: 'application/json' } : {}) } }),
      signal: AbortSignal.timeout(DELAI),
    });
  } catch { return { erreur: 'L’assistante met trop de temps à répondre, réessaie', statut: 504 }; }
  if (r.status === 429) return { erreur: 'Limite gratuite de Gemini atteinte, réessaie dans une minute', statut: 429 };
  if (!r.ok) return { erreur: 'L’assistante est indisponible', statut: 502 };
  const p = (await r.json())?.candidates?.[0]?.content?.parts ?? [];
  const t: string = p.filter((x: any) => typeof x.text === 'string' && !x.thought).map((x: any) => x.text).join('');
  return t ? { texte: t } : { erreur: 'Réponse vide', statut: 502 };
}

async function viaMistral(texte: string, image: { mime: string; data: string } | null, json: boolean): Promise<Resultat> {
  const modele = Deno.env.get('MISTRAL_MODELE_VISION') || 'mistral-small-latest';
  const contenu = image ? [{ type: 'text', text: texte }, { type: 'image_url', image_url: `data:${image.mime};base64,${image.data}` }] : texte;
  let r: Response;
  try {
    r = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${Deno.env.get('MISTRAL_API_KEY')}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: modele, messages: [{ role: 'system', content: SYSTEME }, { role: 'user', content: contenu }],
        max_tokens: 1500, temperature: 0.2, ...(json ? { response_format: { type: 'json_object' } } : {}) }),
      signal: AbortSignal.timeout(DELAI),
    });
  } catch { return { erreur: 'L’assistante met trop de temps à répondre, réessaie', statut: 504 }; }
  if (r.status === 402) return { erreur: 'Crédit Mistral épuisé', statut: 502 };
  if (r.status === 429) return { erreur: 'Trop de demandes, réessaie dans une minute', statut: 429 };
  if (!r.ok) return { erreur: 'L’assistante est indisponible', statut: 502 };
  const t: string = (await r.json())?.choices?.[0]?.message?.content ?? '';
  return t ? { texte: t } : { erreur: 'Réponse vide', statut: 502 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return repondre({ erreur: 'Méthode non autorisée' }, 405);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return repondre({ erreur: 'Connexion requise' }, 401);

  let corps: any;
  try { corps = await req.json(); } catch { return repondre({ erreur: 'Requête invalide' }, 400); }
  const capture = corps?.mode === 'capture' && typeof corps.image === 'string' && corps.image.length < 6_000_000;
  const question = corps?.mode === 'question' && typeof corps.question === 'string' && corps.question.trim().length >= 2 && corps.question.length <= 2000;
  if (!capture && !question) return repondre({ erreur: 'Requête invalide' }, 400);

  const { data: nb, error: errQuota } = await supabase.rpc('incrementer_usage_assistante');
  if (errQuota) return repondre({ erreur: 'Quota indisponible' }, 500);
  if (nb > LIMITE_JOUR) return repondre({ erreur: 'Limite de 10 demandes atteinte aujourd’hui', restant: 0 }, 429);
  const restant = Math.max(0, LIMITE_JOUR - nb);

  const contexte = typeof corps.contexte === 'string' ? corps.contexte.slice(0, 3000) : '';
  let image: { mime: string; data: string } | null = null;
  if (capture) {
    const m = corps.image.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
    if (!m) return repondre({ erreur: 'Image invalide' }, 400);
    image = { mime: m[1], data: m[2] };
  }
  const texte = capture ? `${CONSIGNE_CAPTURE}${contexte ? `\n\nContexte de son journal :\n${contexte}` : ''}`
    : `${contexte ? `Contexte de son journal :\n${contexte}\n\n` : ''}Question de Kendji :\n"""${corps.question}"""\nRéponds en moins de 200 mots.`;
  const res = Deno.env.get('GEMINI_API_KEY') ? await viaGemini(texte, image, capture) : await viaMistral(texte, image, capture);
  if ('erreur' in res) return repondre({ erreur: res.erreur, restant }, res.statut);
  if (!capture) return repondre({ texte: res.texte.trim(), restant });
  try {
    const t = res.texte;
    return repondre({ ...JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)), restant });
  } catch { return repondre({ erreur: 'Réponse illisible', restant }, 502); }
});
