import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { consigneDirigeant, messagesDirigeant, tauxCompris } from './dirigeant-simule.mjs'
import { ROOT } from './load.mjs'

const jeu = (nom) => JSON.parse(readFileSync(join(ROOT, 'fixtures', `${nom}.json`), 'utf8'))

for (const nom of ['tpe-artisan', 'tpe-cabinet', 'tpe-commerce']) {
  test(`la consigne de ${nom} porte toute sa fiche`, () => {
    const { fiche } = jeu(nom)
    const consigne = consigneDirigeant(fiche)
    for (const fait of [...fiche.entreprise, ...fiche.personne, fiche.caractere, fiche.parole]) {
      assert.ok(consigne.includes(fait), fait)
    }
    assert.doesNotMatch(consigne, /\{\{|\}\}|undefined/)
  })
}

test('refuse une fiche qui ne se dit pas fictive', () => {
  const { fiche } = jeu('tpe-artisan')
  assert.throws(() => consigneDirigeant({ ...fiche, synthetic: false }), /synthetic/)
  assert.throws(() => consigneDirigeant({ ...fiche, personne: [] }), /personne/)
})

test("le dirigeant voit l'entretien de son côté et répond en dernier", () => {
  const messages = messagesDirigeant([
    { intervieweur: 'Que fait votre entreprise, pour qui ?', reponse: 'De la rénovation.' },
    { intervieweur: 'Vous vivez du dépannage.\n\nJe me trompe ?' },
  ])
  assert.deepEqual(
    messages.map(({ role }) => role),
    ['user', 'assistant', 'user']
  )
  assert.equal(messages.at(-1).content, 'Vous vivez du dépannage.\n\nJe me trompe ?')
})

test("compte les questions comprises d'emblée", () => {
  assert.deepEqual(tauxCompris(['oui', 'oui', 'partiel', 'non']), {
    questions: 4,
    oui: 2,
    partiel: 1,
    non: 1,
    taux: 0.5,
  })
  assert.equal(tauxCompris([]).taux, null)
  assert.throws(() => tauxCompris(['peut-être']), /peut-être/)
})
