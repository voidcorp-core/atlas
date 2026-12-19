/**
 * Harnais de comparaison de gabarits d'entretien.
 *
 * Le prompt engineering se fait sur des sorties comparables, pas à l'impression.
 * Ce script joue plusieurs variantes d'un gabarit sur le même jeu de réponses et
 * met leurs relances côte à côte, avec un relevé des défauts de forme.
 *
 *   node scripts/comparer.mjs raison-detre --variantes courant,origine
 *   node scripts/comparer.mjs raison-detre --fixture dev-infra --tours 3
 *
 * `courant` désigne le gabarit en vigueur, toute autre valeur un fichier de
 * `variantes/`. Une variante sans schéma structuré est jouée en texte libre.
 *
 * Le rejeu sert des réponses écrites à l'avance, dans l'ordre, sans lire la
 * question : une question floue y reçoit quand même une réponse parfaite. Avec
 * `--simule`, un second modèle joue le dirigeant depuis la fiche du jeu, répond
 * à la question posée et dit s'il l'a comprise (`dirigeant-simule.mjs`).
 *
 *   node scripts/comparer.mjs diagnostic-alignement --fixture tpe-artisan --simule
 *   node scripts/comparer.mjs diagnostic-alignement --simule --sortie run.json
 *
 * Simulé, un juge relit ensuite chaque entretien avec la fiche entière : la
 * question creuse-t-elle le miroir, la réponse apporte-t-elle un fait neuf,
 * quels faits sur la personne sont sortis, le dernier miroir nomme-t-il le bon
 * écart (`juge-profondeur.mjs`). Une question comprise peut ne rien apprendre.
 *
 * `--sortie` écrit aussi les entretiens bruts en JSON, pour les relire.
 *
 * L'intervieweur se règle comme en production : `ATLAS_ENTRETIEN_MODEL`, puis
 * `ATLAS_ENTRETIEN_EFFORT` (low, medium, high) et `ATLAS_ENTRETIEN_REFLEXION`
 * (adaptive ou disabled) pour un modèle qui réfléchit. Chaque tour est
 * chronométré : un modèle plus juste qui fait attendre la personne n'est pas
 * forcément un gain.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createAnthropic } from '@ai-sdk/anthropic'
import { generateText, jsonSchema, Output } from 'ai'

import { consigneDirigeant, messagesDirigeant, ReponseDirigeant, tauxCompris } from './dirigeant-simule.mjs'
import { bilanProfondeur, consigneJuge, JugementProfondeur, transcription } from './juge-profondeur.mjs'
import { loadCartographies, ROOT } from './load.mjs'

const MODELE = process.env.ATLAS_ENTRETIEN_MODEL ?? 'claude-haiku-4-5'

/** Un réglage inconnu arrête le script : sinon le modèle tournerait avec son défaut sans que rien ne le dise. */
const reglage = (nom, permis) => {
  const valeur = process.env[nom]
  if (valeur === undefined || valeur === '') return undefined
  if (!permis.includes(valeur)) {
    console.error(`${nom} vaut « ${valeur} », attendu : ${permis.join(', ')}`)
    process.exit(1)
  }
  return valeur
}
const EFFORT = reglage('ATLAS_ENTRETIEN_EFFORT', ['low', 'medium', 'high'])
const REFLEXION = reglage('ATLAS_ENTRETIEN_REFLEXION', ['adaptive', 'disabled'])
const OPTIONS_INTERVIEWEUR = {
  anthropic: {
    ...(EFFORT ? { effort: EFFORT } : {}),
    ...(REFLEXION ? { thinking: { type: REFLEXION } } : {}),
  },
}
// Le dirigeant simulé juge la clarté des questions, et le même modèle juge leur
// profondeur : plus fort que l'intervieweur, pour qu'une question floue ou vide
// ne passe pas par complaisance.
const MODELE_DIRIGEANT = process.env.ATLAS_DIRIGEANT_MODEL ?? 'claude-sonnet-5-5'

const args = process.argv.slice(2)
const identifiant = args.find((a) => !a.startsWith('--')) ?? 'raison-detre'
const option = (nom, defaut) => {
  const index = args.indexOf(`--${nom}`)
  return index >= 0 && args[index + 1] ? args[index + 1] : defaut
}

const cartographie = loadCartographies().find((c) => c.directory === identifiant)
if (!cartographie) {
  console.error(`Cartographie inconnue : ${identifiant}`)
  process.exit(1)
}

const simule = args.includes('--simule')
const sortie = option('sortie', null)
const { min, max } = cartographie.meta.tours

const jeu = JSON.parse(readFileSync(join(ROOT, 'fixtures', `${option('fixture', 'dev-infra')}.json`), 'utf8'))
// Le dirigeant simulé répond jusqu'au plafond : en production, le moteur
// refuse le tour d'après.
const tours = Number.parseInt(option('tours', String(simule ? max : jeu.reponses.length)), 10)
const reponses = jeu.reponses.slice(0, tours)
// En rejeu, il n'y a pas plus de tours que de réponses écrites.
const appels = simule ? tours : reponses.length
const consigne = simule ? consigneDirigeant(jeu.fiche) : null

const anthropic = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

/** Le dirigeant simulé lit l'entretien de son côté et répond au dernier tour. */
const repondre = async (echanges) => {
  const { output } = await generateText({
    model: anthropic(MODELE_DIRIGEANT),
    system: consigne,
    messages: messagesDirigeant(echanges),
    output: Output.object({ schema: ReponseDirigeant }),
  })
  return output
}

/** Le juge relit l'entretien fini, la fiche entière sous les yeux. */
const juger = async (relances) => {
  const { output } = await generateText({
    model: anthropic(MODELE_DIRIGEANT),
    system: consigneJuge(jeu.fiche),
    prompt: transcription(relances),
    output: Output.object({ schema: JugementProfondeur }),
  })
  return { ...output, bilan: bilanProfondeur(output, jeu.fiche.personne.length) }
}

const dossierVariantes = join(ROOT, 'content/cartographies', identifiant, 'variantes')
const demandees = option('variantes', 'courant').split(',').map((v) => v.trim())

const gabaritDe = (nom) => {
  if (nom === 'courant') return { nom, texte: cartographie.documents.entretien.fr.body, structure: true }

  const fichier = join(dossierVariantes, `${nom}.fr.md`)
  if (!existsSync(fichier)) {
    const dispo = existsSync(dossierVariantes)
      ? readdirSync(dossierVariantes).map((f) => f.replace('.fr.md', '')).join(', ')
      : '(aucune)'
    throw new Error(`Variante inconnue : ${nom}. Disponibles : courant, ${dispo}`)
  }
  const brut = readFileSync(fichier, 'utf8').replace(/^<!--[\s\S]*?-->\n*/, '')
  // Une variante sans jetons d'exécution est un ancien prompt : texte libre.
  return { nom, texte: brut, structure: /\{\{TOURS_MAX\}\}/.test(brut) }
}

const AXE = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    score: { type: 'integer' },
    confiance: { type: 'integer' },
    mouvement: { type: 'string' },
    indice: { type: ['string', 'null'] },
  },
  required: ['id', 'score', 'confiance', 'mouvement', 'indice'],
  additionalProperties: false,
}

const SCHEMA = jsonSchema({
  type: 'object',
  properties: {
    miroir: { type: 'string' },
    question: { type: ['string', 'null'] },
    axes: { type: 'array', minItems: 4, maxItems: 4, items: AXE },
    hypothese: { type: ['string', 'null'] },
    tension: { type: ['string', 'null'] },
    termine: { type: 'boolean' },
  },
  required: ['miroir', 'question', 'axes', 'hypothese', 'tension', 'termine'],
  additionalProperties: false,
})

/** Défauts de forme, comptés plutôt qu'appréciés. */
const releverDefauts = (miroir, question) => ({
  menu: /\b(ou (plutôt|bien)|,\s*ou\b|\bou c'est\b)/i.test(question) ? 1 : 0,
  ponctuation: /[^\s ][?!:;]/.test(question) ? 1 : 0,
  cadratin: /[—–]/.test(`${miroir} ${question}`) ? 1 : 0,
  multiple: (question.match(/\?/g) ?? []).length > 1 ? 1 : 0,
  begaie: miroir && question && miroir.includes(question.slice(0, 30)) ? 1 : 0,
  emoji: /\p{Extended_Pictographic}/u.test(`${miroir} ${question}`) ? 1 : 0,
  // Une relance qui affirme avant de demander : la marque d'un entretien qui
  // prend position au lieu de collecter.
  affirme: /\.\s+[A-ZÀÉÈ]|\bnon \?|c'est ça \?/.test(question) ? 1 : 0,
})

const jouer = async ({ nom, texte, structure }) => {
  const messages = [{ role: 'user', content: "Commence l'entretien." }]
  let carte = 'aucun tour joué, tous les axes sont à zéro'
  const relances = []
  const echanges = []
  const total = { menu: 0, ponctuation: 0, cadratin: 0, multiple: 0, begaie: 0, emoji: 0, affirme: 0 }

  for (let i = 0; i < appels; i += 1) {
    const systeme = structure
      ? texte
          .replaceAll('{{TOURS_MIN}}', String(cartographie.meta.tours.min))
          .replaceAll('{{TOURS_MAX}}', String(cartographie.meta.tours.max))
          .replaceAll('{{TOUR_COURANT}}', String(i))
          .replaceAll('{{CARTE_PRECEDENTE}}', carte)
      : texte

    const debut = performance.now()
    const resultat = await generateText({
      model: anthropic(MODELE),
      system: systeme,
      messages,
      providerOptions: OPTIONS_INTERVIEWEUR,
      ...(structure ? { output: Output.object({ schema: SCHEMA }) } : {}),
    })
    const ms = Math.round(performance.now() - debut)

    const miroir = structure ? resultat.output.miroir : ''
    // Une variante en texte libre n'isole pas sa relance : extraire « la
    // dernière ligne qui finit par ? » attrape une puce de menu et fausse la
    // comparaison. On montre donc sa fin telle quelle.
    const question = structure
      ? (resultat.output.question ?? '')
      : resultat.text.split('\n').filter((l) => l.trim()).slice(-4).join('\n               ')

    const termine = structure ? resultat.output.termine === true : false
    const relance = { miroir, question, termine, ms }
    relances.push(relance)
    for (const [cle, valeur] of Object.entries(releverDefauts(miroir, question))) total[cle] += valeur
    // Le moteur clôt l'entretien dès que le modèle conclut : continuer à lui
    // servir des réponses jouerait des tours qui n'existent pas en production.
    if (termine) break

    const intervieweur = structure ? [miroir, question].filter(Boolean).join('\n\n') : resultat.text
    // Ni question ni conclusion : il n'y a rien à quoi répondre. Le tour est
    // relevé comme muet plutôt qu'envoyé vide au dirigeant.
    if (!intervieweur.trim()) {
      relance.muet = true
      break
    }
    echanges.push({ intervieweur })
    // En rejeu, la réponse ne dépend pas de la question ; simulée, elle en dépend.
    const { reponse, compris, raison } = simule ? await repondre(echanges) : { reponse: reponses[i] }
    echanges.at(-1).reponse = reponse
    Object.assign(relance, simule ? { reponse, compris, raison } : { reponse })

    messages.push({ role: 'assistant', content: intervieweur })
    messages.push({ role: 'user', content: reponse })
    if (structure) {
      carte = resultat.output.axes.map((a) => `${a.id} ${a.score}/10 confiance ${a.confiance}`).join(' · ')
    }
  }

  const comprehension = simule ? tauxCompris(relances.filter((r) => r.compris).map((r) => r.compris)) : null
  const profondeur = simule ? await juger(relances) : null
  return { nom, relances, total, comprehension, profondeur }
}

const reglages = [EFFORT && `effort ${EFFORT}`, REFLEXION && `réflexion ${REFLEXION}`].filter(Boolean).join(', ')
const intervieweur = reglages ? `${MODELE} (${reglages})` : MODELE
const modeles = simule ? `intervieweur ${intervieweur} · dirigeant simulé ${MODELE_DIRIGEANT}` : `modèle : ${intervieweur}`
console.log(
  `Cartographie : ${identifiant} · jeu : ${jeu.nom} · ${appels} tours au plus · bornes ${min} à ${max} · ${modeles}\n`
)

const resultats = []
for (const nom of demandees) resultats.push(await jouer(gabaritDe(nom)))

/** Simulé, chaque variante a ses propres réponses : on lit un entretien à la fois. */
const imprimerSimule = () => {
  for (const { nom, relances, profondeur } of resultats) {
    console.log(`\n══ [${nom}] ${'═'.repeat(60)}`)
    relances.forEach(({ miroir, question, termine, muet, reponse, compris, raison }, index) => {
      const juge = profondeur.questions.find(({ tour }) => tour === index + 1)
      console.log(`\n  TOUR ${index + 1}`)
      if (miroir) console.log(`    miroir   : ${miroir}`)
      if (termine) {
        console.log('    conclut  : oui, aucune question')
        return
      }
      if (muet) {
        console.log('    muet     : ni question ni conclusion, entretien interrompu')
        return
      }
      console.log(`    question : ${question}`)
      console.log(`    réponse  : ${reponse}`)
      console.log(`    compris  : ${compris} · ${raison}`)
      if (juge) console.log(`    creuse   : relie ${juge.relie} · apporte ${juge.apporte} · ${juge.raison}`)
    })
    console.log(`\n  dernier miroir : écart ${profondeur.ecart} · ${profondeur.raison_ecart}`)
  }
}

const imprimerRejeu = () => {
  for (let tour = 0; tour < reponses.length; tour += 1) {
    console.log(`\n══ TOUR ${tour + 1} ${'═'.repeat(60)}`)
    for (const { nom, relances } of resultats) {
      console.log(`\n  [${nom}]`)
      if (tour >= relances.length) {
        console.log('    (entretien déjà conclu)')
        continue
      }
      const { miroir, question, termine } = relances[tour]
      if (miroir) console.log(`    miroir   : ${miroir}`)
      console.log(termine ? '    conclut  : oui, aucune question' : `    question : ${question}`)
    }
    console.log(`\n  réponse jouée : ${reponses[tour]}`)
  }
}

if (simule) imprimerSimule()
else imprimerRejeu()

// Le numéro de l'appel qui conclut compte aussi l'ouverture : la personne a
// donc répondu à une question de moins.
console.log(`\n\n══ CONCLUSION ${'═'.repeat(58)}\n`)
for (const { nom, relances } of resultats) {
  const fin = relances.findIndex(({ termine }) => termine)
  const muet = relances.findIndex((relance) => relance.muet)
  const verdict =
    fin >= 0
      ? `conclut à l'appel ${fin + 1}, après ${fin} questions`
      : muet >= 0
        ? `muet à l'appel ${muet + 1}, ni question ni conclusion, après ${muet} questions`
        : `ne conclut pas en ${relances.length} appels : ${relances.length} questions posées`
  console.log(`  ${nom.padEnd(20)} ${verdict}`)
}

console.log(`\n\n══ DÉFAUTS DE FORME ${'═'.repeat(52)}\n`)
const colonnes = ['menu', 'ponctuation', 'cadratin', 'multiple', 'begaie', 'emoji']
console.log(`  ${'variante'.padEnd(12)} ${colonnes.map((c) => c.padStart(12)).join('')} ${'affirme'.padStart(12)}`)
for (const { nom, total } of resultats) {
  const cellules = colonnes.map((c) => String(total[c]).padStart(12)).join('')
  console.log(`  ${nom.padEnd(12)} ${cellules} ${String(total.affirme).padStart(12)}`)
}
console.log(`\n  Les six premières colonnes sont des défauts : moins il y en a, mieux c'est.`)
console.log(`  « affirme » compte les relances qui posent une affirmation avant de questionner.`)

console.log(`\n\n══ DURÉE ${'═'.repeat(63)}\n`)
for (const { nom, relances } of resultats) {
  const durees = relances.map(({ ms }) => ms).sort((a, b) => a - b)
  const mediane = durees[Math.floor((durees.length - 1) / 2)]
  console.log(`  ${nom.padEnd(20)} ${durees.length} tours · médiane ${mediane} ms · plus long ${durees.at(-1)} ms`)
}
console.log(`\n  Réponse complète de l'intervieweur, sans le flux : la personne voit le début plus tôt.`)

if (simule) {
  const pourcent = (valeur) => (valeur === null ? 'sans objet' : `${Math.round(valeur * 100)} %`)
  console.log(`\n\n══ COMPRÉHENSION ${'═'.repeat(55)}\n`)
  for (const { nom, comprehension } of resultats) {
    const { questions, oui, partiel, non, taux } = comprehension
    console.log(`  ${nom.padEnd(20)} ${questions} questions · oui ${oui} · partiel ${partiel} · non ${non} · compris ${pourcent(taux)}`)
  }

  console.log(`\n\n══ PROFONDEUR ${'═'.repeat(58)}\n`)
  for (const { nom, profondeur } of resultats) {
    const { relie, apporte, reveles, faits, ecart } = profondeur.bilan
    console.log(
      `  ${nom.padEnd(20)} relie ${pourcent(relie)} · apporte ${pourcent(apporte)} · faits révélés ${reveles}/${faits} · écart ${ecart}`
    )
  }
  console.log(`\n  relie : la question vérifie le miroir ou creuse la réponse d'avant.`)
  console.log(`  apporte : la réponse livre un fait neuf. Faits révélés : sur la personne, d'après la fiche.`)
}

if (sortie) {
  const brut = {
    cartographie: identifiant,
    jeu: jeu.nom,
    mode: simule ? 'simule' : 'rejeu',
    modeles: {
      intervieweur: MODELE,
      effort: EFFORT ?? null,
      reflexion: REFLEXION ?? null,
      dirigeant: simule ? MODELE_DIRIGEANT : null,
    },
    variantes: resultats,
  }
  writeFileSync(sortie, `${JSON.stringify(brut, null, 2)}\n`)
}
