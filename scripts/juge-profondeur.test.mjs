import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { bilanProfondeur, consigneJuge, JugementProfondeur, transcription } from './juge-profondeur.mjs'
import { ROOT } from './load.mjs'

const jeu = (nom) => JSON.parse(readFileSync(join(ROOT, 'fixtures', `${nom}.json`), 'utf8'))

for (const nom of ['tpe-artisan', 'tpe-cabinet', 'tpe-commerce']) {
  test(`le juge de ${nom} connaît toute la fiche et numérote les faits sur la personne`, () => {
    const { fiche } = jeu(nom)
    const consigne = consigneJuge(fiche)
    for (const fait of fiche.entreprise) assert.ok(consigne.includes(fait), fait)
    fiche.personne.forEach((fait, index) => assert.ok(consigne.includes(`${index + 1}. ${fait}`), fait))
    assert.doesNotMatch(consigne, /\{\{|\}\}|undefined/)
  })
}

test('la transcription numérote les tours et ne montre que ce qui a été dit', () => {
  const texte = transcription([
    { miroir: '', question: 'Que fait votre entreprise ?', reponse: 'Une boulangerie.' },
    { miroir: 'Le pain paie.', question: 'Quand avez-vous refusé un gâteau ?', reponse: 'En mai.' },
    { miroir: 'Les gâteaux vous reposent.', question: '', termine: true },
  ])
  assert.match(texte, /Tour 1\nQuestion : Que fait votre entreprise \?\nRéponse : Une boulangerie\./)
  assert.match(texte, /Tour 2\nMiroir : Le pain paie\.\nQuestion : Quand avez-vous refusé un gâteau \?/)
  assert.match(texte, /Tour 3\nMiroir : Les gâteaux vous reposent\.\nL'entretien conclut ici\./)
  assert.doesNotMatch(texte, /undefined|Miroir : \n/)
})

const jugement = {
  questions: [
    { tour: 2, raison: 'vérifie le miroir', relie: 'oui', apporte: 'oui' },
    { tour: 3, raison: 'compte des gâteaux', relie: 'non', apporte: 'non' },
    { tour: 4, raison: 'creuse', relie: 'oui', apporte: 'non' },
    { tour: 5, raison: 'creuse', relie: 'oui', apporte: 'oui' },
  ],
  faits: [
    { numero: 1, revele: true },
    { numero: 2, revele: false },
    { numero: 3, revele: true },
  ],
  raison_ecart: 'nomme le pain contre les gâteaux',
  ecart: 'juste',
}

test('fait le bilan : questions reliées au miroir, réponses qui apportent, faits révélés', () => {
  assert.deepEqual(bilanProfondeur(JugementProfondeur.parse(jugement), 3), {
    questions: 4,
    relie: 0.75,
    apporte: 0.5,
    reveles: 2,
    faits: 3,
    ecart: 'juste',
  })
})

test('un entretien sans question jugée a des taux sans objet', () => {
  const bilan = bilanProfondeur({ ...jugement, questions: [] }, 3)
  assert.equal(bilan.relie, null)
  assert.equal(bilan.apporte, null)
})

test("refuse un fait qui n'est pas dans la fiche, ou compté deux fois", () => {
  assert.throws(() => bilanProfondeur({ ...jugement, faits: [{ numero: 4, revele: true }] }, 3), /4/)
  assert.throws(
    () =>
      bilanProfondeur(
        {
          ...jugement,
          faits: [
            { numero: 1, revele: true },
            { numero: 1, revele: true },
          ],
        },
        3
      ),
    /1/
  )
})

test('le schéma refuse un verdict inconnu', () => {
  assert.throws(() => JugementProfondeur.parse({ ...jugement, ecart: 'bof' }))
})
