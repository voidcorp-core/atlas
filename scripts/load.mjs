/**
 * Lecture de la source structurée (`content/`).
 *
 * La source est le contenu de ce dossier ; les fichiers JSON à la racine du
 * dépôt en sont des artefacts générés, conservés pour que les consommateurs
 * existants continuent de fonctionner sans changement.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

import { CARTOGRAPHIE_ROLES } from './taxonomy.mjs'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const LOCALES = ['fr', 'en']

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?/

/** Sépare le frontmatter YAML du corps markdown. */
export function parseDocument(raw, source) {
  const match = FRONTMATTER.exec(raw)
  if (!match) throw new Error(`${source} : frontmatter absent`)

  return {
    data: YAML.parse(match[1]) ?? {},
    body: raw.slice(match[0].length).trim(),
  }
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))

const directoriesIn = (path) =>
  existsSync(path)
    ? readdirSync(path, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : []

export function loadPrompts() {
  const base = join(ROOT, 'content/prompts')

  return directoriesIn(base).map((id) => {
    const meta = readJson(join(base, id, 'meta.json'))
    const locales = Object.fromEntries(
      LOCALES.map((locale) => {
        const file = join(base, id, `${locale}.md`)
        if (!existsSync(file)) throw new Error(`prompt ${id} : ${locale}.md manquant`)
        return [locale, parseDocument(readFileSync(file, 'utf8'), `${id}/${locale}.md`)]
      })
    )
    return { meta, locales, directory: id }
  })
}

export function loadGuides() {
  const base = join(ROOT, 'content/guides')

  return directoriesIn(base).map((slug) => {
    const meta = readJson(join(base, slug, 'meta.json'))
    const locales = Object.fromEntries(
      LOCALES.map((locale) => {
        const file = join(base, slug, `${locale}.md`)
        if (!existsSync(file)) throw new Error(`guide ${slug} : ${locale}.md manquant`)
        return [locale, parseDocument(readFileSync(file, 'utf8'), `${slug}/${locale}.md`)]
      })
    )
    return { meta, locales, directory: slug }
  })
}

export function loadTools() {
  const base = join(ROOT, 'content/tools')
  if (!existsSync(base)) return []

  return readdirSync(base)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => readJson(join(base, file)))
}

/**
 * Cartographies : entretiens conduits, par opposition aux prompts qui sont des
 * gabarits à trou. Chacune porte trois documents par locale - le gabarit de
 * conduite, les consignes de la Carte, celles du Dossier - parce que ce sont
 * trois appels distincts au modèle et non trois sections d'un même texte.
 */
export function loadCartographies() {
  const base = join(ROOT, 'content/cartographies')

  return directoriesIn(base).map((id) => {
    const meta = readJson(join(base, id, 'meta.json'))
    const documents = {}

    for (const role of CARTOGRAPHIE_ROLES) {
      documents[role] = Object.fromEntries(
        LOCALES.map((locale) => {
          const file = join(base, id, `${role}.${locale}.md`)
          if (!existsSync(file)) {
            throw new Error(`cartographie ${id} : ${role}.${locale}.md manquant`)
          }
          return [locale, parseDocument(readFileSync(file, 'utf8'), `${id}/${role}.${locale}.md`)]
        })
      )
    }

    return { meta, documents, directory: id }
  })
}

/**
 * Ressources : la boîte à outils des dirigeants de TPE, chacune livrée en skill
 * installable et essayable une fois sur le site.
 *
 * Français seul, par décision : la règle de parité FR/EN des autres types ne
 * s'applique pas ici. Une ressource n'a donc que `meta.json` et `fr.md`.
 */
export function loadRessources() {
  const base = join(ROOT, 'content/ressources')

  return directoriesIn(base).map((id) => {
    const meta = readJson(join(base, id, 'meta.json'))
    const file = join(base, id, 'fr.md')
    if (!existsSync(file)) throw new Error(`ressource ${id} : fr.md manquant`)
    return { meta, document: parseDocument(readFileSync(file, 'utf8'), `${id}/fr.md`), directory: id }
  })
}

/**
 * Évaluation du niveau en IA : une auto-évaluation sur le site, sans appel au
 * modèle. Il n'y en a qu'une, d'où un dossier unique et non une collection.
 *
 * Même partage que les ressources, et en français seul comme elles :
 * `meta.json` porte la structure qui sert au calcul (questions, options et
 * leurs points, bornes des niveaux, ressources recommandées), `fr.md` porte le
 * texte, indexé par les identifiants déclarés dans `meta.json`.
 */
export function loadEvaluation() {
  const base = join(ROOT, 'content/evaluation')
  for (const name of ['meta.json', 'fr.md']) {
    if (!existsSync(join(base, name))) throw new Error(`évaluation : ${name} manquant`)
  }
  return {
    meta: readJson(join(base, 'meta.json')),
    document: parseDocument(readFileSync(join(base, 'fr.md'), 'utf8'), 'evaluation/fr.md'),
  }
}
