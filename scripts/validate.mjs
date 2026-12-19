/**
 * Validation de la source du registre.
 *
 * Objectif : rendre impossible la classe de défauts qui a motivé la refonte -
 * variables divergentes entre locales, labels inventés à l'écriture, champs
 * absents d'une langue. Toute anomalie est signalée, et le script sort en
 * erreur pour bloquer la CI.
 */
import { z } from 'zod'

import {
  LOCALES,
  loadCartographies,
  loadEvaluation,
  loadGuides,
  loadPrompts,
  loadRessources,
  loadTools,
} from './load.mjs'
import {
  CARTOGRAPHIE_ROLES,
  CATEGORIES,
  DIFFICULTIES,
  LABELS,
  LEVIERS,
  METIERS,
  RUNTIME_TOKENS,
  USER_INPUT_TOKEN,
  VARIABLE_TYPES,
} from './taxonomy.mjs'
import { VARIABLES } from './variables.mjs'

const problems = []
const fail = (where, message) => problems.push(`${where} : ${message}`)

const TOKEN = /\{\{\s*([^}\s]+)\s*\}\}/g
const tokensIn = (text) => [...new Set([...text.matchAll(TOKEN)].map((match) => match[1]))].sort()

const slug = z.string().regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, 'identifiant en minuscules')

const promptMetaSchema = z.object({
  id: slug,
  category: z.enum(CATEGORIES),
  difficulty: z.enum(DIFFICULTIES),
  order: z.number().int().nonnegative(),
  labels: z.array(z.enum(Object.keys(LABELS))).min(1).max(5),
  variables: z.array(
    z.object({ name: z.enum(Object.keys(VARIABLES)), type: z.enum(VARIABLE_TYPES) })
  ),
  featured: z.boolean().optional(),
})

const promptTextSchema = z.object({
  name: z.string().min(1),
  hook: z.string().min(1).max(120),
  description: z.string().min(1),
  gains: z.string().min(1),
  example_input: z.string().min(1).nullable(),
  example_output: z.string().nullable(),
})

const guideMetaSchema = z.object({
  draft: z.boolean().optional(),
  id: z.string().min(1),
  slug,
  category: z.string().min(1),
  difficulty: z.enum(DIFFICULTIES),
  readTime: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  order: z.number().int().nonnegative(),
})

const guideTextSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
})

// Les trois gains décomposent la promesse pour la page : ce qu'on va savoir,
// ce qu'on pourra faire, ce que ça coûte. Le nombre est fixe parce qu'une page
// qui en aligne sept ne promet plus rien de précis. Cartographies et ressources
// les affichent de la même façon, d'où un seul schéma.
const gainsSchema = z
  .array(z.object({ titre: z.string().min(1), detail: z.string().min(20) }))
  .length(3)

const cartographieMetaSchema = z.object({
  draft: z.boolean().optional(),
  id: slug,
  category: z.enum(CATEGORIES),
  difficulty: z.enum(DIFFICULTIES),
  order: z.number().int().nonnegative(),
  labels: z.array(z.enum(Object.keys(LABELS))).min(1).max(5),
  // Le plafond de tours est éditorial : il borne le coût d'un entretien par
  // construction. Le plancher empêche une conclusion prématurée.
  tours: z
    .object({ min: z.number().int().positive(), max: z.number().int().positive() })
    .refine((value) => value.min < value.max, 'tours.min doit être inférieur à tours.max'),
  axes: z.array(slug).min(2).max(6),
})

const cartographieTextSchema = z.object({
  name: z.string().min(1),
  hook: z.string().min(1).max(120),
  // La promesse est le point de conversion : elle doit nommer ce qu'on va
  // savoir, ce qu'on pourra faire, le coût honnête et la tension pressentie.
  // Sa longueur minimale n'est pas cosmétique, elle rend improbable une
  // promesse creuse en trois mots.
  promesse: z.string().min(80),
  gains: gainsSchema,
  // Les objections à lever avant qu'on confie quelque chose d'intime. Courtes,
  // vérifiables, jamais des arguments de vente.
  garanties: z.array(z.string().min(1).max(90)).min(2).max(4),
  description: z.string().min(1),
  attribution: z.string().min(1).optional(),
  echelle: z.object({
    libelle: z.string().trim().min(1),
    description: z.string().trim().min(1),
  }).optional(),
  axes: z.record(slug, z.string().min(1)),
})

const cartographieDocumentSchema = z.object({ titre: z.string().min(1) })

// Le nom d'un skill suit les règles de Claude : minuscules, chiffres et tirets,
// 64 caractères au plus, sans les mots réservés « claude » ni « anthropic ».
const skillName = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'minuscules, chiffres et tirets')
  .refine((value) => !/claude|anthropic/.test(value), 'mot réservé (claude, anthropic)')

const unique = (values) => new Set(values).size === values.length

// Stricts : une clé mal orthographiée serait sinon ignorée en silence. Un
// `Draft: true` publierait ainsi une ressource censée rester cachée.
const ressourceMetaSchema = z.strictObject({
  draft: z.boolean().optional(),
  id: skillName,
  levier: z.enum(Object.keys(LEVIERS)),
  // Vide : la ressource vaut pour tous les métiers.
  metiers: z.array(z.enum(Object.keys(METIERS))).refine(unique, 'métier en double'),
  order: z.number().int().nonnegative(),
  // Clé du futur module de formation Void Edge. Vide tant que la formation
  // n'est pas découpée : le site renvoie alors vers l'appel de 15 minutes.
  module: slug.nullable().optional(),
})

const ressourceTextSchema = z.strictObject({
  titre: z.string().min(1),
  accroche: z.string().min(1).max(120),
  // C'est sur elle que Claude décide de déclencher le skill. 200 caractères est
  // la limite d'import de claude.ai ; les chevrons y sont refusés. Une seule
  // ligne, pour que le frontmatter du SKILL.md reste lisible partout.
  description: z
    .string()
    .min(1)
    .max(200)
    .refine((value) => !/[<>]/.test(value), 'chevrons < et > interdits')
    .refine((value) => !/[\r\n]/.test(value), 'une seule ligne'),
  gains: gainsSchema,
  exemple: z.object({ avant: z.string().min(1), apres: z.string().min(1) }),
  essai: z.object({
    champs: z
      .array(
        z.object({
          nom: z.string().regex(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/, 'nom en MAJUSCULES_SOULIGNÉES'),
          type: z.enum(VARIABLE_TYPES),
          libelle: z.string().min(1),
          exemple: z.string().min(1),
        })
      )
      .min(1)
      .max(4)
      .refine((champs) => unique(champs.map(({ nom }) => nom)), 'nom de champ en double'),
  }),
})

// Emoji : pictogrammes affichés en emoji par défaut, ou forcés par le
// sélecteur de variante U+FE0F. Les flèches et symboles typographiques passent.
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/u

const toolSchema = z.object({
  id: slug,
  category: z.string().min(1),
  link: z.url(),
  order: z.number().int().nonnegative(),
  name: z.string().min(1),
  description: z.object({ fr: z.string().min(1), en: z.string().min(1) }),
  why: z.object({ fr: z.string().min(1), en: z.string().min(1) }),
})

const check = (schema, value, where) => {
  const result = schema.safeParse(value)
  if (!result.success) {
    for (const issue of result.error.issues) {
      fail(where, `${issue.path.join('.') || '(racine)'} - ${issue.message}`)
    }
  }
  return result.success
}

// --- prompts -------------------------------------------------------------
const prompts = loadPrompts()
const seenOrders = new Map()

for (const { meta, locales, directory } of prompts) {
  const where = `prompt ${directory}`

  if (!check(promptMetaSchema, meta, `${where}/meta.json`)) continue
  if (meta.id !== directory) fail(where, `l'identifiant « ${meta.id} » ne correspond pas au dossier`)

  if (seenOrders.has(meta.order)) {
    fail(where, `rang ${meta.order} déjà pris par ${seenOrders.get(meta.order)}`)
  }
  seenOrders.set(meta.order, directory)

  const declared = meta.variables.map((variable) => variable.name).sort()

  for (const locale of LOCALES) {
    check(promptTextSchema, locales[locale].data, `${where}/${locale}.md`)

    const used = tokensIn(locales[locale].body)
    const unknown = used.filter((name) => !VARIABLES[name])
    if (unknown.length > 0) {
      fail(`${where}/${locale}.md`, `jeton hors vocabulaire : ${unknown.join(', ')}`)
    }

    const undeclared = used.filter((name) => !declared.includes(name))
    if (undeclared.length > 0) {
      fail(`${where}/${locale}.md`, `variable utilisée mais non déclarée : ${undeclared.join(', ')}`)
    }

    const unused = declared.filter((name) => !used.includes(name))
    if (unused.length > 0) {
      fail(`${where}/${locale}.md`, `variable déclarée mais absente du corps : ${unused.join(', ')}`)
    }

    if (declared.length > 0 && !used.includes(USER_INPUT_TOKEN)) {
      fail(`${where}/${locale}.md`, `le placeholder {{${USER_INPUT_TOKEN}}} est attendu en fin de prompt`)
    }
  }

  // Le cœur de la garantie : les deux locales exposent le même formulaire.
  const [fr, en] = LOCALES.map((locale) => tokensIn(locales[locale].body).join(','))
  if (fr !== en) fail(where, `variables divergentes entre locales - FR: ${fr} | EN: ${en}`)
}

// --- guides --------------------------------------------------------------
const guides = loadGuides()
const seenSlugs = new Set()

for (const { meta, locales, directory } of guides) {
  const where = `guide ${directory}`
  if (!check(guideMetaSchema, meta, `${where}/meta.json`)) continue
  if (meta.slug !== directory) fail(where, `le slug « ${meta.slug} » ne correspond pas au dossier`)
  if (seenSlugs.has(meta.slug)) fail(where, 'slug en double')
  seenSlugs.add(meta.slug)

  for (const locale of LOCALES) {
    check(guideTextSchema, locales[locale].data, `${where}/${locale}.md`)
    if (locales[locale].body.length < 200) {
      fail(`${where}/${locale}.md`, 'contenu anormalement court')
    }
  }
}

// --- cartographies -------------------------------------------------------
const cartographies = loadCartographies()
const seenCartographies = new Set()

for (const { meta, documents, directory } of cartographies) {
  const where = `cartographie ${directory}`

  if (!check(cartographieMetaSchema, meta, `${where}/meta.json`)) continue
  if (meta.id !== directory) fail(where, `l'identifiant « ${meta.id} » ne correspond pas au dossier`)
  if (seenCartographies.has(meta.id)) fail(where, 'identifiant en double')
  seenCartographies.add(meta.id)

  for (const locale of LOCALES) {
    const entretien = documents.entretien[locale]
    check(cartographieTextSchema, entretien.data, `${where}/entretien.${locale}.md`)

    // Les axes sont la structure de la carte : ils sont déclarés une fois dans
    // meta.json et seuls leurs libellés sont traduits. Une divergence ici
    // produirait une carte dont les axes changent selon la langue.
    const libelles = Object.keys(entretien.data.axes ?? {}).sort()
    const declares = [...meta.axes].sort()
    if (libelles.join(',') !== declares.join(',')) {
      fail(
        `${where}/entretien.${locale}.md`,
        `axes divergents - meta: ${declares.join(', ')} | libellés: ${libelles.join(', ')}`
      )
    }

    const used = tokensIn(entretien.body)
    const unknown = used.filter((name) => !RUNTIME_TOKENS.includes(name))
    if (unknown.length > 0) {
      fail(`${where}/entretien.${locale}.md`, `jeton hors vocabulaire : ${unknown.join(', ')}`)
    }

    // Sans ces trois jetons, le moteur ne peut ni borner l'entretien ni
    // transmettre l'état de la carte : la conduite dériverait silencieusement.
    for (const requis of ['TOURS_MAX', 'TOUR_COURANT', 'CARTE_PRECEDENTE']) {
      if (!used.includes(requis)) {
        fail(`${where}/entretien.${locale}.md`, `jeton {{${requis}}} attendu dans le gabarit`)
      }
    }

    for (const role of CARTOGRAPHIE_ROLES) {
      const document = documents[role][locale]
      if (role !== 'entretien') {
        check(cartographieDocumentSchema, document.data, `${where}/${role}.${locale}.md`)
      }
      if (document.body.length < 200) {
        fail(`${where}/${role}.${locale}.md`, 'consignes anormalement courtes')
      }
    }
  }

  const scales = LOCALES.map((locale) => documents.entretien[locale].data.echelle !== undefined)
  if (scales[0] !== scales[1]) fail(where, 'échelle présente dans une seule locale')

  const [fr, en] = LOCALES.map((locale) => tokensIn(documents.entretien[locale].body).join(','))
  if (fr !== en) fail(where, `jetons divergents entre locales - FR: ${fr} | EN: ${en}`)
}

// --- ressources ----------------------------------------------------------
const ressources = loadRessources()
const seenRessourceOrders = new Map()

for (const { meta, document, directory } of ressources) {
  const where = `ressource ${directory}`

  if (check(ressourceMetaSchema, meta, `${where}/meta.json`)) {
    if (meta.id !== directory) fail(where, `l'identifiant « ${meta.id} » ne correspond pas au dossier`)
    if (seenRessourceOrders.has(meta.order)) {
      fail(where, `rang ${meta.order} déjà pris par ${seenRessourceOrders.get(meta.order)}`)
    }
    seenRessourceOrders.set(meta.order, directory)
  }

  check(ressourceTextSchema, document.data, `${where}/fr.md`)

  // Un skill installé n'a pas de formulaire : un jeton y resterait littéral.
  if (document.body.includes('{{')) {
    fail(`${where}/fr.md`, 'jeton {{…}} interdit dans les consignes d’un skill')
  }
  if (document.body.length < 200) fail(`${where}/fr.md`, 'consignes anormalement courtes')

  const emoji = EMOJI.exec(`${JSON.stringify(meta)}\n${JSON.stringify(document.data)}\n${document.body}`)
  if (emoji) fail(where, `emoji interdit : ${emoji[0]}`)
}

// --- évaluation ----------------------------------------------------------
// Le site calcule le score par une fonction pure, à partir de cette structure
// seule : la somme des points des options choisies désigne un niveau. L'ordre
// des options est l'ordre d'affichage, libre : aucune règle ne suppose des
// points croissants, pour que la meilleure réponse ne soit pas toujours la
// dernière. Le score maximum prend donc le maximum de chaque question. Chaque
// règle ci-dessous ferme un cas où ce calcul tomberait à côté - un score sans
// niveau, un score dans deux niveaux, une recommandation vers une page absente.
const evaluation = loadEvaluation()
const evaluationWhere = 'évaluation'

const idsUniques = (items) => unique(items.map(({ id }) => id))

const evaluationMetaSchema = z.strictObject({
  // Bornées pour que l'évaluation reste courte, et assez fournies pour que le
  // niveau ne repose pas sur deux réponses.
  questions: z
    .array(
      z.strictObject({
        id: slug,
        options: z
          .array(
            z.strictObject({
              id: slug,
              points: z
                .number()
                .int('points entiers attendus')
                .nonnegative('points négatifs interdits'),
            })
          )
          .min(3, 'au moins 3 options par question')
          .max(5, 'au plus 5 options par question')
          .refine(idsUniques, 'identifiant d’option en double dans la question'),
      })
    )
    .min(8, 'au moins 8 questions')
    .max(10, 'au plus 10 questions')
    .refine(idsUniques, 'identifiant de question en double'),
  // Dans l'ordre croissant des scores : l'ordre déclaré est celui du contrôle
  // de couverture ci-dessous, et celui de l'affichage.
  niveaux: z
    .array(
      z
        .strictObject({
          id: slug,
          min: z.number().int().nonnegative(),
          max: z.number().int().nonnegative(),
          // L'ordre est l'ordre recommandé : la première est à faire d'abord.
          ressources: z
            .array(skillName)
            .length(3, 'exactement 3 ressources par niveau')
            .refine(unique, 'ressource en double dans le niveau'),
          // Clé du futur module de formation, comme pour les ressources. Vide :
          // le site renvoie vers l'appel de 15 minutes.
          module: slug.nullable(),
        })
        .refine(({ min, max }) => min <= max, 'min doit être inférieur ou égal à max')
    )
    .refine(idsUniques, 'identifiant de niveau en double'),
})

const evaluationTextSchema = z.strictObject({
  titre: z.string().min(1),
  accroche: z.string().min(1).max(120),
  intro: z.string().min(1),
  // Indexés par les identifiants de meta.json : le texte ne porte aucune
  // structure, la parité est contrôlée plus bas.
  questions: z.record(
    slug,
    z.strictObject({
      libelle: z.string().min(1),
      // Ce que la personne perd sans la pratique, puis ce qu'elle rend
      // possible. Le site l'affiche dans « Ce qui vous manque » pour les
      // questions où elle a peu de points : une ou deux phrases, pas plus.
      ecart: z.string().trim().min(1, 'écart vide').max(220, 'écart de plus de 220 caractères'),
      options: z.record(slug, z.string().min(1)),
    })
  ),
  niveaux: z.record(slug, z.strictObject({ nom: z.string().min(1), texte: z.string().min(1) })),
})

/** Signale tout identifiant déclaré sans texte, et tout texte sans identifiant. */
function parite(where, declares, rediges) {
  for (const id of declares.filter((id) => !rediges.includes(id))) {
    fail(where, `« ${id} » déclaré dans meta.json sans texte dans fr.md`)
  }
  for (const id of rediges.filter((id) => !declares.includes(id))) {
    fail(where, `« ${id} » rédigé dans fr.md sans déclaration dans meta.json`)
  }
}

{
  const { meta, document } = evaluation
  const metaValide = check(evaluationMetaSchema, meta, `${evaluationWhere}/meta.json`)
  const texteValide = check(evaluationTextSchema, document.data, `${evaluationWhere}/fr.md`)

  if (metaValide) {
    // Couverture : de 0 au score maximum, chaque score tombe dans exactement un
    // niveau. Les niveaux sont parcourus dans l'ordre déclaré, chacun devant
    // commencer juste après la fin du précédent.
    const scoreMax = meta.questions.reduce(
      (total, { options }) => total + Math.max(...options.map(({ points }) => points)),
      0
    )
    let attendu = 0
    for (const { id, min, max } of meta.niveaux) {
      if (min > attendu) fail(evaluationWhere, `trou : les scores ${attendu} à ${min - 1} n'ont aucun niveau`)
      if (min < attendu) fail(evaluationWhere, `chevauchement : le niveau « ${id} » commence à ${min}, déjà couvert`)
      attendu = Math.max(attendu, max + 1)
    }
    if (attendu <= scoreMax) {
      fail(evaluationWhere, `trou : les scores ${attendu} à ${scoreMax} n'ont aucun niveau`)
    }
    if (attendu > scoreMax + 1) {
      fail(evaluationWhere, `les niveaux dépassent le score maximum possible (${scoreMax})`)
    }

    // Une recommandation pointe une ressource du catalogue publié : un
    // brouillon n'est pas dans ressources.fr.json, le site n'aurait rien à
    // afficher.
    const catalogue = new Map(ressources.map(({ meta: { id, draft } }) => [id, draft === true]))
    for (const niveau of meta.niveaux) {
      for (const id of niveau.ressources) {
        if (!catalogue.has(id)) fail(evaluationWhere, `niveau « ${niveau.id} » : ressource inconnue « ${id} »`)
        else if (catalogue.get(id)) {
          fail(evaluationWhere, `niveau « ${niveau.id} » : ressource en brouillon « ${id} »`)
        }
      }
    }
  }

  if (metaValide && texteValide) {
    const texte = document.data
    parite(
      `${evaluationWhere} questions`,
      meta.questions.map(({ id }) => id),
      Object.keys(texte.questions)
    )
    for (const question of meta.questions) {
      const redigee = texte.questions[question.id]
      if (redigee === undefined) continue
      parite(
        `${evaluationWhere} question ${question.id}, options`,
        question.options.map(({ id }) => id),
        Object.keys(redigee.options)
      )
    }
    parite(
      `${evaluationWhere} niveaux`,
      meta.niveaux.map(({ id }) => id),
      Object.keys(texte.niveaux)
    )
  }

  // Le texte est affiché tel quel par le site, sans formulaire : un jeton y
  // resterait littéral.
  if (`${JSON.stringify(document.data)}\n${document.body}`.includes('{{')) {
    fail(`${evaluationWhere}/fr.md`, 'jeton {{…}} interdit dans le texte de l’évaluation')
  }
  // Tout le texte vit dans le frontmatter : un corps serait ignoré en silence.
  if (document.body.length > 0) fail(`${evaluationWhere}/fr.md`, 'corps inattendu après le frontmatter')

  const emoji = EMOJI.exec(`${JSON.stringify(meta)}\n${JSON.stringify(document.data)}\n${document.body}`)
  if (emoji) fail(evaluationWhere, `emoji interdit : ${emoji[0]}`)
}

// --- outils --------------------------------------------------------------
const seenTools = new Set()
for (const tool of loadTools()) {
  const where = `outil ${tool.id}`
  if (!check(toolSchema, tool, where)) continue
  if (seenTools.has(tool.id)) fail(where, 'identifiant en double')
  seenTools.add(tool.id)
}

// --- verdict -------------------------------------------------------------
if (problems.length > 0) {
  console.error(`${problems.length} anomalie(s) :\n`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

console.log(
  `registre valide : ${prompts.length} prompts, ${cartographies.length} cartographies, ${guides.length} guides, ${ressources.length} ressources, une évaluation de ${evaluation.meta.questions.length} questions, ${seenTools.size} outils`
)
