/**
 * Contrat des ressources : ce que le site et Claude reçoivent.
 *
 * Une ressource est livrée deux fois depuis la même source : en skill
 * installable (`skill`, un SKILL.md complet) et en essai d'un seul tour sur le
 * site (`consignes` et `essai`). Ces tests construisent le registre dans une
 * copie isolée, pour vérifier l'artefact réel et non une reconstruction.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import YAML from 'yaml'

import { ROOT } from './load.mjs'

const LEVIERS_ATTENDUS = [
  'trouver-des-clients',
  'vendre-plus',
  'gagner-du-temps',
  'savoir-ou-vous-en-etes',
  'savoir-ou-vous-allez',
]

const METIERS_ATTENDUS = ['artisan', 'cabinet', 'commerce', 'immobilier']

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'atlas-ressource-'))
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

/** Une ressource valide, que chaque test de rejet altère sur un seul point. */
function ressourceValide() {
  return {
    dossier: 'ressource-de-contrat',
    meta: { id: 'ressource-de-contrat', levier: 'vendre-plus', metiers: ['artisan'], order: 990 },
    front: {
      titre: 'Un bénéfice concret pour le dirigeant',
      accroche: 'Une phrase courte qui dit ce que vous obtenez.',
      description:
        'Aide un dirigeant de TPE à produire un livrable précis. À utiliser quand il demande ce livrable ou décrit ce besoin.',
      gains: [
        { titre: 'Un constat', detail: 'Ce que la ressource vous fait voir sur votre situation.' },
        { titre: 'Une décision', detail: 'Ce que vous pouvez trancher grâce à ce constat.' },
        { titre: 'Un premier pas', detail: 'Ce que vous faites dès la semaine prochaine.' },
      ],
      exemple: { avant: 'Une situation réaliste et remplie.', apres: 'Le **livrable** que cette situation produit.' },
      essai: {
        champs: [
          { nom: 'ACTIVITE', type: 'textarea', libelle: 'Votre activité', exemple: 'Électricien à Lyon' },
          { nom: 'PRIX_ACTUEL', type: 'text', libelle: 'Votre prix actuel', exemple: '55 euros de l’heure' },
        ],
      },
    },
    corps: [
      '# Consignes',
      '',
      'Vous accompagnez un dirigeant de petite entreprise, sans jargon et en le vouvoyant.',
      'Posez une question à la fois. Si les informations nécessaires sont déjà fournies,',
      'produisez directement le livrable en indiquant les hypothèses retenues.',
    ].join('\n'),
  }
}

function ecrire(directory, ressource) {
  const base = join(directory, 'content/ressources', ressource.dossier)
  mkdirSync(base, { recursive: true })
  writeFileSync(join(base, 'meta.json'), `${JSON.stringify(ressource.meta, null, 2)}\n`)
  writeFileSync(join(base, 'fr.md'), `---\n${YAML.stringify(ressource.front)}---\n\n${ressource.corps}\n`)
}

/** Sépare un SKILL.md comme le ferait son consommateur : frontmatter YAML puis corps. */
function lireSkill(skill) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(skill)
  assert.ok(match, 'le skill commence par un frontmatter YAML')
  return { front: YAML.parse(match[1]), corps: skill.slice(match[0].length).trim() }
}

test('publie une ressource valide en skill installable et en essai sur le site', (t) => {
  const directory = fixture(t)
  const ressource = ressourceValide()
  ecrire(directory, ressource)

  const validation = run(directory, 'validate.mjs')
  assert.equal(validation.status, 0, validation.stderr)
  const build = run(directory, 'build.mjs')
  assert.equal(build.status, 0, build.stderr)

  const entree = artefact(directory, 'ressources.fr.json').find(({ id }) => id === ressource.meta.id)
  assert.ok(entree, 'la ressource est publiée')
  assert.deepEqual(
    { ...entree, consignes: undefined, skill: undefined },
    {
      id: ressource.meta.id,
      levier: 'vendre-plus',
      metiers: ['artisan'],
      titre: ressource.front.titre,
      accroche: ressource.front.accroche,
      description: ressource.front.description,
      gains: ressource.front.gains,
      exemple: ressource.front.exemple,
      essai: ressource.front.essai,
      module: null,
      consignes: undefined,
      skill: undefined,
    }
  )
  assert.equal(entree.consignes, ressource.corps)

  const skill = lireSkill(entree.skill)
  assert.deepEqual(skill.front, { name: ressource.meta.id, description: ressource.front.description })
  assert.equal(skill.corps, ressource.corps)
})

test('chaque ressource publiée respecte le contrat du skill', (t) => {
  const directory = fixture(t)
  ecrire(directory, ressourceValide())
  const build = run(directory, 'build.mjs')
  assert.equal(build.status, 0, build.stderr)

  const leviers = new Set(artefact(directory, 'leviers.fr.json').map(({ id }) => id))
  const metiers = new Set(artefact(directory, 'metiers.fr.json').map(({ id }) => id))
  const ressources = artefact(directory, 'ressources.fr.json')
  assert.ok(ressources.length > 0)

  for (const entree of ressources) {
    const skill = lireSkill(entree.skill)
    assert.equal(skill.front.name, entree.id, entree.id)
    assert.equal(skill.front.description, entree.description, entree.id)
    assert.ok(entree.description.length <= 200, `${entree.id} : description trop longue`)
    assert.equal(entree.skill.includes('{{'), false, `${entree.id} : jeton dans le skill`)
    assert.equal(entree.gains.length, 3, entree.id)
    assert.ok(entree.essai.champs.length >= 1 && entree.essai.champs.length <= 4, entree.id)
    const noms = entree.essai.champs.map(({ nom }) => nom)
    assert.equal(new Set(noms).size, noms.length, `${entree.id} : champs en double`)
    assert.ok(leviers.has(entree.levier), `${entree.id} : levier ${entree.levier} inconnu`)
    for (const metier of entree.metiers) {
      assert.ok(metiers.has(metier), `${entree.id} : métier ${metier} absent de metiers.fr.json`)
    }
  }

  const rangs = ressources.map((entree) => entree.id)
  assert.equal(new Set(rangs).size, rangs.length, 'identifiants uniques')
})

test('relit dans le SKILL.md la description exacte, même avec des caractères YAML', (t) => {
  const directory = fixture(t)
  const ressource = ressourceValide()
  ressource.front.description =
    '"Prix : 55 € # devis "signés"" : aide un dirigeant à fixer ses prix. À utiliser quand il en parle.'
  ecrire(directory, ressource)

  const validation = run(directory, 'validate.mjs')
  assert.equal(validation.status, 0, validation.stderr)
  assert.equal(run(directory, 'build.mjs').status, 0)
  const entree = artefact(directory, 'ressources.fr.json').find(({ id }) => id === ressource.meta.id)
  assert.equal(lireSkill(entree.skill).front.description, ressource.front.description)
})

test('publie les libellés des métiers, filtre secondaire du catalogue', (t) => {
  const directory = fixture(t)
  const build = run(directory, 'build.mjs')
  assert.equal(build.status, 0, build.stderr)

  const metiers = artefact(directory, 'metiers.fr.json')
  assert.deepEqual(metiers.map(({ id }) => id), METIERS_ATTENDUS)
  for (const metier of metiers) {
    assert.deepEqual(Object.keys(metier), ['id', 'libelle'])
    assert.ok(metier.libelle.length > 0, metier.id)
  }
})

test('publie les cinq leviers dans l’ordre, chacun avec son renvoi vers l’appel', (t) => {
  const directory = fixture(t)
  const build = run(directory, 'build.mjs')
  assert.equal(build.status, 0, build.stderr)

  const leviers = artefact(directory, 'leviers.fr.json')
  assert.deepEqual(leviers.map(({ id }) => id), LEVIERS_ATTENDUS)
  for (const levier of leviers) {
    assert.deepEqual(Object.keys(levier), ['id', 'libelle', 'renvoi'])
    assert.ok(levier.libelle.length > 0)
    assert.match(levier.renvoi, /15 minutes/, levier.id)
    assert.doesNotMatch(levier.renvoi, /https?:|www\./, `${levier.id} : le lien est posé par le site`)
  }
})

test('garde une ressource en brouillon hors du catalogue', (t) => {
  const directory = fixture(t)
  const ressource = ressourceValide()
  ressource.meta.draft = true
  ecrire(directory, ressource)

  assert.equal(run(directory, 'validate.mjs').status, 0)
  assert.equal(run(directory, 'build.mjs').status, 0)
  const publiees = artefact(directory, 'ressources.fr.json')
  assert.equal(publiees.some(({ id }) => id === ressource.meta.id), false)
})

test('publie le module de formation quand il est renseigné', (t) => {
  const directory = fixture(t)
  const ressource = ressourceValide()
  ressource.meta.module = 'fixer-ses-prix'
  ecrire(directory, ressource)

  assert.equal(run(directory, 'build.mjs').status, 0)
  const entree = artefact(directory, 'ressources.fr.json').find(({ id }) => id === ressource.meta.id)
  assert.equal(entree.module, 'fixer-ses-prix')
})

const rejets = [
  ['une description de plus de 200 caractères', /description/, (r) => {
    r.front.description = 'Aide un dirigeant. '.repeat(11)
  }],
  ['une description qui contient un chevron', /description/, (r) => {
    r.front.description = 'Aide un dirigeant <TPE> à fixer ses prix.'
  }],
  ['un emoji dans le corps', /emoji/, (r) => {
    r.corps = `${r.corps}\n\n🚨 Trois signaux d'alarme.`
  }],
  ['un emoji en présentation texte forcée', /emoji/, (r) => {
    r.front.exemple.apres = 'Votre plan \u{1F6E1}️ de transition.'
  }],
  ['un jeton {{…}} dans le corps', /\{\{/, (r) => {
    r.corps = `${r.corps}\n\n{{USERDATA}}`
  }],
  ['un levier inconnu', /: levier - /, (r) => {
    r.meta.levier = 'croissance'
  }],
  ['un métier inconnu', /metiers/, (r) => {
    r.meta.metiers = ['boulanger']
  }],
  ['un identifiant qui contient un mot réservé', /meta\.json : id - /, (r) => {
    r.dossier = 'prix-avec-claude'
    r.meta.id = 'prix-avec-claude'
  }],
  ['un identifiant avec un tiret bas', /meta\.json : id - /, (r) => {
    r.dossier = 'le_juste_prix_bis'
    r.meta.id = 'le_juste_prix_bis'
  }],
  ['un identifiant différent du dossier', /dossier/, (r) => {
    r.meta.id = 'autre-ressource'
  }],
  ['deux gains au lieu de trois', /: gains - /, (r) => {
    r.front.gains = r.front.gains.slice(0, 2)
  }],
  ['une accroche de plus de 120 caractères', /accroche/, (r) => {
    r.front.accroche = 'Une accroche bien trop longue. '.repeat(5)
  }],
  ['cinq champs d’essai', /essai\.champs/, (r) => {
    r.front.essai.champs = ['A', 'B', 'C', 'D', 'E'].map((nom) => ({
      nom, type: 'text', libelle: `Champ ${nom}`, exemple: 'Un exemple',
    }))
  }],
  ['deux champs d’essai de même nom', /essai\.champs/, (r) => {
    r.front.essai.champs[1].nom = r.front.essai.champs[0].nom
  }],
  ['un nom de champ qui n’est pas en majuscules', /essai\.champs\.0\.nom/, (r) => {
    r.front.essai.champs[0].nom = 'activite'
  }],
  ['un module qui n’est pas un identifiant', /: module - /, (r) => {
    r.meta.module = 'Module 3'
  }],
  ['une clé inconnue dans meta.json, qui ferait ignorer un brouillon', /meta\.json : .*Draft/, (r) => {
    r.meta.Draft = true
  }],
  ['une clé inconnue dans le frontmatter', /fr\.md : .*Titre/, (r) => {
    r.front.Titre = 'Un titre mal orthographié'
  }],
  ['une description sur plusieurs lignes', /: description - /, (r) => {
    r.front.description = 'Aide un dirigeant à fixer ses prix.\nÀ utiliser quand il en parle.'
  }],
]

for (const [nom, attendu, alterer] of rejets) {
  test(`refuse ${nom}`, (t) => {
    const directory = fixture(t)
    const ressource = ressourceValide()
    alterer(ressource)
    ecrire(directory, ressource)

    const validation = run(directory, 'validate.mjs')
    assert.equal(validation.status, 1, validation.stdout)
    assert.match(validation.stderr, /ressource/)
    assert.match(validation.stderr, attendu)
  })
}
