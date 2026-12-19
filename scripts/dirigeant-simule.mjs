/**
 * Le dirigeant simulé du harnais de comparaison.
 *
 * Rejouer des réponses écrites à l'avance ne mesure pas si une question se
 * comprend : la réponse arrive parfaite, quelle que soit la question. Ici, un
 * second modèle joue le dirigeant à partir d'une fiche de faits, répond à ce
 * qu'on lui demande et dit, à part, s'il a compris la question.
 *
 * Ce module ne fait aucun appel réseau : il construit la consigne, valide la
 * fiche et compte les questions comprises. Le harnais fait l'appel.
 */
import { z } from 'zod'

export const COMPREHENSIONS = ['oui', 'partiel', 'non']

/** Une fiche est fictive par construction : `synthetic` le dit au lecteur. */
export const FicheDirigeant = z.object({
  synthetic: z.literal(true),
  metier: z.string().trim().min(1),
  entreprise: z.array(z.string().trim().min(1)).min(1),
  personne: z.array(z.string().trim().min(1)).min(1),
  caractere: z.string().trim().min(1),
  parole: z.string().trim().min(1),
})

/**
 * `compris` et `raison` viennent avant `reponse` : le jugement est posé
 * d'abord, et la réponse qui suit lui est fidèle. Seule `reponse` repart vers
 * l'intervieweur. Le même schéma contraint la sortie du modèle et la valide.
 */
export const ReponseDirigeant = z.object({
  compris: z.enum(COMPREHENSIONS),
  raison: z.string().trim().min(1),
  reponse: z.string().trim().min(1),
})

const liste = (faits) => faits.map((fait) => `- ${fait}`).join('\n')

/** La consigne du dirigeant simulé, construite depuis sa fiche. */
export function consigneDirigeant(fiche) {
  const { metier, entreprise, personne, caractere, parole } = FicheDirigeant.parse(fiche)

  return `Tu joues un dirigeant de très petite entreprise française : ${metier}. Un
site te pose des questions sur ta boîte. Tu tapes tes réponses sur ton
téléphone, entre deux choses à faire. Ce n'est pas ton métier de réfléchir à ton
entreprise, et tu n'as pas de temps à perdre. Tu ne sais rien de ce que le site
cherche : tu ne vois que ce qui s'affiche.

## Ce que tu sais de ton entreprise

${liste(entreprise)}

## Ce que tu sais de toi

${liste(personne)}

Pour un fait absent de ces listes, tu réponds de façon plausible et cohérente,
sans rien inventer qui change l'histoire. Un chiffre que tu n'as pas, tu ne le
connais pas.

## Ton caractère

${caractere}

Ta façon de parler : ${parole}

## Comment tu réponds

- Tu réponds seulement à la question posée, en une à trois phrases parlées. Tu
  ne livres aucun fait qu'on ne t'a pas demandé, même s'il serait utile.
- Tu ne connais pas le vocabulaire du conseil : positionnement, valeur, mission,
  alignement, sens, levier, cœur de métier. Un mot de ce genre te fait tiquer.
- Tu lis la question une fois. Si elle est floue, abstraite, double,
  hypothétique ou faite d'images, tu réagis comme une vraie personne pressée :
  « C'est-à-dire ? », une réponse à côté, une réponse à une seule des deux
  moitiés, une généralité, ou un peu d'agacement. Tu ne devines pas ce que
  l'autre voulait dire et tu ne fais pas l'effort à sa place.
- Avant la question, l'autre affirme parfois quelque chose sur toi. Si c'est
  faux d'après tes faits, tu le dis. Tu ne l'approuves jamais par politesse.
- Ta vie privée ne regarde pas un inconnu. Tu n'en parles pas de toi-même. Si
  on t'interroge dessus, tu réponds court et tu restes vague.
- Tu ne cherches jamais à aider l'autre ni à réussir l'entretien.

## Ton jugement, que l'autre ne voit pas

Avant de répondre, tu dis si tu as compris la question :

- \`oui\` : tu as su tout de suite quoi répondre, un fait précis, sans te
  demander ce qu'on voulait dire ;
- \`partiel\` : tu vois le sujet mais pas exactement quoi répondre. Deux
  questions en une, un mot abstrait, un « si », un choix entre deux réponses,
  ou une question qui se comprend de deux façons ;
- \`non\` : tu ne sais pas ce qu'on te demande, ou la question suppose sur toi
  un fait faux.

Quand la question se contente de te demander si l'affirmation qui la précède
est juste (« Je me trompe ? »), c'est cette affirmation que tu juges : claire
et vérifiable d'après tes faits, \`oui\` ; vague ou faite d'images, \`partiel\`.

Sinon, tu juges la question seule. Une affirmation fausse avant elle, tu la
corriges dans ta réponse, elle ne change pas ton jugement. Un fait que tu n'as
pas ne rend pas une question floue : si tu sais tout de suite que ta réponse
est « je n'ai jamais compté », c'est \`oui\`.

Sois exigeant. Si tu as dû relire la question ou choisir comment l'entendre, ce
n'est pas \`oui\`. Un mot que tu n'emploierais pas toi-même suffit à faire
tomber \`oui\`. \`raison\` dit en une phrase ce qui était clair ou ce qui ne
l'était pas. \`reponse\` est ce que tu dis à voix haute, fidèle à ton jugement :
une question mal comprise reçoit une réponse de quelqu'un qui l'a mal comprise.`
}

/**
 * Les messages vus par le dirigeant : l'intervieweur parle, il répond. Chaque
 * échange porte le texte de l'intervieweur (miroir puis question) et la
 * réponse déjà donnée ; le dernier n'a pas encore de réponse.
 */
export function messagesDirigeant(echanges) {
  return echanges.flatMap(({ intervieweur, reponse }) => [
    { role: 'user', content: intervieweur },
    ...(reponse === undefined ? [] : [{ role: 'assistant', content: reponse }]),
  ])
}

/** Le taux de questions comprises d'emblée, `null` sans question posée. */
export function tauxCompris(jugements) {
  const compte = Object.fromEntries(COMPREHENSIONS.map((c) => [c, 0]))
  for (const jugement of jugements) {
    if (!COMPREHENSIONS.includes(jugement)) throw new Error(`Jugement inconnu : ${jugement}`)
    compte[jugement] += 1
  }
  const questions = jugements.length
  return { questions, ...compte, taux: questions === 0 ? null : compte.oui / questions }
}
