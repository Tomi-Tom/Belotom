# Décisions de conception

Ce document consigne les choix faits là où la demande initiale laissait une zone d'ombre, avec leur raison. Il complète `docs/RULES.md` (le contrat de règles, tiré du règlement FFB) et `docs/UX.md` (la direction artistique).

## Règles du jeu

| Sujet | Décision | Pourquoi |
| --- | --- | --- |
| Annonces (tierce, cinquante, cent, carré) | **Non implémentées** | Le règlement FFB est explicite : « la belote classique se joue sans annonces ». Elles appartiennent à la belote de comptoir et à la coinche. Les ajouter triplerait la variance d'une donne (un carré de valets vaut 200 points, plus qu'une donne entière) et alourdirait fortement l'interface. |
| Belote-Rebelote | **Implémentée, annonce automatique** | C'est le cœur du jeu classique, et les 32 cartes étant toujours jouées, les deux cartes sortent forcément : la règle de l'oubli n'a de sens qu'en présentiel. |
| Sous-coupe (« pisser ») | **Obligatoire** | Règle officielle FFB. Une variante répandue autorise la défausse ; elle est documentée dans `RULES.md` §6.6 mais rejetée, car la règle fédérale est déterministe et évite les contestations. |
| Monter à l'atout sur son partenaire | **Obligatoire** | Idem : le PDF officiel est inconditionnel. C'est la subtilité la plus souvent mal codée, elle est couverte par un test dédié. |
| Litige (égalité parfaite) | **Cagnotte reportée** | La défense encaisse, les points du preneur attendent la donne suivante. C'est la règle FFB ; l'alternative (contrat chuté d'office) est plus brutale et doit être annoncée à l'avance. |
| Capot | **252 points**, dans les deux sens | 152 aux cartes + 100 de der. La belote reste acquise à son détenteur : l'équipe capotée garde ses 20 points, et l'équipe capot les **ajoute** à ses 252 (soit 272). Un audit a relevé que `RULES.md` pouvait se lire comme excluant la belote du forfait ; il serait incohérent que seule l'équipe victorieuse la perde, la spec a donc été alignée sur ce choix. |
| Fin de partie | Premier camp à **atteindre ou dépasser** la cible ; double dépassement départagé au plus haut total ; égalité parfaite rejouée | Règle FFB. Une équipe capot ne peut pas conclure sur ses seuls 20 points de belote. |
| Sens du jeu | **Horaire** | Choix du commanditaire. Le règlement FFB décrit un jeu anti-horaire, mais c'est une convention d'affichage : le moteur enchaîne les sièges 0, 1, 2, 3 quel que soit le sens, seul le placement à l'écran change. Le joueur suivant est donc le voisin **de gauche**. |

## Options de table

La demande était d'avoir des options **volontairement limitées**. Il y en a exactement deux :

- **score cible** — 301, 501, 1000 ou 2000. 1000 est la valeur des tournois, 301 permet une partie en trois ou quatre donnes ;
  Défaut changé de 1000 à 501 le 13 septembre 2026 : la simulation moteur pur (`packages/engine/src/simulate.ts`, 500 parties) mesure 5,4 donnes en moyenne pour 501 contre 11,1 pour 1000, et l'audit du 8 septembre 2026 a mesuré 92 s de temps machine par donne. 1000 restait le format le plus long proposé par défaut dans une collection de mini-jeux — 501 tient en une quinzaine de minutes réelles, 1000 reste disponible pour qui le redemande.
- **valet forcé** — si la retourne est un valet, le premier joueur à parler prend d'office à cette couleur.

Tout le reste est figé. En particulier, le choix des équipes se fait par les sièges dans le lobby (sièges 1 et 3 contre 2 et 4), ce qui évite un réglage supplémentaire.

## Multijoueur

| Sujet | Décision | Pourquoi |
| --- | --- | --- |
| Autorité | **Le serveur, entièrement** | Il détient l'état complet et rejoue chaque action dans le moteur. Le client rejoue les mêmes règles uniquement pour griser les cartes injouables. |
| Visibilité | `viewFor(state, seat)` | Les mains adverses, le talon, et le siège de la belote avant son annonce ne quittent jamais le serveur. Aucun `GameState` complet n'est diffusé. |
| Identité | Pseudo libre, **identifiant public** diffusé à la table et **jeton secret** rendu au seul intéressé, gardé en `localStorage` | Pas de compte, pas de mot de passe : c'est un jeu entre amis. Le jeton sert uniquement à retrouver sa place après un rechargement. Il est distinct de l'identifiant public : un audit a montré qu'en diffusant un identifiant unique servant aussi de jeton, n'importe quel voisin de table pouvait reprendre la place et la main d'un autre. |
| Reconnexion | Le siège est **conservé** pendant une partie | Une déconnexion n'élimine personne ; en lobby, en revanche, la place est libérée immédiatement. |
| Déconnexion en cours de partie | Un **robot prend la main au bout de 15 secondes**, et la rend au retour | Quinze secondes absorbent une coupure de réseau sans que les trois autres attendent. Le siège reste celui du joueur : c'est un remplaçant, pas une expulsion. |
| Départ volontaire en cours de partie | La place devient **définitivement celle d'un robot** | Une belote ne se joue pas à trois, mais abandonner la partie des trois autres parce que l'un s'en va serait pire que de la finir avec un remplaçant. |
| Table sans personne devant l'écran | **Rien ne tourne** : minuteries et robots suspendus | Une table dont tous les joueurs sont déconnectés n'a aucune raison de se jouer toute seule. Le premier retour la réveille. |
| Joueur inactif mais connecté | Au bout de **45 secondes**, le serveur passe pour lui ou joue sa première carte jouable | Le remplacement ne couvre que les déconnexions ; un joueur qui laisse son onglet ouvert sans jouer reste traité par la minuterie. |
| Enchaînement des donnes | Récapitulatif affiché **8 secondes** après le ramassage du dernier pli (`DEAL_SUMMARY_MS`), ou moins si les quatre joueurs valident. Donne blanche : pas de récapitulatif, « Personne n'a pris — on redonne » 1,8 s, puis le serveur redonne seul | Laisse le temps de lire le décompte sans imposer d'attendre ; une donne blanche n'a rien à compter. |
| Persistance | **Aucune** : tout est en mémoire | Les parties sont courtes et se jouent d'une traite. Une base de données serait de l'infrastructure sans usage. Conséquence assumée : un redémarrage du serveur ferme les tables en cours. |
| Hébergement | **Vercel**, canal temps réel sous `/api/socket` | La plateforme gère désormais les WebSockets ; le même dépôt tourne aussi sur un port classique (`npm start`), ce qui couvre le réseau local. Voir les limites ci-dessous. |
| Absence déclarée | La table s'arrête, **trois minutes au plus** | Sans cela, s'éloigner deux minutes revenait à se faire jouer ses cartes. Seul l'absent peut reprendre ; la limite protège les trois autres. |
| Robots | Places libres complétables depuis le salon, **tenus par le serveur** | Il est rare d'être exactement quatre. Le robot ne décide qu'à partir de la vue d'un joueur assis à sa place : il ne peut pas voir les mains adverses, donc pas tricher. |
| Tables vides | Recyclées au bout de **15 minutes** sans aucun joueur connecté | Évite l'accumulation en mémoire tout en laissant le temps de revenir. |
| Entrées réseau | Validées à la frontière : pseudo, code, siège, couleur, carte, options | Le moteur suppose un domaine clos. Une couleur d'atout inventée ou un siège hors bornes le faisaient sortir de ce domaine et figeaient la table ; on refuse donc avant d'entrer. |
| Rafales | Cinq tables par socket et par minute, 500 tables au total, messages plafonnés à 16 Ko | Garde-fous simples contre l'épuisement mémoire, sans infrastructure supplémentaire. |

## Robots

| Sujet | Décision | Pourquoi |
| --- | --- | --- |
| Ce qu'ils voient | La `GameView` de leur siège, **rien d'autre** | Même barrière que pour un humain : mains adverses et talon ne quittent pas le serveur. Un robot qui triche n'est pas un adversaire, c'est un bug. |
| Mémoire des plis | Les plis terminés sont **diffusés à tout le monde** (`DealView.tricks`) | Ces cartes ont été posées face visible : les cacher n'aurait pas rendu le robot loyal, seulement amnésique. Un joueur attentif compte les cartes, le robot aussi. |
| Comment ils décident | **Simulation** : pour chaque carte jouable, quelques centaines de donnes compatibles avec l'observé, jouées jusqu'au bout ; on garde la carte qui rapporte le plus en moyenne | C'est la méthode habituelle des jeux de plis, et elle joue nettement mieux qu'un jeu de règles : à l'étalon « je connais les règles », l'écart est d'une trentaine de points par donne. Le coût est de quelques millisecondes, invisible derrière le temps de réflexion simulé. |
| Jugement de secours | Un jeu de principes simples reste sous la simulation | Si aucune donne plausible ne peut être tirée, mieux vaut un réflexe correct qu'un raisonnement bâti sur une donne impossible. |
| Seuil de prise | Calibré par simulation (`packages/engine/src/arena.ts`) | Le seuil qui marque le plus de points est aussi assez bas pour qu'une table de robots n'annule qu'une donne sur trente. Un seuil prudent joue moins bien **et** ennuie tout le monde. |
| Temps de réflexion | **1,3 à 3 secondes** selon ce qu'il y a à décider ; un coup forcé va vite | Un robot qui répond instantanément ne se suit plus : les cartes tombent avant qu'on ait lu la précédente. Le délai n'est pas une politesse, c'est ce qui rend la partie lisible. |

## Interface

| Sujet | Décision | Pourquoi |
| --- | --- | --- |
| Index des cartes | **Effacés au build, redessinés en CSS** | Les illustrations sources ne portent pas le rang : l'as et le 10 d'une même couleur sont identiques, et les quatre valets partagent la même couronne. Seul l'index distingue les cartes, il doit donc être lisible à toute taille. |
| Recolorisation | Chaque enseigne repeinte au build | Les PNG fournis utilisent une encre unique pour les quatre couleurs. Un jeu de plis où l'on ne distingue pas un cœur d'un pique est injouable. |
| Jeu « quatre couleurs » | Proposé en option d'affichage | Confort de lecture réel en jeu rapide, coût nul (le pipeline produit les deux jeux). |
| Dernier pli | **Encart permanent**, jamais une notification | La demande était de l'avoir constamment sous les yeux. Les cartes ramassées y atterrissent par animation partagée, ce qui apprend au joueur où regarder. |
| Preneur et atout | **Badge persistant** sur l'avatar du preneur, plus un rappel dans la barre de score | Deux surfaces valent mieux qu'un message qui disparaît. |
| Cadence des animations | L'affichage **retarde volontairement** sur l'état du serveur | Le serveur vide le pli dès la quatrième carte posée. Les `sync` passent par une file qui retient chaque étape le temps de son animation, sinon tout se téléporterait. |
| Distribution | **Moins d'une seconde**, geste perceptible mais jamais contemplatif | Une distribution qui prend son temps est jolie la première fois et pesante les vingt suivantes. Ce qu'on veut lire, c'est le sens du service, pas chaque carte une par une. |
| Donneur | **Jeton permanent** sur son siège, et une annonce au moment où les cartes partent | Le donneur explique tout le reste : d'où partent les cartes, qui parle en premier, qui entame. C'était l'information la moins visible et la plus structurante de la donne. |
| Coups pendant une animation | **Cartes neutralisées** tant que l'affichage n'a pas rattrapé | Proposer un coup qui sera refusé est pire que de faire patienter une seconde. |
| Mouvement réduit | `prefers-reduced-motion` respecté | Les animations de déplacement sont neutralisées, la durée de lecture d'un pli reste. |

## Limites connues de l'hébergement en fonctions

L'état des tables vit dans la mémoire du processus. Trois conséquences, assumées pour un jeu entre amis :

- **un redéploiement ferme les tables en cours** ;
- **une montée en charge pourrait scinder une table** entre deux instances, chaque moitié ne voyant plus l'autre. À l'échelle de quelques tables simultanées, une seule instance sert tout le monde ;
- **une connexion est recyclée au bout de cinq minutes**. Le client se réinscrit tout seul à la reprise et retrouve son siège, sa main et le score : la coupure est invisible.

Le jour où ces limites gênent, la réponse n'est pas une base de données mais un hébergement à processus persistant (`npm start` sur Fly, Railway ou Render) : le code est déjà écrit pour les deux.

## Ce qui n'est volontairement pas fait

- **Pas de chat.** Hors périmètre.
- **Pas de classement ni de comptes.** Le jeu est conçu pour une table entre amis, avec un code partagé.
- **Pas de variante « la vache », ni sans-atout ni tout-atout.** Ce sont d'autres jeux.
