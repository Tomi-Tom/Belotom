# Belote classique (« belote à la retourne ») — Spécification de règles

> **Statut : contrat d'implémentation.**
> Ce document décrit la belote classique à 4 joueurs, 2 équipes de 2, avec carte retournée
> (dite « belote à la retourne »), telle que définie par le **Règlement officiel de la Fédération
> Française de Belote (FFB)**, complétée par les sources listées en fin de document.
>
> Chaque point litigieux est traité ainsi : **variantes existantes → règle retenue → justification**.
> Toute règle non listée ici est hors périmètre et doit être remontée avant implémentation.

---

## 0. Conventions de notation utilisées dans ce document

| Notation | Signification |
|---|---|
| `P0, P1, P2, P3` | Les 4 sièges, **dans l'ordre de jeu** (sens horaire, D1). `P1` est le voisin **de gauche** de `P0`. |
| Équipes | `{P0, P2}` contre `{P1, P3}` (les partenaires se font face). |
| Donneur | Par convention dans les exemples : `P3`. Donc le **premier à parler et le premier à entamer est `P0`**. |
| Couleurs | `♠` pique, `♥` cœur, `♦` carreau, `♣` trèfle |
| Rangs | `7 8 9 10 V D R A` |
| `T` | La couleur d'atout de la donne |
| « maître » | Le joueur qui, à cet instant précis du pli, a joué la carte la plus forte |

---

## 1. Décisions retenues (tableau récapitulatif)

| # | Sujet | **Règle retenue** | Justification courte |
|---|---|---|---|
| D1 | Sens du jeu | **Horaire** : c'est le joueur de **gauche** qui joue après soi. **Choix assumé**, contraire à la règle FFB (voir la note ci-dessous) | Règlement FFB §3.4 / §5.1 et Pagat (« the direction of deal, bidding and play is anti-clockwise ») : le sens officiel est **anti-horaire**. Le sens horaire est une variante répandue mais non officielle, retenue ici par choix. |
| D2 | Mélange | **Obligatoire** avant chaque donne (RNG cryptographique côté serveur) | FFB §3.2 : le mélange est OBLIGATOIRE (lutte anti-triche). La tradition « on ne bat pas les cartes » est explicitement abandonnée. |
| D3 | Coupe | Effectuée par le joueur **à gauche du donneur**, min. 3 cartes de chaque côté | FFB §3.3. En ligne : purement cosmétique, à simuler ou omettre. |
| D4 | Rotation du donneur | Le donneur suivant est le joueur **à la gauche** du donneur actuel (le suivant dans l'ordre de jeu) | FFB §4.2 / regles-du-jeu.net (à droite chez eux, sens anti-horaire) ; transposé au sens horaire (D1). |
| D5 | Séquence de distribution | 5 cartes chacun en **3+2 ou 2+3** (paramètre figé à **3 puis 2**), puis retourne posée face visible sur le talon | FFB §3.4 (les deux ordres sont légaux ; on en fige un pour le déterminisme). |
| D6 | Complément après la prise | Le **preneur reçoit la retourne + 2 cartes**, les **3 autres joueurs 3 cartes**, distribution en commençant par le joueur à gauche du donneur | FFB §3.5. Chacun a alors 8 cartes et le talon est **entièrement épuisé** (4 × 8 = 32). |
| D7 | Qui parle en premier | Le joueur **à gauche du donneur** (`P0`), le suivant dans l'ordre de jeu | FFB §4.1 (à droite, sens anti-horaire), transposé (D1) |
| D8 | Qui entame le 1er pli | Le joueur **à gauche du donneur** (`P0`), **quel que soit le preneur** | FFB §5.1. Piège d'implémentation classique : ce n'est **pas** le preneur. |
| D9 | 1er tour d'enchères | Prise possible **uniquement à la couleur de la retourne** ; pas de surenchère, la première prise clôt les enchères | FFB §4.1 |
| D10 | 2e tour d'enchères | Prise à **n'importe quelle couleur SAUF celle de la retourne** | FFB §4.2 ; belote.cafe ; bordeauxgames. Variante minoritaire : autoriser la retourne au 2e tour → **rejetée**. |
| D11 | La retourne au 2e tour | Le preneur **ramasse toujours la retourne**, y compris au 2e tour, **même si elle n'est pas de la couleur d'atout** | FFB §3.5 ; Pagat : « the taker is given the turn-up card (whether it is a trump or not) ». |
| D12 | Tout le monde passe 2 fois | **Donne annulée**, aucun point marqué, redistribution par le joueur **à gauche du donneur** | FFB §4.2 |
| D13 | Ordre/valeurs atout | `V(20) > 9(14) > A(11) > 10(10) > R(4) > D(3) > 8(0) > 7(0)` = 62 pts | FFB §6 — **confirmé** |
| D14 | Ordre/valeurs hors atout | `A(11) > 10(10) > R(4) > D(3) > V(2) > 9(0) > 8(0) > 7(0)` = 30 pts | FFB §6 — **confirmé** |
| D15 | Total des points | 62 + 3×30 = **152** en cartes, **+10 de der = 162** ; **252** en cas de capot (10 de der → 100) | FFB §9 — **confirmé** |
| D16 | Fournir | **Obligatoire** si l'on possède la couleur demandée | FFB §5.2.1 |
| D17 | Monter à l'atout (atout demandé) | **Obligatoire de surmonter le plus fort atout du tapis si possible**, **y compris sur son propre partenaire** ; sinon on fournit un atout inférieur | FFB PDF §5.2.1 (inconditionnel) ; shua.fr : « on MONTE y compris sur son partenaire » ; Pagat : « whoever holds the trick at this stage ». Variante « pas de montée sur le partenaire » (résumé web FFB, belotejeu.fr) → **rejetée** (non déterministe, contredite par le PDF officiel). |
| D18 | Couper | **Obligatoire** si l'on ne peut pas fournir **et** que le partenaire n'est pas maître (ou n'a pas encore joué) **et** que l'on possède de l'atout | FFB §5.2.2.1 |
| D19 | Exception « partenaire maître » | Si le partenaire est **actuellement maître** (à la couleur **ou** par une coupe), on est **totalement libre** : n'importe quelle carte, y compris un petit atout alors qu'on en a un gros | FFB §5.2.2.3 ; shua.fr ; Pagat. **Ne s'applique jamais quand l'atout est la couleur demandée** (cf. D17). |
| D20 | Surcouper | **Obligatoire** si un adversaire a coupé et que l'on peut le surmonter | FFB §5.2.2.2 |
| D21 | Sous-couper (« pisser ») | **Obligatoire** : si un adversaire a coupé, qu'on n'a pas la couleur demandée et qu'on ne peut pas surcouper, **on doit jouer un atout inférieur** | FFB règlement principal §VI-4 (« il est obligatoire de couper également… même si l'on est incapable de surmonter son atout ») + FFB PDF §5.2.2.2. Variante « on peut se défausser » (shua.fr, Wikipédia, jeu-belote.fr) → **rejetée**. Option `allowDiscardInsteadOfUndertrump` envisagée, **non implémentée** (voir §14). |
| D22 | Joueur n'ayant plus que de l'atout | Aucune règle spéciale : l'arbre de décision s'applique tel quel. Si le partenaire est maître, il peut jeter **n'importe lequel** de ses atouts (y compris le plus faible). | Conséquence directe de D19 ; shua.fr le donne explicitement comme « le cas le plus litigieux ». |
| D23 | Belote-Rebelote | R + D d'atout **dans la même main** = 20 pts, annoncés en jouant la 1re puis la 2e de ces cartes. **Imprenable** (acquis même en cas de chute ou de capot subi). | FFB §7 |
| D24 | Annonce Belote en ligne | **Automatique** (détection serveur, pas d'action utilisateur requise, pas d'oubli possible) | Les 32 cartes sont toujours jouées : les deux cartes sortent forcément. La règle de l'oubli n'a de sens qu'en présentiel. |
| D25 | Ordre R avant D | **Libre** (indifféremment Dame ou Roi en premier) | FFB §7. Variante « le Roi d'abord » → rejetée. |
| D26 | Annonces (tierce/50/100/carré) | **Non implémentées** (une option de table reste envisageable, voir §14) | FFB PDF §8 : « La belote classique se joue **sans annonces** ». Elles font partie de la belote « de comptoir » / avec annonces. Recommandation grand public : OFF par défaut. |
| D27 | Ordre des cartes pour les suites | Ordre **naturel** `7 < 8 < 9 < 10 < V < D < R < A` (**pas** l'ordre belote) | FFB §VII-A ; Pagat ; regles-du-jeu.net. Une tierce `D-R-A` est valide, `9-10-V` aussi. |
| D28 | Classement des annonces | `carré V (200)` > `carré 9 (150)` > `carré A/10/R/D (100)` > `cent (100)` > `cinquante (50)` > `tierce (20)` — **un carré à 100 bat un cent** | FFB §VII-A (« Un carré de 100 points est plus fort qu'un cent ») |
| D29 | Comptabilisation des annonces | **Seule l'équipe détenant la meilleure annonce marque, et elle marque TOUTES ses annonces** (les deux partenaires) | FFB §VII-C ; Pagat ; belote-rebelote.fr |
| D30 | Départage d'annonces égales | 1) longueur/valeur, 2) **hauteur** (carte la plus haute), 3) **atout > non-atout**, 4) sinon **les deux annonces s'annulent** (personne ne marque) | FFB §VII-C. Variante Pagat (« le plus proche du donneur dans l'ordre l'emporte ») → **rejetée**. |
| D31 | Réussite du contrat | Le preneur réussit si `pointsPreneur > pointsDéfense` **strictement**, belote **et** annonces incluses | FFB PDF §10.1.1. Le « seuil 82 » est une **conséquence** (162/2 = 81), pas la règle. |
| D32 | Chute (« dedans ») | Preneurs : **0 pt**, sauf leur belote (20). Défense : **162** + ses annonces + **les annonces des preneurs**. | FFB §V / PDF §10.2 |
| D33 | Litige (81-81, 91-91…) | La **défense marque son total**. Les points des preneurs (hors belote) sont **remis en jeu** dans une cagnotte, attribuée à l'équipe qui **gagne la donne suivante** (contrat réussi → preneurs ; chute → défense). La cagnotte s'accumule si litiges successifs. | FFB PDF §10.1.3 + §V. Le sort de la belote en litige n'est pas explicité par la FFB → **décision** : imprenable, marquée immédiatement (cohérent avec la chute). |
| D34 | Capot | 8 plis pour la même équipe → le 10 de der vaut **100** ; l'équipe capot marque **252** (+ annonces des deux camps), l'équipe capotée marque **0 sauf sa belote** | FFB §V / PDF §9.2. Vaut **dans les deux sens** (capot du preneur comme capot de la défense). |
| D35 | Capot de la défense | La défense a fait les 8 plis → **chute + capot** : défense **252** (+ toutes annonces), preneurs **0 sauf belote** | FFB (la règle du capot ne distingue pas les camps) |
| D36 | Fin de partie | Premier camp à **atteindre ou dépasser 1000** points (valeur par défaut, configurable : 301 / 501 / 1000 / 2000) | FFB PDF §10.4.2 (score fixé à l'avance) ; Pagat : 1000. 501 est le standard des applis grand public → exposé en option. |
| D37 | Double dépassement de la cible | Le camp ayant le **plus grand total** l'emporte ; en cas d'**égalité parfaite**, on joue **une donne supplémentaire** | FFB PDF §10.4.2 |
| D38 | « On ne finit pas sur une belote en étant capot » | Implémenté : une équipe **capot** qui n'atteint la cible que grâce à ses 20 pts de belote **ne gagne pas** ; la partie continue. | FFB §VII-A |
| D39 | Arrondi des scores | **Désactivé** (marque au point près) | FFB §10.3 : optionnel, réservé aux tournois à jetons. Inutile en ligne. |
| D40 | Variante « valet forcé » | Implémentée en **option** (`forcedJack: false` par défaut) : si la retourne est un **Valet**, le **premier à parler** (`P0`) **doit prendre** à la couleur de la retourne. Pas de 2e tour possible. | Wikipédia FR §Variantes : « si la carte retournée est un Valet, le premier joueur à parler est obligé de prendre, en Belgique on parle alors de Valet forcé ». Non reconnue par la FFB. |
| D41 | Variante « la vache » | **Non implémentée** (si personne ne prend au 2e tour, le donneur est forcé de choisir) | Wikipédia FR §Variantes. Hors périmètre, mentionnée pour mémoire. |
| D42 | Sans Atout / Tout Atout | **Hors périmètre** de la belote classique | FFB PDF §11 (variante distincte) |

---

> **Écart assumé (D1).** Belotom tourne dans le **sens des aiguilles d'une montre** :
> après vous, c'est le joueur de **gauche** qui parle, distribue et joue. C'est un
> **choix assumé** de Tom (confirmé le 12 nov. 2026), **contraire à la règle FFB**
> et à l'usage des clubs, qui sont anti-horaires (le voisin de droite joue après
> soi). Le moteur enchaîne les sièges `0 → 1 → 2 → 3` ; le client place le siège
> suivant à gauche (`packages/client/src/lib/layout.ts`). Les références FFB citées
> dans ce document disent « à droite » : chez Belotom, lire « à gauche ». Toutes
> les autres règles sont inchangées.

## 2. Matériel, sièges et vocabulaire

- Jeu de **32 cartes** : `7 8 9 10 V D R A` × `♠ ♥ ♦ ♣`.
- **4 joueurs**, **2 équipes de 2**, partenaires **face à face** (Nord/Sud contre Est/Ouest).
- Une **partie** est une suite de **donnes** (ou « mènes »).
- Une **donne** = distribution → enchères → 8 **plis** → décompte.
- **Preneurs** = l'équipe du joueur qui a pris. **Défense** = l'équipe adverse.

```ts
type Suit = '♠' | '♥' | '♦' | '♣';
type Rank = '7' | '8' | '9' | '10' | 'V' | 'D' | 'R' | 'A';
type Card = { suit: Suit; rank: Rank };
type Seat = 0 | 1 | 2 | 3;           // ordre de jeu, sens horaire (D1)
const partnerOf  = (s: Seat) => ((s + 2) % 4) as Seat;
const nextSeat   = (s: Seat) => ((s + 1) % 4) as Seat;  // le voisin de GAUCHE
const teamOf     = (s: Seat) => (s % 2) as 0 | 1;
```

> **Note de modélisation.** Le sens de jeu étant horaire (D1), `nextSeat` correspond au **voisin de gauche**.
> Le rendu graphique dispose les sièges de sorte que `P0 → P1 → P2 → P3` tourne dans le sens des aiguilles
> d'une montre (`packages/client/src/lib/layout.ts`). Les joueurs habitués au sens officiel anti-horaire
> verront la table tourner « à l'envers » : c'est le prix, accepté, de ce choix.

---

## 3. Distribution

### 3.1 Désignation du premier donneur
Tirage au sort. (En ligne : `random`.) Ensuite, à chaque donne, le donneur devient **le joueur à sa gauche** (D4).

### 3.2 Mélange et coupe
1. Mélange **obligatoire** (D2).
2. Coupe par le joueur **à gauche du donneur**, chaque paquet ≥ 3 cartes (D3). Purement décoratif en ligne.

### 3.3 Première partie de la distribution
Le donneur distribue **5 cartes à chacun**, **dans le sens horaire en commençant par son voisin de gauche**, en deux paquets :
**3 puis 2** (variante légale : 2 puis 3 — figée à *3 puis 2* pour le déterminisme).

Puis il pose le talon (12 cartes) face cachée et **retourne la carte du dessus** : c'est **la retourne**.

```
État après 3.3 :  main[P0..P3] = 5 cartes,  retourne = 1 carte visible,  talon = 11 cartes
```

### 3.4 Deuxième partie de la distribution (après la prise)
Dès qu'un joueur prend (1er **ou** 2e tour) :
1. Le donneur donne **la retourne au preneur** (D11).
2. Puis, **dans le sens horaire en commençant par le joueur à gauche du donneur** (`P0`, pas le preneur) :
   - **3 cartes** à chaque joueur non-preneur,
   - **2 cartes** au preneur.

```
5 + 3 = 8 cartes pour chaque défenseur/partenaire
5 + 1 (retourne) + 2 = 8 cartes pour le preneur
Total distribué : 32 → talon vide
```

> **Piège d'implémentation.** Il faut respecter l'ordre de service pour que la reproductibilité d'une
> donne (rejeu / replay / tests) soit garantie à partir d'un seul `seed` de mélange.

---

## 4. Les enchères

### 4.1 Premier tour
Ordre de parole : `P0 → P1 → P2 → P3` (donneur en dernier). Deux actions seulement :

| Action | Effet |
|---|---|
| **« Je passe »** | Passe la parole au suivant |
| **« Je prends »** | **L'atout est la couleur de la retourne**. Les enchères s'arrêtent **immédiatement** (pas de surenchère : ce n'est pas de la coinche). |

### 4.2 Deuxième tour
N'a lieu que si les **4 joueurs ont passé**. Même ordre de parole.

| Action | Effet |
|---|---|
| **« Je passe »** (dit « deux » en tournoi) | Passe la parole |
| **« Pique / Cœur / Carreau / Trèfle »** | L'atout est la couleur annoncée. **La couleur de la retourne est interdite** (D10). Enchères closes. |

Le preneur **ramasse quand même la retourne** (D11), même hors atout : elle fait partie de ses 8 cartes.

### 4.3 Tout le monde passe deux fois
La donne est **annulée** (« donne blanche ») : aucun point n'est marqué, aucune donne n'est décomptée
(si la partie est limitée en nombre de donnes). Le **joueur à gauche du donneur devient le nouveau donneur**
et redistribue (D12).

### 4.4 Le contrat
En prenant, le joueur engage son équipe à **totaliser strictement plus de points que la défense**,
belote **et** annonces comprises (D31). Il n'y a **pas** de contrat chiffré.

### 4.5 Machine à états des enchères

```
BIDDING_R1  --pass×4-->  BIDDING_R2  --pass×4-->  DEAL_ABORTED (redonne)
     |                        |
   take                     take(suit ≠ retourne.suit)
     |                        |
     v                        v
        COMPLETE_DEAL -> PLAYING
```

Invariants à tester :
- `takenAt === 'R1'` ⇒ `trump === retourne.suit`
- `takenAt === 'R2'` ⇒ `trump !== retourne.suit`
- Dans tous les cas ⇒ `retourne ∈ main(taker)`

---

## 5. Ordre et valeur des cartes

### 5.1 À l'atout (62 points au total)

| Rang | Force (0 = plus faible) | Points |
|---|---|---|
| **V** | 7 | **20** |
| **9** | 6 | **14** |
| **A** | 5 | 11 |
| **10** | 4 | 10 |
| **R** | 3 | 4 |
| **D** | 2 | 3 |
| **8** | 1 | 0 |
| **7** | 0 | 0 |

### 5.2 Hors atout (30 points par couleur)

| Rang | Force | Points |
|---|---|---|
| **A** | 7 | 11 |
| **10** | 6 | 10 |
| **R** | 5 | 4 |
| **D** | 4 | 3 |
| **V** | 3 | 2 |
| **9** | 2 | 0 |
| **8** | 1 | 0 |
| **7** | 0 | 0 |

### 5.3 Vérification du total (assertion à écrire en test)

```
atout            : 20 + 14 + 11 + 10 + 4 + 3 + 0 + 0 = 62
hors atout (×3)  : (11 + 10 + 4 + 3 + 2 + 0 + 0 + 0) × 3 = 30 × 3 = 90
cartes           : 62 + 90 = 152
+ 10 de der      : 162   ✅
capot (der=100)  : 252   ✅
```

### 5.4 Tables constantes

```ts
const TRUMP_ORDER: Rank[] = ['7','8','D','R','10','A','9','V'];   // faible → fort
const PLAIN_ORDER: Rank[] = ['7','8','9','V','D','R','10','A'];   // faible → fort
const TRUMP_PTS = { V:20, '9':14, A:11, '10':10, R:4, D:3, '8':0, '7':0 };
const PLAIN_PTS = { A:11, '10':10, R:4, D:3, V:2, '9':0, '8':0, '7':0 };
const SEQ_ORDER: Rank[] = ['7','8','9','10','V','D','R','A'];     // ordre des ANNONCES (D27)
```

> **Attention.** Trois ordres différents coexistent : force à l'atout, force hors atout, et ordre des suites
> pour les annonces. Ne pas les confondre est la première source de bugs.

---

## 6. Le jeu de la carte — obligations (le cœur du sujet)

### 6.1 Déroulement
- `P0` (joueur à gauche du donneur) **entame le 1er pli** — **jamais le preneur** (D8).
- La couleur de la carte d'entame est la **couleur demandée**.
- Les 3 autres jouent chacun leur tour, **dans le sens horaire** (D1).
- Le pli est remporté par **le plus fort atout joué**, à défaut par **la plus forte carte de la couleur demandée**.
  Une carte d'une autre couleur (défausse) **ne peut jamais remporter un pli**.
- Le gagnant du pli **entame le suivant**.

### 6.2 Définitions formelles

- `led` = couleur demandée (couleur de la 1re carte du pli).
- `T` = couleur d'atout.
- `bestTrump` = le plus fort atout déjà posé sur le pli (`null` s'il n'y en a pas).
- `currentWinner` = siège actuellement maître du pli (au sens de `trickWinner` appliqué au pli partiel).
- `partnerIsMaster` = `cards.length > 0 && teamOf(currentWinner) === teamOf(me)`.
  ⚠️ Si le partenaire **n'a pas encore joué**, `partnerIsMaster` est **faux** (le maître est alors un adversaire).

### 6.3 Arbre de décision complet et déterministe

```
ENTRÉE : main, pli partiel (0..3 cartes), T
────────────────────────────────────────────────────────────────────────
SI pli vide (je suis à l'entame)
    → TOUTES les cartes de la main sont jouables.                       [R0]

SINON SI led === T                    ── L'ATOUT EST DEMANDÉ ──
    SI j'ai au moins un atout :
        higher = { atouts de ma main strictement plus forts que bestTrump }
        SI higher ≠ ∅ → JOUABLES = higher     (obligation de MONTER,     [R1]
                                               y compris sur le partenaire)
        SINON        → JOUABLES = tous mes atouts                       [R2]
    SINON (aucun atout) :
        → JOUABLES = toutes mes cartes (défausse libre)                 [R3]

SINON                                 ── UNE COULEUR ORDINAIRE EST DEMANDÉE ──
    SI j'ai au moins une carte de `led` :
        → JOUABLES = toutes mes cartes de `led`                         [R4]
          (AUCUNE obligation de monter hors atout)

    SINON (je suis chicane à `led`) :
        SI partnerIsMaster :
            → JOUABLES = toutes mes cartes                              [R5]
              (défausse libre, y compris un petit atout alors que j'en
               ai un gros ; y compris couper si je le souhaite)
        SINON (adversaire maître, ou partenaire pas encore passé) :
            SI je n'ai aucun atout :
                → JOUABLES = toutes mes cartes (défausse libre)         [R6]
            SINON SI bestTrump === null  (personne n'a encore coupé) :
                → JOUABLES = tous mes atouts                            [R7]
                  (obligation de COUPER, mais AUCUNE obligation de
                   jouer un gros atout plutôt qu'un petit)
            SINON  (un adversaire a coupé) :
                higher = { mes atouts > bestTrump }
                SI higher ≠ ∅ → JOUABLES = higher   (SURCOUPE obligatoire) [R8]
                SINON         → JOUABLES = tous mes atouts
                                (SOUS-COUPE obligatoire — « pisser »)     [R9]
                                [option allowDiscardInsteadOfUndertrump,
                                 NON IMPLÉMENTÉE : JOUABLES = toutes mes cartes]
```

### 6.4 Justification point par point

| Cas | Règle | Source |
|---|---|---|
| R4 — fournir sans monter | « On doit toujours fournir la couleur demandée à l'entame si l'on en possède » | FFB §5.2.1 |
| R1 — monter à l'atout | « Si la couleur demandée est l'atout, lorsque c'est possible, il faut en plus monter sur la carte la plus haute déjà posée » | FFB PDF §5.2.1 |
| R1 vs partenaire | « on MONTE y compris sur son partenaire » / « whoever holds the trick at this stage » | shua.fr, Pagat |
| R5 — partenaire maître | « il n'est pas obligatoire de couper. On peut se défausser de n'importe quelle carte sans exception (y compris un atout inférieur au sien) » | FFB PDF §5.2.2.3 |
| R7 — couper | « on est tenu de jouer un atout si l'on en possède » | FFB PDF §5.2.2.1 |
| R8 — surcouper | « il est obligatoire de fournir un atout plus fort que lui » | FFB PDF §5.2.2.2 |
| R9 — sous-couper | « il est obligatoire de couper également (pisser)… même si l'on est incapable de surmonter son atout » | FFB §VI-4 |

### 6.5 Cas particuliers explicitement tranchés

1. **Le partenaire est maître ET l'atout est demandé** → R1/R2 s'appliquent : **on monte quand même**.
   L'exception « partenaire maître » (R5) **ne concerne QUE le cas d'une couleur ordinaire demandée**.
   C'est la subtilité la plus fréquemment mal implémentée.
2. **Je n'ai plus que de l'atout** → aucune règle spéciale. Concrètement :
   - Couleur ordinaire demandée + partenaire maître → R5 : je jette **l'atout de mon choix**, même le plus faible.
   - Couleur ordinaire demandée + adversaire maître sans coupe → R7 : n'importe lequel de mes atouts.
   - Couleur ordinaire demandée + adversaire ayant coupé → R8 puis R9.
3. **Partenaire a coupé, un adversaire l'a surcoupé** → le partenaire **n'est plus maître** : R8/R9 s'appliquent.
4. **Partenaire a coupé, l'adversaire suivant a sous-coupé** → le partenaire **est toujours maître** : R5, je suis libre.
5. **Défausse** : une carte hors couleur demandée et hors atout ne peut **jamais** remporter le pli, quelle que soit sa valeur.
6. **Belote et obligations** : détenir Belote-Rebelote **ne dispense d'aucune obligation**. Si la règle
   impose de jouer le Roi ou la Dame d'atout, on le fait (et on annonce).

### 6.6 Variante documentée mais rejetée (D21)

Certaines régions et plusieurs sites (shua.fr, Wikipédia FR, jeu-belote.fr) jouent : *si on ne peut pas
surcouper, on n'est pas obligé de sous-couper, on peut se défausser*. Pagat la référence sous
« On est toujours obligé de pisser » / « On ne pisse pas sur le partenaire ».

→ **Retenu : sous-coupe obligatoire (FFB)**, sans exception. Le flag `allowDiscardInsteadOfUndertrump`
envisagé ici n'est **pas implémenté** (voir §14). Motif : c'est la règle officielle FFB, elle est **déterministe** et elle évite les
contestations en ligne.

---

## 7. Belote-Rebelote

| Point | Règle retenue |
|---|---|
| Condition | Un **même joueur** détient le **Roi ET la Dame d'atout** dans sa main de 8 cartes |
| Valeur | **20 points** pour son équipe |
| Annonce | « Belote » en jouant la 1re des deux cartes, « Rebelote » en jouant la seconde. Ordre R/D **indifférent** |
| Faut-il jouer les deux cartes ? | **Oui en théorie — mais toujours vrai en pratique** : les 32 cartes sont jouées en 8 plis, donc les deux cartes sortent nécessairement. **Aucune vérification à implémenter.** |
| À qui vont les 20 points | À **l'équipe du détenteur**, qu'elle soit preneuse ou défenseuse |
| Si l'équipe chute | Les 20 points sont **imprenables** : conservés malgré la chute (D23) |
| Si l'équipe est capot | Les 20 points sont **imprenables** : c'est la **seule** chose que marque une équipe capotée |
| Compte-t-elle pour le contrat ? | **Oui**, elle entre dans le total comparé preneurs/défense (FFB PDF §10.1.1) |
| Retourne | Si le preneur reçoit le R ou la D d'atout **via la retourne**, la belote est valide |
| Plusieurs belotes ? | Impossible en belote à la couleur : un seul R et une seule D d'atout |
| Implémentation en ligne | **Détection et annonce automatiques** (D24). L'UI affiche « Belote ! » / « Rebelote ! » |

**Règle de fin de partie associée (D38)** : une équipe **capot** qui atteindrait le score cible *uniquement*
grâce à ses 20 points de belote **ne gagne pas** ; la partie se poursuit (elle doit faire au moins un pli).
Voir §10.

---

## 8. Annonces : tierce, cinquante, cent, carré

> **Recommandation forte (D26) : `declarations = false` par défaut.**
> Le règlement FFB de la belote *classique* stipule explicitement : « La belote classique se joue **sans
> annonces** ». Les annonces relèvent de la belote « avec annonces » / « de comptoir », et de la coinche.
> Pour un jeu en ligne grand public :
> - elles **augmentent fortement la variance** (un carré de valets = 200 pts, plus que la donne entière),
> - elles imposent une **UI de déclaration/contestation** complexe au 1er pli,
> - elles génèrent le plus gros volume de règles ambiguës et donc de litiges joueurs.
>
> → **Livrer d'abord sans annonces**, puis les proposer comme option de table (« Belote avec annonces »)
> une fois le moteur stabilisé. La **Belote-Rebelote reste toujours active** dans les deux modes.
>
> **État de l'implémentation : les annonces ne sont pas implémentées.** Cette section et le §13.6
> décrivent la cible si l'option voit le jour ; aucune option `declarations` n'existe aujourd'hui.

### 8.1 Valeurs

| Annonce | Composition | Points |
|---|---|---|
| **Carré de Valets** | 4 Valets | **200** |
| **Carré de 9** | 4 Neufs | **150** |
| **Carré d'As / de 10 / de Rois / de Dames** | 4 cartes de même rang | **100** |
| Carré de 8 / de 7 | — | **0** (n'existe pas) |
| **Cent** | 5 cartes qui se suivent **dans la même couleur** | **100** |
| **Cinquante** | 4 cartes qui se suivent dans la même couleur | **50** |
| **Tierce** | 3 cartes qui se suivent dans la même couleur | **20** |
| **Belote-Rebelote** | R + D d'atout | **20** (hors classement, cf. §7) |

### 8.2 Ordre des cartes pour les suites (D27)

**Ordre naturel : `7 < 8 < 9 < 10 < V < D < R < A`** — et **non** l'ordre de force belote.

Suites valides (exhaustif) :
- Tierces : `7-8-9`, `8-9-10`, `9-10-V`, `10-V-D`, `V-D-R`, `D-R-A`
- Cinquantes : `7-8-9-10`, `8-9-10-V`, `9-10-V-D`, `10-V-D-R`, `V-D-R-A`
- Cents : `7-8-9-10-V`, `8-9-10-V-D`, `9-10-V-D-R`, `10-V-D-R-A`

Une suite de **6, 7 ou 8 cartes** est déclarée et comptée comme **un seul « cent »** (100), en retenant les
5 cartes les plus hautes pour la hauteur. *(Pagat : « Sequences longer than 5 cards are declared and counted
as any of the 5-card sequences which they include. »)*

### 8.3 Classement complet pour départager (D28 / D30)

Ordre décroissant de force :

```
1. Carré de Valets            (200)
2. Carré de 9                 (150)
3. Carré d'As = 10 = R = D    (100)   ← un carré à 100 BAT un cent
4. Cent                       (100)
5. Cinquante                  (50)
6. Tierce                     (20)
```

Départage entre deux annonces de **même nature** :
1. **Hauteur** : la carte la plus haute de la combinaison, dans l'ordre `7<8<9<10<V<D<R<A`.
   Ex. : tierce `D-R-A` (hauteur A) bat tierce `10-V-D` (hauteur D).
2. **Atout** : à hauteur égale, l'annonce **dans la couleur d'atout** l'emporte.
3. **Égalité parfaite** → **les deux annonces s'annulent** : *aucune des deux équipes ne marque
   d'annonce*, y compris les annonces inférieures détenues par ailleurs (FFB §VII-C).

Départage entre carrés : par la valeur (200 > 150 > 100). Deux carrés à 100 dans les deux camps
(ex. carré d'As vs carré de Rois) : **égalité stricte de valeur → annulation** *(décision retenue, la FFB
ne définissant pas de hauteur entre carrés à 100)*.

### 8.4 Règle de comptabilisation (D29)

> **Seule l'équipe qui possède la MEILLEURE annonce de la donne marque des points d'annonce —
> et elle marque la TOTALITÉ de ses annonces (celles des deux partenaires).**

Exemple : Est a une tierce (20). Nord a un cinquante (50) **et** Sud (son partenaire) deux tierces (40).
→ Nord/Sud ont la meilleure annonce (cinquante 50) → **Nord/Sud marquent 50 + 40 = 90**, Est/Ouest **0**.

Exemple inverse : Est a un cent (100). Nord/Sud ont trois cinquantes (150 au total).
→ La **meilleure annonce** est le cent d'Est → **Est/Ouest marquent 100**, Nord/Sud **0**, malgré leurs 150.

Une **même carte ne peut compter que dans une seule annonce** (ex. le Roi ne peut pas servir à la fois à une
tierce `V-D-R` et à un carré de Rois) — **sauf la Belote-Rebelote**, qui cumule toujours.

### 8.5 Moment de l'annonce et de la révélation

1. **Pendant le 1er pli**, chaque joueur annonce la **nature** de sa/ses combinaison(s) au moment où il
   joue sa carte : « tierce », « cinquante », « cent », « carré ». *Il ne montre rien.*
2. Quand la **première carte du 2e pli** est jouée, on **départage** :
   les joueurs concernés annoncent la **hauteur** (« tierce hauteur Valet »), le suivant répond
   « pas mieux » ou donne une hauteur supérieure.
3. **Seule l'équipe gagnante montre** ses combinaisons. L'équipe battue ne montre rien.
4. **Renonce** : un joueur incapable de montrer ce qu'il a annoncé → l'équipe **adverse** marque les points
   annoncés à tort.

**En ligne** : les étapes 1-3 sont **automatisées** (détection serveur des combinaisons, résolution du
départage, révélation à l'écran des annonces gagnantes après le 1er pli). L'étape 4 (renonce) devient
sans objet.

### 8.6 Annonces et chute / capot

- **Chute** : la défense marque `162 + ses annonces + les annonces des preneurs` (les annonces des preneurs
  lui « reviennent »). ⚠️ Si les preneurs n'avaient pas la meilleure annonce, leurs annonces valaient déjà 0 :
  il n'y a rien à transférer.
- **Capot** : l'équipe capot marque `252 + ses annonces + les annonces de l'autre camp`. L'équipe capotée
  perd ses annonces mais **conserve sa belote**.

---

## 9. Décompte de fin de donne

### 9.1 Totaux bruts

Pour chaque équipe :

```
brut(équipe) = Σ points des cartes des plis remportés
             + 10   si l'équipe a remporté le DERNIER pli (« 10 de der »)
             + 20   si un de ses joueurs a la Belote-Rebelote
             + points d'annonces (0 si `declarations=false` ou si l'autre camp a la meilleure annonce)
```

Invariant : `brutCartes(A) + brutCartes(B) + 10 = 162` (hors belote/annonces) — **à asserter en test**.
En cas de capot, le 10 de der devient **100** → `= 252`.

### 9.2 Détermination du résultat

```
soit P = brut(preneurs), D = brut(défense)

SI capot(preneurs)        → CAPOT_PRENEURS
SINON SI capot(défense)   → CAPOT_DÉFENSE      (c'est aussi une chute)
SINON SI P > D            → CONTRAT_RÉUSSI
SINON SI P < D            → CHUTE
SINON (P === D)           → LITIGE
```

> Le fameux **« 82 points »** n'est pas la règle : la règle est `P > D`. Sans annonces ni belote,
> `P > D` ⟺ `P ≥ 82` (puisque `P + D = 162`). **Avec** belote ou annonces, le seuil n'est plus 82 :
> ne jamais coder `P >= 82`.

### 9.3 Marque

| Situation | Preneurs marquent | Défense marque |
|---|---|---|
| **Contrat réussi** | `P` (leur total complet) | `D` (leur total complet) |
| **Chute (« dedans »)** | `0` **+ leur belote (20)** si applicable | `162` + ses annonces + les annonces des preneurs + sa belote |
| **Litige** | `0` **+ leur belote (20)** si applicable ; le reste (`P − belote`) part en **cagnotte** | `D` (leur total complet, immédiatement) |
| **Capot des preneurs** | `252` + leur belote (20) si applicable | `0` **+ leur belote (20)** si applicable |
| **Capot de la défense** | `0` **+ leur belote (20)** si applicable | `252` + sa belote (20) si applicable |

### 9.4 Le litige en détail (D33)

- Déclenché par une **égalité parfaite** des totaux (81-81 classiquement ; 91-91, 101-101… avec belote/annonces).
- La **défense encaisse immédiatement** ses points.
- Les points des preneurs sont **remis en jeu** dans une **cagnotte de litige** (`litigePot`), **hors belote**
  (la belote étant imprenable, elle est marquée tout de suite — *décision retenue*, la FFB ne tranchant pas
  explicitement ce point).
- À la **donne suivante**, la cagnotte est attribuée à **l'équipe qui gagne la donne** :
  - contrat réussi → **l'équipe preneuse** de cette nouvelle donne ;
  - chute → **la défense** de cette nouvelle donne.
- Si la donne suivante est **elle-même un litige**, ou une **donne blanche** (tout le monde passe), la
  cagnotte **s'accumule / reste en attente**.
- La cagnotte est **remise à zéro** en fin de partie.

**Alternative de configuration** (`litige: 'off'`, **non implémentée** : le litige s'applique toujours) :
en cas d'égalité, le contrat est **chuté** (règle majoritaire quand le litige n'est pas appliqué — FFB PDF
§10.1.3 impose de le stipuler à l'avance).

> **Arbitrage d'implémentation (2026-08-13).** Ce document laissait entendre que
> le forfait de 252 se substituait à la belote de l'équipe capot. L'implémentation
> retenue l'**ajoute** (272), pour deux raisons : la belote est déclarée imprenable
> partout ailleurs dans ce document, et l'équipe capotée conserve la sienne — il
> serait incohérent que seule l'équipe victorieuse la perde. Voir `docs/DECISIONS.md`.

### 9.5 Le capot en détail (D34 / D35)

- **Définition** : une équipe remporte **les 8 plis**.
- Le 10 de der est remplacé par un **bonus de 100** → total de la donne = **252**.
- L'équipe capot marque **252** (les 152 points de cartes lui appartiennent de toute façon, + 100 de der),
  **plus ses annonces, plus les annonces de l'équipe capotée**.
- L'équipe capotée marque **0**, **sauf sa Belote-Rebelote (20)** — cas possible : elle détient R+D d'atout
  et ne fait aucun pli.
- **Capot de la défense** : le capot vaut dans les deux sens. La défense marque 252, les preneurs 0 (+ belote).
  C'est une chute **et** un capot.
- **Cas limite** : les preneurs font tous les plis mais la défense a une belote → preneurs 252, défense 20.
  Le contrat est réussi (le capot prime toujours).

---

## 10. Fin de partie

| Point | Règle retenue |
|---|---|
| **Score cible** | **1000** par défaut. Configurable : `301`, `501`, `1000`, `2000` (`TARGET_SCORE_CHOICES`). Le mode « nombre de donnes fixé » n'est **pas implémenté**. |
| Condition | Le premier camp à **atteindre ou dépasser** la cible remporte la partie |
| **Double dépassement** | Si les deux camps atteignent/dépassent la cible **à la même donne**, c'est **le camp au plus haut total** qui gagne |
| **Égalité parfaite au-delà de la cible** | On joue **une donne supplémentaire** (et on répète tant que l'égalité persiste) |
| **Capot + belote** (D38) | Une équipe **capot** ne peut pas gagner la partie avec ses seuls 20 points de belote : si son total atteint la cible mais qu'elle a fait 0 pli sur la donne, **la partie continue** |
| Arrondi | **Désactivé** (marque au point près) |
| Donne blanche | Ne compte pas comme une donne jouée (mode « nombre de donnes ») |

> **Note.** 1000 est la valeur des tournois FFB et de la littérature de référence (Pagat).
> 501 est le standard des applications mobiles grand public (parties plus courtes, ~4-6 donnes).
> Exposer les deux ; défaut recommandé pour un jeu en ligne : **1000** en « partie longue »,
> **501** en « partie rapide ». Belotom propose en plus **301**, la partie éclair (~3 donnes),
> pratique pour une partie de découverte ou contre les robots.

---

## 11. Variante « valet forcé » (prise obligatoire au valet) — D40

### 11.1 Description
Variante **populaire, non fédérale**, particulièrement répandue en **Belgique** :

> *« Si la carte retournée est un Valet, le premier joueur à parler est obligé de prendre. »*
> — Wikipédia FR, section *Variantes*

L'atout est alors **imposé** : c'est la couleur du Valet retourné.

### 11.2 Règles retenues pour l'implémentation

| Point | Règle |
|---|---|
| Déclencheur | `retourne.rank === 'V'` **et** `options.forcedJack === true` |
| Qui est forcé | **Le premier joueur à parler**, c'est-à-dire le **joueur à gauche du donneur** (`P0`) — **pas** le donneur |
| Quand | Au **premier tour** uniquement |
| Couleur d'atout | **Imposée** = couleur de la retourne. `P0` **ne choisit pas** la couleur |
| Action utilisateur | **Aucune** : le serveur applique la prise. L'UI affiche « Valet forcé — Nord prend à ♥ ». Ne **jamais** afficher un bouton « passer » qui serait refusé |
| 2e tour d'enchères | **Impossible** : il n'y a plus jamais de 2e tour quand la retourne est un valet, puisque le 1er tour se termine forcément par une prise |
| Donne blanche | **Impossible** dans ce cas |
| Reste du jeu | Strictement identique (complément de distribution, entame par `P0`, contrat « plus de points que la défense ») |

### 11.3 Subtilités d'implémentation à ne pas rater

1. **`P0` est à la fois le preneur forcé et l'entameur.** C'est le seul cas de figure où « preneur » et
   « entameur » coïncident systématiquement. Bien vérifier que le complément de distribution reste correct :
   `P0` reçoit *retourne + 2*, les autres 3 — la logique par défaut ne doit pas se laisser piéger par la
   coïncidence des rôles.
2. **Ne pas confondre avec « la vache »** (autre variante : si personne ne prend au 2e tour, **le donneur**
   est forcé de prendre et de choisir la couleur). Ce sont deux règles distinctes ; « la vache » n'est **pas**
   implémentée (D41).
3. **Pas de choix de couleur.** Une variante *plus rare* laisse `P0` choisir la couleur ; elle est
   **rejetée** ici car elle transforme la variante en enchère et supprime son intérêt (rapidité).
   Si elle devait être ajoutée un jour, ce serait un flag distinct `forcedJackFreeSuit`.
4. **Impact sur l'IA / le bot.** Le bot ne doit **pas** évaluer la prise quand `forcedJack` s'applique :
   il faut court-circuiter l'évaluation d'enchère, sinon on obtient un état incohérent (bot qui « passe »).
5. **Impact statistique.** 4 valets sur 32 cartes → **12,5 % des donnes** déclenchent la règle, avec un
   preneur souvent en très mauvaise posture. Cela **augmente sensiblement le taux de chute et de capot**.
   Prévoir que le mode « valet forcé » soit clairement libellé dans le lobby.
6. **Reprise de partie / replay.** Le flag doit être **persisté avec la partie**, pas lu depuis la config
   globale, sinon un replay d'une ancienne partie donnera un déroulé différent.

### 11.4 Statut
`options.forcedJack: boolean = false`. **Non reconnue par la FFB** — à ne jamais activer par défaut
dans un mode « classé » ou « tournoi ».

---

## 12. Pseudo-code

### 12.1 Primitives

```ts
function isTrump(c: Card, T: Suit): boolean { return c.suit === T; }

function strength(c: Card, T: Suit): number {
  // force intra-couleur uniquement — NE PAS comparer deux couleurs différentes avec ça
  return isTrump(c, T) ? TRUMP_ORDER.indexOf(c.rank) : PLAIN_ORDER.indexOf(c.rank);
}

function cardPoints(c: Card, T: Suit): number {
  return isTrump(c, T) ? TRUMP_PTS[c.rank] : PLAIN_PTS[c.rank];
}
```

### 12.2 `trickWinner(trick, trumpSuit)`

```ts
type Play = { seat: Seat; card: Card };

/**
 * Renvoie le siège maître du pli. Fonctionne sur un pli PARTIEL (1 à 4 cartes),
 * ce qui est indispensable pour calculer `partnerIsMaster` dans legalMoves.
 * PRÉCONDITION : trick.length >= 1
 */
function trickWinner(trick: Play[], T: Suit): Seat {
  const led = trick[0].card.suit;
  const trumps = trick.filter(p => isTrump(p.card, T));

  // 1. S'il y a au moins un atout, le plus fort atout gagne — quelle que soit la couleur demandée.
  if (trumps.length > 0) {
    return trumps.reduce((best, p) =>
      strength(p.card, T) > strength(best.card, T) ? p : best
    ).seat;
  }

  // 2. Sinon, la plus forte carte de la couleur demandée gagne.
  //    Les défausses (autre couleur, non atout) ne peuvent JAMAIS gagner.
  const followers = trick.filter(p => p.card.suit === led);
  return followers.reduce((best, p) =>
    strength(p.card, T) > strength(best.card, T) ? p : best
  ).seat;
}
```

### 12.3 `legalMoves(hand, trick, trumpSuit)`

```ts
type Options = { allowDiscardInsteadOfUndertrump?: boolean };

/**
 * Implémente strictement l'arbre de décision du §6.3.
 * GARANTIE : le tableau renvoyé n'est JAMAIS vide si `hand` n'est pas vide.
 */
function legalMoves(
  hand: Card[],
  trick: Play[],
  T: Suit,
  me: Seat,
  opts: Options = {}
): Card[] {

  // ── [R0] Entame : liberté totale ────────────────────────────────────────
  if (trick.length === 0) return hand;

  const led        = trick[0].card.suit;
  const myTrumps   = hand.filter(c => isTrump(c, T));
  const trumpsOnTable = trick.filter(p => isTrump(p.card, T));
  const bestTrump  = trumpsOnTable.length
    ? trumpsOnTable.reduce((b, p) => strength(p.card, T) > strength(b.card, T) ? p : b).card
    : null;
  const higher     = bestTrump
    ? myTrumps.filter(c => strength(c, T) > strength(bestTrump, T))
    : myTrumps;

  // ── L'ATOUT EST LA COULEUR DEMANDÉE ─────────────────────────────────────
  if (led === T) {
    if (myTrumps.length === 0) return hand;              // [R3] défausse libre
    // bestTrump est forcément non-null ici (l'entame est un atout)
    return higher.length > 0 ? higher                    // [R1] MONTER (même sur le partenaire)
                             : myTrumps;                 // [R2] on ne peut pas monter
  }

  // ── UNE COULEUR ORDINAIRE EST DEMANDÉE ──────────────────────────────────
  const inSuit = hand.filter(c => c.suit === led);
  if (inSuit.length > 0) return inSuit;                  // [R4] fournir, sans obligation de monter

  // Je suis chicane à `led`.
  const master          = trickWinner(trick, T);
  const partnerIsMaster = teamOf(master) === teamOf(me);

  if (partnerIsMaster) return hand;                      // [R5] liberté totale (défausse ou coupe)

  if (myTrumps.length === 0) return hand;                // [R6] pas d'atout → défausse libre

  if (bestTrump === null) return myTrumps;               // [R7] COUPER (n'importe quel atout)

  // Un adversaire a coupé.
  if (higher.length > 0) return higher;                  // [R8] SURCOUPER obligatoire
  return opts.allowDiscardInsteadOfUndertrump
    ? hand                                               //  variante régionale
    : myTrumps;                                          // [R9] SOUS-COUPER obligatoire (« pisser »)
}
```

### 12.4 `scoreDeal(...)`

```ts
type DealInput = {
  tricks: { winner: Seat; cards: Card[] }[];  // 8 plis, dans l'ordre
  T: Suit;
  takerSeat: Seat;
  beloteTeam: 0 | 1 | null;                   // équipe détenant R+D d'atout
  declarations: { team: 0 | 1; kind: DeclKind; height: Rank; suit: Suit }[];
  litigePot: number;                          // cagnotte reportée de la donne précédente
  options: { declarationsEnabled: boolean; litige: 'on' | 'off' };
};

type DealResult = {
  scores: [number, number];      // points marqués par team0 / team1 CETTE donne (cagnotte incluse)
  outcome: 'MADE' | 'DEDANS' | 'LITIGE' | 'CAPOT_TAKER' | 'CAPOT_DEFENSE';
  litigePot: number;             // cagnotte à reporter
};

function scoreDeal(inp: DealInput): DealResult {
  const takerTeam = teamOf(inp.takerSeat);
  const defTeam   = (1 - takerTeam) as 0 | 1;

  // ── 1. Points de cartes + 10 de der ─────────────────────────────────────
  const cardPts: [number, number] = [0, 0];
  const tricksWon: [number, number] = [0, 0];
  inp.tricks.forEach((t, i) => {
    const team = teamOf(t.winner);
    tricksWon[team]++;
    cardPts[team] += t.cards.reduce((s, c) => s + cardPoints(c, inp.T), 0);
  });
  const lastWinnerTeam = teamOf(inp.tricks[7].winner);

  const capotTeam: 0 | 1 | null =
    tricksWon[0] === 8 ? 0 : tricksWon[1] === 8 ? 1 : null;

  // 10 de der, ou 100 si capot
  cardPts[lastWinnerTeam] += capotTeam !== null ? 100 : 10;
  // ASSERTION : cardPts[0] + cardPts[1] === (capotTeam !== null ? 252 : 162)

  // ── 2. Annonces (§8.4) ──────────────────────────────────────────────────
  const decl: [number, number] = [0, 0];
  if (inp.options.declarationsEnabled && inp.declarations.length > 0) {
    const winner = bestDeclarationTeam(inp.declarations, inp.T); // 0 | 1 | null (null = annulation)
    if (winner !== null) {
      decl[winner] = inp.declarations
        .filter(d => d.team === winner)
        .reduce((s, d) => s + DECL_VALUE[d.kind], 0);
    }
  }

  // ── 3. Belote (imprenable) ──────────────────────────────────────────────
  const belote: [number, number] = [0, 0];
  if (inp.beloteTeam !== null) belote[inp.beloteTeam] = 20;

  // ── 4. Totaux comparés pour le contrat ──────────────────────────────────
  const total = (t: 0 | 1) => cardPts[t] + decl[t] + belote[t];
  const P = total(takerTeam);
  const D = total(defTeam);

  const out: [number, number] = [0, 0];
  let outcome: DealResult['outcome'];
  let pot = 0;

  if (capotTeam === takerTeam) {
    // ── CAPOT DES PRENEURS ────────────────────────────────────────────────
    outcome = 'CAPOT_TAKER';
    out[takerTeam] = 252 + decl[takerTeam] + decl[defTeam];
    out[defTeam]   = belote[defTeam];                     // seule la belote survit

  } else if (capotTeam === defTeam) {
    // ── CAPOT DE LA DÉFENSE (chute + capot) ───────────────────────────────
    outcome = 'CAPOT_DEFENSE';
    out[defTeam]   = 252 + decl[defTeam] + decl[takerTeam];
    out[takerTeam] = belote[takerTeam];

  } else if (P > D) {
    // ── CONTRAT RÉUSSI : chacun marque son total ──────────────────────────
    outcome = 'MADE';
    out[takerTeam] = P;
    out[defTeam]   = D;

  } else if (P < D) {
    // ── CHUTE / DEDANS ────────────────────────────────────────────────────
    outcome = 'DEDANS';
    out[defTeam]   = 162 + decl[defTeam] + decl[takerTeam] + belote[defTeam];
    out[takerTeam] = belote[takerTeam];

  } else if (inp.options.litige === 'on') {
    // ── LITIGE (P === D) ──────────────────────────────────────────────────
    outcome = 'LITIGE';
    out[defTeam]   = D;                       // la défense encaisse
    out[takerTeam] = belote[takerTeam];       // belote imprenable
    pot = P - belote[takerTeam];              // le reste part en cagnotte

  } else {
    // ── ÉGALITÉ SANS RÈGLE DE LITIGE → chute ──────────────────────────────
    outcome = 'DEDANS';
    out[defTeam]   = 162 + decl[defTeam] + decl[takerTeam] + belote[defTeam];
    out[takerTeam] = belote[takerTeam];
  }

  // ── 5. Attribution de la cagnotte reportée ──────────────────────────────
  if (inp.litigePot > 0) {
    if (outcome === 'MADE' || outcome === 'CAPOT_TAKER') {
      out[takerTeam] += inp.litigePot;
    } else if (outcome === 'DEDANS' || outcome === 'CAPOT_DEFENSE') {
      out[defTeam] += inp.litigePot;
    } else {
      pot += inp.litigePot;                   // litige sur litige → accumulation
    }
  }

  return { scores: out, outcome, litigePot: pot };
}
```

### 12.5 `bestDeclarationTeam` (départage, §8.3)

```ts
const DECL_VALUE = { CARRE_V: 200, CARRE_9: 150, CARRE_100: 100, CENT: 100, CINQUANTE: 50, TIERCE: 20 };
const DECL_TIER  = { CARRE_V: 6,   CARRE_9: 5,   CARRE_100: 4,   CENT: 3,   CINQUANTE: 2,  TIERCE: 1 };

/** Renvoie l'équipe qui marque, ou null si annulation mutuelle. */
function bestDeclarationTeam(decls: Decl[], T: Suit): 0 | 1 | null {
  const best = (team: 0 | 1) =>
    decls.filter(d => d.team === team).sort(compareDecl(T)).at(-1) ?? null;

  const b0 = best(0), b1 = best(1);
  if (!b0) return b1 ? 1 : null;
  if (!b1) return 0;

  const cmp = compareDecl(T)(b0, b1);
  return cmp > 0 ? 0 : cmp < 0 ? 1 : null;   // 0 → annulation mutuelle
}

/** Ordre : palier > hauteur (SEQ_ORDER) > atout. Renvoie 0 si strictement égales. */
function compareDecl(T: Suit) {
  return (a: Decl, b: Decl): number =>
       (DECL_TIER[a.kind] - DECL_TIER[b.kind])
    || (SEQ_ORDER.indexOf(a.height) - SEQ_ORDER.indexOf(b.height))
    || ((a.suit === T ? 1 : 0) - (b.suit === T ? 1 : 0));
}
```

### 12.6 `isGameOver`

```ts
function isGameOver(
  scores: [number, number],
  target: number,
  capotTeamThisDeal: 0 | 1 | null,
  tricksWon: [number, number]
): { over: boolean; winner?: 0 | 1 } {
  const reached: (0 | 1)[] = ([0, 1] as const).filter(t => scores[t] >= target);

  // D38 : une équipe capot (0 pli) n'emporte pas la partie avec sa seule belote
  const eligible = reached.filter(t => !(capotTeamThisDeal !== null && tricksWon[t] === 0));

  if (eligible.length === 0) return { over: false };
  if (eligible.length === 1) return { over: true, winner: eligible[0] };
  if (scores[0] === scores[1]) return { over: false };          // égalité → donne supplémentaire
  return { over: true, winner: scores[0] > scores[1] ? 0 : 1 };
}
```

---

## 13. Cas de test

> Convention : atout `T = ♠` sauf mention contraire. Les plis sont notés dans l'ordre `P0, P1, P2, P3`.
> Équipes : `{P0, P2}` vs `{P1, P3}`.

### 13.1 Obligations de jeu — fournir (`legalMoves`)

| # | Situation | Résultat attendu |
|---|---|---|
| **T01** | `T=♠`. Pli : `P0 ♥R`. `P2` a `♥7, ♥10, ♠V, ♣A`. | `[♥7, ♥10]` — obligation de fournir, **aucune** obligation de monter (R4). |
| **T02** | `T=♠`. Pli : `P0 ♥R`. `P1` a `♥A` et tous les atouts. | `[♥A]` — on fournit même si couper serait plus fort (R4). |
| **T03** | `T=♠`. Pli : `P0 ♥R, P1 ♥A`. `P2` a `♥7`. | `[♥7]` — pas d'obligation de monter hors atout (R4). |

### 13.2 Obligations de jeu — atout demandé

| # | Situation | Résultat attendu |
|---|---|---|
| **T04** | `T=♠`. Pli : `P0 ♠8` (atout demandé). `P2` a `♠D, ♠A, ♥R`. | `[♠D, ♠A]` — obligation de monter : les deux battent le ♠8 (R1). |
| **T05** | `T=♠`. Pli : `P0 ♠8, P1 ♠R`. `P2` a `♠D, ♠7, ♣A`. | `[♠D, ♠7]` — impossible de monter sur ♠R (force 3 > D=2) → tous mes atouts (R2). |
| **T06** | `T=♠`. Pli : `P0 ♠V` (le plus fort). `P1` a `♠9, ♠A, ♥10`. | `[♠9, ♠A]` — aucun atout ne bat le Valet → **tous mes atouts** (R2). |
| **T07** | **Monter sur son partenaire.** `T=♠`. Pli : `P0 ♠A`. `P2` (partenaire de `P0`, donc *maître*) a `♠9, ♠V, ♥7`. | `[♠9, ♠V]` — **on monte y compris sur son partenaire** (D17/R1). ⚠️ Test-clé. |
| **T08** | `T=♠`. Pli : `P0 ♠8`. `P1` n'a aucun ♠ : `♥A, ♦10, ♣7`. | `[♥A, ♦10, ♣7]` — défausse libre (R3). |
| **T09** | `T=♠`. Pli : `P0 ♠7, P1 ♠D, P2 ♠V`. `P3` a `♠9, ♥R`. | `[♠9]` — le ♠9 (force 6) ne bat pas le ♠V (force 7)… **donc `[♠9]` par R2** (tous mes atouts, ici un seul). |

### 13.3 Obligations de jeu — couper / partenaire maître

| # | Situation | Résultat attendu |
|---|---|---|
| **T10** | `T=♠`. Pli : `P0 ♥R` (adversaire de `P1`). `P1` chicane ♥, a `♠7, ♠A, ♦10`. Son partenaire `P3` **n'a pas encore joué**. | `[♠7, ♠A]` — **obligation de couper** (partenaire non maître car non joué), mais **aucune** obligation de jouer gros (R7). |
| **T11** | `T=♠`. Pli : `P0 ♥R, P1 ♥7`. `P2` (partenaire de `P0`, `P0` maître) chicane ♥, a `♠V, ♠7, ♦8`. | **Toutes** : `[♠V, ♠7, ♦8]` — partenaire maître → liberté totale, y compris jeter le petit atout (R5/D19/D22). ⚠️ Test-clé. |
| **T12** | `T=♠`. Pli : `P0 ♥R, P1 ♠8` (`P1` coupe). `P2` chicane ♥, a `♠V, ♠9, ♦A`. | `[♠V, ♠9]` — **surcoupe obligatoire** (R8). |
| **T13** | `T=♠`. Pli : `P0 ♥R, P1 ♠10` (`P1` coupe). `P2` chicane ♥, a `♠7, ♠8, ♦A, ♣R`. | `[♠7, ♠8]` — impossible de surcouper → **sous-coupe obligatoire** (R9/D21). ⚠️ Test-clé de la règle la plus contestée. |
| **T14** | Idem T13 avec `allowDiscardInsteadOfUndertrump = true` (**option non implémentée**, test ignoré). | `[♠7, ♠8, ♦A, ♣R]` — variante régionale, défausse autorisée. |
| **T15** | `T=♠`. Pli : `P0 ♥R, P1 ♠8, P2 ♠V` (`P2`, partenaire de `P0`, surcoupe). `P3` chicane ♥, a `♠9, ♦A`. | `[♠9]` — le partenaire de `P3` est `P1`, qui **n'est plus maître** → surcoupe impossible (♠9 < ♠V) → **sous-coupe** (R9). |
| **T16** | `T=♠`. Pli : `P0 ♥R, P1 ♠8, P2 ♠7` (`P2` sous-coupe). `P3` chicane ♥, a `♠V, ♦A, ♣10`. | **Toutes** : `[♠V, ♦A, ♣10]` — `P1` (partenaire de `P3`) est **toujours maître** avec ♠8 → liberté totale (R5, cas §6.5.4). ⚠️ Test-clé. |
| **T17** | `T=♠`. Pli : `P0 ♥R`. `P1` chicane ♥ et **n'a aucun atout** : `♦A, ♦7, ♣D`. | **Toutes** — défausse libre (R6). |
| **T18** | `T=♠`. Pli : `P0 ♥R, P1 ♥A` (`P1` maître). `P2` chicane ♥, a **uniquement des atouts** `♠7, ♠8, ♠V`. | `[♠7, ♠8, ♠V]` — obligation de couper, mais libre choix de l'atout (R7). |
| **T19** | `T=♠`. Pli : `P0 ♥R, P1 ♥7`. `P2` (partenaire de `P0` maître) n'a **que** des atouts `♠7, ♠V`. | `[♠7, ♠V]` — liberté totale, il **peut** jeter le ♠7 en gardant le ♠V (D22). |
| **T20** | `T=♠`. Pli vide, `P0` entame avec la main `♠V, ♥7, ♦A`. | **Toutes** — liberté totale à l'entame (R0). |

### 13.4 `trickWinner`

| # | Situation | Résultat attendu |
|---|---|---|
| **T21** | `T=♠`. Pli : `P0 ♥R, P1 ♥7, P2 ♥A, P3 ♥10`. | **`P2`** (♥A, la plus forte hors atout). |
| **T22** | `T=♠`. Pli : `P0 ♥A, P1 ♥R, P2 ♠7, P3 ♥10`. | **`P2`** — le plus petit atout bat le plus gros non-atout. |
| **T23** | `T=♠`. Pli : `P0 ♠A, P1 ♠10, P2 ♠9, P3 ♠V`. | **`P3`** — ordre atout `V > 9 > A > 10`. |
| **T24** | `T=♠`. Pli : `P0 ♥7, P1 ♦A, P2 ♣A, P3 ♥8`. | **`P3`** — les défausses `♦A` / `♣A` **ne peuvent pas gagner**, ♥8 > ♥7. |
| **T25** | `T=♠`. Pli : `P0 ♥R, P1 ♠8, P2 ♠V, P3 ♠9`. | **`P2`** — ♠V (force 7) > ♠9 (force 6) > ♠8. |
| **T26** | Pli **partiel** `T=♠` : `P0 ♥R, P1 ♠7`. | **`P1`** — `trickWinner` doit fonctionner sur un pli incomplet (utilisé par `legalMoves`). |

### 13.5 Décompte de donne (`scoreDeal`, sans annonces)

| # | Situation | Résultat attendu |
|---|---|---|
| **T27** | Somme de contrôle : plis de toute donne. | `cardPts[0] + cardPts[1] === 162` (10 de der inclus), ou `252` si capot. |
| **T28** | Preneurs `82`, défense `80`. Pas de belote. | `MADE` — preneurs **82**, défense **80**. |
| **T29** | Preneurs `81`, défense `81`. Pas de belote. `litige='on'`. | `LITIGE` — preneurs **0**, défense **81**, `litigePot = 81`. |
| **T30** | Donne suivante après T29 : contrat réussi, preneurs `95` / défense `67`. | Preneurs **95 + 81 = 176**, défense **67**, `litigePot = 0`. |
| **T31** | Donne suivante après T29 : chute (preneurs `70`, défense `92`). | Preneurs **0**, défense **162 + 81 = 243**. |
| **T32** | Preneurs `81`, défense `81`, `litige='off'` (**option non implémentée**, test ignoré). | `DEDANS` — preneurs **0**, défense **162**. |
| **T33** | Preneurs `79`, défense `83`. | `DEDANS` — preneurs **0**, défense **162**. |
| **T34** | Chute avec belote côté preneurs : cartes preneurs `59` + belote `20` = `79` ; cartes défense `103`. *(59 + 103 = 162 ✔)* | `DEDANS` — preneurs **20** (belote imprenable), défense **162**. |
| **T35** | Chute avec belote côté **défense** : preneurs `70`, défense cartes `92` + belote `20` = `112`. | `DEDANS` — preneurs **0**, défense **162 + 20 = 182**. |
| **T36** | **Seuil 82 invalidé par la belote** : preneurs cartes `72` + belote `20` = `92` ; défense cartes `90`. | `MADE` — `92 > 90`. Preneurs **92**, défense **90**. *(Un code qui testerait `pointsCartes >= 82` échouerait ici.)* |
| **T37** | **Capot des preneurs** : 8 plis pour `{P0,P2}` qui a pris. | `CAPOT_TAKER` — preneurs **252**, défense **0**. |
| **T38** | **Capot des preneurs, belote chez la défense.** | Preneurs **252**, défense **20**. Le contrat est **réussi** (le capot prime). |
| **T39** | **Capot de la défense** : la défense fait les 8 plis. | `CAPOT_DEFENSE` — défense **252**, preneurs **0**. |
| **T40** | Capot de la défense, preneurs détenteurs de la belote. | Défense **252**, preneurs **20**. |
| **T41** | Preneurs `152 + 10 de der = 162`, défense `0`, mais la défense a fait **1 pli** à 0 point. | `MADE` (pas capot) — preneurs **162**, défense **0**. |

### 13.6 Décompte avec annonces (`declarationsEnabled = true`) — non implémenté

| # | Situation | Résultat attendu |
|---|---|---|
| **T42** | Preneurs : tierce (20) + cinquante (50). Défense : cent (100). Cartes preneurs `90`, défense `72`. | Annonces : **défense 100**, preneurs **0** (D29). Totaux : preneurs `90`, défense `172` → `DEDANS`. Preneurs **0**, défense **162 + 100 + 0 = 262**. |
| **T43** | Preneurs : cinquante (50) + deux tierces partenaire (40). Défense : tierce (20). | Preneurs marquent **90** d'annonces (toutes les leurs), défense **0** (D29). |
| **T44** | Tierce hauteur `A` (♥) contre tierce hauteur `D` (♦). | La tierce hauteur `A` gagne le départage → son équipe marque toutes ses annonces (D30-1). |
| **T45** | Deux tierces hauteur `R`, l'une à ♠ (= atout), l'autre à ♦. | La tierce **à l'atout** l'emporte (D30-2). |
| **T46** | Deux tierces hauteur `R`, aucune à l'atout (♥ vs ♦). | **Annulation mutuelle** : *aucune* équipe ne marque d'annonce, y compris leurs annonces inférieures (D30-3). |
| **T47** | Carré de Dames (100) contre Cent (100). | **Le carré gagne** (D28 : un carré à 100 bat un cent). |
| **T48** | Carré de 9 (150) contre carré de Valets (200). | **Le carré de Valets gagne.** |
| **T49** | Carré de 8 déclaré. | **Invalide** — les carrés de 7 et de 8 ne valent rien. |
| **T50** | Main contenant `♥V ♥D ♥R` **et** les 4 Rois. | Le Roi ne peut compter que **dans une seule** annonce : soit la tierce `V-D-R` (20), soit le carré de Rois (100) — jamais les deux. Le moteur retient la combinaison **la plus avantageuse** (carré 100). |
| **T51** | Main contenant `♠R ♠D` avec `T=♠` **et** un carré de Rois. | Belote (20) **cumulable** avec le carré (100) — seule exception au non-cumul (D23). |
| **T52** | Suite `♥8-9-10-V-D-R` (6 cartes). | Comptée comme **un seul Cent (100)**, hauteur `R`. |
| **T53** | Capot des preneurs, la défense avait un cent (100) et une belote. | Preneurs **252 + 100** (les annonces adverses leur reviennent), défense **20** (belote seule survivante). |

### 13.7 Enchères, distribution, fin de partie

| # | Situation | Résultat attendu |
|---|---|---|
| **T54** | Retourne `♦R`. `P0` prend au 1er tour. | `T = ♦`. Mains : `P0` = 5 + `♦R` + 2 = **8** ; `P1/P2/P3` = 5 + 3 = **8**. Talon vide. |
| **T55** | Retourne `♦R`. Tous passent au 1er tour ; `P2` prend `♥` au 2e tour. | `T = ♥`. **`P2` reçoit quand même le `♦R`** (D11) et n'en a plus que 2 autres à recevoir. |
| **T56** | Retourne `♦R`. 2e tour : `P1` tente de prendre à `♦`. | **Coup illégal** — la couleur de la retourne est interdite au 2e tour (D10). |
| **T57** | Retourne `♦R`. Les 4 joueurs passent deux fois. Donneur = `P3`. | Donne **annulée**, 0 point marqué, nouveau donneur = **`P0`** (voisin de gauche de `P3`) (D12). |
| **T58** | Donneur = `P3`, preneur = `P2`. | **`P0` entame le 1er pli** (D8), pas `P2`. |
| **T59** | `forcedJack = true`, retourne = `♣V`, donneur = `P3`. | `P0` **prend d'office** à `♣`. Aucune parole n'est demandée aux 4 joueurs. Pas de 2e tour. `P0` reçoit `♣V` + 2 cartes. |
| **T60** | `forcedJack = false`, retourne = `♣V`. | Enchères **normales** : `P0` peut passer. |
| **T61** | Cible `1000`. Après la donne : `{P0,P2} = 1012`, `{P1,P3} = 987`. | Partie **terminée**, vainqueur `{P0,P2}`. |
| **T62** | Cible `1000`. Après la donne : `{P0,P2} = 1030`, `{P1,P3} = 1005`. | Partie terminée, vainqueur **`{P0,P2}`** (plus haut total) (D37). |
| **T63** | Cible `1000`. Après la donne : `1010` vs `1010`. | Partie **non terminée** → une **donne supplémentaire** est jouée (D37). |
| **T64** | Cible `1000`. `{P1,P3}` est **capot** (0 pli) mais atteint `1005` grâce à sa belote. | Partie **non terminée** : une équipe capot ne peut pas gagner sur sa seule belote (D38). |

---

## 14. Récapitulatif des options de configuration

Options **réellement implémentées** (`GameOptions`, `packages/engine/src/types.ts`) :

```ts
interface GameOptions {
  /** Score cible : un des TARGET_SCORE_CHOICES = 301 | 501 | 1000 | 2000. */
  targetScore: number;                // défaut : 1000

  /** Variante « valet forcé » (Belgique). NON officiel — jamais par défaut. */
  forcedJack: boolean;                // défaut : false
}
```

Options **envisagées par ce document mais non implémentées** — le moteur applique toujours la
règle par défaut indiquée :

| Option envisagée | Règle appliquée aujourd'hui | Référence |
|---|---|---|
| `declarations` (tierce, cinquante, cent, carré) | Pas d'annonces ; belote-rebelote toujours active | D26, §8, §13.6 |
| `litige: 'off'` | Litige toujours appliqué (cagnotte) | D33, §9.4 |
| `allowDiscardInsteadOfUndertrump` | Sous-coupe (« pisser ») toujours obligatoire | D21, §6.6, T14 |
| `rounding` | Marque au point près | D39 |
| Partie en nombre de donnes fixé | Partie au score cible uniquement | §10 |

Les tests de conformité de ces options (T14, T32…) sont présents mais **ignorés** (`it.skip`).

---

## 15. Points de vigilance pour l'implémentation TypeScript

1. **Ne jamais comparer deux cartes de couleurs différentes** avec `strength()`. La comparaison inter-couleurs
   passe **exclusivement** par `trickWinner`.
2. **`legalMoves` doit être total** : pour toute main non vide et tout pli valide, il renvoie au moins une carte.
   Ajouter une assertion runtime en dev.
3. **`trickWinner` doit accepter les plis partiels** (1 à 3 cartes) : c'est la brique de `partnerIsMaster`.
4. **Le seuil de réussite est `P > D`**, jamais `P >= 82`.
5. **Trois ordres de rangs** coexistent (`TRUMP_ORDER`, `PLAIN_ORDER`, `SEQ_ORDER`) : les typer distinctement.
6. **L'entameur du 1er pli est le joueur à gauche du donneur** (le suivant dans l'ordre de jeu), pas le preneur.
7. **La retourne va toujours au preneur**, même au 2e tour, même hors atout.
8. **Le sens horaire** (D1) doit être cohérent entre logique, animation et positions à l'écran.
9. **Valider tous les coups côté serveur** avec `legalMoves` : ne jamais faire confiance au client.
10. **Persister `RuleOptions` avec la partie** pour garantir la reproductibilité des replays.

---

## 16. Sources

### Sources primaires (fédérales)
- **Fédération Française de Belote — Règlement officiel de la belote avec ou sans annonce** :
  https://www.ffbelote.org/reglements-de-la-belote-avec-ou-sans-annonce/
- **Fédération Française de Belote — Les règles officielles de la Belote (résumé)** :
  https://www.ffbelote.org/regles-officielle-belote/
- **Texte intégral du règlement officiel FFB (PDF, version 2023, reproduit)** — Cartes & Cie :
  https://cartesetcie.fr/regles-officielles-de-la-belote/

### Sources de référence internationales
- **Pagat.com — Belote (John McLeod / Jean-Pierre Coulon)**, référence encyclopédique sur les règles
  et l'inventaire des variantes (sous-coupe, litige, arrêt, capot) :
  https://www.pagat.com/jass/belote.html

### Sources françaises complémentaires (vérification croisée)
- **Wikipédia FR — Belote**, section *Variantes* (source de la variante « valet forcé » et de « la vache ») :
  https://fr.wikipedia.org/wiki/Belote
- **shua.fr — Les règles de la belote classique** (formulation la plus explicite sur « on monte y compris
  sur son partenaire » ; défend la variante « pas d'obligation de pisser ») :
  http://www.shua.fr/belote/belote-regles.htm
- **regles-du-jeu.net — Règles de la Belote** :
  https://www.regles-du-jeu.net/regles-de-la-belote/
- **jeu-belote.fr — Questions fréquentes** (variante « pas obligé de couper si on ne peut pas monter») :
  https://www.jeu-belote.fr/regles.php?part=questions-frequentes
- **belote-rebelote.fr — Annonces** (règle « seule l'équipe qui a la plus forte annonce comptabilise ») :
  https://www.belote-rebelote.fr/annonces.html
- **belote.cafe — Règles de la belote** (2e tour : « pas celle déjà refusée ») :
  https://belote.cafe/regles-de-la-belote
- **exoty.com — Couper à l'atout à la Belote : quand en a-t-on le droit ?** :
  https://exoty.com/blog/a-quel-moment-a-t-on-le-droit-de-couper-a-latout-a-la-belote
- **belotejeu.fr — Le jeu de la carte : couper, surcouper, se défausser, pisser** :
  http://belotejeu.fr/jouer-la-carte/

### Divergences constatées entre sources (toutes tranchées ci-dessus)
| Sujet | FFB (retenu) | Sources divergentes |
|---|---|---|
| Sens du jeu | Anti-horaire (**non retenu** : Belotom tourne dans le sens horaire, D1) | helaine.org, jeu-belote.fr : horaire |
| Sous-coupe | Obligatoire | shua.fr, Wikipédia FR, jeu-belote.fr : libre |
| Monter sur le partenaire à l'atout | Obligatoire | résumé FFB §VI-5, belotejeu.fr : non obligatoire |
| Égalité de totaux | Litige | Pagat : certains donnent la donne au preneur, d'autres la chutent |
| Annonces égales indépartageables | Annulation | Pagat : le premier dans l'ordre de parole l'emporte |
| Annonces en belote classique | Absentes | Nombreux sites grand public : présentes |

---

*Document rédigé le 13 août 2026. Toute modification de ce document doit s'accompagner d'une mise à jour
du tableau « Décisions retenues » (§1) et des cas de test (§13).*
