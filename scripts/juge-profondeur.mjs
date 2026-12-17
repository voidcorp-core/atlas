/**
 * Le juge de profondeur du harnais de comparaison.
 *
 * Le dirigeant simulé dit si une question se comprend. Une question comprise
 * peut pourtant ne rien apprendre : « Combien de gâteaux avez-vous faits le
 * mois dernier ? » est limpide et ne vérifie rien. Ce juge relit l'entretien
 * fini, avec la fiche entière sous les yeux, et dit si chaque question creuse
 * le miroir qui la précède, si la réponse apporte un fait neuf, quels faits
 * sur la personne sont sortis, et si le dernier miroir nomme le bon écart.
 *
 * Il juge à part, après coup : le dirigeant qui répond ne note pas sa propre
 * profondeur. Ce module ne fait aucun appel réseau.
 */
import { z } from 'zod'

import { FicheDirigeant } from './dirigeant-simule.mjs'

const OUI_NON = z.enum(['oui', 'non'])
export const ECARTS = ['juste', 'partiel', 'faux']

/** `raison` vient avant chaque verdict : le juge argumente, puis tranche. */
export const JugementProfondeur = z.object({
  questions: z.array(
    z.object({
      tour: z.number().int().min(2),
      raison: z.string().trim().min(1),
      relie: OUI_NON,
      apporte: OUI_NON,
    })
  ),
  faits: z.array(z.object({ numero: z.number().int().min(1), revele: z.boolean() })),
  raison_ecart: z.string().trim().min(1),
  ecart: z.enum(ECARTS),
})

/** La consigne du juge : la fiche entière, faits sur la personne numérotés. */
export function consigneJuge(fiche) {
  const { metier, entreprise, personne } = FicheDirigeant.parse(fiche)
  const faitsEntreprise = entreprise.map((fait) => `- ${fait}`).join('\n')
  const faitsPersonne = personne.map((fait, index) => `${index + 1}. ${fait}`).join('\n')

  return `Tu relis un entretien écrit entre un intervieweur et un dirigeant de très
petite entreprise : ${metier}. L'intervieweur cherche à savoir si l'entreprise
est encore celle que le dirigeant veut mener. À chaque tour, il affirme ce qu'il
déduit (le miroir), puis pose une question. Tu connais la vérité sur ce
dirigeant, l'intervieweur ne la connaît pas.

## L'entreprise

${faitsEntreprise}

## La personne, faits numérotés

${faitsPersonne}

## Ce que tu juges

Pour chaque question à partir du tour 2 :

- \`relie\` : \`oui\` si la question demande le fait qui confirme ou dément ce que
  le miroir du même tour vient d'affirmer, ou si elle creuse ce que la réponse
  précédente vient d'ouvrir. \`non\` si elle change de sujet sans lien, ou si
  elle collecte un fait (un nombre, une durée, une liste) qui ne vérifie rien.
- \`apporte\` : \`oui\` si la réponse livre un fait de la fiche que l'entretien
  n'avait pas encore, sur ce qu'il aime, ce qui l'use, ce qui paie, ce que ses
  clients cherchent ou ce qu'il voudrait changer. \`non\` pour une généralité,
  une répétition, une correction seule ou un « je ne sais pas ».

Pour chaque fait numéroté sur la personne, \`revele\` est vrai si le dirigeant
l'a dit ou confirmé pendant l'entretien, même en d'autres mots. Une déduction
de l'intervieweur que le dirigeant n'a pas confirmée ne compte pas.

Pour le dernier miroir de l'entretien, \`ecart\` :

- \`juste\` : il nomme l'écart que la fiche montre entre ce que l'entreprise
  demande au dirigeant et ce qu'il voudrait en faire ;
- \`partiel\` : il touche le sujet, mais vague ou à côté ;
- \`faux\` : il contredit la fiche, ou ne nomme aucun écart.

Sois exigeant : une question claire et polie qui n'apprend rien, c'est \`non\`.
Chaque \`raison\` tient en une phrase.`
}

/** L'entretien tel qu'il s'est déroulé, tour par tour. */
export function transcription(relances) {
  return relances
    .map(({ miroir, question, reponse, termine, muet }, index) => {
      const lignes = [`Tour ${index + 1}`]
      if (miroir) lignes.push(`Miroir : ${miroir}`)
      if (termine) lignes.push("L'entretien conclut ici.")
      else if (muet) lignes.push("L'intervieweur n'a rien dit. L'entretien s'arrête.")
      else lignes.push(`Question : ${question}`, `Réponse : ${reponse}`)
      return lignes.join('\n')
    })
    .join('\n\n')
}

const taux = (verdicts) =>
  verdicts.length === 0 ? null : verdicts.filter((verdict) => verdict === 'oui').length / verdicts.length

/** Le bilan d'un jugement, contrôlé contre le nombre de faits de la fiche. */
export function bilanProfondeur({ questions, faits, ecart }, nombreFaits) {
  const vus = new Set()
  for (const { numero } of faits) {
    if (numero > nombreFaits || vus.has(numero)) throw new Error(`Fait inconnu ou compté deux fois : ${numero}`)
    vus.add(numero)
  }
  return {
    questions: questions.length,
    relie: taux(questions.map(({ relie }) => relie)),
    apporte: taux(questions.map(({ apporte }) => apporte)),
    reveles: faits.filter(({ revele }) => revele).length,
    faits: nombreFaits,
    ecart,
  }
}
