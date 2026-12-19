/**
 * Contrat de l'évaluation du niveau en IA : ce que le site reçoit.
 *
 * Le site calcule le score sans appel au modèle, en additionnant les points des
 * options choisies, puis affiche le niveau dont les bornes contiennent la somme.
 * Ces tests construisent le registre dans une copie isolée pour vérifier
 * l'artefact réel, puis altèrent l'évaluation publiée sur un seul point pour
 * vérifier que chaque règle de validation la refuse, et elle seule.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import YAML from 'yaml'

import { ROOT, loadEvaluation } from './load.mjs'

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'atlas-evaluation-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  for (const name of ['scripts', 'content']) cpSync(join(ROOT, name), join(directory, name), { recursive: true })
  symlinkSync(join(ROOT, 'node_modules'), join(directory, 'node_modules'), 'dir')
  return directory
}

function run(directory, script) {
  return spawnSync(process.execPath, [join(directory, 'scripts', script)], {
    encoding: 'utf8', timeout: 10_000, maxBuffer: 1024 * 1024,
  })
}

const artefact = (directory, name) => JSON.parse(readFileSync(join(directory, name), 'utf8'))

/** L'évaluation publiée, en copie modifiable : structure, texte et corps. */
function evaluationPubliee() {
  const { meta, document } = loadEvaluation()
  return structuredClone({ meta, front: document.data, corps: document.body })
}

function ecrire(directory, evaluation) {
  const base = join(directory, 'content/evaluation')
  writeFileSync(join(base, 'meta.json'), `${JSON.stringify(evaluation.meta, null, 2)}\n`)
  writeFileSync(join(base, 'fr.md'), `---\n${YAML.stringify(evaluation.front)}---\n${evaluation.corps}`)
}

const scoreMax = (questions) =>
  questions.reduce((total, { options }) => total + Math.max(...options.map(({ points }) => points)), 0)

/**
 * Recale la borne haute du dernier niveau sur le score maximum, pour qu'une
 * variante qui change les questions n'enfreigne que la règle qu'elle vise.
 */
function recaler(evaluation) {
  evaluation.meta.niveaux.at(-1).max = scoreMax(evaluation.meta.questions)
}

/** Ajoute une question complète, structure et texte, à la fin de l'évaluation. */
function ajouterQuestion(evaluation, id) {
  evaluation.meta.questions.push({
    id,
    options: ['a', 'b', 'c'].map((option, points) => ({ id: option, points })),
  })
  evaluation.front.questions[id] = {
    libelle: `Une question ${id} ?`,
    ecart: `Ce que la pratique ${id} rend possible.`,
    options: { a: 'Réponse A', b: 'Réponse B', c: 'Réponse C' },
  }
  recaler(evaluation)
}

/**
 * Retire une question, structure et texte. Ses points passent à la meilleure
 * option de la première question : le score maximum ne bouge pas, et les
 * niveaux publiés restent valides quel que soit le nombre de questions retirées.
 */
function retirerQuestion(evaluation) {
  const { id, options } = evaluation.meta.questions.pop()
  delete evaluation.front.questions[id]
  const premiere = evaluation.meta.questions[0].options
  const meilleure = premiere.reduce((haut, option) => (option.points > haut.points ? option : haut))
  meilleure.points += Math.max(...options.map(({ points }) => points))
}

test('publie l’évaluation, structure et texte fusionnés dans l’ordre de meta.json', (t) => {
  const directory = fixture(t)
  const validation = run(directory, 'validate.mjs')
  assert.equal(validation.status, 0, validation.stderr)
  const build = run(directory, 'build.mjs')
  assert.equal(build.status, 0, build.stderr)

  const { meta, front } = evaluationPubliee()
  assert.deepEqual(artefact(directory, 'evaluation.fr.json'), {
    titre: front.titre,
    accroche: front.accroche,
    intro: front.intro,
    questions: meta.questions.map(({ id, options }) => ({
      id,
      libelle: front.questions[id].libelle,
      ecart: front.questions[id].ecart,
      options: options.map((option) => ({
        id: option.id,
        libelle: front.questions[id].options[option.id],
        points: option.points,
      })),
    })),
    niveaux: meta.niveaux.map(({ id, min, max, ressources, module }) => ({
      id,
      nom: front.niveaux[id].nom,
      texte: front.niveaux[id].texte,
      min,
      max,
      ressources,
      module,
    })),
  })
})

test('chaque score de 0 au maximum tombe dans exactement un niveau publié', (t) => {
  const directory = fixture(t)
  assert.equal(run(directory, 'build.mjs').status, 0)
  const { questions, niveaux } = artefact(directory, 'evaluation.fr.json')

  const maximum = scoreMax(questions)
  assert.ok(maximum > 0)
  for (let score = 0; score <= maximum; score += 1) {
    const trouves = niveaux.filter(({ min, max }) => min <= score && score <= max)
    assert.equal(trouves.length, 1, `score ${score} : ${trouves.length} niveau(x)`)
  }
  for (const { id, min, max } of niveaux) {
    assert.ok(min >= 0 && max <= maximum, `${id} : bornes hors de 0 à ${maximum}`)
  }
})

test('recommande dans chaque niveau trois ressources du catalogue publié', (t) => {
  const directory = fixture(t)
  assert.equal(run(directory, 'build.mjs').status, 0)
  const catalogue = new Set(artefact(directory, 'ressources.fr.json').map(({ id }) => id))
  const { niveaux } = artefact(directory, 'evaluation.fr.json')

  for (const niveau of niveaux) {
    assert.equal(niveau.ressources.length, 3, niveau.id)
    assert.equal(new Set(niveau.ressources).size, 3, `${niveau.id} : ressource en double`)
    for (const id of niveau.ressources) assert.ok(catalogue.has(id), `${niveau.id} : ${id} non publiée`)
    assert.ok(niveau.module === null || typeof niveau.module === 'string', niveau.id)
  }
})

test('accepte les bornes hautes : dix questions, cinq options', (t) => {
  const directory = fixture(t)
  const evaluation = evaluationPubliee()
  // Complète jusqu'à dix questions, quel que soit le nombre publié.
  while (evaluation.meta.questions.length < 10) {
    ajouterQuestion(evaluation, `question-${evaluation.meta.questions.length + 1}`)
  }
  evaluation.meta.questions[0].options.push({ id: 'autre', points: 0 })
  evaluation.front.questions[evaluation.meta.questions[0].id].options.autre = 'Autre chose'
  ecrire(directory, evaluation)

  const validation = run(directory, 'validate.mjs')
  assert.equal(validation.status, 0, validation.stderr)
})

test('accepte des options dans n’importe quel ordre de points', (t) => {
  // L'ordre de meta.json est l'ordre d'affichage : il est libre, pour que la
  // meilleure réponse ne soit pas toujours la dernière.
  const directory = fixture(t)
  const evaluation = evaluationPubliee()
  for (const question of evaluation.meta.questions) question.options.reverse()
  evaluation.meta.questions[0].options.push(evaluation.meta.questions[0].options.shift())
  ecrire(directory, evaluation)

  const validation = run(directory, 'validate.mjs')
  assert.equal(validation.status, 0, validation.stderr)
  assert.equal(run(directory, 'build.mjs').status, 0)
  const publiee = artefact(directory, 'evaluation.fr.json')
  assert.deepEqual(
    publiee.questions.map(({ options }) => options.map(({ id }) => id)),
    evaluation.meta.questions.map(({ options }) => options.map(({ id }) => id))
  )
})

const rejets = [
  ['un trou entre deux niveaux', /trou : les scores 8 à 8 /, (e) => {
    e.meta.niveaux[1].min = 9
  }],
  ['un chevauchement entre deux niveaux', /chevauchement/, (e) => {
    e.meta.niveaux[1].min = 7
  }],
  ['des niveaux qui s’arrêtent avant le score maximum', /trou : les scores 30 à 30 /, (e) => {
    e.meta.niveaux.at(-1).max = 29
  }],
  ['des niveaux qui dépassent le score maximum', /dépassent le score maximum/, (e) => {
    e.meta.niveaux.at(-1).max = 31
  }],
  ['un niveau dont la borne basse dépasse la borne haute', /min doit être inférieur/, (e) => {
    e.meta.niveaux[0].min = 8
  }],
  ['une ressource inconnue', /ressource inconnue « fixer-vos-tarifs »/, (e) => {
    e.meta.niveaux[0].ressources[2] = 'fixer-vos-tarifs'
  }],
  ['deux ressources dans un niveau', /exactement 3 ressources/, (e) => {
    e.meta.niveaux[0].ressources.pop()
  }],
  ['quatre ressources dans un niveau', /exactement 3 ressources/, (e) => {
    e.meta.niveaux[0].ressources.push('fixer-vos-prix')
  }],
  ['une ressource en double dans un niveau', /ressource en double/, (e) => {
    e.meta.niveaux[0].ressources[2] = e.meta.niveaux[0].ressources[0]
  }],
  ['sept questions', /au moins 8 questions/, (e) => {
    while (e.meta.questions.length > 7) retirerQuestion(e)
  }],
  ['onze questions', /au plus 10 questions/, (e) => {
    while (e.meta.questions.length < 11) ajouterQuestion(e, `question-${e.meta.questions.length + 1}`)
  }],
  ['une question à deux options', /au moins 3 options/, (e) => {
    // Garde la meilleure option, où qu'elle soit, et une autre : le score
    // maximum ne bouge pas.
    const question = e.meta.questions[0]
    const meilleure = Math.max(...question.options.map(({ points }) => points))
    const gardee = question.options.findIndex(({ points }) => points === meilleure)
    const autre = gardee === 0 ? 1 : 0
    for (const retiree of question.options.filter((_, index) => index !== gardee && index !== autre)) {
      delete e.front.questions[question.id].options[retiree.id]
    }
    question.options = question.options.filter((_, index) => index === gardee || index === autre)
  }],
  ['une question à six options', /au plus 5 options/, (e) => {
    const question = e.meta.questions[0]
    for (const id of ['autre-a', 'autre-b']) {
      question.options.push({ id, points: 0 })
      e.front.questions[question.id].options[id] = `Réponse ${id}`
    }
  }],
  ['des points non entiers', /points entiers/, (e) => {
    e.meta.questions[0].options[1].points = 1.5
  }],
  ['des points négatifs', /points négatifs/, (e) => {
    e.meta.questions[0].options[0].points = -1
  }],
  ['deux questions de même identifiant', /identifiant de question en double/, (e) => {
    const [premiere, seconde] = e.meta.questions
    delete e.front.questions[seconde.id]
    seconde.id = premiere.id
  }],
  ['deux options de même identifiant dans une question', /identifiant d’option en double/, (e) => {
    const question = e.meta.questions[0]
    delete e.front.questions[question.id].options[question.options[1].id]
    question.options[1].id = question.options[0].id
  }],
  ['deux niveaux de même identifiant', /identifiant de niveau en double/, (e) => {
    const [premier, second] = e.meta.niveaux
    delete e.front.niveaux[second.id]
    second.id = premier.id
  }],
  ['une question sans texte', /« automatisation » déclaré dans meta\.json sans texte/, (e) => {
    delete e.front.questions.automatisation
  }],
  ['un texte de question sans question', /« inconnue » rédigé dans fr\.md sans déclaration/, (e) => {
    e.front.questions.inconnue = {
      libelle: 'Une question qui n’existe pas ?',
      ecart: 'Un écart qui n’existe pas.',
      options: { oui: 'Oui' },
    }
  }],
  ['une option sans texte', /question mesure, options : « non » déclaré dans meta\.json sans texte/, (e) => {
    delete e.front.questions.mesure.options.non
  }],
  ['un texte d’option sans option', /question mesure, options : « rarement » rédigé dans fr\.md sans déclaration/, (e) => {
    e.front.questions.mesure.options.rarement = 'Rarement'
  }],
  ['une question sans écart', /fr\.md : questions\.contexte\.ecart - /, (e) => {
    delete e.front.questions.contexte.ecart
  }],
  ['un écart vide', /écart vide/, (e) => {
    e.front.questions.contexte.ecart = ''
  }],
  ['un écart fait d’espaces, qui afficherait un bloc vide', /écart vide/, (e) => {
    e.front.questions.contexte.ecart = '   '
  }],
  ['un écart de plus de 220 caractères', /écart de plus de 220 caractères/, (e) => {
    e.front.questions.contexte.ecart = 'Sans cette pratique, vous perdez du temps. '.repeat(6)
  }],
  ['un jeton {{…}} dans un écart', /jeton \{\{…\}\} interdit/, (e) => {
    e.front.questions.contexte.ecart = 'Sans contexte, {{ENTREPRISE}} reste inconnue de l’assistant.'
  }],
  ['un niveau sans texte', /niveaux : « niveau-d » déclaré dans meta\.json sans texte/, (e) => {
    delete e.front.niveaux['niveau-d']
  }],
  ['un texte de niveau sans niveau', /niveaux : « expert » rédigé dans fr\.md sans déclaration/, (e) => {
    e.front.niveaux.expert = { nom: 'Vous êtes expert', texte: 'Un niveau qui n’existe pas.' }
  }],
  ['un jeton {{…}} dans le texte', /jeton \{\{…\}\} interdit/, (e) => {
    e.front.niveaux['niveau-a'].texte = `${e.front.niveaux['niveau-a'].texte} {{PRENOM}}`
  }],
  ['un corps après le frontmatter', /corps inattendu/, (e) => {
    e.corps = '\nUn texte qui ne serait jamais publié.\n'
  }],
  ['un emoji dans le texte', /emoji interdit/, (e) => {
    e.front.intro = `${e.front.intro} \u{1F680}`
  }],
  ['une accroche de plus de 120 caractères', /fr\.md : accroche - /, (e) => {
    e.front.accroche = 'Une accroche bien trop longue. '.repeat(5)
  }],
  ['un module qui n’est pas un identifiant', /niveaux\.0\.module - /, (e) => {
    e.meta.niveaux[0].module = 'Module 1'
  }],
  ['une clé inconnue dans meta.json', /meta\.json : niveaux\.0 - .*Module/, (e) => {
    e.meta.niveaux[0].Module = null
  }],
  ['une clé inconnue dans le frontmatter', /fr\.md : .*Titre/, (e) => {
    e.front.Titre = 'Un titre mal orthographié'
  }],
]

for (const [nom, attendu, alterer] of rejets) {
  test(`refuse ${nom}`, (t) => {
    const directory = fixture(t)
    const evaluation = evaluationPubliee()
    alterer(evaluation)
    ecrire(directory, evaluation)

    const validation = run(directory, 'validate.mjs')
    assert.equal(validation.status, 1, validation.stdout)
    // Une seule anomalie : la variante n'enfreint que la règle visée, et le
    // test tombe si cette règle disparaît.
    assert.match(validation.stderr, /^1 anomalie\(s\)/, validation.stderr)
    assert.match(validation.stderr, /évaluation/)
    assert.match(validation.stderr, attendu)
  })
}

test('refuse une ressource recommandée restée en brouillon', (t) => {
  const directory = fixture(t)
  const id = evaluationPubliee().meta.niveaux[0].ressources[0]
  const chemin = join(directory, 'content/ressources', id, 'meta.json')
  writeFileSync(chemin, `${JSON.stringify({ ...JSON.parse(readFileSync(chemin, 'utf8')), draft: true }, null, 2)}\n`)

  const validation = run(directory, 'validate.mjs')
  assert.equal(validation.status, 1, validation.stdout)
  assert.match(validation.stderr, /^1 anomalie\(s\)/, validation.stderr)
  assert.match(validation.stderr, new RegExp(`ressource en brouillon « ${id} »`))
})
