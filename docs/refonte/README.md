# La refonte — Belotom

Ce dossier est la copie, dans ce dépôt, de ce que la refonte de la collection
a produit pour ce jeu. L'original et les onze autres vivent dans le dépôt
[`Tomi-Tom/mini-games-docs`](https://github.com/Tomi-Tom/mini-games-docs),
sous `docs/refonte/`.

| Document | Ce qu'il contient |
|---|---|
| [`audit.md`](audit.md) | L'audit du 8 septembre 2026 : chiffres, défauts par gravité, ce qu'il ne faut pas casser, direction d'identité |
| [`plan.md`](plan.md) | Le plan d'implémentation, tâche par tâche, avec ses tests, ses commandes et ses commits |
| [`synthese-collection.md`](synthese-collection.md) | Ce que les douze audits disent ensemble, le système commun `@tombp/arcade`, l'ordre des paliers |
| [`decisions.md`](decisions.md) | Les questions posées à Tom et sa réponse du 8 septembre : **les défauts des plans, partout** |




## Où en est-on

**14 septembre, la nuit** — `@tombp/arcade` passe à 0.1.1 : le bouton de son
restaure le bon volume au lieu de le figer à zéro, `tombp.volume` traverse les
sous-domaines par un cookie `.tombp.fr`, et le contournement
`test.server.deps.inline` (le `dist/` du paquet importait sans extension) a
disparu du `vite.config.ts` du client.

**Vague 1 — parties 1, 2 et 4 du plan** (corrections qui rendent le jeu vrai,
socle de test de rendu, rythme) : lancée le 8 septembre 2026, terminée le
13 septembre.

- 1.1 `8a8a6c5` Donne un vrai corps aux cartes numériques : sept trèfles pour un 7, un seul pour l'as
- 1.2 `4277f4d` Ajoute clampBoxSize : une taille se borne à la place réelle, pas l'inverse
- 1.3 `cba4daf` Donne sa rangée au tapis : le pli se réduit avant de recouvrir un siège
- 1.4 `62e9d01` Replie le libellé d'atout sous 360 px au lieu de le réduire à un liseré
- 1.5 `4212fe8` Fait entrer le worker — le code qui sert la production — dans le typecheck et les tests
- 1.6 `5523dc6` Le bandeau de connexion perdue respecte l'encoche, comme le reste de la barre du haut
- 2.1 `0e5caf1` Installe jsdom et Testing Library : le socle qui manquait pour rendre un composant
- 2.2 `76330dc` Extrait la traduction du HUD en module pur, testable sans navigateur
- 2.3 `6a5b83e` Premier test de rendu : monte le HUD sur une fixture, plus aucun composant à zéro test
- 2.4 — vérification seule, déjà satisfaite par `4212fe8` : aucun diff, donc aucun commit
- 4.1 `1e6c036` Simule le rythme d'une partie, moteur pur, pour chiffrer le choix du score par défaut
- 4.2 `9d301b2` Passe le score cible par défaut à 501 : 1000 était le format le plus long, offert par défaut

(`7a51e36` a déposé ces documents, `4f67eeb` a clos la vague ; ce ne sont pas
des tâches du plan.)

**Vague 2 — parties 3, 5 et 6** (paquet commun, identité et motion,
vérification finale) : menée le 13 septembre, achevée le 14. `@tombp/arcade`
n'a pas été publié : le jeu le consomme depuis `vendor/tombp-arcade-0.1.0.tgz`,
déclaré en `file:` dans `package.json`, et c'est voulu tant que Tom n'a pas
publié.

- 3.1 `e6b821e` Dépend de @tombp/arcade, le cadre commun de la collection
- 3.2 `3fb9ae3` Remplace le lien retour maison par <LienArcade>, sur l'accueil, la pause et la fin
- 3.3 `10053d6` Ajoute le bouton de son partagé — Belotom n'en avait aucun
- 3.4 `9e54671` L'accueil reprend le pitch retenu pour l'identité, au lieu d'une phrase générique
- 3.5 `9cecb8e` L'écran de fin utilise <EcranFin>, le gabarit commun de la collection
- 5.1 `3c5745c` Remplace la palette casino par « la dernière table » : salle, feutre, laiton, craie, cerise
- 5.2 `485891c` Bricolage Grotesque, Instrument Serif, DM Mono — en latin seulement, plus embarquées
- 5.3 `7363701` Ajoute le socle audio synthétisé, sur le modèle de Tartopom — zéro asset
- 5.4 `3ab23db` Le salon devient une table vue de dessus, pas une liste administrative
- 5.5 `ad6f0e3` La fin de partie devient une feuille de score : donne par donne, et un fait saillant
- 5.6 `6424243` Descend l'aide dans le jeu : l'ordre des cartes en filigrane, les trois premières donnes
- 5.7 `72fbd0a` Remplace les émojis système par six pictogrammes au trait, dans le laiton
- 5.8 à 5.15 `7c38313` `cefbeb8` `39ab90c` `15b6e05` `c313ce9` `8d41f5c` `b26c452` `9457923` — les huit gestes, un commit chacun
- 6.1 `0e2187b` Coche la vérification finale : typecheck, tests et build verts d'un bout à l'autre
- 6.2 `2608a2d` Corrige ce que l'audit mobile a trouvé après la refonte : la tranche d'une carte manquait le plancher d'un pixel

**Ajouté le 14 septembre**, en reprenant le travail laissé en cours :

- `f146279` Les polices repassent avant Tailwind : le bundle les jetait en silence
- 6.3 `fb9d99e` Ajoute l'automate qui joue une partie complète à quatre contextes
- `3dc6448` Un lien d'invitation collé dans un onglet ouvert mène enfin à la table
- `5b6b4a4` L'automate dit pourquoi la table ne s'ouvre pas, au lieu d'un délai dépassé

Le premier répare un défaut que rien ne signalait : `@import 'tailwindcss'`
ouvrait `index.css`, donc l'import des trois polices arrivait après des règles
et PostCSS le jetait en silence. Le fichier source portait les polices, le
bundle n'en gardait aucune trace, et la table tournait en police système en
production. `grep -c fonts.googleapis.com` sur `dist/assets/*.css` : `0` avant,
`1` après, et un test de `typography.test.ts` fige désormais l'ordre.

Les deux autres viennent de l'automate de la tâche 6.3 : écrire quelque chose
qui joue vraiment une partie fait apparaître ce qu'aucun test de rendu ne
voyait — un invité qui colle le lien de la table dans un onglet déjà ouvert
restait sur « créer une table », code vide.

**État vérifié le 14 septembre**, contrôle complet
(`npm run typecheck && npm run test && npm run build`) :

- typecheck vert sur les quatre paquets ;
- **246 tests passés, 3 ignorés, sur 27 fichiers** (147 moteur, 43 serveur,
  54 client, 2 worker) ;
- le client construit ; zéro fichier de police dans `dist/`, et l'adresse des
  polices bien présente dans le CSS construit ;
- l'automate mène une partie de 501 points de bout en bout : trois passages à
  « 0 erreurs », 4 à 5 donnes, 145 à 188 s — zéro erreur de page, zéro
  réponse ≥ 400, la fin vue des quatre écrans ;
- `git status` vide, 37 commits d'avance sur `origin/main`, rien de poussé.

## Vérifié en ligne le 14 septembre au soir

Le dépôt est poussé et déployé : `main` et `origin/main` portent le même
`c515709`, et `https://belotom.tombp.fr` le sert. Cette passe-ci ne vérifie
plus sur le papier — elle joue.

**En production, une partie entière, quatre contextes de navigateur, trois
formats à la fois** (l'hôte et un invité à 1 280 × 800, un à 390 × 844, un à
820 × 1 180) : **« 0 erreurs, 5 donnes, 473 s »**, table `W23E`. Zéro
`pageerror`, zéro réponse ≥ 400, zéro avertissement de console, la fin vue
des quatre écrans. La fonction `api/socket` répond donc vraiment, et pas
seulement le fichier statique.

Ce qui a été vu marcher en ligne : l'accueil et son pitch, le lien `ARCADE`
(`https://arcade.tombp.fr/#TBP-001`), 501 par défaut, la création d'une
table, l'arrivée des trois autres par le lien d'invitation, le salon en
croix, la distribution, les deux tours d'enchères, les cartes à pips (7♣
porte sept trèfles, A♣ un seul), le pli qui ne recouvre aucun siège, le
récapitulatif de donne, l'écran de fin `<EcranFin>` avec sa feuille de score
donne par donne, et les quatre actions `REJOUER · ARCADE · PARTAGER ·
QUITTER` — `REJOUER` chez l'hôte seul, comme prévu.

**Les polices, en ligne.** C'était la question ouverte du matin, et un défaut
de classe trouvé ailleurs dans la collection (un `@import` de polices placé
après `@import 'tailwindcss'`, que Vite supprime au build). Belotom n'est pas
touché — `f146279` l'avait déjà remis en tête — et la production le prouve :
`document.fonts.size` vaut 17, l'état est `loaded`, trois `.woff2` partent
vers `fonts.gstatic.com`, et la mesure au banc donne 984 px pour Bricolage
Grotesque contre 866 px pour son repli. Le corps et les titres rendent bien
`"Bricolage Grotesque"`, les chiffres `"DM Mono"`.

**En local**, ce que la partie à quatre ne montre pas : le refus expliqué
(« Il faut fournir à pique. »), le panneau d'aide et ses deux tableaux, le
`<BoutonSon>` du paquet commun (`aria-label` « Couper le son », qui écrit
`tombp.volume` à `0.000` et le garde), les trois robots, la reprise de siège
et de main après F5 en pleine donne, le parcours clavier complet avec un
contour visible sur chaque arrêt, et `prefers-reduced-motion` qui neutralise
le rideau (`transition: 1e-05s` au lieu de 320 ms).

**Quatre défauts trouvés. Trois réparés.**

- `b03a9e9` — le premier choix de score s'annonçait « PARTIE EN 501 1000
  2000 » au lecteur d'écran, au lieu de « 301 » : `<Field>` rend un `<label>`,
  juste au-dessus d'un champ unique et faux au-dessus de quatre boutons. Un
  `role="group"` à la place. Mesuré dans Chrome comme dans jsdom, deux tests
  le figent.
- `2be2f50` — le bouton « copier », qui porte le lien d'invitation et donc
  l'arrivée des trois autres joueurs, mesurait 49 × 24 px, sous le plancher
  de 44 px que la tâche 6.2 exige et se disait respecter. Il mesure 73 × 44.
- `cc6a3cc` — `index.html` portait encore la palette casino d'avant la tâche
  5.1 : `theme-color` à `#0d2b21`, favicone `#0e3a31`/`#c9a227`. Aucun
  contrôle ne l'ouvrait — ce n'est un composant pour personne — et sur
  téléphone c'est pourtant la couleur que le navigateur peint autour de la
  page. Salle, feutre et laiton à la place, plus un test qui lit le fichier.
- Non réparé : les deux écarts de la tâche 6.7, **confirmés en production et
  élargis**, plus un troisième de la même origine. Le détail, les mesures et
  trois options pour chacun sont écrits dans le plan, tâche 6.7 : ils
  demandent une décision de mise en page qui n'appartient pas à cette passe.

**Ce que la vérification n'a pas pu trancher.** Sept des huit « vérifications
visuelles » des tâches 5.8 à 5.14 portent sur du mouvement (une carte doit
« claquer », pas flotter) qu'une capture fixe ne juge pas ; seule celle du
geste 8 l'a été, son critère écrit étant l'absence de saut entre écrans. Et
la partie locale n'a pas pu aller à son terme : le serveur de développement a
été tué deux fois par le ménage d'une machine partagée (`exited with 143`),
ce qui a au moins montré, gratuitement, que le bandeau « Connexion perdue »
fonctionne.

**Ce qui reste.**

- **Tâche 6.5** — la fiche du hub (« Édition Contrée », palette casino) est à
  corriger **dans le dépôt `hub-mini-games`**, pas ici.
- **Tâche 6.6** — faite : poussé le 14 au matin, déployé, et vérifié en ligne
  le 14 au soir par une partie entière (voir la section ci-dessus). Seule son
  étape 5 reste ouverte, et elle dépend de la tâche 6.5, qui est dans un
  autre dépôt.
- **Tâche 6.7** — les écarts que la revue visuelle (6.4) a trouvés,
  maintenant confirmés en production, mesurés, et toujours non corrigés. Ils
  sont trois et non deux : les annonces qui se peignent par-dessus l'écran de
  fin (cause prouvée au pixel, pas déduite) ; le pseudo qui disparaît des
  sièges latéraux du salon — « C… » à 1 280 px, plus rien du tout à 390 px, et
  des commandes qui débordent du cadre quand la table n'est pas pleine ; et
  l'écran de fin illisible à 390 × 844, où la table transparaît à 32 % en
  plein sur la feuille de score. Trois options écrites pour chacun dans le
  plan. Tous demandent un choix de mise en page : à voir avec Tom.
- **Sept des huit « vérifications visuelles » des tâches 5.8 à 5.14**
  restent décochées : ce sont des jugements à l'œil sur des animations (une
  carte doit « claquer », pas flotter), qu'une capture fixe ne tranche pas.
  Les captures de la tâche 6.4 montrent bien la table au repos aux trois
  formats, pas le mouvement. La huitième, celle du geste 8 (tâche 5.15), est
  cochée depuis le 14 au soir : son critère écrit est l'absence de saut entre
  écrans, et il se lit sur des images fixes — vérifié aux trois formats en
  production, plus la garde `prefers-reduced-motion` mesurée.
- Deux tests du moteur (`bot.test.ts`, `invariants.test.ts`, inchangés depuis
  août) tournent à 48–49 s pour un délai de 60 s, plus un à 4,9 s pour 5 s.
  Ils échouent si une autre suite lourde tourne en même temps sur la machine ;
  ce n'est pas une régression, seulement un délai serré.

Deux chiffres à garder de la vague 1 : la simulation (tâche 4.1) mesure
5,4 donnes en moyenne pour 501 points contre 11,1 pour 1000 — l'automate, lui,
en a compté 4 et 5 sur des parties réelles.

## Reprendre

1. Lire `plan.md` : il ne reste que les tâches 6.5 (autre dépôt), 6.6 (pousser
   et vérifier en ligne) et 6.7 (les deux écarts consignés par la revue
   visuelle).
2. Le contrôle de référence est `npm run typecheck && npm run test && npm run
   build` — il n'y a pas de script `check` à la racine, malgré le titre de la
   tâche 6.1.
3. Pour rejouer une partie entière : `npm run dev`, puis
   `node scripts/jouer-partie.mjs http://localhost:5173`. Chaque passage
   laisse une table derrière lui et le serveur en tolère huit par origine
   pendant quinze minutes — au neuvième lancement d'affilée, c'est la limite
   qui refuse, pas le jeu.
4. `@tombp/arcade` reste consommé depuis `vendor/` : ne toucher ni à la spec
   ni à l'archive tant que Tom n'a pas publié (voir `synthese-collection.md`
   et `decisions.md`).
