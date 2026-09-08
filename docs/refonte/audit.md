# Audit — Belotom (TBP-001)

Audit mené le 8 septembre 2026 sur le dépôt local (`main`, propre, dernier
commit `1ed7c29 Rend la table jouable au pouce`) et sur la production
`https://belotom.tombp.fr`.

## Verdict en 5 lignes

Belotom est le jeu le plus solidement construit de la collection sur le plan
technique — moteur pur, serveur qui fait autorité, 206 tests verts, **zéro
erreur console sur une partie complète de douze donnes**, et une production
vérifiée jouable jusqu'à la victoire. Son pire défaut n'est pas un bug : ce sont
**les cartes elles-mêmes, qui ne portent pas leur rang** — le 7 et le 10 de
trèfle sont deux images identiques, et l'on lit sa main à un index de vingt
pixels. Sa meilleure qualité est la couche d'animation et de cadence : rien ne
se téléporte, chaque état a son temps de lecture, et cela se voit. Priorité :
**refonte UI/UX** — le moteur et le réseau ne bougent pas d'une ligne, tout le
travail est dans le dessin des cartes, la géométrie de la table et l'identité.
Note globale : **6,5 / 10** (technique 8,5 · exécution 6 · stabilité 8 ·
identité 4).

## Chiffres

| Mesure | Valeur |
|---|---|
| LOC moteur | 2 614 source · 1 814 tests |
| LOC serveur | 2 192 source · 586 tests |
| LOC client | 5 980 source · 203 tests |
| LOC worker | 113 source · **0 test** |
| Tests | **206 passés, 0 échec, 3 ignorés** (145 moteur + 43 serveur + 18 client) en 8,2 s |
| `npm run typecheck` | vert (mais **n'inclut pas `@belotom/worker`**) |
| Erreurs console, partie complète 4 contextes | **0** (0 `pageerror`, 0 requête ≥ 400) |
| Durée d'une partie jouée | **1 105 s (18 min 25) pour 12 donnes**, avec quatre joueurs qui cliquent instantanément → ~92 s/donne de temps machine pur |
| Partie de fumée contre la production | **verte** — 19 donnes, 128 cartes, Durable Object `belotom-salon.yamstom-worker.workers.dev` |
| `dist/` | **1,3 Mo** — JS 434 Ko (138 Ko gzip) · CSS 56 Ko (23 gzip) · polices 252 Ko · cartes 620 Ko (64 WebP) |
| Cibles tactiles < 44 px (table, 390 px) | **0** |
| Cibles hors écran (table, 320/390 px) | **0** |
| `scrollWidth === innerWidth` | vrai à 320, 360, 390, 820 |
| `window.scrollY` après le geste tactile | 0 |
| Chevauchement mesuré tapis / siège (1280×800) | **117 px de haut sur 120 de large** |
| Fichiers > 600 lignes | 1 (`packages/server/src/rooms.ts`, 1 123) |
| `any` hors tests | 0 · `TODO`/`FIXME` : 0 · `console.log` dans le code applicatif : 0 |
| ESLint | **absent** du dépôt |

---

## A. Technique

### Ce qui est juste

**Le moteur est vraiment pur.** Aucun `window`, `document` ni `process` dans
`game.ts`, `rules.ts`, `scoring.ts`, `views.ts` ; le seul `Math.random` est une
valeur par défaut de paramètre `Rng`, donc injectable — c'est ce qui permet les
120 parties aléatoires de `invariants.test.ts`. Seul `arena.ts` lit
`process.argv`, mais c'est un banc d'essai en ligne de commande, pas du moteur.

**Le client ne décide de rien.** Les dix-huit imports de `@belotom/engine` côté
client sont soit des types, soit des fonctions de présentation (`suitOf`,
`teamOf`, `sortHand`, `SUIT_LABELS`). Le seul rejeu de règles est
`lib/refusal.ts`, qui sert à **expliquer** un refus, pas à l'autoriser : le
serveur revalide tout. `viewFor(state, seat)` fait bien le filtrage. C'est
propre, et c'est rare.

**Le typage est sérieux** : zéro `any` hors tests, `strict` partout, aucun
`@ts-ignore`. Zéro `TODO`, zéro `console.log` oublié dans le code applicatif
(les seuls sont dans `arena.ts`, `smoke*.ts` et `bots.ts`, qui sont des outils
en ligne de commande).

**La couverture de règles est réelle**, pas cosmétique : `conformance.test.ts`
(883 lignes, 79 cas) rejoue le règlement FFB point par point, `invariants.test.ts`
joue 120 parties entières, `bot.test.ts` vérifie qu'un robot ne joue jamais une
carte interdite sur des parties complètes. C'est la meilleure suite de tests de
la collection.

### Ce qui cloche

**1. Le paquet qui sert la production est celui que la CI ne vérifie pas.**
Le bundle de production contient `belotom-salon.yamstom-worker.workers.dev` :
le canal temps réel vit dans le Durable Object, donc dans `packages/worker`. Or
le script racine `typecheck` enchaîne engine → server → client et **s'arrête
là** ; `npm test` aussi ; `.github/workflows/ci.yml` non plus n'en parle pas. Le
worker n'a par ailleurs **aucun test** (113 lignes, un seul fichier). Une
régression dans le seul code qui sert les joueurs passerait la CI au vert.
*Constaté* : `npm run typecheck -w @belotom/worker` fonctionne mais n'est appelé
nulle part ; `ls packages/worker/src/` ne rend que `index.ts`.

**2. Aucun test ne traduit l'état en affichage.** Les 18 tests du client portent
sur deux modules de calcul pur : `layout.test.ts` (13, la géométrie de
l'éventail) et `handAnimation.test.ts` (5, les délais). **Zéro composant n'est
rendu**, aucune dépendance de test de rendu n'est installée. C'est exactement
l'angle mort annoncé dans le brief, et c'est là que vivent les défauts
mesurés plus bas : un test qui aurait rendu `<Table>` avec un pli en cours et
comparé les rectangles aurait vu la collision du §D en une ligne.

**3. Socket.IO est embarqué pour rien dans le paquet livré.**
`lib/socket.ts` fait `import { io } from 'socket.io-client'` au sommet du
module, sans condition. Quand `VITE_CHANNEL_URL` est renseigné — c'est le cas en
production — `legacy` vaut `null` et la bibliothèque n'est jamais appelée, mais
elle reste dans le bundle. *Constaté* : `grep -o "engine\.io\|polling"` sur
`https://belotom.tombp.fr/assets/index-dYty2kcG.js` rend `engine.io` ×1 et
`polling` ×9. Un `import()` dynamique dans la branche `legacy` économiserait
plusieurs dizaines de kilo-octets sur les 434.

**4. Les polices sont livrées quatre fois et en deux formats.**
`dist/assets/` contient **20 fichiers de police** : JetBrains Mono en latin,
latin-ext, grec, cyrillique **et** vietnamien, chacun en `woff` **et** `woff2`,
en 400 et 700 ; plus Outfit en latin et latin-ext. Soit 252 Ko pour un jeu dont
toute l'interface est en français et dont le monospace ne sert qu'à afficher des
chiffres. Aucun navigateur cible ne lit le `woff` quand le `woff2` existe.
Économie immédiate : ~150 Ko, sans rien changer à l'écran.

**5. `RoomManager` fait 1 123 lignes et une trentaine de responsabilités** :
validation d'entrées, limitation de débit, sièges, robots, minuteries,
déconnexions, actions de jeu, ménage. C'est le seul fichier au-delà de 600
lignes, et il est au centre du serveur. Il se coupe naturellement en trois
(composition de table / partie en cours / échéances).

**6. Pas d'ESLint.** Aucune configuration dans le dépôt ; la seule règle
appliquée est `tsc`. Le commentaire `// eslint-disable-next-line
react-hooks/exhaustive-deps` de `BiddingPanel.tsx:72` désactive donc une règle
que rien n'exécute — c'est un signal que la règle a manqué un jour et que le
garde-fou n'est plus branché.

**7. Hygiène du dépôt.** Sont versionnés : `playing_cards/` (106 fichiers,
~6 Mo, dont `all.png` à 5,9 Mo) que le README dit « non servis en production » ;
`home.png` (744 Ko) à la racine, une capture d'écran oubliée ; et
`packages/worker/.wrangler/state/…/*.sqlite-wal` (316 Ko) — **l'état local de
wrangler est commité**, `.wrangler/` manque au `.gitignore`.

**8. `api/socket.ts` et le `functions` de `vercel.json` sont morts** depuis la
bascule vers le Durable Object. Ils décrivent une architecture que
`docs/RESEAU.md` documente comme cassée, et qu'un lecteur pressé croira encore
active.

### Accessibilité

Bonne dans l'ensemble et manifestement pensée : `aria-label` sur chaque carte
(« Jouer le valet de pique », « Neuf de cœur — injouable ici »), `role="button"`
et `tabIndex` sur les cartes y compris injouables (« on doit pouvoir parcourir
sa main pour préparer le coup suivant »), `aria-live="polite"` sur la bannière
de tour, les annonces et les avis, `:focus-visible` global, `sr-only` partout où
un libellé est abrégé, `prefers-reduced-motion` respecté. Trois réserves :
`Home.tsx` n'a aucun attribut ARIA (il s'en remet à de vrais `<label>`, ce qui
est acceptable) ; les icônes de la barre sont des glyphes texte (`⏸`, `⏻`, `👁`)
dont le rendu varie d'une plateforme à l'autre ; et la table n'a pas de raccourci
clavier pour jouer — il faut tabuler à travers huit cartes.

---

## B. Exécution

### Ce qu'on comprend en moins de trente secondes

Beaucoup, et c'est à porter au crédit du jeu. Un nouveau venu comprend sans
lire une règle :

- **qui joue** — le siège actif s'allume en entier, un halo bat autour de
  l'avatar, une bannière « Au tour de Chloé » et une barre de temps sous elle ;
- **ce qu'il peut jouer** — les cartes jouables portent un anneau vert, les
  autres sont désaturées ; un appui sur une carte interdite la fait tressauter
  **et dit pourquoi** (`refusal.ts`) ;
- **quel est l'atout** — une tuile blanche au centre de la barre du haut, plus
  un badge « PRENEUR ♥ » persistant sur le siège du preneur, plus un filigrane
  d'enseigne au centre du tapis ;
- **où en est la partie** — « Donne 1 · pli 3/8 · jusqu'à 1000 », marque
  NOUS/EUX en deux lignes (partie / donne) ;
- **ce qui vient de se passer** — l'encart « dernier pli » permanent, avec les
  cartes à leurs positions de jeu, le nombre de points et le nom du ramasseur.

Le récapitulatif de fin de donne est excellent : « Dedans ! · Denis a pris à
Cœur », les deux colonnes réalisé / plis / score, et un compte à rebours de dix
secondes qu'on peut couper à quatre. C'est de la pédagogie sans texte de règle.

### Ce qu'on ne comprend pas

**1. On ne lit pas ses propres cartes.** C'est le défaut principal du jeu.
Les illustrations ne portent pas le rang : le 7, le 8, le 9, le 10 et l'as
d'une même couleur partagent le **même dessin**, seule change une lettre de
vingt pixels dans le coin. *Constaté* sur `col-desktop-1280x800.png` : une main
de huit cartes où A♣, 10♣ et 7♣ sont trois images identiques, et où R♠, D♠ et
D♣ sont trois couronnes. Or la belote se joue précisément sur l'ordre
V > 9 > A > 10 > R > D > 8 > 7 à l'atout : confondre un 10 (dix points) et un 7
(zéro) est l'erreur qui coûte la donne. Le README dit que le pipeline « efface
les index au build et les redessine en CSS » — c'est vrai, mais cela ne répare
que la lisibilité de l'index, pas l'absence de pips.

**2. Le rythme est lent, et le réglage par défaut est le plus long.** Douze
donnes ont pris **18 minutes 25 avec des joueurs qui cliquent instantanément**,
soit environ 92 secondes de temps machine par donne : la distribution, les 1 700
ms de lecture de chaque pli (×8), les 1 600 ms d'annonce du contrat, les 10 s de
récapitulatif. Avec quatre humains qui réfléchissent, une partie en 1 000 points
dépasse largement la demi-heure. C'est un choix défendable pour une belote entre
amis — mais **1 000 est la valeur par défaut** de l'écran d'accueil, dans une
collection de « mini-jeux » où l'on entre par curiosité. 501 conviendrait mieux
comme porte d'entrée.

**3. Deux couronnes rouges identiques.** En jeu « classique », la dame de cœur
et la dame de carreau sont le même dessin, dans le même rouge ; seule une petite
enseigne sous la lettre les sépare. Le jeu « quatre couleurs » règle cela — mais
il est **rangé dans l'onglet « Les cartes » du panneau d'aide**, derrière un
bouton `?`. Le confort le plus utile du jeu est le mieux caché.

**4. Le panneau d'aide est excellent et personne ne l'ouvrira.** Les deux
tableaux « à l'atout » / « à la couleur » avec l'ordre et les points, et la
phrase « 152 points de cartes, 10 au dernier pli, soit 162 par donne » sont la
meilleure page du jeu (`aide-desktop-1280x800.png`). Elle est opt-in, derrière
une icône, alors que c'est exactement ce qu'il faut savoir au premier pli.

**5. La fin de partie ne donne aucune raison de revenir.** Un émoji 🏆, le score
final, « en 12 donnes », et trois boutons. Aucune trace de ce qui s'est passé :
pas d'historique donne par donne, pas de fait saillant (le capot, la belote, la
donne où l'on a basculé), pas de statistique d'équipe. Dix-huit minutes de jeu
se résument à deux nombres.

**6. Le salon est une liste administrative.** Deux colonnes de lignes de texte
pour une table où l'on est assis en croix. Rien ne montre la géométrie
(partenaire en face, adversaires à gauche et à droite) que le jeu utilisera
ensuite. Sur téléphone, le bouton « Lancer la partie » est mesuré à `top: 855`
sur un écran de 844 : **il faut faire défiler pour trouver l'action principale**
du salon.

---

## C. Stabilité

C'est le point fort, et il est mesuré, pas supposé.

| Épreuve | Résultat |
|---|---|
| Partie complète, 4 contextes, jusqu'à la victoire | **12 donnes, verdict affiché, aucune erreur** |
| Erreurs console / `pageerror` / requêtes ≥ 400 | **0** sur toute la partie |
| Rechargement (F5) en pleine partie | **siège, main et score repris** — 27 éléments de carte présents 3,5 s après |
| Fermeture d'un onglet en pleine donne | **robot substitué**, siège marqué « déco · robot » en rouge, partie continue |
| Six appuis tactiles d'affilée sur la même carte | **une seule carte partie** (`runOnce` d'`actions.ts`, verrou à échéance de 8 s) |
| Redimensionnement 390 → 320 → 844×390 → 390 | aucune casse, aucun débordement |
| Téléphone couché | écran « Belotom se joue à la verticale », correctement borné à `max-height: 480px` **et** `hover: none` — une tablette en paysage n'est pas bloquée |
| Production, partie de bout en bout | **verte** : 19 donnes contre le Durable Object déployé |

Deux réserves.

**Le bandeau « Connexion perdue » couvre la barre du haut.** *Constaté* sur
`m12-apres-deconnexion.png` : il masque le code de la table et le libellé
« ATOUT ». Il est posé en `absolute inset-x-0 top-0` (`App.tsx`) **sans
`env(safe-area-inset-top)`** : sur un iPhone à encoche il passera sous le verre
opaque. C'est très exactement le défaut que `docs/mobile.md` cite pour Motustom.

**Les serveurs de développement de la maison sont fragiles à l'arrêt.** À chaque
interruption, `tsx watch` a écrit « Previous process hasn't exited yet. Force
killing… » deux fois. Sans conséquence sur le jeu, mais cela allonge chaque
redémarrage.

---

## D. UI/UX et identité

### Identité actuelle

**Un tapis vert sombre avec des panneaux de verre et un accent doré : c'est du
« casino app en mode sombre », compétent et anonyme.** Il n'y a ni époque, ni
lieu, ni matière — le feutre est un dégradé radial sans grain, le verre est le
`backdrop-blur` de tout le monde, l'or est une couleur et pas un métal. Les
seuls objets qui pourraient raconter quelque chose — les cartes — sont des
aplats blancs portant un pictogramme géométrique. Et l'iconographie est un
mélange : des émojis système (🏆, 📱, 👁), des glyphes Unicode (⏸, ⏻, ▴, ⇄) et
aucune famille d'icônes.

Palette : `#06211c → #1b5a4b` (feutre), `#c9a227` (or), `#f2a93b` / `#58b6f0`
(nous / eux), `#3fbf8f` (jouable), `#d8332f` / `#1a1f23` (enseignes). C'est
juste et lisible. Typographie : Outfit Variable (une grotesque géométrique
neutre) et JetBrains Mono pour les chiffres. Correct, sans intention.

Le **mouvement**, en revanche, est la vraie réussite : `anim/tokens.ts` sépare
les ressorts (« une carte distribuée claque, elle ne flotte pas ») des temps de
lecture (`HOLD.trick = 1 700 ms`), et la file de synchronisation retient
volontairement l'affichage derrière le serveur pour que rien ne se téléporte.
Les cartes voyagent vers le centre par `layoutId`, le pli est ramassé vers
l'encart, les points partent en direction du gagnant, la main se vide avant de
se remplir. C'est du travail de metteur en scène. **Il manque un décor à cette
mise en scène.**

**Caractère : 4 / 10.** Le mouvement mérite 8, le dessin 2. Rien, en capture
d'écran fixe, ne distingue Belotom d'un jeu de belote générique de 2015.

**Clarté : 7 / 10.** Tout ce qui relève de l'*état* est excellent (à qui le
tour, quel atout, quoi jouer, ce qui vient de se passer). Ce qui relève de
l'*objet* est mauvais : on ne lit pas ses cartes, et trois collisions de mise en
page cachent des informations utiles.

### Les défauts de mise en page, mesurés

Tous relevés par `getBoundingClientRect()`, avec deux cartes posées sur le
tapis (`collisions.mjs`).

**1280 × 800 — le tapis déborde de sa rangée de 108 px.**
`main` occupe `top 75 → 390`, `footer` commence à `390`. Le conteneur du pli
(`[aria-label="Pli en cours"]`, de côté `3,2 × largeur de carte`) mesure
`139 → 498` : **il dépasse de 108 px dans le pied de page**. Conséquences
mesurées :

- carte du bas `top 233 → bottom 404`, bannière de tour `top 390 → 446` :
  **la carte qu'on vient de jouer recouvre « Au tour de … » sur 14 px** ;
- siège du haut (`BR Bruno 7`) `top 75 → 248`, carte du haut `top 131 → 296` :
  **recouvrement de 117 px de haut sur 120 de large**. Sur
  `08-premier-pli.png`, l'avatar et le nom du joueur d'en face ont purement et
  simplement disparu sous une carte.

**390 × 844 — même défaut, 32 px.** Carte du tapis `359 → 451` contre le siège
du preneur `225 → 392` : le badge « PRENEUR ♠ » est coupé
(`m05-table-en-jeu.png`).

**320 × 700 — le contrat devient illisible.** `clientWidth` de 3 px pour
« Carreau » (53 px requis) et pour « pris par Alice » (63 px requis) : le
`min-w-0 shrink` + `truncate` de `Hud.tsx` réduit le libellé de l'atout à un
liseré de trois pixels, sans même l'ellipse. Il reste le symbole sur la tuile
blanche — donc l'information n'est pas perdue, mais l'écran affiche un artefact
qui ressemble à un bug (`m08-320px.png`). À cette largeur, le bloc devrait se
réduire à la seule tuile.

**L'éventail touche les deux bords.** À 320 px, les cartes des bouts sont
mesurées à `left: 0` et `right: 320` — dans l'écran au pixel près, donc le point
8 de `docs/mobile.md` reste vert, mais l'ombre portée et le liseré doré sont
coupés à ras. À 390 px, `left: 1` / `right: 389`. Il n'y a plus aucune marge :
la prochaine carte ajoutée à la mise en page repassera dehors.

**Le tableau de marque casse à quatre chiffres.** Sur `11-fin-de-partie.png`,
`1151` et `1013` se touchent sous leurs libellés NOUS / EUX. Or 1 000 est le
score cible par défaut : c'est le cas nominal, pas un cas limite.

### Le reste de la grammaire mobile

Tout le reste est **conforme** et manifestement payé une fois : `viewport-fit=cover`
avec des `env(safe-area-inset-*)` sur les quatre côtés, `100dvh` avec repli
`100%`, `touch-action: manipulation` sur la racine, `user-select: none`,
`-webkit-tap-highlight-color: transparent`, le double appui pour jouer une carte
au doigt (« le premier lève, le second joue »), l'aperçu d'atout au premier
appui sur une couleur, aucune cible sous 44 px en jeu, aucun `onMouseEnter` non
gardé sur un chemin nécessaire (`BiddingPanel.tsx:219` filtre sur `coarse`).
Deux restes : les `:hover` de `.help-button`, `.seat-take` et `.signature-name`
ne sont pas enfermés dans `@media (hover: hover)` ; et le lien de signature
mesure 52 × 16 px sur l'accueil.

### Direction proposée : « la dernière table, après la fermeture »

**Le concept, en une phrase.** Le café a fermé, les chaises sont sur les tables,
sauf une : la table du fond, sous la suspension en laiton restée allumée, où
quatre habitués finissent leur partie sur un tapis de feutre usé, avec l'ardoise
du menu retournée pour servir de feuille de score.

C'est le lieu que la belote occupe réellement en France, et c'est exactement le
ton du pitch du hub (« celle qui finit en engueulade de fin de repas »). Ça
donne trois matières, une lumière, et surtout une **règle de contraste** qui
tient tout : *tout ce qui se commande est du bois et du zinc, tout ce qui se joue
est du papier sous la lampe.* Le contraste vit entre les deux zones, jamais à
l'intérieur d'une zone — la leçon de la vitrine de Tartopom, appliquée ici.

**Palette (5 couleurs).**

| Rôle | Hex | Ce que c'est |
|---|---|---|
| Salle éteinte | `#151A18` | le bois sombre autour du halo, fond des panneaux de commande |
| Feutre usé | `#28483C` | le tapis, sous la lampe ; un vert qui a servi, pas un vert de casino |
| Laiton chaud | `#C98F3C` | la suspension, l'accent d'action, le liseré d'atout |
| Craie | `#EDE6D6` | l'ardoise, le papier des cartes, le texte principal |
| Cerise du jeu | `#B8332C` | le rouge des enseignes, et lui seul — jamais un rouge d'erreur |

Plus deux teintes d'équipe qui deviennent des objets et non des couleurs
abstraites : **le jeton d'ambre** (`#E0A144`) et **le jeton d'ardoise**
(`#6E93A6`).

**Typographie (Google Fonts).**
- **Bricolage Grotesque** en titres et en libellés courts — une grotesque avec
  des accidents, qui a l'air imprimée plutôt que générée ;
- **Instrument Serif** pour l'ardoise et les verdicts (« Dedans ! », « Capot »,
  « Victoire ») : une serif à fort contraste qui donne le ton du bistrot ;
- **DM Mono** pour tous les chiffres — scores, points, compte à rebours. Le
  chiffre doit avoir l'air compté à la main, pas calculé.

**Huit signatures de mouvement.**

1. **La carte claque.** Elle arrive avec un léger dépassement, une ombre qui se
   resserre et un souffle de fibres de feutre au contact. Le ressort existe
   déjà (`SPRING.card`) — il lui manque l'impact.
2. **Le pli se ramasse à la main.** Les quatre cartes se rassemblent en éventail
   serré, pivotent d'un quart de tour et glissent vers le gagnant, au lieu de
   disparaître vers un encart.
3. **La lampe se penche.** À l'instant de la prise, la suspension oscille une
   fois et le halo prend la teinte de la couleur d'atout pendant 400 ms. C'est
   l'annonce du contrat, sans texte.
4. **Le halo désigne qui parle.** On supprime la pastille « Au tour de … » au
   centre — celle qui entre en collision avec les cartes — et l'on fait glisser
   le cône de lumière sur la place du joueur actif. Le compte à rebours devient
   l'intensité qui baisse.
5. **La craie écrit le score.** Le récapitulatif de donne s'inscrit trait par
   trait sur l'ardoise, et une donne chutée reçoit une barre de craie en
   travers. Le tableau de marque devient un objet qu'on remplit, pas un tableau
   qu'on rafraîchit.
6. **Belote et rebelote.** Le roi et la dame se lèvent de l'éventail, s'inclinent
   l'un vers l'autre et se touchent, avec un mince ruban doré et un son de
   verre. Vingt points méritent leur seconde et demie.
7. **Le capot.** La salle s'assombrit d'un cran, les huit plis s'empilent devant
   l'équipe gagnante en une seule colonne, et l'ardoise encaisse 252 en une
   fois.
8. **Les transitions d'écran.** Accueil → salon → table sont un seul mouvement
   de caméra qui descend vers le tapis : le formulaire se replie, la table
   monte, la lampe s'allume. Aujourd'hui les trois écrans n'ont aucun lien
   visuel.

**Ce qu'il faut changer de la structure des écrans.**

1. **Redessiner les cartes, en priorité absolue.** Les valeurs numériques
   prennent de vrais pips comptables (sept trèfles pour un 7), les figures
   prennent de vraies figures de jeu français — roi, dame, valet distincts par
   la silhouette et pas par une lettre. C'est le seul chantier qui change à la
   fois le caractère et la jouabilité, et c'est le pipeline `build-cards.py` qui
   doit être refait, pas le client. Corollaire : le jeu « quatre couleurs »
   remonte dans les réglages visibles, ou devient le défaut.
2. **Donner sa rangée au tapis.** Le conteneur du pli est aujourd'hui une boîte
   de côté fixe (`3,2 × largeur`) posée au milieu d'une rangée qui peut être
   plus courte que lui. Il doit être dimensionné *par* la place disponible, et
   les quatre positions de carte doivent tenir dans cette place — quitte à
   réduire la carte du tapis plutôt qu'à recouvrir un siège. Rien ne doit
   jamais passer par-dessus l'avatar d'un joueur ni la bannière de tour.
3. **Faire du salon une table vue de dessus.** Quatre chaises autour d'un
   plateau, on s'assied en touchant sa chaise, on voit tout de suite que le
   partenaire est en face. Le code de table devient un sous-bock posé sur le
   plateau, avec le bouton « copier » dessus. Et le bouton « Lancer la partie »
   remonte au-dessus de la ligne de flottaison sur 844 px de haut.
4. **Faire de la fin de partie une feuille de score.** L'ardoise complète,
   donne par donne, avec le preneur, l'atout, le résultat, et une phrase qui
   nomme le moment décisif (« la donne 7, capot à pique »). C'est ce qui manque
   pour avoir envie d'une revanche : aujourd'hui, dix-huit minutes se résument à
   deux nombres.
5. **Descendre l'aide dans le jeu.** Les deux tableaux d'ordre et de points
   n'ont pas à être derrière un `?` : ils peuvent vivre en filigrane sur le bord
   du tapis pendant les trois premières donnes d'un joueur qui découvre, puis
   s'effacer.
6. **Remplacer les émojis par des objets dessinés** : la coupe de fin de partie,
   l'œil des spectateurs, le téléphone de l'écran paysage, la pause et la
   sortie. Une famille de six pictogrammes au trait, dans le laiton, suffit.
7. **Passer le défaut à 501 points.** Une partie d'entrée doit tenir en vingt
   minutes ; 1 000 reste offert pour ceux qui savent ce qu'ils demandent.

---

## Liste des défauts, triés par gravité

| Gravité | Axe | Défaut | Où | Comment constaté |
|---|---|---|---|---|
| **P0** | Exécution / UI | Les cartes ne portent pas leur rang : 7, 8, 9, 10 et as d'une même couleur partagent le même dessin ; seul un index de ~20 px les distingue. R, D et V se ressemblent (couronnes). | `scripts/build-cards.py`, `packages/client/public/cards/` | Capture `col-desktop-1280x800.png` : A♣, 10♣ et 7♣ identiques dans la même main |
| **P0** | UI | Le conteneur du pli déborde de sa rangée de **108 px** et recouvre l'avatar + le nom du joueur d'en face (**117 × 120 px**) ainsi que la bannière « Au tour de … » (14 px). | `packages/client/src/components/TrickArea.tsx` (boîte de `3,2 × largeur`), `screens/Table.tsx` | Mesure `getBoundingClientRect()` à 1280×800 ; captures `08-premier-pli.png`, `09-milieu-de-donne.png` |
| **P1** | UI | À 320 px, le libellé de l'atout et « pris par X » sont réduits à **3 px de large** (53 et 63 px requis) : un liseré qui ressemble à un bug. | `packages/client/src/components/Hud.tsx:78-83` | Mesure `scrollWidth`/`clientWidth` ; capture `m08-320px.png` |
| **P1** | UI | Le pli recouvre le badge « PRENEUR » du preneur sur téléphone (32 px). | `TrickArea.tsx` / `SeatPanel.tsx` | Mesure à 390×844 ; capture `m05-table-en-jeu.png` |
| **P1** | Technique | `@belotom/worker` — le code qui **sert la production** — est hors du `typecheck` racine, hors de `npm test`, hors de la CI, et n'a aucun test. | `package.json` racine, `.github/workflows/ci.yml`, `packages/worker/` | Lecture des scripts ; `ls packages/worker/src/` ne rend qu'`index.ts` |
| **P1** | Technique | Aucun test ne rend un composant : les 18 tests du client portent sur deux modules de calcul pur. La traduction état → affichage n'est vérifiée nulle part. | `packages/client/src/lib/*.test.ts` | Inventaire des fichiers de test ; c'est ce qui a laissé passer les deux P0 |
| **P1** | Stabilité / mobile | Le bandeau « Connexion perdue » couvre le code de la table et le libellé de l'atout, et n'a pas de `env(safe-area-inset-top)` : sous l'encoche sur iPhone. | `packages/client/src/App.tsx` (bandeau `absolute inset-x-0 top-0`) | Capture `m12-apres-deconnexion.png` |
| **P1** | Exécution | Rythme : **92 s de temps machine par donne**, et le défaut est le format le plus long (1 000 points → 12 donnes → 18 min sans aucune réflexion humaine). | `anim/tokens.ts` (`HOLD`), `screens/Home.tsx` (`targetScore: 1000`) | Mesure sur la partie complète jouée : 1 105 s / 12 donnes |
| **P1** | Identité | Aucune identité visuelle propre : feutre dégradé, verre flou, or plat, émojis système en guise d'icônes. Caractère 4/10. | l'ensemble du client | Toutes les captures ; comparaison avec la fiche du hub |
| **P2** | Technique | Socket.IO embarqué dans le paquet de production alors que le transport natif est actif. | `packages/client/src/lib/socket.ts` (import statique) | `grep "engine.io\|polling"` sur le bundle de prod : 1 + 9 occurrences |
| **P2** | Technique | 20 fichiers de police livrés (latin, latin-ext, grec, cyrillique, vietnamien × woff + woff2) = 252 Ko pour une interface française. | `packages/client/src/styles/index.css` (imports `@fontsource`) | `find dist -name "*.woff*"` après `npm run build` |
| **P2** | UI | Le tableau de marque casse à quatre chiffres : `1151` et `1013` se touchent — or 1 000 est le défaut. | `packages/client/src/components/Scoreboard.tsx` | Capture `11-fin-de-partie.png` |
| **P2** | Exécution | Fin de partie sans historique ni fait saillant : deux nombres pour dix-huit minutes de jeu. | `packages/client/src/components/Overlays.tsx` (`GameOver`) | Capture `11-fin-de-partie.png` |
| **P2** | Exécution | Sur téléphone, « Lancer la partie » est à `top: 855` sur un écran de 844 : l'action principale du salon demande de faire défiler. | `packages/client/src/screens/Lobby.tsx` | Mesure à 390×844 |
| **P2** | Cohérence | La fiche du hub annonce « Édition Contrée » et « Annonces » ; le jeu est une belote **classique** et `docs/DECISIONS.md` rejette explicitement les annonces. | `hub/src/data/games.ts:55-63` | Lecture croisée avec `docs/DECISIONS.md` |
| **P2** | Technique | `RoomManager` : 1 123 lignes, ~35 méthodes, six responsabilités distinctes. | `packages/server/src/rooms.ts` | `wc -l` + inventaire des méthodes |
| **P2** | Technique | Pas d'ESLint dans le dépôt, alors qu'un `eslint-disable` est écrit dans le code. | racine, `BiddingPanel.tsx:72` | `ls -a \| grep eslint` : rien |
| **P3** | Technique | Dépôt : `playing_cards/` (6 Mo, 106 fichiers), `home.png` (744 Ko) et `packages/worker/.wrangler/state/…sqlite-wal` (316 Ko) sont versionnés. | `.gitignore` | `git ls-files \| xargs du -k \| sort -rn` |
| **P3** | Technique | `api/socket.ts` et le bloc `functions` de `vercel.json` sont morts depuis la bascule Durable Object, mais toujours présents et documentés. | `api/socket.ts`, `vercel.json` | Le bundle de prod vise `belotom-salon.…workers.dev` |
| **P3** | Mobile | `:hover` non gardés sur `.help-button`, `.seat-take`, `.signature-name` ; lien de signature à 52 × 16 px. | `styles/table.css:325,595`, `styles/index.css:225` | `grep ":hover"` + mesure de l'accueil à 390 px |
| **P3** | UI | L'encart « dernier pli » affiche une bande pleine largeur pour dire « Aucun pli joué pour l'instant », et sur 1280×800 il recouvre la ligne « Donne 1 · jusqu'à 1000 » de la barre du haut. | `components/LastTrick.tsx`, `screens/Table.tsx` | Captures `06-encheres-tour1.png`, `09-milieu-de-donne.png` |
| **P3** | SEO / partage | Aucune balise Open Graph : un lien de table partagé dans un groupe n'a ni titre, ni image, ni description — alors que le partage de lien **est** la boucle d'entrée du jeu. | `packages/client/index.html` | Lecture du HTML servi en production |

---

## Ce qu'il ne faut PAS casser

1. **Le moteur et sa suite de tests.** 2 614 lignes pures, 145 tests dont un
   conformance FFB de 79 cas et 120 parties aléatoires d'invariants. C'est
   l'actif le plus précieux du dépôt et il n'a aucune raison d'être touché par
   une refonte d'interface.
2. **L'autorité du serveur et `viewFor`.** Aucun `GameState` complet ne quitte le
   serveur, les robots ne voient que leur propre vue, le jeton secret est
   distinct de l'identifiant public. Ces trois décisions ont chacune corrigé une
   faille réelle ; elles ne se renégocient pas.
3. **La file de synchronisation et les temps de lecture.** Le fait que
   l'affichage retarde volontairement sur l'état du serveur est ce qui rend la
   table lisible. On peut raccourcir `HOLD.trick` ; on ne supprime pas le
   principe.
4. **La grammaire tactile déjà payée.** Le double appui pour jouer, l'aperçu
   d'atout au premier appui, l'appui hors main qui repose la carte, `100dvh`,
   les `env(safe-area-inset-*)`, `touch-action: manipulation` sur la racine.
   Chacune de ces lignes a une cicatrice derrière elle.
5. **L'explication du refus.** Toucher une carte interdite dit *pourquoi* elle
   l'est. C'est ce qui apprend la belote à quelqu'un qui ne la connaît pas, et
   aucune refonte visuelle ne doit le perdre.
6. **Le panneau d'aide.** Les deux tableaux d'ordre et de points sont parfaits :
   il faut les remonter, pas les redessiner.
7. **Le récapitulatif de fin de donne** et son compte à rebours interrompable
   par les quatre joueurs.
8. **Les robots et la reprise de siège.** Robot sur place libre, robot au bout
   de quinze secondes de déconnexion, siège rendu au retour, spectateur qui peut
   prendre la place d'un robot. C'est ce qui fait qu'une table à quatre existe
   quand on n'est que deux.

---

## Captures

Toutes dans `…/scratchpad/audits/belotom/`.

| Fichier | Ce qu'elle montre |
|---|---|
| `01-accueil.png` | Accueil 1280×800 : carte de verre, options de partie, signature |
| `02-lobby-hote.png` | Salon vu par l'hôte, table vide, code `8NX5` |
| `03-lobby-complet.png` | Salon à quatre, deux équipes, réglages, « Lancer la partie » |
| `04-lobby-invite.png` | Le même salon vu d'un invité (réglages grisés) |
| `05-distribution.png` | Distribution en cours, cartes en vol |
| `06-encheres-tour1.png` | Premier tour d'enchères ; le panneau coupe le nom du joueur d'en face |
| `08-premier-pli.png` | **La collision** : la carte du tapis recouvre l'avatar du haut et la bannière de tour |
| `09-milieu-de-donne.png` | Milieu de donne, encart du dernier pli, marque 33 / 69 |
| `10-recap-donne.png` | Récapitulatif « Dedans ! », décompte par équipe, minuterie de 10 s |
| `11-fin-de-partie.png` | Victoire 1151 – 1013 en 12 donnes ; les quatre chiffres se touchent |
| `11b-fin-de-partie-perdant.png` | Le même écran côté perdant |
| `12-etat-final-p0.png` | État final chez l'hôte |
| `aide-desktop-1280x800.png` | Panneau d'aide : ordre et points à l'atout / à la couleur |
| `aide-mobile-390x844.png`, `aide-mobile-320x700.png` | Le même sur téléphone |
| `col-desktop-1280x800.png` | **Les cartes sans rang** : A♣, 10♣ et 7♣ identiques dans une main de huit |
| `col-mobile-390x844.png`, `col-mobile-320x700.png` | Mêmes mesures sur téléphone |
| `m01-accueil.png`, `m02-lobby.png` | Accueil et salon à 390×844 |
| `m03-table-distribution.png` | Distribution sur téléphone |
| `m04-encheres.png` | Enchères plein tapis sur téléphone, main visible dessous |
| `m05-table-en-jeu.png` | Table en jeu 390×844 ; le pli coupe le badge « PRENEUR » |
| `m06-carte-levee.png` | Carte levée en attente du second appui |
| `m07-table-alice.png` | La même table vue d'un autre siège |
| `m08-320px.png` | **320 px** : libellé d'atout réduit à trois pixels, éventail à ras des bords |
| `m09-paysage.png` | Écran « Belotom se joue à la verticale » |
| `m10-apres-F5.png` | Après rechargement en pleine partie : siège et main repris |
| `m11-apres-spam.png` | Après six appuis d'affilée : une seule carte partie |
| `m12-apres-deconnexion.png` | Robot substitué (« déco · robot ») et bandeau « Connexion perdue » couvrant la barre du haut |
| `mes-390x844.png` | Repère de mesure à 390×844 |

Scripts d'audit produits : `jouer.mjs` (partie complète à quatre contextes),
`mobile.mjs` (passe 390×844 + tests de casse), `collisions.mjs` (mesures de
rectangles), `mesures.mjs`. Journaux : `journal.txt`, `mobile-journal.txt`,
`console.json` (vide — aucune erreur).
