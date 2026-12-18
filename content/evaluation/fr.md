---
titre: Évaluer votre niveau en IA
accroche: Où vous en êtes vraiment avec l'IA, et ce qui vous manque encore pour qu'elle travaille pour vous.
intro: "Chaque question porte sur ce que vous faites déjà avec l'IA, et le résultat montre ce qui vous manque encore. Vos réponses restent dans votre navigateur : seul le niveau obtenu est compté, sans vous identifier."
questions:
  contexte:
    libelle: Vos assistants d'IA connaissent-ils votre entreprise sans que vous ayez à la réexpliquer ?
    ecart: Sans contexte, l'assistant répond pour une entreprise moyenne, pas pour la vôtre. Avec un projet, chaque réponse part de vos clients, de vos prix et de votre ton.
    options:
      projets: J'ai un projet par sujet, c'est-à-dire un espace où l'assistant garde mes documents, mes prix et mon ton
      instructions: J'ai rempli ses instructions personnalisées, c'est-à-dire un texte sur moi qu'il lit avant chaque conversation
      texte-colle: Je colle un texte de présentation, les jours où j'y pense
      reexplique: Je lui réexplique tout à chaque fois, comme à un stagiaire qui change tous les lundis
  consigne:
    libelle: Quand vous confiez une tâche importante à l'IA, que contient votre demande ?
    ecart: Une demande d'une phrase obtient une réponse passe-partout, à reprendre presque en entier. Avec le contexte, un exemple et vos critères, la première version part de ce que vous attendez.
    options:
      une-phrase: Une phrase, et je croise les doigts
      precisions: Une phrase et quelques précisions
      cadre: Le contexte, le résultat attendu et sa forme (un email, un tableau, une liste)
      cadre-complet: Tout cela, plus un exemple, ce qui fera dire que c'est réussi, et la consigne de me poser ses questions avant de répondre
  donnees:
    libelle: Qu'est-ce que vous ne mettez jamais dans un assistant d'IA ?
    ecart: Sans règle, un fichier clients ou un chiffre confidentiel peut partir là où vous ne le voulez pas. Avec une règle et des réglages vérifiés, vous confiez vos dossiers en connaissance de cause.
    options:
      au-feeling: J'évite ce qui me semble sensible, au feeling
      regle: Ni données de clients, ni chiffres confidentiels
      regle-et-reglages: "J'ai une règle claire, et j'ai vérifié les réglages de mon compte : si mes conversations servent à entraîner l'IA, et ce que garde l'historique"
      pas-de-regle: Rien de particulier. Mon fichier clients y est peut-être déjà passé en entier
  fiabilite:
    libelle: Comment savez-vous qu'une réponse de l'IA est fausse ?
    ecart: L'IA se trompe avec le même aplomb que quand elle a raison, et un chiffre inventé peut finir chez un client. En sachant la vérifier, vous pouvez lui confier des sujets qui comptent.
    options:
      methode: Je lui demande ses sources ou une recherche sur le web, je lui fais relire sa réponse dans une seconde demande, et je sais sur quels sujets elle se trompe le plus
      verifie: Je vérifie les chiffres, les noms et les sources avant de m'en servir
      sonne-faux: Je le repère quand ça sonne faux
      air-sure: Difficile à dire. Elle a l'air tellement sûre d'elle
  mode:
    libelle: Choisissez-vous l'outil ou le mode de l'assistant selon la tâche ?
    ecart: Le mode par défaut répond vite, même quand la question demandait de chercher ou de raisonner. Le bon mode vous rend une recherche avec ses sources, un raisonnement posé ou un tableau.
    options:
      toujours-pareil: J'utilise toujours le même, de la même façon
      essaye: J'ai essayé un autre mode une fois, pour voir. Puis retour aux habitudes
      active: J'active la recherche sur le web ou l'analyse de fichiers quand la tâche le demande
      choisit: "Je choisis le modèle, c'est-à-dire la version de l'IA, et le mode selon la tâche : raisonnement poussé, recherche, analyse de tableau, image"
  fichiers:
    libelle: "L'IA travaille-t-elle sur vos documents : devis, tableaux, contrats, emails ?"
    ecart: Sans vos fichiers, l'IA travaille à l'aveugle et vous recopiez tout à la main. Avec eux, elle compare des devis, résume un contrat ou vous rend un tableau à relire avant de l'envoyer.
    options:
      copier-coller: J'en ai copié-collé un extrait, une fois ou deux
      analyse: Je lui donne régulièrement des fichiers à analyser
      fichiers-finis: Elle me rend des fichiers finis, un tableur ou un document, que j'utilise après relecture
      jamais: Non. Mes documents et elle ne se sont jamais rencontrés
  connecteurs:
    libelle: Votre assistant est-il relié à vos outils (messagerie, agenda, documents partagés), c'est-à-dire autorisé à y lire ce dont il a besoin ?
    ecart: Sans lien, vous faites le messager entre vos emails, votre agenda et l'assistant. Relié, il retrouve lui-même un échange ou un rendez-vous et prépare la suite.
    options:
      copier-coller: Relié ? Je fais déjà du copier-coller entre les deux, c'est un lien, non ?
      regarde: J'ai regardé comment faire, sans aller au bout
      un-outil: J'en ai relié un, et je m'en sers
      plusieurs: Plusieurs, et l'assistant va chercher l'information lui-même
  automatisation:
    libelle: Une tâche répétitive tourne-t-elle avec l'IA sans que vous ayez à la lancer ?
    ecart: Sans automatisation, c'est-à-dire un enchaînement qui se lance seul, chaque relance et chaque tri d'emails repasse par vous. Avec Make, Zapier ou n8n, la tâche part seule et l'IA y fait sa part.
    options:
      plusieurs: Plusieurs tournent seules, et je vérifie régulièrement qu'elles font le bon travail
      une-tourne: Au moins une tourne seule aujourd'hui
      abandonnee: J'en ai monté au moins une, qui ne tourne plus
      regarde: J'ai regardé des outils comme Make, Zapier ou n8n, sans rien monter
      a-la-main: "Oui : moi, tous les lundis, à la main"
  reutilisation:
    libelle: Vos meilleures demandes sont-elles réutilisables, par vous ou par quelqu'un d'autre ?
    ecart: Une bonne demande refaite de mémoire perd ses meilleurs détails, et personne d'autre ne peut s'en servir. Enregistrée, elle repart chaque fois de sa meilleure version, pour vous comme pour votre équipe.
    options:
      fichier: J'en garde quelques-unes dans un fichier
      enregistrees: Elles sont enregistrées dans l'assistant, par exemple dans un projet, ou dans un GPT ou un Gem, c'est-à-dire un assistant réglé une fois pour une tâche précise
      competences: Elles sont installées comme compétences (des « skills », que l'assistant applique de lui-même quand la tâche s'y prête) ou partagées avec mon équipe, avec des exemples
      historique: Je repars de zéro. Ma meilleure demande dort quelque part dans l'historique
  mesure:
    libelle: Savez-vous ce que l'IA vous rapporte ?
    ecart: Sans mesure, vous ne savez ni où l'IA vous fait gagner du temps, ni où elle vous en coûte. En l'estimant tâche par tâche, vous savez quoi lui confier ensuite.
    options:
      non: Non, je n'ai jamais regardé
      pas-s-en-passer: Je sais juste que je ne pourrais plus m'en passer
      taches: Je sais quelles tâches vont plus vite avec elle
      compare: J'ai comparé, sur quelques tâches, le temps qu'elles prennent avec et sans elle
      estime: J'ai estimé le temps gagné tâche par tâche, et je choisis où l'utiliser ensuite
niveaux:
  niveau-a:
    nom: L'essentiel reste à installer
    texte: "La plupart des pratiques de cette évaluation ne sont pas encore installées chez vous. Ce qui vous manque, juste en dessous, part de vos propres réponses : c'est par là que l'on commence. Ces trois ressources mettent l'IA tout de suite au travail sur votre entreprise : le temps qu'elle peut vous rendre, la phrase qui présente votre offre et le message pour vos anciens clients."
  niveau-b:
    nom: Des pratiques commencées, à approfondir
    texte: Vous avez déjà commencé plusieurs pratiques. Sur l'ensemble de cette évaluation, au moins la moitié peuvent encore aller plus loin. Au-delà, l'IA peut porter des sujets qui pèsent sur vos ventes, à condition de lui donner le bon contexte et de vérifier ce qu'elle rend. Ces trois ressources partent de vos clients, de vos devis et de vos prix, là où une réponse précise compte le plus.
  niveau-c:
    nom: Une pratique étendue, à pousser plus loin
    texte: "Vous avez commencé plus de la moitié des pratiques de cette évaluation. Sur l'ensemble, au moins trois peuvent encore aller plus loin. Au-delà, l'IA fait plus qu'accélérer votre travail : reliée à vos outils et nourrie de votre savoir-faire, elle peut porter une partie du travail des autres. Ces trois ressources vous aident à mettre votre savoir-faire par écrit, à déléguer sans tout refaire, puis à suivre les bons chiffres chaque semaine."
  niveau-d:
    nom: Une pratique avancée
    texte: Vous avez commencé la plupart des pratiques de cette évaluation, sinon toutes, et au moins quatre vont déjà aussi loin qu'elle le mesure. Au-delà, l'IA peut vous aider à regarder devant vous, pas seulement à aller plus vite. Ces trois ressources portent sur votre trésorerie des prochains mois, votre plan d'action et vos prochains rendez-vous de vente.
---
