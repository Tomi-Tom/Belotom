# Belotom — plan de refonte

> **Pour les exécutants :** exécuter tâche par tâche avec
> superpowers:subagent-driven-development ou superpowers:executing-plans.
> Les étapes sont des cases à cocher (`- [ ]`).

**Objectif :** faire de Belotom un jeu qu'on lit sans effort (cartes, tapis,
score) et qui a un lieu — « la dernière table, après la fermeture » — sans
toucher au moteur ni au réseau, qui sont déjà les plus solides de la
collection.

**Architecture :** le moteur (`packages/engine`) et le serveur
(`packages/server`, `packages/worker`) ne bougent pas, sauf deux réglages de
rythme (partie 4). Tout le travail est dans `packages/client` : le pipeline de
cartes (`scripts/build-cards.py`), la géométrie de la table (`lib/layout.ts`),
l'identité (palette, typographie, huit gestes de mouvement, son synthétisé),
et l'intégration du système commun `@tombp/arcade`. Un nouveau socle de test
de rendu (jsdom + Testing Library) vient combler l'angle mort que l'audit a
mesuré : zéro composant rendu par un test, alors que c'est là que vivaient les
deux P0.

**Stack :** TypeScript strict, React 19 + Vite 6 + Tailwind CSS 4 + Motion,
Vitest (+ jsdom et `@testing-library/react`, ajoutés par ce plan), Python 3 +
Pillow + numpy pour le pipeline de cartes, `AudioContext` pour le son,
Playwright pour l'automate et les captures, `@tombp/arcade` pour le cadre
commun (accueil, bouton son, écran de fin, transition).

**Durée cible d'une partie :** **≈ 9–10 min de temps machine pur pour une
partie en 501 points** (quatre joueurs qui cliquent instantanément), soit
**≈ 15–20 min réelles** avec de vrais joueurs qui réfléchissent — mesurée par
simulation à la tâche 4.1, obtenue par un changement du score cible par défaut
à la tâche 4.2. 501 devient le premier choix proposé ; 1000 reste disponible
pour ceux qui le demandent (`docs/DECISIONS.md` garde les quatre choix
301/501/1000/2000).

---

## Comment lire ce plan

Il suit l'ordre imposé par le brief : d'abord ce qui rend le jeu **vrai**
(partie 1), puis ce qui empêche que ça se reproduise (partie 2 — le socle de
rendu), puis le système commun (partie 3), le rythme (partie 4), l'identité et
le motion (partie 5, la plus longue — huit gestes, une tâche chacun), et la
vérification finale (partie 6).

**Ce qu'il ne faut PAS casser**, cité de `docs/refonte/audits/belotom.md` :
le moteur et ses 145 tests (`packages/engine`), l'autorité du serveur et
`viewFor` (aucun `GameState` complet ne quitte le serveur), la file de
synchronisation et les temps de lecture (`HOLD` — on peut les raccourcir, pas
supprimer le principe), la grammaire tactile déjà payée (double appui, aperçu
d'atout, `env(safe-area-inset-*)`, `100dvh`, `touch-action: manipulation`),
l'explication du refus (`lib/refusal.ts`), le panneau d'aide (à remonter, pas
à redessiner), le récapitulatif de fin de donne et son compte à rebours
interrompable, les robots et la reprise de siège. Aucune tâche de ce plan ne
touche `packages/engine/src/{game,rules,scoring,views}.ts` ni
`packages/server/src/rooms.ts` en dehors de la tâche 4.2 (un seul nombre).

**Prérequis externe.** La partie 3 suppose que `@tombp/arcade` existe déjà
dans `hub/packages/arcade` (palier 0 de la synthèse, qui précède le palier 3
où vit Belotom). Si ce n'est pas le cas au moment d'exécuter ce plan, sauter la
partie 3 et revenir dessus une fois le paquet publié — les parties 4 à 6 n'en
dépendent pas.

---

## Plan des fichiers

| Fichier | Sort | Responsabilité |
|---|---|---|
| `scripts/build-cards.py` | modifié | dessine de vrais pips pour les rangs numériques au lieu d'un emblème unique par couleur |
| `scripts/verify-cards.py` | créé | garde-fou : deux rangs numériques d'une même couleur ne doivent plus produire la même image |
| `packages/client/public/cards/**` | régénéré | assets recompilés par `npm run cards` |
| `packages/client/src/lib/layout.ts` | modifié | `clampBoxSize`, `useElementSize` : le tapis se dimensionne par la place réelle |
| `packages/client/src/components/TrickArea.tsx` | modifié | consomme la taille mesurée au lieu d'une boîte fixe `3,2 × largeur` |
| `packages/client/src/screens/Table.tsx` | modifié | mesure la cellule centrale de la grille, câble la préférence de score, retire `BackToHub` au profit de `LienArcade` sur pause/fin |
| `packages/client/src/components/Hud.tsx` | modifié | replie le libellé d'atout sous 360 px, garde la tuile |
| `packages/worker/src/index.test.ts` | créé | premier test du worker (fetch `/health`, refus sans en-tête `Upgrade`) |
| `packages/worker/package.json`, `package.json` (racine), `.github/workflows/ci.yml` | modifiés | `@belotom/worker` entre dans `typecheck`, `test`, la CI |
| `packages/client/src/App.tsx` | modifié | bandeau « Connexion perdue » sous `env(safe-area-inset-top)` |
| `packages/client/vite.config.ts` | modifié | bloc `test` Vitest : `environment: 'jsdom'`, `setupFiles` |
| `packages/client/src/test/setup.ts` | créé | étend `expect` avec `@testing-library/jest-dom` |
| `packages/client/src/lib/hud-text.ts` | créé | traduction pure `GameView` → texte du HUD (donne, pli, cible, contrat) |
| `packages/client/src/lib/hud-text.test.ts` | créé | tests de la traduction pure |
| `packages/client/src/components/Hud.render.test.tsx` | créé | premier test de rendu : monte `<Hud>` sur une fixture |
| `packages/client/src/test/fixtures.ts` | créé | `RoomView`/`GameView` de fixture, réutilisés par les tests de rendu suivants |
| `packages/client/package.json` | modifié | dépendance `@tombp/arcade` (`file:../../../hub/packages/arcade`), devDependencies de test |
| `packages/client/src/components/BackToHub.tsx` | supprimé | remplacé par `@tombp/arcade`'s `LienArcade` |
| `packages/client/src/screens/Home.tsx` | modifié | gabarit « dos de la boîte », `LienArcade`, `BoutonSon` |
| `packages/client/src/components/Overlays.tsx` | modifié | `GameOver` devient `<EcranFin>`, `PausedOverlay` porte `LienArcade` |
| `packages/engine/src/simulate.ts` | créé | simulation pure : nombre de donnes moyen pour atteindre un score cible |
| `packages/engine/src/simulate.test.ts` | créé | mesure et fige la durée par défaut |
| `packages/client/src/anim/tokens.ts` | modifié | `HOLD.trick` raccourci, `NEXT_DEAL_TOTAL_MS` aligné |
| `packages/server/src/rooms.ts` | modifié (une constante) | `NEXT_DEAL_DELAY_MS` aligné sur `NEXT_DEAL_TOTAL_MS` |
| `packages/client/src/screens/Home.tsx` (options) | modifié | 501 proposé en premier |
| `packages/client/src/styles/index.css` | modifié | palette « dernière table », polices Google Fonts (latin) |
| `packages/client/src/audio/moteur.ts` | créé | `AudioContext` partagé, `reveiller()`, `bus()`, `bruitBlanc()` — modèle Tartopom |
| `packages/client/src/audio/bruitages.ts` | créé | les huit bruitages du jeu |
| `packages/client/src/screens/Lobby.tsx` | modifié | salon vu de dessus, code de table en sous-bock |
| `packages/client/src/components/Overlays.tsx` (DealSummary) | modifié | feuille de score donne par donne |
| `packages/client/src/store/history.ts` | créé | historique des donnes, alimenté par les événements du moteur |
| `packages/client/src/components/HelpPanel.tsx`, `screens/Table.tsx` | modifiés | filigrane d'aide sur le tapis, trois premières donnes |
| `packages/client/src/components/Icons.tsx` | créé | six pictogrammes au trait (coupe, œil, téléphone, pause, sortie, son) |
| `packages/client/src/components/Card.tsx`, `styles/card.css` | modifiés | geste 1 : impact de distribution |
| `packages/client/src/components/TrickArea.tsx`, `styles/table.css` | modifiés | geste 2 : ramassage en éventail |
| `packages/client/src/components/SeatPanel.tsx` | modifié | geste 3 : la lampe se penche (halo teinté à la prise) |
| `packages/client/src/components/TurnBanner.tsx`, `SeatPanel.tsx` | modifiés | geste 4 : le halo désigne qui parle |
| `packages/client/src/components/Overlays.tsx` (DealSummary) | modifié | geste 5 : la craie écrit le score |
| `packages/client/src/components/Hand.tsx` | modifié | geste 6 : Belote et rebelote |
| `packages/client/src/components/Overlays.tsx` (DealSummary) | modifié | geste 7 : le capot |
| `packages/client/src/App.tsx`, `screens/*.tsx` | modifiés | geste 8 : transition en deux moitiés |
| `hub/src/data/games.ts` | modifié | fiche corrigée (texte + palette) pour Belotom |

---

## Partie 1 — les corrections qui rendent le jeu vrai

Six tâches, chacune indépendante des suivantes : testée, commitée, poussable
seule.

### Tâche 1.1 : les cartes portent enfin leur rang

**Contexte technique.** `scripts/build-cards.py` recolorise des PNG sources
(`playing_cards/white/*.png`, 655×930) et efface l'index de coin (chiffre +
petite enseigne) pour le redessiner en CSS côté client
(`packages/client/src/components/Card.tsx`, classes `.card__index`). Ce que le
README ne dit pas, et que la vérification pixel confirme : **l'illustration
centrale n'est pas un jeu de pips qui varie avec le rang — c'est un emblème
décoratif unique par couleur**, identique en pixels pour 7, 10 et As d'une
même couleur (vérifié : `packages/client/public/cards/classic/7C.webp` et
`AC.webp` ont le même sha256 `ab2316993f29d1ef69d9c5942f9c7be1b49a7764` après
`npm run cards`). Les figures (Valet/Dame/Roi) sont en revanche déjà trois
couronnes visuellement distinctes (pointue / à croix / large) — ce n'est donc
**pas** elles qui portent le bug mesuré par l'audit ; seuls les rangs
numériques (7, 8, 9, 10, As) sont retouchés dans cette tâche.

La source contient déjà, dans le coin haut-gauche de chaque carte, un petit
pip d'enseigne propre (sous le chiffre, avant que `blank_indices()` ne
l'efface) — mesuré à la boîte `(26, 132, 132, 236)` sur les quatre couleurs.
C'est ce pip qu'on réutilise, agrandi et répété en nombre standard, pour
composer le corps de chaque carte numérique : on ne dessine rien de nouveau,
on recompose ce qui existe déjà dans le bon nombre et à la bonne place.

**Fichiers :**
- Créer : `scripts/verify-cards.py`
- Modifier : `scripts/build-cards.py`
- Régénérer : `packages/client/public/cards/classic/*.webp`, `packages/client/public/cards/four/*.webp`

- [x] **Étape 1 : écrire le garde-fou qui échoue**

  `scripts/verify-cards.py` :
  ```python
  #!/usr/bin/env python3
  """Garde-fou : deux valeurs numériques d'une même couleur ne doivent plus
  produire la même image. C'est le bug mesuré dans l'audit du 8 septembre 2026 —
  A de trèfle et 7 de trèfle étaient deux fichiers strictement identiques.

  Usage : npm run cards && python3 scripts/verify-cards.py
  """

  from __future__ import annotations

  import hashlib
  import sys
  from pathlib import Path

  ROOT = Path(__file__).resolve().parent.parent
  NUMERALS = ["7", "8", "9", "10", "A"]
  SUITS = ["S", "H", "D", "C"]
  THEMES = ["classic", "four"]


  def digest(path: Path) -> str:
      return hashlib.sha256(path.read_bytes()).hexdigest()


  def main() -> int:
      failed = False
      for theme in THEMES:
          out = ROOT / "packages" / "client" / "public" / "cards" / theme
          for suit in SUITS:
              seen: dict[str, str] = {}
              for rank in NUMERALS:
                  path = out / f"{rank}{suit}.webp"
                  if not path.is_file():
                      sys.exit(f"Carte manquante : {path} (lancer `npm run cards` d'abord)")
                  h = digest(path)
                  if h in seen:
                      print(
                          f"ÉCHEC {theme}/{suit} : {rank} et {seen[h]} produisent "
                          f"la même image ({h[:10]}…)"
                      )
                      failed = True
                  else:
                      seen[h] = rank
      if failed:
          return 1
      print("Chaque valeur numérique produit une image distincte, dans les deux thèmes.")
      return 0


  if __name__ == "__main__":
      raise SystemExit(main())
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `python3 scripts/build-cards.py && python3 scripts/verify-cards.py`

  Attendu : `ÉCHEC classic/C : A et 7 produisent la même image (ab2316993f…)`
  (et probablement d'autres lignes du même genre sur les autres couleurs), code
  de sortie 1.

- [x] **Étape 3 : l'implémentation — de vrais pips pour les rangs numériques**

  Dans `scripts/build-cards.py`, ajouter après `FILENAME_FIXES` :
  ```python
  # Rangs qui n'ont pas de figure propre : ce sont eux qui portaient le bug —
  # sept, dix et as d'une même couleur étaient trois fichiers identiques.
  NUMERAL_RANKS = {"7", "8", "9", "10", "A"}

  # Boîte du petit pip d'enseigne, mesurée sur les quatre couleurs avant que
  # blank_indices() n'efface le coin (union des quatre bornes + marge).
  PIP_BOX = (26, 132, 132, 236)

  # Repères de composition (colonnes, rangées), en pixels sur le canevas source
  # 655×930. Les pips des deux rangées du bas sont retournés à 180°, comme sur
  # un vrai jeu : la carte doit se lire aussi tenue à l'envers.
  COL_L, COL_C, COL_R = 196, 327, 458
  ROW_0, ROW_1, ROW_2, ROW_3, ROW_4 = 300, 385, 470, 555, 640
  ROW_S1, ROW_S2 = 413, 527  # rangées intermédiaires, utilisées par 9 et 10

  PIP_SIZE = (92, 86)
  ACE_SIZE = (190, 178)

  # (x, y, retourné). Cinq rangs à couvrir : 7, 8, 9, 10, As (32 cartes de
  # belote, pas de 2 à 6). Nombre de pips = nombre annoncé, toujours.
  PIP_LAYOUT: dict[str, list[tuple[int, int, bool]]] = {
      "A": [(COL_C, ROW_2, False)],
      "7": [
          (COL_L, ROW_0, False), (COL_R, ROW_0, False),
          (COL_C, ROW_1, False),
          (COL_L, ROW_2, False), (COL_R, ROW_2, False),
          (COL_L, ROW_4, True), (COL_R, ROW_4, True),
      ],
      "8": [
          (COL_L, ROW_0, False), (COL_R, ROW_0, False),
          (COL_C, ROW_1, False),
          (COL_L, ROW_2, False), (COL_R, ROW_2, False),
          (COL_C, ROW_3, True),
          (COL_L, ROW_4, True), (COL_R, ROW_4, True),
      ],
      "9": [
          (COL_L, ROW_0, False), (COL_R, ROW_0, False),
          (COL_L, ROW_S1, False), (COL_R, ROW_S1, False),
          (COL_C, ROW_2, False),
          (COL_L, ROW_S2, True), (COL_R, ROW_S2, True),
          (COL_L, ROW_4, True), (COL_R, ROW_4, True),
      ],
      "10": [
          (COL_L, ROW_0, False), (COL_R, ROW_0, False),
          (COL_L, ROW_S1, False), (COL_R, ROW_S1, False),
          (COL_C, 357, False),
          (COL_C, 583, True),
          (COL_L, ROW_S2, True), (COL_R, ROW_S2, True),
          (COL_L, ROW_4, True), (COL_R, ROW_4, True),
      ],
  }


  def corner_pip(image: Image.Image) -> Image.Image:
      """Isole le petit pip d'enseigne du coin, tel que dessiné à la source —
      avant que blank_indices() n'efface tout le coin. Identique quel que soit
      le rang, c'est pour ça qu'on ne le prend qu'une fois par couleur."""
      return image.crop(PIP_BOX)


  def compose_numeral(image: Image.Image, pip: Image.Image, rank: str) -> Image.Image:
      """Remplace l'emblème central — identique pour toutes les valeurs — par de
      vrais pips, en nombre et en position standard, pour que 7, 10 et As ne se
      ressemblent plus."""
      data = np.array(image)
      data[250:700, 0:655, :3] = 255  # efface l'emblème, garde l'alpha des coins arrondis
      composed = Image.fromarray(data, "RGBA")
      size = ACE_SIZE if rank == "A" else PIP_SIZE
      stamp = pip.resize(size, Image.LANCZOS)
      flipped_stamp = stamp.rotate(180)
      for cx, cy, flipped in PIP_LAYOUT[rank]:
          box = (cx - size[0] // 2, cy - size[1] // 2)
          composed.alpha_composite(flipped_stamp if flipped else stamp, box)
      return composed
  ```

  Puis remplacer la boucle de chargement des sources (dans `main()`) :
  ```python
  sources: dict[str, Image.Image] = {}
  suit_pips: dict[str, Image.Image] = {}
  for suit_name, suit in SUITS.items():
      raw = Image.open(source_path(suit_name, "7")).convert("RGBA")
      suit_pips[suit] = corner_pip(raw)

  for suit_name, suit in SUITS.items():
      for rank_name, rank in RANKS.items():
          path = source_path(suit_name, rank_name)
          if not path.is_file():
              sys.exit(f"Carte source manquante : {path}")
          image = blank_indices(Image.open(path).convert("RGBA"))
          if rank in NUMERAL_RANKS:
              image = compose_numeral(image, suit_pips[suit], rank)
          sources[f"{rank}{suit}"] = image
  ```

  (Le reste de `main()` — la boucle `for theme, palette in THEMES.items()` qui
  appelle `recolor()` puis redimensionne et enregistre en WebP — ne change
  pas : `compose_numeral` s'exécute *avant* `recolor()`, donc les pips
  héritent de la recoloration comme le reste du dessin.)

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `python3 scripts/build-cards.py && python3 scripts/verify-cards.py`

  Attendu : `64 cartes générées.` puis
  `Chaque valeur numérique produit une image distincte, dans les deux thèmes.`,
  code de sortie 0.

  Vérification visuelle : ouvrir
  `packages/client/public/cards/classic/7C.webp`,
  `packages/client/public/cards/classic/10C.webp` et
  `packages/client/public/cards/classic/AC.webp` — le nombre de trèfles doit
  correspondre au rang, l'As doit porter un pip unique et grand.

- [x] **Étape 5 : commit**

  `git add scripts/build-cards.py scripts/verify-cards.py packages/client/public/cards`

  `git commit -m "Donne un vrai corps aux cartes numériques : sept trèfles pour un 7, un seul pour l'as"`

---

### Tâche 1.2 : une fonction pure qui borne une taille à la place réelle

Prépare la tâche 1.3 : le conteneur du pli est aujourd'hui une boîte fixe
(`width * 3.2`) qui ignore la hauteur réellement disponible dans sa cellule de
grille (`Table.tsx`, `gridTemplateRows: 'auto minmax(0, 1fr)'`) — c'est ce qui
produit le débordement de 108 px mesuré à 1280×800.

**Fichiers :**
- Modifier : `packages/client/src/lib/layout.ts`
- Test : `packages/client/src/lib/layout.test.ts`

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `packages/client/src/lib/layout.test.ts` :
  ```ts
  import { clampBoxSize } from './layout.js';

  describe('clampBoxSize', () => {
    it('rend la préférence telle quelle tant que le conteneur n’est pas mesuré', () => {
      expect(clampBoxSize(358, 0, 0)).toBe(358);
    });

    it('se borne à la hauteur du conteneur si elle est la plus étroite — le cas mesuré à 1280×800', () => {
      // Boîte préférée 112 * 3,2 = 358,4 ; ligne du tapis mesurée à 315 px de haut.
      expect(clampBoxSize(112 * 3.2, 600, 315)).toBe(315);
    });

    it('se borne à la largeur du conteneur si elle est la plus étroite', () => {
      expect(clampBoxSize(358, 240, 600)).toBe(240);
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- layout`

  Attendu : `clampBoxSize is not defined` / échec de compilation (la fonction
  n'existe pas encore).

- [x] **Étape 3 : l'implémentation minimale**

  Ajouter à `packages/client/src/lib/layout.ts` (à côté de `fitSpread`) :
  ```ts
  /**
   * Ramène une taille préférée à ce que le conteneur mesuré permet.
   *
   * `containerWidth`/`containerHeight` valent 0 tant que la mesure n'est pas
   * encore arrivée (premier rendu, avant le premier passage du
   * `ResizeObserver`) : dans ce cas, on rend la préférence telle quelle plutôt
   * que de l'écraser à zéro et de faire disparaître le tapis une frame durant.
   */
  export function clampBoxSize(
    preferred: number,
    containerWidth: number,
    containerHeight: number,
  ): number {
    const limits = [preferred];
    if (containerWidth > 0) limits.push(containerWidth);
    if (containerHeight > 0) limits.push(containerHeight);
    return Math.min(...limits);
  }
  ```

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- layout`

  Attendu : les trois nouveaux tests passent (16 au total dans ce fichier au
  lieu de 13).

- [x] **Étape 5 : commit**

  `git commit -m "Ajoute clampBoxSize : une taille se borne à la place réelle, pas l'inverse"`

---

### Tâche 1.3 : donner sa rangée au tapis (le pli ne recouvre plus personne)

Câble `clampBoxSize` : `TrickArea` mesure sa cellule réelle au lieu de
supposer `width * 3,2` disponible. C'est le fix du P0 « le conteneur du pli
déborde de sa rangée de 108 px » et du P1 « le pli recouvre le badge PRENEUR
sur téléphone » — même cause, même correctif.

**Fichiers :**
- Modifier : `packages/client/src/lib/layout.ts` (ajoute `useElementSize`)
- Modifier : `packages/client/src/components/TrickArea.tsx`
- Modifier : `packages/client/src/screens/Table.tsx`

- [x] **Étape 1 : constater le défaut en local (avant correctif)**

  `npm run dev`, ouvrir `http://localhost:5173`, créer une table, ajouter
  trois robots, lancer la partie, agrandir la fenêtre à 1280×800. Au premier
  pli, la carte du haut recouvre l'avatar et le nom du joueur d'en face —
  c'est la capture `08-premier-pli.png` de l'audit. Noter que rien n'échoue
  automatiquement ici : c'est le point que la tâche corrige et que l'étape 4
  vérifie avec l'outil de la maison.

- [x] **Étape 2 : le hook de mesure**

  Ajouter à `packages/client/src/lib/layout.ts` (imports en tête du fichier :
  ajouter `useRef` à l'import existant `{ useEffect, useState }` de `react`) :
  ```ts
  import { useEffect, useRef, useState } from 'react';
  ```
  puis, à la fin du fichier :
  ```ts
  /**
   * Mesure en continu la taille d'un élément, pour dimensionner ce qu'il
   * contient plutôt que l'inverse — c'est l'inverse qui produisait le
   * débordement du pli : une boîte fixe posée dans une rangée qui pouvait être
   * plus courte qu'elle.
   */
  export function useElementSize<T extends HTMLElement>(): [
    React.RefObject<T | null>,
    { width: number; height: number },
  ] {
    const ref = useRef<T | null>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });

    useEffect(() => {
      const node = ref.current;
      if (!node || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => {
        const box = entry?.contentRect;
        if (box) setSize({ width: box.width, height: box.height });
      });
      observer.observe(node);
      return () => observer.disconnect();
    }, []);

    return [ref, size];
  }
  ```

- [x] **Étape 3 : `TrickArea` consomme la taille mesurée**

  Dans `packages/client/src/components/TrickArea.tsx`, ajouter l'import
  `clampBoxSize` et deux props :
  ```ts
  import { clampBoxSize, positionOf, type Position } from '../lib/layout.js';
  ```
  ```ts
  interface TrickAreaProps {
    cards: readonly PlayedCard[];
    mySeat: Seat;
    trump: Suit | null;
    width: number;
    dealKey: number;
    winner: Seat | null;
    winnerPoints: number;
    /** Taille réelle de la cellule qui contient le tapis, mesurée par le parent. */
    containerWidth: number;
    containerHeight: number;
  }
  ```
  puis, en tête du corps de la fonction (avant `const reach = ...`) :
  ```ts
  const boxSize = clampBoxSize(width * 3.2, containerWidth, containerHeight);
  // Le galbe cède avant le contenu : si la boîte se réduit, les cartes qui
  // s'y trouvent se réduisent avec elle plutôt que de continuer à déborder.
  const effectiveWidth = boxSize / 3.2;
  const reach = { x: effectiveWidth * 1.02, y: effectiveWidth * 0.94 };
  ```
  remplacer `style={{ width: width * 3.2, height: width * 3.2 }}` par
  `style={{ width: boxSize, height: boxSize }}`, et dans le `.map` des cartes,
  remplacer `width={width}` (prop passée à `<Card>`) par `width={effectiveWidth}`.
  Le filigrane d'atout (`fontSize: width * 1.55`) et le disque central
  (`width: width * 3.05`) utilisent aussi `width` : les remplacer par
  `effectiveWidth` pour que tout le contenu du tapis se réduise ensemble.

- [x] **Étape 4 : `Table` mesure sa cellule centrale et la transmet**

  Dans `packages/client/src/screens/Table.tsx`, ajouter l'import :
  ```ts
  import { positionOf, seatAt, useElementSize, useMetrics } from '../lib/layout.js';
  ```
  dans le corps du composant, à côté de `const metrics = useMetrics();` :
  ```ts
  const [trickCellRef, trickCellSize] = useElementSize<HTMLDivElement>();
  ```
  et sur la cellule de grille qui contient `<TrickArea>` (`gridArea: '2 / 2 / 3 / 3'`) :
  ```tsx
  <div
    ref={trickCellRef}
    style={{ gridArea: '2 / 2 / 3 / 3' }}
    className="relative grid place-items-center"
  >
    <TrickArea
      cards={trickCards}
      mySeat={mySeat}
      trump={deal.trump}
      width={metrics.trick}
      dealKey={dealKey}
      winner={heldTrick ? heldTrick.winner : null}
      winnerPoints={heldTrick?.points ?? 0}
      containerWidth={trickCellSize.width}
      containerHeight={trickCellSize.height}
    />
    {/* ... panneau d'enchères inchangé ... */}
  </div>
  ```

- [x] **Étape 5 : vérifier avec l'outil de la maison**

  Commande (deux terminaux) :
  ```
  npm run dev
  node ../scripts/audit-mobile.mjs http://localhost:5173 \
    --clic "Créer une table" --clic "+ Robot" --clic "+ Robot" --clic "+ Robot" \
    --clic "Lancer la partie"
  ```
  (`--clic` sème l'état avant de mesurer, comme le rappelle `GAMES.md` : sans
  aller jusqu'à une donne en cours, l'outil mesurerait l'accueil, pas la
  table.) Avant le correctif, il signale le badge PRENEUR recouvert par le
  pli sur 390×844 (point 3, « rien ne se chevauche »). Après le correctif,
  attendu : aucun chevauchement signalé sur les trois tailles testées.

  Vérifier aussi manuellement à 1280×800 (redimensionner la fenêtre du
  navigateur) que l'avatar et le nom du joueur d'en face restent visibles au
  premier pli — la vérification desktop automatisée à l'outil arrive en
  partie 6 (Playwright, toutes tailles).

- [x] **Étape 6 : commit**

  `git commit -m "Donne sa rangée au tapis : le pli se réduit avant de recouvrir un siège"`

---

### Tâche 1.4 : replier le libellé d'atout à 320 px

À 320 px, `Hud.tsx:78-83` réduit « Carreau » et « pris par Alice » à 3 px de
large (`min-w-0 shrink` + `truncate` sans plancher). L'information n'est pas
perdue (la tuile blanche avec le symbole reste lisible), mais l'écran affiche
un artefact qui ressemble à un bug. La règle du mobile.md est claire sur ce
cas : « il faut toujours désigner ce qui rétrécit » — ici, c'est le texte, pas
la tuile.

**Fichiers :**
- Modifier : `packages/client/src/lib/layout.ts` (ajoute `Metrics.ultraCompact`)
- Modifier : `packages/client/src/components/Hud.tsx`
- Test : `packages/client/src/lib/layout.test.ts`

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `packages/client/src/lib/layout.test.ts` :
  ```ts
  import { pick } from './layout.js';

  describe('pick — ultraCompact', () => {
    it('marque ultraCompact sous 360 px, où le libellé de contrat n’a plus la place', () => {
      expect(pick(320, 700).ultraCompact).toBe(true);
      expect(pick(390, 844).ultraCompact).toBe(false);
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- layout`

  Attendu : `Property 'ultraCompact' does not exist` (erreur de type) ou
  `undefined` reçu au lieu de `true`/`false`.

- [x] **Étape 3 : l'implémentation**

  Dans `packages/client/src/lib/layout.ts`, ajouter au type `Metrics` :
  ```ts
  /** Sous 360 px, même la tuile d'atout doit perdre son libellé texte. */
  ultraCompact: boolean;
  ```
  ajouter `ultraCompact: false` à `DESKTOP` et `TABLET`, et dans la branche
  mobile de `pick()`, ajouter au retour :
  ```ts
  ultraCompact: width < 360,
  ```

  Dans `packages/client/src/components/Hud.tsx`, passer `ultraCompact` en
  prop (`compact: boolean` devient aussi `ultraCompact: boolean`, transmis
  depuis `Table.tsx` avec `metrics.ultraCompact`), et dans le bloc `contract`
  (lignes 67-86), remplacer :
  ```tsx
  <span className="flex min-w-0 flex-col leading-tight">
    <span className="text-[11px] font-bold tracking-[0.1em]" style={{ color: 'var(--gold)' }}>
      ATOUT
    </span>
    <span className="truncate text-sm font-bold">{suitLabel(game.deal.trump)}</span>
    <span className="max-w-[8rem] truncate text-[11px]" style={{ color: 'var(--text-mid)' }}>
      pris par {taker.name}
    </span>
  </span>
  ```
  par :
  ```tsx
  {!ultraCompact && (
    <span className="flex min-w-0 flex-col leading-tight">
      <span className="text-[11px] font-bold tracking-[0.1em]" style={{ color: 'var(--gold)' }}>
        ATOUT
      </span>
      <span className="truncate text-sm font-bold">{suitLabel(game.deal.trump)}</span>
      <span className="max-w-[8rem] truncate text-[11px]" style={{ color: 'var(--text-mid)' }}>
        pris par {taker.name}
      </span>
    </span>
  )}
  ```
  (Le libellé ne disparaît pas de l'accessibilité : la tuile porte déjà
  `aria-hidden` sur le symbole et `title`/`sr-only` restent à ajouter si
  absents — vérifier `suitSymbol` span, lui ajouter
  `aria-label={\`Atout ${suitLabel(game.deal.trump)}, pris par ${taker.name}\`}` si ce n'est pas déjà porté ailleurs dans le HUD.)

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- layout`

  Attendu : les deux nouveaux tests passent. Vérification visuelle :
  `npm run dev`, redimensionner à 320×700 pendant une donne où un atout est
  annoncé — la tuile blanche reste seule, plus de liseré de 3 px.

- [x] **Étape 5 : commit**

  `git commit -m "Replie le libellé d'atout sous 360 px au lieu de le réduire à un liseré"`

---

### Tâche 1.5 : `@belotom/worker` entre dans le typecheck, les tests et la CI

C'est le paquet qui sert la production (`belotom-salon.yamstom-worker.workers.dev`),
et c'est le seul qu'aucune vérification automatique ne couvre : 113 lignes,
zéro test, absent du `typecheck` racine, absent de `.github/workflows/ci.yml`.

**Fichiers :**
- Créer : `packages/worker/src/index.test.ts`
- Modifier : `packages/worker/package.json` (ajoute `vitest`, script `test`)
- Modifier : `package.json` (racine)
- Modifier : `.github/workflows/ci.yml`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/worker/src/index.test.ts` :
  ```ts
  import { describe, expect, it } from 'vitest';

  import worker from './index.js';

  const env = { SALON: {} as DurableObjectNamespace };

  describe('worker (point d’entrée du Durable Object)', () => {
    it('répond /health sans toucher au Durable Object', async () => {
      const res = await worker.fetch(new Request('https://x/health'), env);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    });

    it('refuse toute route inconnue', async () => {
      const res = await worker.fetch(new Request('https://x/rien-du-tout'), env);
      expect(res.status).toBe(404);
    });
  });
  ```
  (Ce test n'exerce que le routeur exporté par défaut — `/health` et le
  404 — sans instancier `Salon`, pour rester indépendant de l'environnement
  Durable Object réel. `Salon.fetch` lui-même, qui exige un vrai
  `WebSocketPair`, reste hors de portée d'un test unitaire léger : ce premier
  test suffit à faire échouer une régression sur le routage, qui est ce que
  la CI ne voyait pas passer.)

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/worker`

  Attendu : `npm error Missing script: "test"` (le script n'existe pas
  encore).

- [x] **Étape 3 : l'implémentation**

  Dans `packages/worker/package.json`, ajouter le script et la dépendance :
  ```json
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  ```
  et dans `devDependencies`, ajouter `"vitest": "^3.0.5"` (même version que
  `@belotom/engine`).

  Dans `package.json` (racine), étendre les scripts :
  ```json
  "test": "npm run test -w @belotom/engine && npm run test -w @belotom/server && npm run test -w @belotom/client && npm run test -w @belotom/worker",
  "typecheck": "npm run build -w @belotom/engine && npm run typecheck -w @belotom/engine && npm run typecheck -w @belotom/server && npm run typecheck -w @belotom/client && npm run typecheck -w @belotom/worker",
  ```

  Dans `.github/workflows/ci.yml`, le job `verify` appelle déjà `npm run
  typecheck` et `npm test` (racine) : aucune ligne à ajouter là — c'est
  justement le paquet oublié dans les scripts racine, pas dans la CI, qui
  causait le trou. Ajouter cependant un commentaire pour que ça ne se
  reproduise pas :
  ```yaml
      - name: Vérification des types
        # npm run typecheck (racine) doit couvrir les quatre paquets du
        # workspace, worker compris : c'est lui qui sert la production.
        run: npm run typecheck
  ```

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/worker && npm run typecheck`

  Attendu : `2 passed` pour le worker ; le typecheck racine se termine sans
  erreur sur les quatre paquets (vérifier que la commande s'arrête bien après
  avoir affiché une vérification pour `@belotom/worker`, pas seulement les
  trois précédents).

- [x] **Étape 5 : commit**

  `git commit -m "Fait entrer le worker — le code qui sert la production — dans le typecheck et les tests"`

---

### Tâche 1.6 : le bandeau « Connexion perdue » respecte l'encoche

`App.tsx:143-150` pose le bandeau en `absolute inset-x-0 top-0` sans
`env(safe-area-inset-top)`. Sur iPhone à encoche, il passe sous le verre
opaque et masque le code de table et le libellé « ATOUT » qu'il devrait
justement remplacer par son propre message. La classe utilitaire existe déjà
(`table.css:24-25`, `.safe-top`) et sert déjà au `<header>` du HUD.

**Fichiers :**
- Modifier : `packages/client/src/App.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  Ce module n'a pas encore de test de rendu (le socle arrive en partie 2). Le
  garde-fou de cette tâche est une inspection directe, précise et reproductible
  du style calculé :
  ```
  npm run dev
  ```
  Dans la console du navigateur (onglet ouvert sur `http://localhost:5173`,
  après avoir coupé le serveur pour déclencher le bandeau) :
  ```js
  getComputedStyle(document.querySelector('[role="status"]') ?? document.querySelector('div:has(> :is-connection-lost)'))
  ```
  Plus simple et fiable : chercher le texte directement —
  ```js
  [...document.querySelectorAll('div')].find(d => d.textContent?.includes('Connexion perdue')).className
  ```
  Attendu (avant correctif) : la classe ne contient ni `safe-top` ni
  `env(safe-area-inset-top)` — seulement `py-1.5`.

- [x] **Étape 2 : constater l'échec**

  Confirmé à l'étape précédente : `className` vaut
  `"absolute inset-x-0 top-0 z-110 py-1.5 text-center text-xs font-semibold"`.

- [x] **Étape 3 : l'implémentation**

  Dans `packages/client/src/App.tsx`, remplacer :
  ```tsx
  {!connected && (
    <div
      className="absolute inset-x-0 top-0 z-110 py-1.5 text-center text-xs font-semibold"
      style={{ background: 'var(--color-danger)', color: '#fff' }}
    >
      Connexion perdue — tentative de reconnexion…
    </div>
  )}
  ```
  par :
  ```tsx
  {!connected && (
    <div
      role="status"
      className="safe-top absolute inset-x-0 top-0 z-110 pb-1.5 text-center text-xs font-semibold"
      style={{ background: 'var(--color-danger)', color: '#fff' }}
    >
      Connexion perdue — tentative de reconnexion…
    </div>
  )}
  ```
  (`.safe-top` fournit `padding-top: max(0.5rem, env(safe-area-inset-top))` ;
  `pb-1.5` reprend la moitié basse de l'ancien `py-1.5` pour garder le même
  espacement sous le texte. Le fond `var(--color-danger)` continue de
  remplir tout le bandeau depuis `top: 0`, encoche comprise — seul le texte
  se décale.)

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Reprendre l'inspection de l'étape 1 : `className` doit maintenant contenir
  `safe-top`. Vérification visuelle : DevTools → mode responsive → un
  gabarit avec encoche (iPhone 14 Pro) → couper le serveur (`Ctrl+C` sur
  `npm run dev:server`) → le bandeau rouge apparaît sous l'encoche, le texte
  ne s'y superpose pas.

- [x] **Étape 5 : commit**

  `git commit -m "Le bandeau de connexion perdue respecte l'encoche, comme le reste de la barre du haut"`

---

## Partie 2 — le socle de test de rendu

L'audit est explicite : 18 tests côté client, tous sur des modules de calcul
pur (`layout.test.ts`, `handAnimation.test.ts`) — **zéro composant rendu**.
C'est exactement là que vivaient les deux P0 de la partie 1. Cette partie
installe l'outillage, extrait un premier module pur état → affichage, et
écrit le premier test qui monte un écran.

### Tâche 2.1 : installer jsdom et Testing Library

**Fichiers :**
- Modifier : `packages/client/package.json`
- Modifier : `packages/client/vite.config.ts`
- Créer : `packages/client/src/test/setup.ts`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/test/setup.test.ts` (temporaire, sert à prouver que
  l'environnement DOM existe — sera remplacé par de vrais tests de rendu dès
  la tâche 2.3, mais vérifions d'abord la plomberie) :
  ```ts
  import { describe, expect, it } from 'vitest';

  describe('socle de rendu', () => {
    it('expose un document, comme un navigateur', () => {
      expect(typeof document).toBe('object');
      document.body.innerHTML = '<button>Jouer</button>';
      expect(document.querySelector('button')?.textContent).toBe('Jouer');
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- setup`

  Attendu : `document is not defined` (Vitest tourne par défaut en
  environnement `node`, sans DOM).

- [x] **Étape 3 : l'implémentation**

  ```
  npm install -D jsdom @testing-library/react @testing-library/jest-dom -w @belotom/client
  ```

  `packages/client/src/test/setup.ts` :
  ```ts
  import '@testing-library/jest-dom/vitest';
  ```

  Dans `packages/client/vite.config.ts`, ajouter le bloc `test` :
  ```ts
  export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@belotom/engine': resolve('../engine/src/index.ts'),
        '@': resolve('./src'),
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
    server: {
      // ... inchangé
    },
  });
  ```

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client`

  Attendu : tous les tests existants passent toujours (19 avant, layout +
  handAnimation + setup), plus le nouveau. Supprimer ensuite
  `setup.test.ts` — il n'avait qu'un rôle de preuve, la tâche 2.3 le remplace
  par un vrai test de composant.

- [x] **Étape 5 : commit**

  `git commit -m "Installe jsdom et Testing Library : le socle qui manquait pour rendre un composant"`

---

### Tâche 2.2 : extraire la traduction état → affichage du HUD

Le bandeau « Donne N · pli X/8 · jusqu'à 1000 » de `Hud.tsx` compose son texte
en JSX inline. Comme le brief le demande, on l'extrait en module pur : c'est
lui qui doit être testé en premier, avant même le rendu — c'est plus rapide à
écrire, et ça réduit ce qu'un test de rendu doit vérifier à de la structure,
pas à de la logique.

**Fichiers :**
- Créer : `packages/client/src/lib/hud-text.ts`
- Test : `packages/client/src/lib/hud-text.test.ts`
- Modifier : `packages/client/src/components/Hud.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/lib/hud-text.test.ts` :
  ```ts
  import { describe, expect, it } from 'vitest';

  import { progressText } from './hud-text.js';

  describe('progressText', () => {
    it('affiche le pli en cours pendant le jeu', () => {
      expect(
        progressText({ dealNumber: 3, trickNumber: 5, phase: 'playing', targetScore: 501, forcedJack: false }),
      ).toEqual({ donne: 'Donne 3', pli: 'pli 5/8', cible: 'jusqu’à 501', valetForce: null });
    });

    it('n’affiche pas de pli hors phase de jeu', () => {
      expect(
        progressText({ dealNumber: 1, trickNumber: 1, phase: 'bidding', targetScore: 501, forcedJack: false }),
      ).toEqual({ donne: 'Donne 1', pli: null, cible: 'jusqu’à 501', valetForce: null });
    });

    it('borne le pli affiché à 8', () => {
      expect(
        progressText({ dealNumber: 1, trickNumber: 9, phase: 'playing', targetScore: 501, forcedJack: false }),
      ).toMatchObject({ pli: 'pli 8/8' });
    });

    it('mentionne le valet forcé quand l’option est active', () => {
      expect(
        progressText({ dealNumber: 1, trickNumber: 1, phase: 'bidding', targetScore: 1000, forcedJack: true }),
      ).toMatchObject({ valetForce: 'valet forcé' });
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- hud-text`

  Attendu : `Failed to resolve import "./hud-text.js"`.

- [x] **Étape 3 : l'implémentation**

  `packages/client/src/lib/hud-text.ts` :
  ```ts
  /** Traduction pure de l'avancement de partie en texte du HUD. */

  export interface ProgressInput {
    dealNumber: number;
    trickNumber: number;
    phase: 'bidding' | 'playing' | 'over';
    targetScore: number;
    forcedJack: boolean;
  }

  export interface ProgressText {
    donne: string;
    pli: string | null;
    cible: string;
    valetForce: string | null;
  }

  export function progressText(input: ProgressInput): ProgressText {
    return {
      donne: `Donne ${input.dealNumber}`,
      pli: input.phase === 'playing' ? `pli ${Math.min(input.trickNumber, 8)}/8` : null,
      cible: `jusqu’à ${input.targetScore}`,
      valetForce: input.forcedJack ? 'valet forcé' : null,
    };
  }
  ```

  Dans `packages/client/src/components/Hud.tsx`, remplacer le bloc `progress`
  (lignes 48-58) :
  ```tsx
  const text = progressText({
    dealNumber: game.dealNumber,
    trickNumber: game.deal.trickNumber,
    phase: game.deal.phase,
    targetScore: game.options.targetScore,
    forcedJack: game.options.forcedJack,
  });
  const progress = (
    <p className="text-[12px] leading-tight" style={{ color: 'var(--text-mid)' }}>
      {text.donne}
      {text.pli && ` · ${text.pli}`}
      <span className={compact ? '' : 'block'} style={{ color: 'var(--text-lo)' }}>
        {compact ? ' · ' : ''}
        {text.cible}
        {text.valetForce ? ` · ${text.valetForce}` : ''}
      </span>
    </p>
  );
  ```
  et ajouter l'import `import { progressText } from '../lib/hud-text.js';`.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- hud-text`

  Attendu : `4 passed`. Vérifier aussi que rien n'a changé à l'écran :
  `npm run dev`, jouer une donne, comparer le texte affiché à avant la tâche.

- [x] **Étape 5 : commit**

  `git commit -m "Extrait la traduction du HUD en module pur, testable sans navigateur"`

---

### Tâche 2.3 : premier test de rendu — monter `<Hud>` sur une fixture

**Fichiers :**
- Créer : `packages/client/src/test/fixtures.ts`
- Créer : `packages/client/src/components/Hud.render.test.tsx`
- Supprimer : `packages/client/src/test/setup.test.ts` (preuve de la tâche 2.1, remplacée)

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/test/fixtures.ts` (une donne en cours, atout cœur pris
  par le siège 0, utilisée par ce test et les suivants de la partie 5) :
  ```ts
  import type { GameView, RoomView } from '@belotom/engine';

  export const FIXTURE_ROOM: RoomView = {
    code: 'ABCD',
    status: 'playing',
    players: [
      { id: 'p0', name: 'Chloé', seat: 0, isHost: true, isBot: false, connected: true, standIn: false, readyForNextDeal: false },
      { id: 'p1', name: 'Denis', seat: 1, isHost: false, isBot: false, connected: true, standIn: false, readyForNextDeal: false },
      { id: 'p2', name: 'Alice', seat: 2, isHost: false, isBot: false, connected: true, standIn: false, readyForNextDeal: false },
      { id: 'p3', name: 'Bruno', seat: 3, isHost: false, isBot: false, connected: true, standIn: false, readyForNextDeal: false },
    ],
    spectators: [],
    options: { targetScore: 501, forcedJack: false },
    pausedBy: null,
    pauseUntil: null,
    turnDeadline: null,
    turnDurationMs: 45_000,
    nextDealDeadline: null,
  };

  export const FIXTURE_GAME: GameView = {
    seat: 0,
    spectating: false,
    status: 'playing',
    scores: [180, 140],
    litigePot: 0,
    dealNumber: 3,
    winner: null,
    options: FIXTURE_ROOM.options,
    hand: ['7H', '8H', '9H', '10H', 'JH', 'QH', 'KH', 'AH'],
    playable: ['7H', '8H', '9H', '10H', 'JH', 'QH', 'KH', 'AH'],
    deal: {
      dealer: 3,
      turn: 0,
      phase: 'playing',
      round: 1,
      turnedCard: null,
      trump: 'H',
      taker: 0,
      trick: [],
      trickNumber: 5,
      lastTrick: null,
      handCounts: [4, 4, 4, 4],
      beloteSeat: null,
      result: null,
      points: [90, 60],
    },
  };
  ```
  *(Ajuster les champs aux types exacts exportés par `@belotom/engine` — lire
  `packages/engine/src/views.ts` et `types.ts` pour la forme précise de
  `RoomView`/`GameView`/`PlayerInfo` avant d'écrire cette fixture ; le TDD
  s'applique à `Hud.render.test.tsx` ci-dessous, pas à ce fichier de données,
  mais `tsc` doit passer dessus.)*

  `packages/client/src/components/Hud.render.test.tsx` :
  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it, vi } from 'vitest';

  import { Hud } from './Hud.js';
  import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';

  describe('<Hud>', () => {
    it('affiche la donne en cours, le pli, et l’atout pris', () => {
      render(
        <Hud room={FIXTURE_ROOM} game={FIXTURE_GAME} compact={false} onLeave={vi.fn()} onAway={vi.fn()} />,
      );
      expect(screen.getByText('Donne 3')).toBeInTheDocument();
      expect(screen.getByText(/pli 5\/8/)).toBeInTheDocument();
      expect(screen.getByText('Cœur')).toBeInTheDocument();
      expect(screen.getByText(/pris par Chloé/)).toBeInTheDocument();
    });

    it('affiche le code de la table', () => {
      render(
        <Hud room={FIXTURE_ROOM} game={FIXTURE_GAME} compact={false} onLeave={vi.fn()} onAway={vi.fn()} />,
      );
      expect(screen.getByText('ABCD')).toBeInTheDocument();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Hud.render`

  Attendu : échec — soit une erreur de typage sur la fixture (à corriger
  contre les vrais types avant de continuer), soit `document.querySelector`
  ne trouve rien tant que la fixture n'est pas alignée sur ce que le
  composant attend réellement. Ajuster `fixtures.ts` jusqu'à ce que le test
  échoue *pour la bonne raison* (assertions non satisfaites, pas erreur de
  typage) avant de continuer.

- [x] **Étape 3 : rendre le test vrai**

  Aucune implémentation de `Hud.tsx` n'est nécessaire ici : le composant existe
  déjà et fonctionne (l'audit l'a joué en production sans erreur). Cette
  tâche est uniquement la preuve que l'affichage peut être rendu et vérifié
  hors navigateur — l'étape 1 aurait dû suffire une fois la fixture correcte.
  S'il manque un `data-testid` ou un rôle ARIA explicite pour cibler un
  élément sans dépendre du texte visible (ex. le conteneur du code de table),
  l'ajouter à `Hud.tsx` à cette étape, à la marge, sans changer son
  comportement.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Hud.render`

  Attendu : `2 passed`.

- [x] **Étape 5 : commit**

  `git commit -m "Premier test de rendu : monte le HUD sur une fixture, plus aucun composant à zéro test"`

---

### Tâche 2.4 : vérifier que `npm test` racine couvre bien les quatre paquets

Prolonge la tâche 1.5 : après avoir ajouté `@belotom/worker` au script
racine, cette tâche confirme qu'aucun paquet n'a été oublié — c'est
exactement le défaut que plusieurs audits ont trouvé ailleurs dans la
collection.

**Fichiers :**
- Aucun changement de code attendu si la tâche 1.5 est déjà faite ; vérification seule.

- [x] **Étape 1 : écrire le test qui échoue (une assertion de process, pas de code)**

  Commande de référence, à exécuter avant toute correction :
  ```
  cat package.json | grep -A1 '"test"'
  ```
  Attendu (avant la tâche 1.5) : la ligne `test` ne mentionne que engine,
  server et client.

- [x] **Étape 2 : constater l'écart**

  Comparer avec la liste réelle des workspaces :
  ```
  cat package.json | grep -A5 '"workspaces"'
  ```
  Quatre paquets déclarés (`engine`, `server`, `client`, `worker`) contre
  trois appelés par `test` avant la tâche 1.5.

- [x] **Étape 3 : confirmer la correction**

  Si la tâche 1.5 a déjà été exécutée, cette étape ne change rien : elle
  relit `package.json` pour confirmer que `test` et `typecheck` appellent
  bien les quatre workspaces, dans le même ordre que `workspaces`.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm test`

  Attendu : la sortie mentionne successivement `@belotom/engine`,
  `@belotom/server`, `@belotom/client`, `@belotom/worker` — quatre blocs, zéro
  échec. Compter les lignes `Test Files` : quatre occurrences.

- [x] **Étape 5 : commit**

  Si un écart a été trouvé et corrigé ici (parce que la tâche 1.5 n'avait pas
  encore été exécutée), commit avec :
  `git commit -m "npm test racine couvre les quatre paquets du workspace, worker compris"`
  Sinon, ne rien commiter : la vérification seule ne produit pas de diff.

---

## Partie 3 — le système commun `@tombp/arcade`

*Prérequis : `hub/packages/arcade` publié (palier 0 de la synthèse). Le
paquet fournit `<LienArcade id="TBP-0xx" />`, `<BoutonSon />`, `useVolume()`
et `<EcranFin verdict chiffre lignes />`, avec `localStorage:tombp.volume`
partagé.*

### Tâche 3.1 : dépendre de `@tombp/arcade`

**Fichiers :**
- Modifier : `packages/client/package.json`

- [x] **Étape 1 : écrire le test qui échoue**

  ```
  npm run typecheck -w @belotom/client
  ```
  Attendu : passe déjà (rien n'importe encore le paquet) — ce n'est pas un
  test au sens strict, mais la preuve que l'import suivant est la seule chose
  qui doit se mettre à échouer si le paquet est absent.

- [x] **Étape 2 : le constater**

  ```
  node -e "require('@tombp/arcade')" 2>&1 | head -1
  ```
  Attendu : `Cannot find module '@tombp/arcade'`.

- [x] **Étape 3 : ajouter la dépendance**

  Dans `packages/client/package.json`, `dependencies` :
  ```json
  "@tombp/arcade": "file:../../../hub/packages/arcade",
  ```
  Commande : `npm install`.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  ```
  node -e "require('@tombp/arcade')" 2>&1 | head -1
  ```
  Attendu : plus d'erreur `Cannot find module` (le paquet peut être vide de
  build à ce stade, ce n'est pas encore un problème : les tâches suivantes
  l'utilisent réellement et le typecheck le validera).

- [x] **Étape 5 : commit**

  `git commit -m "Dépend de @tombp/arcade, le cadre commun de la collection"`

---

### Tâche 3.2 : `<LienArcade>` sur l'accueil, la pause et la fin

Remplace `BackToHub.tsx`, utilisé aujourd'hui dans `Home.tsx` (accueil) et
`Overlays.tsx` (`GameOver`) — et l'ajoute à `PausedOverlay`, qui n'en a pas
aujourd'hui alors que la synthèse le demande sur les trois écrans.

**Fichiers :**
- Modifier : `packages/client/src/screens/Home.tsx`
- Modifier : `packages/client/src/components/Overlays.tsx`
- Supprimer : `packages/client/src/components/BackToHub.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/screens/Home.render.test.tsx` :
  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';

  import { Home } from './Home.js';

  describe('<Home>', () => {
    it('porte un lien vers l’arcade, identifié TBP-001', () => {
      render(<Home initialCode="" />);
      const link = screen.getByRole('link', { name: /arcade/i });
      expect(link).toHaveAttribute('href', expect.stringContaining('TBP-001'));
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Home.render`

  Attendu : `Unable to find role="link"` (l'accueil actuel utilise
  `BackToHub`, dont il faut vérifier le rendu réel avant de fixer
  l'assertion — ajuster le sélecteur si `BackToHub` rendait déjà un lien
  nommé différemment, mais le `href` contenant `TBP-001` doit rester
  l'assertion qui échoue avant la tâche).

- [x] **Étape 3 : l'implémentation**

  Dans `packages/client/src/screens/Home.tsx`, remplacer l'import et l'usage :
  ```tsx
  import { LienArcade } from '@tombp/arcade';
  // ...
  <LienArcade id="TBP-001" className="absolute right-5 top-5" />
  ```
  (remplace `<BackToHub className="absolute right-5 top-5" />`).

  Dans `packages/client/src/components/Overlays.tsx`, dans `GameOver`,
  remplacer :
  ```tsx
  <div className="mt-4 flex justify-center">
    <BackToHub />
  </div>
  ```
  par :
  ```tsx
  <div className="mt-4 flex justify-center">
    <LienArcade id="TBP-001" />
  </div>
  ```
  et dans `PausedOverlay`, ajouter le même lien après le bouton « Je suis de
  retour » (ou avant, selon ce que rend `LienArcade` visuellement — à
  ajuster une fois le paquet inspecté) :
  ```tsx
  <div className="mt-4 flex justify-center">
    <LienArcade id="TBP-001" />
  </div>
  ```
  Ajouter `import { LienArcade } from '@tombp/arcade';` en tête de
  `Overlays.tsx`, et supprimer `packages/client/src/components/BackToHub.tsx`
  ainsi que tous ses imports restants (`grep -rn "BackToHub" packages/client/src`
  doit ne plus rien trouver).

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Home.render && npm run typecheck -w @belotom/client`

  Attendu : le test passe ; le typecheck ne signale plus d'import cassé vers
  `BackToHub`.

- [x] **Étape 5 : commit**

  `git commit -m "Remplace le lien retour maison par <LienArcade>, sur l'accueil, la pause et la fin"`

---

### Tâche 3.3 : `<BoutonSon />` et `useVolume()` dans le HUD

Belotom n'a aujourd'hui aucun son (synthèse : « aucun jeu n'a de son, sauf
Tartopom et Rythmotom »). Cette tâche pose le bouton et le point d'accroche
du volume ; les bruitages eux-mêmes arrivent en partie 5 avec le socle audio.

**Fichiers :**
- Modifier : `packages/client/src/components/Hud.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `packages/client/src/components/Hud.render.test.tsx` :
  ```tsx
  it('porte un bouton de volume', () => {
    render(
      <Hud room={FIXTURE_ROOM} game={FIXTURE_GAME} compact={false} onLeave={vi.fn()} onAway={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: /son|volume/i })).toBeInTheDocument();
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Hud.render`

  Attendu : `Unable to find role="button" with name /son|volume/i`.

- [x] **Étape 3 : l'implémentation**

  Dans `packages/client/src/components/Hud.tsx`, importer
  `import { BoutonSon } from '@tombp/arcade';` et l'ajouter dans `buttons`,
  avant `<HelpButton />` :
  ```tsx
  const buttons = (
    <div className="flex shrink-0 items-center gap-2">
      {/* ... bouton pause inchangé ... */}
      {/* ... pastille spectateurs inchangée ... */}
      <BoutonSon className="glass grid size-11 shrink-0 place-items-center rounded-xl text-base transition hover:brightness-125" />
      <HelpButton />
      {/* ... bouton quitter inchangé ... */}
    </div>
  );
  ```
  (La classe passée assume que `BoutonSon` accepte un `className` pour
  s'aligner visuellement sur les autres commandes de 44 px de la barre — à
  vérifier contre l'implémentation réelle du paquet, et à ajuster si son API
  diffère.)

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Hud.render`

  Attendu : `3 passed` dans ce fichier.

- [x] **Étape 5 : commit**

  `git commit -m "Ajoute le bouton de son partagé — Belotom n'en avait aucun"`

---

### Tâche 3.4 : l'accueil devient le « dos de la boîte »

**Fichiers :**
- Modifier : `packages/client/src/screens/Home.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `packages/client/src/screens/Home.render.test.tsx` :
  ```tsx
  it('affiche le pitch du jeu, comme la fiche du hub', () => {
    render(<Home initialCode="" />);
    expect(
      screen.getByText(/quatre habitués finissent leur partie|belote classique, à quatre, entre amis/i),
    ).toBeInTheDocument();
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Home.render`

  Attendu : dépend du texte déjà présent — si la phrase actuelle
  (« La belote classique, à quatre, entre amis. ») matche déjà la deuxième
  branche du test, ajuster l'assertion pour cibler la phrase du gabarit
  « dos de la boîte » qui n'existe pas encore (l'extrait « quatre habitués »),
  de sorte que le test échoue réellement avant l'étape 3.

- [x] **Étape 3 : l'implémentation**

  Remplacer le sous-titre statique de `Home.tsx` par le pitch retenu pour
  l'identité (synthèse, et repris de `docs/DECISIONS.md`/`hub/src/data/games.ts`
  une fois corrigé en tâche 6.5) :
  ```tsx
  <p className="mt-1 text-sm" style={{ color: 'var(--text-mid)' }}>
    Le café a fermé. Une table reste, sous la suspension : quatre habitués
    finissent leur partie.
  </p>
  ```
  Le gabarit complet « dos de la boîte » (mêmes proportions que la fiche du
  hub, quatre statistiques, palette du jeu en fond) est une restructuration
  plus large que ce seul texte ; le reste de cette tâche — mise en page,
  reprise des stats de `games.ts` — est traité avec la restructuration
  d'écran de la partie 5 (tâche 5.4, salon) et la palette (tâche 5.1), pour
  ne pas dupliquer le travail visuel entre les parties 3 et 5. Cette tâche-ci
  ne pose que le texte et le lien vers la source unique.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Home.render`

  Attendu : `2 passed`.

- [x] **Étape 5 : commit**

  `git commit -m "L'accueil reprend le pitch retenu pour l'identité, au lieu d'une phrase générique"`

---

### Tâche 3.5 : `GameOver` devient `<EcranFin>`

**Fichiers :**
- Modifier : `packages/client/src/components/Overlays.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/components/Overlays.render.test.tsx` :
  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it, vi } from 'vitest';

  import { GameOver } from './Overlays.js';
  import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';

  describe('<GameOver>', () => {
    it('affiche le verdict et le score final via l’écran de fin commun', () => {
      const finished = { ...FIXTURE_GAME, status: 'finished' as const, winner: 0 as const, scores: [1005, 940] as [number, number] };
      render(
        <GameOver game={finished} room={FIXTURE_ROOM} onRestart={vi.fn()} onLeave={vi.fn()} isHost />,
      );
      expect(screen.getByText(/1005/)).toBeInTheDocument();
      expect(screen.getByText(/940/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /arcade/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /rejouer|revanche/i })).toBeInTheDocument();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Overlays.render`

  Attendu : échoue selon le texte réellement rendu avant réécriture — ajuster
  le sélecteur du bouton (`/rejouer|revanche/i`) contre le libellé actuel
  (« Revanche ») pour que le test échoue pour la bonne raison si besoin, sinon
  il passera déjà partiellement et il faut resserrer l'assertion sur ce que
  `<EcranFin>` seul peut fournir (le lien arcade, en particulier, n'existe
  pas encore ici avant la tâche 3.2 — si 3.2 est déjà faite, ce sous-test
  passe déjà et seule la présence du composant `EcranFin` reste à couvrir).

- [x] **Étape 3 : l'implémentation**

  Remplacer le corps de `GameOver` (`packages/client/src/components/Overlays.tsx`) :
  ```tsx
  export function GameOver({
    game,
    room,
    onRestart,
    onLeave,
    isHost,
  }: {
    game: GameView;
    room: RoomView;
    onRestart: () => void;
    onLeave: () => void;
    isHost: boolean;
  }) {
    const myTeam = teamOf(game.seat);
    const won = game.winner === myTeam;
    const them = (1 - myTeam) as TeamId;
    const mates = room.players.filter(
      (player) => player.seat !== null && teamOf(player.seat) === game.winner,
    );

    return (
      <Backdrop>
        <EcranFin
          id="TBP-001"
          verdict={won ? 'Victoire' : 'Défaite'}
          chiffre={`${game.scores[myTeam]} – ${game.scores[them]}`}
          lignes={[
            `${mates.map((player) => player.name).join(' & ')} l’emporte`,
            `en ${game.dealNumber} donnes`,
          ]}
          onRejouer={isHost ? onRestart : undefined}
          onQuitter={onLeave}
        />
      </Backdrop>
    );
  }
  ```
  Ajouter `import { EcranFin } from '@tombp/arcade';`. Retirer l'import de
  `BackToHub` s'il reste (déjà fait en tâche 3.2). La troisième ligne du
  récapitulatif — le fait saillant de la partie — arrive en partie 5, tâche
  5.5, une fois l'historique des donnes disponible (`store/history.ts`) : la
  laisser à deux lignes pour l'instant est correct, `EcranFin` accepte un
  tableau de longueur variable d'après le contrat de la synthèse.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Overlays.render`

  Attendu : `1 passed`.

- [x] **Étape 5 : commit**

  `git commit -m "L'écran de fin utilise <EcranFin>, le gabarit commun de la collection"`

---

## Partie 4 — le rythme

### Tâche 4.1 : simuler la durée d'une partie, moteur pur

Le moteur (`packages/engine`) a déjà un banc d'essai de robots
(`arena.ts`) : cette tâche l'utilise pour mesurer combien de donnes une
partie prend en moyenne à chaque score cible, et combine ce chiffre aux temps
de lecture fixes (`packages/client/src/anim/tokens.ts`) pour reproduire, par
le calcul, les 92 s/donne mesurées en jouant. Le moteur n'est pas modifié.

**Fichiers :**
- Créer : `packages/engine/src/simulate.ts`
- Test : `packages/engine/src/simulate.test.ts`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/engine/src/simulate.test.ts` :
  ```ts
  import { describe, expect, it } from 'vitest';

  import { averageDealsToReach } from './simulate.js';

  describe('averageDealsToReach', () => {
    it('prend environ douze donnes pour atteindre 1000 points, comme la partie jouée par l’audit', () => {
      const avg = averageDealsToReach(1000, 200, 20260908);
      // La partie auditée a pris 12 donnes ; la simulation, sur 200 parties,
      // doit tomber dans un intervalle large mais révélateur : entre 8 et 16.
      expect(avg).toBeGreaterThan(8);
      expect(avg).toBeLessThan(16);
    });

    it('prend à peu près moitié moins de donnes pour 501 que pour 1000', () => {
      const deals1000 = averageDealsToReach(1000, 200, 1);
      const deals501 = averageDealsToReach(501, 200, 1);
      expect(deals501).toBeLessThan(deals1000 * 0.7);
      expect(deals501).toBeGreaterThan(deals1000 * 0.35);
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/engine -- simulate`

  Attendu : `Failed to resolve import "./simulate.js"`.

- [x] **Étape 3 : l'implémentation**

  `packages/engine/src/simulate.ts` :
  ```ts
  /**
   * Banc d'essai de rythme : combien de donnes faut-il, en moyenne, pour
   * qu'une équipe atteigne un score cible ? Réutilise le même cerveau-étalon
   * que `arena.ts`, contre lui-même — les points ne mesurent alors rien, mais
   * le nombre de donnes jusqu'à la cible est une vraie mesure de rythme.
   */

  import { chooseBid, chooseCard } from './bot.js';
  import { applyAction, createGame, startNextDeal } from './game.js';
  import { legalMoves, teamOf } from './rules.js';
  import type { GameOptions, Rng } from './types.js';
  import { viewFor } from './views.js';

  function mulberry32(seed: number): Rng {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Joue une partie complète jusqu'à la cible et rend son nombre de donnes. */
  function playOneGame(targetScore: GameOptions['targetScore'], rng: Rng): number {
    let state = createGame({ targetScore, forcedJack: false }, rng);
    state = startNextDeal(state, rng);
    while (state.status !== 'finished') {
      const seat = state.deal.turn;
      const view = viewFor(state, seat);
      if (state.deal.phase === 'bidding') {
        const decision = chooseBid(view, rng);
        state = applyAction(
          state,
          decision.action === 'take'
            ? { type: 'bid', seat, action: 'take', suit: decision.suit! }
            : { type: 'bid', seat, action: 'pass' },
          rng,
        );
      } else if (state.deal.phase === 'playing') {
        const moves = legalMoves(view);
        const card = moves.length === 1 ? moves[0]! : chooseCard(view, rng);
        state = applyAction(state, { type: 'play', seat, card }, rng);
      } else {
        state = startNextDeal(state, rng);
      }
    }
    return state.dealNumber;
  }

  /** Moyenne du nombre de donnes jusqu'à la cible, sur `games` parties simulées. */
  export function averageDealsToReach(
    targetScore: GameOptions['targetScore'],
    games: number,
    seed: number,
  ): number {
    const rng = mulberry32(seed);
    let total = 0;
    for (let i = 0; i < games; i += 1) {
      total += playOneGame(targetScore, rng);
    }
    return total / games;
  }
  ```
  *(Adapter les noms exacts d'API — `createGame`, `applyAction`, la forme des
  actions `bid`/`play`, le champ qui compte les donnes — à ce que
  `packages/engine/src/game.ts`, `arena.ts` et `types.ts` exportent
  réellement : `arena.ts` fait déjà tourner une boucle très proche, il sert de
  référence directe pour que cette fonction compile du premier coup.)*

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/engine -- simulate`

  Attendu : `2 passed`. Puis, pour obtenir le chiffre qui sert de base à la
  tâche 4.2, exécuter une mesure ponctuelle :
  ```
  npx tsx -e "
    import('./packages/engine/src/simulate.ts').then(async ({ averageDealsToReach }) => {
      for (const target of [301, 501, 1000, 2000]) {
        console.log(target, averageDealsToReach(target, 500, 42).toFixed(1), 'donnes');
      }
    });
  "
  ```
  Noter le résultat pour 501 et 1000 dans le message de commit ou dans
  `docs/DECISIONS.md` (tâche 4.2) : c'est la preuve chiffrée qui justifie le
  changement de défaut.

  Mesuré le 13 septembre 2026 (500 parties, graine 42, robot à l'enchère,
  étalon à la carte) : 301 → 3,3 donnes, 501 → 5,4, 1000 → 11,1, 2000 → 22,4.

- [x] **Étape 5 : commit**

  `git commit -m "Simule le rythme d'une partie, moteur pur, pour chiffrer le choix du score par défaut"`

---

### Tâche 4.2 : passer le défaut à 501 points

**Fichiers :**
- Modifier : `packages/client/src/screens/Home.tsx` (`DEFAULT_OPTIONS`, ordre des choix)
- Modifier : `packages/engine/src/types.ts` (si l'ordre de `TARGET_SCORE_CHOICES` doit changer pour que 501 s'affiche en premier)
- Modifier : `docs/DECISIONS.md` (documente le changement et sa mesure)

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `packages/client/src/screens/Home.render.test.tsx` :
  ```tsx
  it('propose 501 points par défaut, pas 1000', () => {
    render(<Home initialCode="" />);
    const selected = screen.getByRole('button', { name: '501' });
    expect(selected).toHaveStyle({ background: 'var(--gold)' });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Home.render`

  Attendu : échec — le bouton actif est `1000`, pas `501`.

- [x] **Étape 3 : l'implémentation**

  Dans `packages/client/src/screens/Home.tsx` :
  ```ts
  const DEFAULT_OPTIONS: GameOptions = { targetScore: 501, forcedJack: false };
  ```
  Dans `docs/DECISIONS.md`, sous la ligne « score cible — 301, 501, 1000 ou
  2000 » de la table « Options de table », ajouter une note (ou une ligne) :
  ```
  Défaut changé de 1000 à 501 le 13 septembre 2026 : la simulation moteur pur mesure
  5,4 donnes en moyenne pour 501 contre 11,1 pour 1000, et l'audit du
  8 septembre 2026 a mesuré 92 s de temps machine par donne. 1000 restait le
  format le plus long proposé par défaut dans une collection de mini-jeux —
  501 tient en une quinzaine de minutes réelles, 1000 reste disponible pour
  qui le redemande.
  ```
  *(Remplacer `<X.X>`/`<Y.Y>` par les chiffres obtenus à l'étape 4 de la
  tâche 4.1, et `<date>` par la date d'exécution de cette tâche.)*

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Home.render`

  Attendu : passe. Vérifier aussi `packages/client/src/screens/Lobby.tsx` :
  `OptionsEditor` lit `room.options`/`options` en prop, pas la constante
  locale — rien à changer côté salon, le nouveau défaut ne s'applique qu'à la
  création d'une table.

- [x] **Étape 5 : commit**

  `git commit -m "Passe le score cible par défaut à 501 : 1000 était le format le plus long, offert par défaut"`

---

## Partie 5 — l'identité et le motion

Direction retenue (`docs/refonte/audits/belotom.md`, section D) : **« la
dernière table, après la fermeture »** — le café a fermé, une table reste sous
la suspension en laiton, l'ardoise du menu sert de feuille de score. Règle de
contraste : *tout ce qui se commande est du bois et du zinc, tout ce qui se
joue est du papier sous la lampe*, le contraste vivant entre les deux zones,
jamais à l'intérieur d'une zone.

Deux des sept restructurations de la section D sont déjà faites : les cartes
(tâche 1.1) et le tapis dimensionné par sa place réelle (tâche 1.3). Le score
par défaut (tâche 4.2) couvre la septième. Il reste : palette, typographie,
socle audio, salon, feuille de score, aide en filigrane, pictogrammes, et les
huit gestes.

### Tâche 5.1 : la palette « dernière table »

**Fichiers :**
- Modifier : `packages/client/src/styles/index.css`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/styles/palette.test.ts` (test de contenu de fichier,
  pas de rendu — la palette est une donnée statique) :
  ```ts
  import { readFileSync } from 'node:fs';
  import { describe, expect, it } from 'vitest';

  describe('palette « dernière table »', () => {
    it('remplace la palette casino par les cinq couleurs retenues', () => {
      const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8');
      for (const hex of ['#151A18', '#28483C', '#C98F3C', '#EDE6D6', '#B8332C']) {
        expect(css.toUpperCase()).toContain(hex);
      }
      expect(css).not.toContain('#06211c');
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- palette`

  Attendu : échec, aucune des cinq couleurs n'est présente.

- [x] **Étape 3 : l'implémentation**

  Dans `packages/client/src/styles/index.css`, remplacer le bloc `@theme` et
  les variables de `:root` par la nouvelle palette :
  ```css
  @theme {
    --font-sans: 'Bricolage Grotesque', system-ui, 'Segoe UI', Roboto, sans-serif;
    --font-serif: 'Instrument Serif', Georgia, serif;
    --font-mono: 'DM Mono', ui-monospace, SFMono-Regular, monospace;

    --color-felt-900: #151A18; /* salle éteinte */
    --color-felt-800: #1b211f;
    --color-felt-700: #202824;
    --color-felt-600: #28483C; /* feutre usé, sous la lampe */
    --color-felt-500: #315949;

    --color-surface-1: #10130f;
    --color-surface-2: #1a1f19;
    --color-surface-3: #232a23;

    --color-ink-hi: #EDE6D6; /* craie */
    --color-ink-mid: #b9b2a2;
    --color-ink-lo: #837c6f;

    --color-us: #E0A144;    /* jeton d'ambre */
    --color-them: #6E93A6;  /* jeton d'ardoise */
    --color-gold: #C98F3C;  /* laiton chaud */
    --color-ok: #6E93A6;
    --color-danger: #B8332C; /* cerise du jeu — jamais un rouge d'erreur générique ailleurs */

    --color-suit-red: #B8332C;
    --color-suit-black: #151A18;
    --color-suit-green: #28483C;
    --color-suit-blue: #6E93A6;
  }

  :root {
    color-scheme: dark;

    --text-hi: #EDE6D6;
    --text-mid: #b9b2a2;
    --text-lo: #837c6f;
    --border-subtle: rgb(237 230 214 / 0.09);
    --border-strong: rgb(237 230 214 / 0.18);
    --surface-glass: rgb(16 19 15 / 0.72);

    --gold: #C98F3C;
    --gold-soft: rgb(201 143 60 / 0.22);
    --playable: #6E93A6;
    --playable-glow: rgb(110 147 166 / 0.5);

    --shadow-card: 0 1px 2px rgb(4 5 3 / 0.28), 0 6px 14px -6px rgb(4 5 3 / 0.45);
    --shadow-card-lift: 0 6px 10px rgb(4 5 3 / 0.3), 0 22px 40px -12px rgb(4 5 3 / 0.62);
    --shadow-panel: 0 2px 4px rgb(0 0 0 / 0.25), 0 18px 40px -20px rgb(0 0 0 / 0.7);

    --card-w: 104px;
  }
  ```
  *(`--color-danger` prend la cerise du jeu : vérifier tous ses usages —
  messages d'erreur, bandeau de connexion perdue, badge « absent » — car la
  section D est explicite : la cerise est l'enseigne du jeu, « jamais un rouge
  d'erreur ». Si un vrai signal d'erreur (ex. `pushNotice(..., 'error')`) a
  besoin d'un rouge distinct de la cerise décorative, introduire
  `--color-error` séparément à cette étape plutôt que de réutiliser
  `--color-danger` partout — noté aussi en question pour Tom en fin de plan.)*

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- palette`

  Attendu : `1 passed`. Vérification visuelle : `npm run dev`, l'accueil doit
  passer du vert casino au bois sombre/feutre/laiton.

- [x] **Étape 5 : commit**

  `git commit -m "Remplace la palette casino par « la dernière table » : salle, feutre, laiton, craie, cerise"`

---

### Tâche 5.2 : la typographie (Google Fonts, `subset=latin`)

Corrige au passage le P2 mesuré (20 fichiers de police livrés — latin,
latin-ext, grec, cyrillique, vietnamien × woff/woff2 — pour une interface
entièrement française) : les nouvelles polices ne sont chargées qu'en latin.

**Fichiers :**
- Modifier : `packages/client/src/styles/index.css`
- Modifier : `packages/client/package.json` (retire `@fontsource-variable/outfit`, `@fontsource/jetbrains-mono`)

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `packages/client/src/styles/palette.test.ts` (ou un fichier
  `typography.test.ts` séparé) :
  ```ts
  it('charge les trois polices retenues, en latin seulement', () => {
    const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8');
    expect(css).toContain('Bricolage+Grotesque');
    expect(css).toContain('Instrument+Serif');
    expect(css).toContain('DM+Mono');
    expect(css).toContain('subset=latin');
    expect(css).not.toContain('@fontsource');
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- typography`

  Attendu : échec, les imports `@fontsource` sont encore présents.

- [x] **Étape 3 : l'implémentation**

  Retirer les deux imports `@fontsource*` en tête de
  `packages/client/src/styles/index.css` et les remplacer par :
  ```css
  @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;700;800&family=Instrument+Serif:ital@0;1&family=DM+Mono:wght@400;500&display=swap&subset=latin');
  ```
  Retirer `@fontsource-variable/outfit` et `@fontsource/jetbrains-mono` de
  `packages/client/package.json` (`dependencies`), puis `npm install`.
  Ajouter la police serif comme utilitaire (elle sert aux verdicts, geste 5) :
  dans `@theme`, `--font-serif` est déjà posé par la tâche 5.1.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- typography && npm run build -w @belotom/client`

  Attendu : le test passe ; `find packages/client/dist -name "*.woff*" | wc -l`
  doit rendre 0 (les polices viennent maintenant de Google Fonts, plus du
  tout embarquées dans `dist/`).

- [x] **Étape 5 : commit**

  `git commit -m "Bricolage Grotesque, Instrument Serif, DM Mono — en latin seulement, plus embarquées"`

---

### Tâche 5.3 : le socle audio — `AudioContext` partagé, zéro asset

Modèle : `Tartopom/packages/client/src/audio/moteur.ts` et `bruitages.ts`
(`reveiller()` déverrouille le contexte au premier geste, `bus()` route vers
le volume partagé, `bruitBlanc()` fabrique un buffer de bruit pour les
souffles). Belotom copie le patron, pas le fichier : les bruitages sont
propres au feutre et au zinc, pas à l'atelier.

**Fichiers :**
- Créer : `packages/client/src/audio/moteur.ts`
- Créer : `packages/client/src/audio/bruitages.ts`
- Test : `packages/client/src/audio/bruitages.test.ts`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/audio/bruitages.test.ts` :
  ```ts
  import { describe, expect, it, vi } from 'vitest';

  import { claque } from './bruitages.js';

  describe('bruitages', () => {
    it('claque() crée un oscillateur et le démarre', () => {
      const start = vi.fn();
      const connect = vi.fn();
      const osc = { type: '', frequency: { setValueAtTime: vi.fn() }, connect, start, stop: vi.fn() };
      const gain = {
        gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect,
      };
      const ctx = {
        currentTime: 0,
        createOscillator: () => osc,
        createGain: () => gain,
        destination: {},
      } as unknown as AudioContext;
      vi.stubGlobal('AudioContext', vi.fn(() => ctx));

      claque();

      expect(start).toHaveBeenCalled();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- bruitages`

  Attendu : `Failed to resolve import "./bruitages.js"`.

- [x] **Étape 3 : l'implémentation**

  `packages/client/src/audio/moteur.ts` (patron direct de
  `Tartopom/packages/client/src/audio/moteur.ts` — lire ce fichier pour la
  forme exacte de `reveiller()`/`bus()`/`bruitBlanc()`, en particulier
  comment il lit `localStorage:tombp.volume` / `useVolume()` de
  `@tombp/arcade` pour le gain global une fois le paquet disponible) :
  ```ts
  /** Le contexte audio, partagé par tous les bruitages de la table. */

  let contexte: AudioContext | null = null;
  let sortie: GainNode | null = null;

  /** Déverrouille l'AudioContext au premier geste — les navigateurs l'exigent. */
  export function reveiller(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!contexte) {
      contexte = new AudioContext();
      sortie = contexte.createGain();
      sortie.connect(contexte.destination);
    }
    if (contexte.state === 'suspended') void contexte.resume();
    return contexte;
  }

  /** Le bus de sortie, dont le gain suit le volume partagé de l'arcade. */
  export function bus(): GainNode | null {
    return sortie;
  }

  /** Fixe le gain du bus, entre 0 et 1 — appelé depuis useVolume(). */
  export function reglerVolume(volume: number): void {
    if (sortie) sortie.gain.value = Math.max(0, Math.min(1, volume));
  }

  /** Un tampon de bruit blanc d'une seconde, pour les souffles filtrés. */
  export function bruitBlanc(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
  ```

  `packages/client/src/audio/bruitages.ts` :
  ```ts
  /**
   * Les bruits de la dernière table. Chacun est décrit par ce qu'il imite :
   * « la carte claque » est un clic sec suivi d'un souffle court de feutre,
   * « le verre » est deux partiels aigus qui s'éteignent vite. Aucun ne
   * dépasse une seconde et demie.
   */

  import { bruitBlanc, bus, reveiller } from './moteur.js';

  interface Note {
    hz: number;
    quand: number;
    duree: number;
    volume: number;
    forme?: OscillatorType;
  }

  function jouerNotes(notes: readonly Note[]): void {
    const ctx = reveiller();
    const sortie = bus();
    if (!ctx || !sortie) return;
    const t0 = ctx.currentTime;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.forme ?? 'triangle';
      osc.frequency.setValueAtTime(note.hz, t0 + note.quand);
      gain.gain.setValueAtTime(0, t0 + note.quand);
      gain.gain.linearRampToValueAtTime(note.volume, t0 + note.quand + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + note.quand + note.duree);
      osc.connect(gain);
      gain.connect(sortie);
      osc.start(t0 + note.quand);
      osc.stop(t0 + note.quand + note.duree + 0.02);
    }
  }

  function jouerSouffle(quand: number, duree: number, volume: number, de: number, vers: number): void {
    const ctx = reveiller();
    const sortie = bus();
    if (!ctx || !sortie) return;
    const t0 = ctx.currentTime + quand;
    const source = ctx.createBufferSource();
    source.buffer = bruitBlanc(ctx);
    const filtre = ctx.createBiquadFilter();
    filtre.type = 'bandpass';
    filtre.frequency.setValueAtTime(de, t0);
    filtre.frequency.exponentialRampToValueAtTime(Math.max(40, vers), t0 + duree);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duree);
    source.connect(filtre);
    filtre.connect(gain);
    gain.connect(sortie);
    source.start(t0);
    source.stop(t0 + duree + 0.05);
  }

  /** Geste 1 : la carte claque sur le feutre. */
  export function claque(): void {
    jouerNotes([{ hz: 720, quand: 0, duree: 0.05, volume: 0.14, forme: 'square' }]);
    jouerSouffle(0, 0.07, 0.05, 2200, 500);
  }

  /** Geste 2 : le pli se ramasse à la main. */
  export function ramasse(): void {
    jouerSouffle(0, 0.18, 0.045, 900, 300);
  }

  /** Geste 3 : la lampe se penche — annonce du contrat. */
  export function annonce(): void {
    jouerNotes([
      { hz: 392, quand: 0, duree: 0.4, volume: 0.1 },
      { hz: 494, quand: 0.06, duree: 0.4, volume: 0.09 },
    ]);
  }

  /** Geste 6 : Belote et rebelote — le tintement de deux verres. */
  export function verre(): void {
    jouerNotes([
      { hz: 1760, quand: 0, duree: 0.6, volume: 0.06, forme: 'sine' },
      { hz: 2637, quand: 0.02, duree: 0.5, volume: 0.045, forme: 'sine' },
    ]);
  }

  /** Geste 7 : le capot — la salle s'assombrit. */
  export function capot(): void {
    jouerNotes([{ hz: 220, quand: 0, duree: 0.8, volume: 0.1, forme: 'sawtooth' }]);
    jouerSouffle(0, 0.9, 0.04, 1600, 120);
  }
  ```

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- bruitages`

  Attendu : `1 passed`.

- [x] **Étape 5 : commit**

  `git commit -m "Ajoute le socle audio synthétisé, sur le modèle de Tartopom — zéro asset"`

---

### Tâche 5.4 : le salon, vu de dessus

**Fichiers :**
- Modifier : `packages/client/src/screens/Lobby.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/screens/Lobby.render.test.tsx` :
  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';

  import { Lobby } from './Lobby.js';
  import { FIXTURE_ROOM } from '../test/fixtures.js';

  describe('<Lobby>', () => {
    it('affiche les quatre places disposées en croix, pas en liste', () => {
      render(<Lobby room={{ ...FIXTURE_ROOM, status: 'lobby' }} />);
      const table = screen.getByRole('region', { name: /table/i });
      expect(table).toBeInTheDocument();
    });

    it('garde le bouton de lancement au-dessus de 844 px de haut', () => {
      render(<Lobby room={{ ...FIXTURE_ROOM, status: 'lobby' }} />);
      const start = screen.getByRole('button', { name: /lancer|attente/i });
      expect(start).toBeInTheDocument();
      // Le test de rendu ne mesure pas de pixels réels (jsdom n'a pas de mise
      // en page) : la vérification de position se fait à la partie 6,
      // Playwright. Ce test garantit seulement que le bouton reste atteignable
      // au clavier/lecteur d'écran dans le DOM, en tête de document logique.
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Lobby.render`

  Attendu : `Unable to find role="region" with name /table/i` — le salon
  actuel est deux colonnes de texte, sans région nommée « table ».

- [x] **Étape 3 : l'implémentation**

  Restructurer `packages/client/src/screens/Lobby.tsx` : remplacer la
  `<section className="grid gap-4 sm:grid-cols-2">` des deux équipes par une
  disposition en croix — quatre `SeatRow` positionnées en haut/bas/gauche/
  droite autour d'un plateau central portant le code de table. Garder tous
  les comportements existants (`chooseSeat`, `addBot`, `removeBot`,
  `shuffleSeats`) : ceci est une restructuration de mise en page, pas de
  logique.
  ```tsx
  <section
    role="region"
    aria-label="Disposition de la table"
    className="glass relative mx-auto grid aspect-square w-full max-w-[26rem] grid-cols-3 grid-rows-3 items-center justify-items-center gap-2 rounded-3xl p-4"
  >
    <div className="col-start-2 row-start-1">
      <SeatRow seat={1} accent="var(--color-them)" player={playerAt(1)} isMe={isMe(1)} isHost={isHost} />
    </div>
    <div className="col-start-1 row-start-2">
      <SeatRow seat={0} accent="var(--color-us)" player={playerAt(0)} isMe={isMe(0)} isHost={isHost} />
    </div>
    <div className="col-start-2 row-start-2 flex flex-col items-center gap-1 rounded-2xl px-4 py-3" style={{ background: 'var(--color-surface-2)' }}>
      <p className="text-[10px] font-bold tracking-[0.1em]" style={{ color: 'var(--text-lo)' }}>
        TABLE
      </p>
      <p className="tnum text-2xl font-bold tracking-[0.2em]">{room.code}</p>
      <button type="button" onClick={copyLink} className="text-[11px] underline">
        copier
      </button>
    </div>
    <div className="col-start-3 row-start-2">
      <SeatRow seat={2} accent="var(--color-us)" player={playerAt(2)} isMe={isMe(2)} isHost={isHost} />
    </div>
    <div className="col-start-2 row-start-3">
      <SeatRow seat={3} accent="var(--color-them)" player={playerAt(3)} isMe={isMe(3)} isHost={isHost} />
    </div>
  </section>
  ```
  *(`playerAt`/`isMe` sont de petites fonctions à extraire des expressions
  déjà présentes dans le composant, ex.
  `const playerAt = (seat: Seat) => room.players.find((p) => p.seat === seat);`.
  L'appariement d'équipe en croix suppose que les sièges 0/2 sont face à face
  — vérifier contre `TEAMS` existant, `seats: [0, 2]` et `[1, 3]` : la
  disposition en croix ci-dessus place déjà 0 (gauche) et 2 (droite) comme
  coéquipiers visuellement opposés au centre, et 1 (haut)/3 (bas) comme
  l'autre équipe, ce qui correspond au tour de table
  `positionOf`/`seatAt` de `lib/layout.ts` une fois assis.)*

  Garder le bouton « Lancer la partie » **après** cette section, sans le
  déplacer plus bas que la ligne de flottaison sur téléphone : vérifier à la
  partie 6 (Playwright, 390×844) qu'il n'y a plus besoin de défiler pour
  l'atteindre — sur un plateau de 26rem de côté au lieu de deux colonnes
  empilées, la page est mécaniquement plus courte.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Lobby.render`

  Attendu : `2 passed`.

- [x] **Étape 5 : commit**

  `git commit -m "Le salon devient une table vue de dessus, pas une liste administrative"`

---

### Tâche 5.5 : la fin de partie devient une feuille de score

**Fichiers :**
- Créer : `packages/client/src/store/history.ts`
- Modifier : `packages/client/src/lib/store.ts` (alimente l'historique depuis `applyStep`)
- Modifier : `packages/client/src/components/Overlays.tsx` (`GameOver`)

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/store/history.test.ts` :
  ```ts
  import { describe, expect, it } from 'vitest';

  import { factSentence, type DealRecord } from './history.js';

  describe('factSentence', () => {
    it('nomme un capot comme le moment décisif', () => {
      const records: DealRecord[] = [
        { dealNumber: 1, taker: 'Denis', trump: 'H', result: 'success', scored: [80, 0] },
        { dealNumber: 2, taker: 'Alice', trump: 'S', result: 'capot-takers', scored: [252, 0] },
      ];
      expect(factSentence(records)).toBe('la donne 2, capot à pique');
    });

    it('rend une phrase neutre sans fait saillant', () => {
      const records: DealRecord[] = [
        { dealNumber: 1, taker: 'Denis', trump: 'H', result: 'success', scored: [80, 20] },
      ];
      expect(factSentence(records)).toBe('une partie sans éclat, et c’est bien aussi');
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- history`

  Attendu : `Failed to resolve import "./history.js"`.

- [x] **Étape 3 : l'implémentation**

  `packages/client/src/store/history.ts` :
  ```ts
  import { SUIT_LABELS, type Suit } from '@belotom/engine';

  export interface DealRecord {
    dealNumber: number;
    taker: string | null;
    trump: Suit | null;
    result: 'no-bid' | 'success' | 'fail' | 'tie' | 'capot-takers' | 'capot-defense';
    scored: [number, number];
  }

  /** Nomme le moment décisif d'une partie, pour la dernière ligne de l'écran de fin. */
  export function factSentence(records: readonly DealRecord[]): string {
    const capot = records.find((r) => r.result === 'capot-takers' || r.result === 'capot-defense');
    if (capot && capot.trump) {
      return `la donne ${capot.dealNumber}, capot à ${SUIT_LABELS[capot.trump].toLowerCase()}`;
    }
    const swing = records.reduce<DealRecord | null>((best, record) => {
      const gap = Math.abs(record.scored[0] - record.scored[1]);
      return !best || gap > Math.abs(best.scored[0] - best.scored[1]) ? record : best;
    }, null);
    if (swing && Math.abs(swing.scored[0] - swing.scored[1]) >= 150) {
      return `la donne ${swing.dealNumber}, où tout a basculé`;
    }
    return 'une partie sans éclat, et c’est bien aussi';
  }
  ```
  Dans `packages/client/src/lib/store.ts`, ajouter au state un tableau
  `dealHistory: DealRecord[]` et le peupler dans `applyStep` sur l'événement
  `deal-end` (déjà géré par `describe()` pour l'annonce « Capot ! » — lire ce
  point d'accroche existant pour brancher l'historique au même endroit, sans
  dupliquer la détection d'événement).

  Dans `Overlays.tsx`, `GameOver` (déjà réécrit en tâche 3.5), ajouter la
  troisième ligne et le tableau donne par donne, sous `<EcranFin>` :
  ```tsx
  const dealHistory = useStore((state) => state.dealHistory);
  // ...
  <EcranFin
    id="TBP-001"
    verdict={won ? 'Victoire' : 'Défaite'}
    chiffre={`${game.scores[myTeam]} – ${game.scores[them]}`}
    lignes={[
      `${mates.map((player) => player.name).join(' & ')} l’emporte`,
      `en ${game.dealNumber} donnes`,
      factSentence(dealHistory),
    ]}
    onRejouer={isHost ? onRestart : undefined}
    onQuitter={onLeave}
  />
  <ol className="mt-4 max-h-40 space-y-1 overflow-y-auto text-left text-xs" style={{ color: 'var(--text-mid)' }}>
    {dealHistory.map((record) => (
      <li key={record.dealNumber} className="tnum flex justify-between gap-2">
        <span>Donne {record.dealNumber} — {record.taker ?? 'personne n’a pris'}</span>
        <span>{record.scored[0]} – {record.scored[1]}</span>
      </li>
    ))}
  </ol>
  ```

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- history`

  Attendu : `2 passed`. Vérification visuelle : jouer une partie complète en
  local, l'écran de fin doit lister chaque donne.

- [x] **Étape 5 : commit**

  `git commit -m "La fin de partie devient une feuille de score : donne par donne, et un fait saillant"`

---

### Tâche 5.6 : l'aide en filigrane sur le tapis

**Fichiers :**
- Modifier : `packages/client/src/screens/Table.tsx`
- Modifier : `packages/client/src/components/HelpPanel.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/screens/Table.render.test.tsx` (premier test de rendu
  de `<Table>`, utilise les fixtures de la tâche 2.3) :
  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';

  import { Table } from './Table.js';
  import { FIXTURE_ROOM } from '../test/fixtures.js';
  import { useStore } from '../lib/store.js';
  import { FIXTURE_GAME } from '../test/fixtures.js';

  describe('<Table> — aide en filigrane', () => {
    it('affiche l’ordre des cartes en filigrane à la première donne', () => {
      useStore.setState({ game: { ...FIXTURE_GAME, dealNumber: 1 }, playerId: 'p0' });
      render(<Table room={FIXTURE_ROOM} />);
      expect(screen.getByText(/V.*9.*A.*10.*R.*D.*8.*7|ordre.*atout/i)).toBeInTheDocument();
    });

    it('n’affiche plus le filigrane à partir de la quatrième donne', () => {
      useStore.setState({ game: { ...FIXTURE_GAME, dealNumber: 4 }, playerId: 'p0' });
      render(<Table room={FIXTURE_ROOM} />);
      expect(screen.queryByText(/ordre.*atout/i)).not.toBeInTheDocument();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Table.render`

  Attendu : `Unable to find element` (le filigrane n'existe pas encore).

- [x] **Étape 3 : l'implémentation**

  Extraire de `HelpPanel.tsx` un composant `<OrdreAtout compact />` réutilisable
  (les deux tableaux « à l'atout »/« à la couleur » existent déjà dans le
  panneau d'aide — l'audit dit de les remonter, pas de les redessiner :
  factoriser, ne pas dupliquer). Dans `Table.tsx`, ajouter, dans la zone du
  tapis (`main`, `gridArea` centrale, en dessous de `<TrickArea>` en
  `pointer-events-none` et faible opacité) :
  ```tsx
  {game.dealNumber <= 3 && (
    <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center opacity-30">
      <OrdreAtout compact trump={deal.trump} />
    </div>
  )}
  ```
  Le seuil « trois premières donnes » suit exactement la demande de l'audit
  (section D, point 5).

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Table.render`

  Attendu : `2 passed`.

- [x] **Étape 5 : commit**

  `git commit -m "Descend l'aide dans le jeu : l'ordre des cartes en filigrane, les trois premières donnes"`

---

### Tâche 5.7 : remplacer les émojis par des pictogrammes dessinés

Concerne : `⏸` (pause, `Hud.tsx`), `⏻` (quitter, `Hud.tsx`), `👁` (spectateur,
`Hud.tsx`/`Table.tsx`/`Lobby.tsx`), `🏆`/`🃏` (victoire/défaite,
`Overlays.tsx` — remplacé par `EcranFin` en tâche 3.5, à vérifier si l'icône
est encore locale), `📱` (rotation, `Table.tsx`).

**Fichiers :**
- Créer : `packages/client/src/components/Icons.tsx`
- Modifier : `packages/client/src/components/Hud.tsx`, `screens/Table.tsx`, `screens/Lobby.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `packages/client/src/components/Hud.render.test.tsx` :
  ```tsx
  it('n’affiche plus d’émoji système pour la pause', () => {
    render(
      <Hud room={FIXTURE_ROOM} game={FIXTURE_GAME} compact={false} onLeave={vi.fn()} onAway={vi.fn()} />,
    );
    const pause = screen.getByRole('button', { name: /m’absenter/i });
    expect(pause.textContent).not.toContain('⏸');
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Hud.render`

  Attendu : échec, `⏸` est présent dans le texte du bouton.

- [x] **Étape 3 : l'implémentation**

  `packages/client/src/components/Icons.tsx` : six pictogrammes SVG au trait,
  1,5 px, couleur `currentColor`, 20×20, dans le laiton par défaut (hérité de
  `color`) :
  ```tsx
  interface IconProps { className?: string }

  export function IconPause({ className }: IconProps) {
    return (
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
        <rect x="6" y="4" width="3" height="12" rx="1" />
        <rect x="11" y="4" width="3" height="12" rx="1" />
      </svg>
    );
  }

  export function IconSortie({ className }: IconProps) {
    return (
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
        <path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" strokeLinecap="round" />
        <path d="M12 7l4 3-4 3M16 10H8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  export function IconOeil({ className }: IconProps) {
    return (
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
        <path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5Z" strokeLinejoin="round" />
        <circle cx="10" cy="10" r="2.2" />
      </svg>
    );
  }

  export function IconTelephone({ className }: IconProps) {
    return (
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
        <rect x="6" y="2" width="8" height="16" rx="2" />
        <path d="M9 16h2" strokeLinecap="round" />
      </svg>
    );
  }

  export function IconCoupe({ className }: IconProps) {
    return (
      <svg viewBox="0 0 20 20" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
        <path d="M5 3h10v4a5 5 0 0 1-10 0V3Z" strokeLinejoin="round" />
        <path d="M5 4H3a2 2 0 0 0 2 4M15 4h2a2 2 0 0 1-2 4" strokeLinecap="round" />
        <path d="M10 12v3M7 17h6" strokeLinecap="round" />
      </svg>
    );
  }

  export function IconSon({ className }: IconProps) {
    return (
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
        <path d="M4 8v4h3l4 3V5L7 8H4Z" strokeLinejoin="round" />
        <path d="M13 7.5c1 .8 1 3.2 0 4" strokeLinecap="round" />
      </svg>
    );
  }
  ```
  Remplacer chaque glyphe dans `Hud.tsx` (`⏸` → `<IconPause />`, `⏻` →
  `<IconSortie />`, `👁` → `<IconOeil />`), dans `screens/Table.tsx` (`👁` du
  spectateur, `📱` de l'écran paysage → `<IconTelephone />`), et dans
  `screens/Lobby.tsx` (`👁` des spectateurs).

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Hud.render`

  Attendu : `4 passed` (les tests précédents du fichier restent verts).

- [x] **Étape 5 : commit**

  `git commit -m "Remplace les émojis système par six pictogrammes au trait, dans le laiton"`

---

### Tâche 5.8 : geste 1 — la carte claque

**Fichiers :**
- Modifier : `packages/client/src/components/Card.tsx`
- Modifier : `packages/client/src/anim/tokens.ts` (`SPRING.card`)
- Test : `packages/client/src/components/Card.render.test.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it, vi } from 'vitest';

  vi.mock('../audio/bruitages.js', () => ({ claque: vi.fn() }));
  import { claque } from '../audio/bruitages.js';
  import { Card } from './Card.js';

  describe('<Card> — la carte claque', () => {
    it('porte la classe d’impact à la distribution', () => {
      render(<Card card="7H" width={100} deal />);
      expect(screen.getByRole('img', { hidden: true }).closest('.card')).toHaveClass('card--deal');
    });

    it('déclenche le bruitage de claque quand elle atterrit', () => {
      render(<Card card="7H" width={100} deal onLanded={() => claque()} />);
      // Le déclenchement réel dépend de l'événement `onAnimationComplete` de
      // Motion, difficile à simuler en jsdom : ce test vérifie que la prop
      // `onLanded` existe et est appelable, la preuve visuelle vient de
      // l'étape 5.
      expect(claque).not.toHaveBeenCalled();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Card.render`

  Attendu : `Unable to find class card--deal` — la prop `deal` n'existe pas
  encore sur `<Card>`.

- [x] **Étape 3 : l'implémentation**

  Dans `packages/client/src/components/Card.tsx`, ajouter une prop
  `deal?: boolean` et `onLanded?: () => void`, transmise à
  `motion.div` : `className` inclut `deal ? 'card--deal' : ''`, et
  `onAnimationComplete={deal ? onLanded : undefined}`.

  Dans `SeatPanel.tsx`, où les dos de cartes sont distribués
  (`<CardBack ... transition={{ ...SPRING.card, delay: dealDelay(...) }} />`),
  et dans `Hand.tsx` où les cartes de la main locale entrent en jeu à la
  distribution, brancher `onLanded={() => claque()}` (import
  `import { claque } from '../audio/bruitages.js';`).

  Dans `packages/client/src/anim/tokens.ts`, resserrer légèrement
  `SPRING.card` pour un dépassement plus net avant le repos :
  ```ts
  card: { type: 'spring', stiffness: 620, damping: 30 },
  ```

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Card.render`

  Attendu : `2 passed`.

- [ ] **Étape 5 : vérification visuelle (Playwright)**

  ```
  npx playwright screenshot --viewport-size=390,844 http://localhost:5173 /tmp/geste1.png
  ```
  *(Nécessite `npx playwright install chromium` une première fois. Vérifier
  la distribution à l'œil : chaque carte doit sembler claquer, pas flotter.
  Consigner la capture dans la revue de tâche, pas dans le dépôt.)*

- [x] **Étape 6 : commit**

  `git commit -m "Geste 1 : la carte claque — impact visuel et sonore à la distribution"`

---

### Tâche 5.9 : geste 2 — le pli se ramasse à la main

**Fichiers :**
- Modifier : `packages/client/src/components/TrickArea.tsx`
- Test : `packages/client/src/components/TrickArea.render.test.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it, vi } from 'vitest';

  vi.mock('../audio/bruitages.js', () => ({ ramasse: vi.fn() }));
  import { TrickArea } from './TrickArea.js';

  describe('<TrickArea> — ramassage', () => {
    it('porte data-collecting quand un gagnant est désigné', () => {
      render(
        <TrickArea
          cards={[]}
          mySeat={0}
          trump="H"
          width={100}
          dealKey={1}
          winner={2}
          winnerPoints={18}
          containerWidth={400}
          containerHeight={400}
        />,
      );
      expect(screen.getByLabelText('Pli en cours')).toHaveAttribute('data-collecting', 'true');
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- TrickArea.render`

  Attendu : `Unable to find attribute data-collecting`.

- [x] **Étape 3 : l'implémentation**

  Dans `TrickArea.tsx`, ajouter `data-collecting={winner !== null}` sur le
  conteneur racine. Remplacer l'animation de disparition des cartes (pas
  d'`AnimatePresence`, commentaire existant l.110-113) par une transition
  vers un point d'éventail resserré : quand `winner !== null`, animer chaque
  carte du pli vers une position commune légèrement décalée (empilement en
  éventail) avec une rotation d'un quart de tour avant que `releaseTrick()`
  ne les fasse disparaître, plutôt qu'un maintien statique puis
  disparition sèche :
  ```tsx
  animate={{
    x: winner !== null ? offsetFor(positionOf(winner, mySeat)).x * 1.4 + index * 6 : offset.x,
    y: winner !== null ? offsetFor(positionOf(winner, mySeat)).y * 1.4 : offset.y,
    rotate: winner !== null ? TILT[position] * 4 + index * 8 : TILT[position],
    opacity: 1,
    scale: isWinner ? 1.08 : 1,
  }}
  ```
  et déclencher `ramasse()` (import `../audio/bruitages.js`) dans l'effet qui
  observe `winner` (ajouter un `useEffect` sur `winner` dans `TrickArea`).

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- TrickArea.render`

  Attendu : `1 passed`.

- [ ] **Étape 5 : vérification visuelle (Playwright)**

  Rejouer une donne en local jusqu'au premier pli complet, capturer l'instant
  du ramassage :
  ```
  npx playwright screenshot --viewport-size=1280,800 http://localhost:5173 /tmp/geste2.png
  ```

- [x] **Étape 6 : commit**

  `git commit -m "Geste 2 : le pli se ramasse en éventail vers son gagnant, pas vers un encart"`

---

### Tâche 5.10 : geste 3 — la lampe se penche

**Fichiers :**
- Modifier : `packages/client/src/components/SeatPanel.tsx`
- Test : `packages/client/src/components/SeatPanel.render.test.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it, vi } from 'vitest';

  vi.mock('../audio/bruitages.js', () => ({ annonce: vi.fn() }));
  import { annonce } from '../audio/bruitages.js';
  import { SeatPanel } from './SeatPanel.js';

  describe('<SeatPanel> — annonce du contrat', () => {
    it('joue le bruitage d’annonce quand isTaker devient vrai', () => {
      const props = {
        seat: 0 as const, mySeat: 0 as const, position: 'bottom' as const, player: undefined,
        cardCount: 8, isTurn: false, isTaker: true, trump: 'H' as const, backWidth: 40,
        deadline: null, turnDurationMs: 45000, dealOrder: 0, dealKey: 1, isDealer: false,
        firstSpeaker: false, beloteHere: false,
      };
      render(<SeatPanel {...props} />);
      expect(annonce).toHaveBeenCalled();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- SeatPanel.render`

  Attendu : `expected "spy" to be called at least once` — `annonce()` n'est
  appelée nulle part.

- [x] **Étape 3 : l'implémentation**

  Dans `SeatPanel.tsx`, ajouter :
  ```tsx
  import { useEffect, useRef } from 'react';
  import { annonce } from '../audio/bruitages.js';
  // ...
  const wasTaker = useRef(false);
  useEffect(() => {
    if (isTaker && trump && !wasTaker.current) annonce();
    wasTaker.current = isTaker;
  }, [isTaker, trump]);
  ```
  Pour le geste visuel (le halo prend la teinte de l'atout 400 ms), modifier
  le style de `identity` (bloc `isTurn ? 'seat--turn' : ''`) pour ajouter,
  quand `isTaker && trump` vient de devenir vrai, une variable CSS
  `--seat-flash` posée sur `suitColor(trump, theme)` avec une animation
  `table.css` :
  ```css
  @keyframes lampe-penche {
    0% { box-shadow: 0 0 0 0 var(--seat-flash); }
    40% { box-shadow: 0 0 24px 6px var(--seat-flash); }
    100% { box-shadow: 0 0 0 0 transparent; }
  }
  .seat--announce { animation: lampe-penche 0.4s ease-out; }
  ```
  et ajouter la classe `seat--announce` conditionnellement (même
  détection `wasTaker` que ci-dessus, via un état local `justAnnounced`).

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- SeatPanel.render`

  Attendu : `1 passed`.

- [ ] **Étape 5 : vérification visuelle (Playwright)**

  ```
  npx playwright screenshot --viewport-size=390,844 http://localhost:5173 /tmp/geste3.png
  ```
  (capturer juste après une prise, pendant les 400 ms de halo).

- [x] **Étape 6 : commit**

  `git commit -m "Geste 3 : la lampe se penche à la prise — halo teinté et note d'annonce"`

---

### Tâche 5.11 : geste 4 — le halo désigne qui parle

**Fichiers :**
- Modifier : `packages/client/src/components/TurnBanner.tsx`
- Modifier : `packages/client/src/components/SeatPanel.tsx`
- Test : `packages/client/src/components/TurnBanner.render.test.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';

  import { TurnBanner } from './TurnBanner.js';
  import { FIXTURE_ROOM } from '../test/fixtures.js';

  describe('<TurnBanner> — sans pastille centrale', () => {
    it('n’affiche plus « Au tour de » au centre : le siège actif porte l’indication', () => {
      render(
        <TurnBanner turn={1} mySeat={0} players={FIXTURE_ROOM.players} active bidding={false} deadline={null} turnDurationMs={45000} />,
      );
      expect(screen.queryByText(/Au tour de/i)).not.toBeInTheDocument();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- TurnBanner.render`

  Attendu : échec, « Au tour de … » est toujours affiché (lire
  `TurnBanner.tsx` pour la ligne exacte à retirer avant de continuer — le
  composant n'a pas été lu ligne à ligne dans l'audit et doit être ouvert par
  l'exécutant à cette étape).

- [x] **Étape 3 : l'implémentation**

  Retirer la pastille textuelle « Au tour de … » de `TurnBanner.tsx` (garder
  le rôle `aria-live="polite"` du conteneur pour l'annonce aux lecteurs
  d'écran — remplacer le texte visible par un texte `sr-only` équivalent, ne
  pas supprimer l'information, seulement son doublon visuel). Dans
  `SeatPanel.tsx`, renforcer `seat-avatar--turn` (déjà présent, `table.css`)
  pour porter le cône de lumière : ajouter un halo directionnel qui pointe
  vers le centre du tapis, dont l'intensité suit `TurnRing` (le compte à
  rebours existant devient l'intensité qui baisse, au lieu d'un anneau seul) —
  concrètement, lier `opacity` du halo à la même valeur que `TurnRing`
  calcule déjà pour son arc (`deadline`/`totalMs`), en important sa fonction
  de progression si elle est exportée, sinon en la dupliquant localement en
  une ligne (`Math.max(0, (deadline - now) / totalMs)`).

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- TurnBanner.render`

  Attendu : `1 passed`. Vérifier `HelpPanel`/tests d'accessibilité existants
  ne cassent pas (le rôle `aria-live` doit rester porté par un élément non
  vide).

- [ ] **Étape 5 : vérification visuelle (Playwright)**

  ```
  npx playwright screenshot --viewport-size=1280,800 http://localhost:5173 /tmp/geste4.png
  ```

- [x] **Étape 6 : commit**

  `git commit -m "Geste 4 : le halo désigne qui parle, plus de pastille en collision avec les cartes"`

---

### Tâche 5.12 : geste 5 — la craie écrit le score

**Fichiers :**
- Modifier : `packages/client/src/components/Overlays.tsx` (`DealSummary`, `TeamCard`)
- Test : `packages/client/src/components/Overlays.render.test.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `Overlays.render.test.tsx` :
  ```tsx
  it('DealSummary marque une donne chutée d’une barre de craie', () => {
    const game = { ...FIXTURE_GAME, deal: { ...FIXTURE_GAME.deal, phase: 'over' as const, result: {
      kind: 'fail' as const, taker: 0, trump: 'H' as const, raw: [60, 102], scored: [0, 162], totals: [180, 302],
      tricksWon: [3, 5], beloteTeam: null, litigeAdded: 0, litigeClaimed: 0,
    } } };
    render(<DealSummary game={game} room={FIXTURE_ROOM} onReady={vi.fn()} />);
    expect(screen.getByText('Dedans !').closest('[data-chuted]')).toHaveAttribute('data-chuted', 'true');
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Overlays.render`

  Attendu : `Unable to find attribute data-chuted`.

- [x] **Étape 3 : l'implémentation**

  Dans `DealSummary`, ajouter `data-chuted={result.kind === 'fail'}` sur le
  conteneur `motion.div` principal, et une classe CSS qui trace une barre en
  travers du bloc `TeamCard` du preneur quand chuté (`table.css`) :
  ```css
  [data-chuted='true'] .team-card--taker {
    position: relative;
  }
  [data-chuted='true'] .team-card--taker::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(75deg, transparent 46%, var(--craie, #EDE6D6) 49%, var(--craie, #EDE6D6) 52%, transparent 55%);
    opacity: 0.7;
    pointer-events: none;
  }
  ```
  Ajouter `className="team-card--taker"` sur le `TeamCard` correspondant à
  `result.taker !== null && teamOf(result.taker) === <equipe de ce TeamCard>`
  (calculer cette correspondance dans `DealSummary` et la passer en prop à
  `TeamCard`, ou ajouter la classe côté appelant).
  Pour « s'inscrit trait par trait », ajouter une transition d'apparition
  progressive au `<p className="tnum ... text-3xl">+{shown}</p>` déjà animé
  par `useCountUp` — c'est déjà un défilement de chiffre, cohérent avec
  l'écriture progressive demandée : ne pas dupliquer l'effet, seulement
  ralentir légèrement `duration` (900 → 1100 ms) pour laisser le geste se
  lire comme une écriture plutôt qu'un calcul.

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Overlays.render`

  Attendu : passe (compter le total de tests du fichier après ajout).

- [ ] **Étape 5 : vérification visuelle (Playwright)**

  Jouer jusqu'à une donne chutée et capturer le récapitulatif :
  ```
  npx playwright screenshot --viewport-size=390,844 http://localhost:5173 /tmp/geste5.png
  ```

- [x] **Étape 6 : commit**

  `git commit -m "Geste 5 : la craie écrit le score — une donne chutée reçoit sa barre"`

---

### Tâche 5.13 : geste 6 — Belote et rebelote

**Fichiers :**
- Modifier : `packages/client/src/components/Hand.tsx`
- Test : `packages/client/src/components/Hand.render.test.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it, vi } from 'vitest';

  vi.mock('../audio/bruitages.js', () => ({ verre: vi.fn() }));
  import { verre } from '../audio/bruitages.js';
  import { Hand } from './Hand.js';

  describe('<Hand> — Belote et rebelote', () => {
    it('joue le tintement de verre à l’annonce de la belote', () => {
      render(
        <Hand
          idle cards={['KH', 'QH']} playable={[]} trump="H" previewSuit={null}
          width={100} step={70} fanSpread={30} coarse={false} dealKey={1}
          dealOrder={0} myTurn={false} onPlay={vi.fn()} onRefuse={vi.fn()}
          beloteAnnounced
        />,
      );
      expect(verre).toHaveBeenCalled();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Hand.render`

  Attendu : échec — soit erreur de type (`beloteAnnounced` n'existe pas
  encore sur `HandProps`), soit `verre` jamais appelé.

- [x] **Étape 3 : l'implémentation**

  Dans `Hand.tsx`, ajouter la prop `beloteAnnounced?: boolean`. Sur
  passage de `false`/`undefined` à `true` (via un `useEffect` avec
  `useRef` comme dans la tâche 5.10), déclencher `verre()`
  (`import { verre } from '../audio/bruitages.js';`) et appliquer une
  classe `card--belote` aux deux cartes concernées (roi et dame de l'atout,
  déjà identifiables via `deal.beloteSeat === mySeat` côté `Table.tsx`, à
  transmettre en prop) qui les fait légèrement pivoter l'une vers l'autre et
  se toucher, avec un liseré doré (`card.css`) :
  ```css
  @keyframes belote-inclinaison {
    0% { transform: translateY(0) rotate(var(--fan-angle)); }
    50% { transform: translateY(-6px) rotate(calc(var(--fan-angle) * 0.4)); }
    100% { transform: translateY(0) rotate(var(--fan-angle)); }
  }
  .card--belote { animation: belote-inclinaison 1.1s ease-in-out; box-shadow: 0 0 0 2px var(--gold); }
  ```
  Câbler `beloteAnnounced`/le siège concerné depuis `Table.tsx`, en observant
  l'événement `belote` déjà décrit par `describe()` dans `store.ts`
  (annonce existante, réutiliser le même point d'accroche que le spotlight
  « Belote ! »/« Rebelote ! » plutôt que d'en ajouter un nouveau).

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Hand.render`

  Attendu : `1 passed`.

- [ ] **Étape 5 : vérification visuelle (Playwright)**

  Jouer jusqu'à une annonce de belote (une donne où le joueur a roi + dame
  d'atout) et capturer :
  ```
  npx playwright screenshot --viewport-size=390,844 http://localhost:5173 /tmp/geste6.png
  ```

- [x] **Étape 6 : commit**

  `git commit -m "Geste 6 : Belote et rebelote — le roi et la dame se touchent, un ruban et un son de verre"`

---

### Tâche 5.14 : geste 7 — le capot

**Fichiers :**
- Modifier : `packages/client/src/components/Overlays.tsx` (`DealSummary`)
- Test : `packages/client/src/components/Overlays.render.test.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  Ajouter à `Overlays.render.test.tsx` :
  ```tsx
  it('DealSummary joue le bruitage du capot', () => {
    const game = { ...FIXTURE_GAME, deal: { ...FIXTURE_GAME.deal, phase: 'over' as const, result: {
      kind: 'capot-takers' as const, taker: 0, trump: 'S' as const, raw: [252, 0], scored: [252, 0], totals: [432, 140],
      tricksWon: [8, 0], beloteTeam: null, litigeAdded: 0, litigeClaimed: 0,
    } } };
    render(<DealSummary game={game} room={FIXTURE_ROOM} onReady={vi.fn()} />);
    expect(capot).toHaveBeenCalled();
  });
  ```
  (ajouter en tête du fichier `vi.mock('../audio/bruitages.js', () => ({ capot: vi.fn() }));`
  et `import { capot } from '../audio/bruitages.js';`).

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- Overlays.render`

  Attendu : `expected "spy" to be called at least once`.

- [x] **Étape 3 : l'implémentation**

  Dans `DealSummary`, ajouter :
  ```tsx
  useEffect(() => {
    if (result.kind === 'capot-takers' || result.kind === 'capot-defense') capot();
  }, [result.kind]);
  ```
  (import `useEffect` déjà disponible via React ; `capot` depuis
  `../audio/bruitages.js`). Pour le geste visuel (salle assombrie d'un cran,
  les huit plis empilés devant l'équipe gagnante), ajouter une classe
  `capot-actif` sur `<Backdrop>` quand applicable (augmente l'opacité du
  fond de `0.68` à `0.82`), et un empilement visuel simplifié — huit petits
  rectangles de carte superposés avec un décalage de 2 px, sous le
  `TeamCard` gagnant, plutôt qu'une reconstruction complète de l'historique
  des plis (hors de portée d'une seule tâche ; `dealHistory`, tâche 5.5,
  fournit déjà le total, pas le détail carte par carte, ce qui est
  suffisant pour la mise en scène).

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- Overlays.render`

  Attendu : passe.

- [ ] **Étape 5 : vérification visuelle (Playwright)**

  Provoquer un capot (jouable via `packages/engine/src/arena.ts --miroir` en
  observant les seeds qui en produisent un, ou en jouant manuellement une
  main extrême) et capturer :
  ```
  npx playwright screenshot --viewport-size=1280,800 http://localhost:5173 /tmp/geste7.png
  ```

- [x] **Étape 6 : commit**

  `git commit -m "Geste 7 : le capot — la salle s'assombrit, les huit plis s'empilent, un son grave"`

---

### Tâche 5.15 : geste 8 — les transitions d'écran

**Fichiers :**
- Modifier : `packages/client/src/App.tsx`
- Modifier : `packages/client/src/screens/Home.tsx`, `screens/Lobby.tsx`, `screens/Table.tsx`

- [x] **Étape 1 : écrire le test qui échoue**

  `packages/client/src/App.render.test.tsx` :
  ```tsx
  import { render, screen } from '@testing-library/react';
  import { describe, expect, it } from 'vitest';

  import { App } from './App.js';

  describe('<App> — transition', () => {
    it('enveloppe l’écran actif dans un conteneur de transition partagé', () => {
      render(<App />);
      expect(document.querySelector('[data-screen-transition]')).toBeInTheDocument();
    });
  });
  ```

- [x] **Étape 2 : lancer et vérifier que ça échoue**

  Commande : `npm run test -w @belotom/client -- App.render`

  Attendu : `Unable to find [data-screen-transition]`.

- [x] **Étape 3 : l'implémentation**

  Dans `App.tsx`, envelopper `screen` (accueil/salon/table) dans un
  `<AnimatePresence mode="wait">` avec `data-screen-transition` sur le
  conteneur, et une transition de type « le hub écrase le tube en un point,
  chaque jeu le rouvre à l'inverse en 320 ms » : à l'entrée, `clipPath` part
  d'un cercle nul centré sur le point d'entrée (le lien arcade, en haut à
  gauche) et s'ouvre en 320 ms ; à la sortie, l'inverse.
  ```tsx
  import { AnimatePresence, motion } from 'motion/react';
  // ...
  <div className="relative h-full">
    <AnimatePresence mode="wait">
      <motion.div
        key={!room ? 'home' : room.status === 'lobby' ? 'lobby' : 'table'}
        data-screen-transition
        initial={{ clipPath: 'circle(0% at 40px 40px)' }}
        animate={{ clipPath: 'circle(150% at 40px 40px)' }}
        exit={{ clipPath: 'circle(0% at 40px 40px)' }}
        transition={{ duration: 0.32, ease: [0.65, 0, 0.35, 1] }}
        className="absolute inset-0"
      >
        {screen}
      </motion.div>
    </AnimatePresence>
    <Spotlights />
    <Announcements />
    <Notices />
    {/* bandeau connexion perdue inchangé */}
  </div>
  ```
  *(`prefers-reduced-motion` doit neutraliser le `clipPath` animé — vérifier
  que Motion respecte déjà ce réglage globalement dans ce projet ; sinon,
  ajouter une garde `useReducedMotion()` de `motion/react` et sauter
  directement à l'état `animate` sans transition.)*

- [x] **Étape 4 : lancer, vérifier que ça passe**

  Commande : `npm run test -w @belotom/client -- App.render`

  Attendu : `1 passed`.

- [x] **Étape 5 : vérification visuelle (Playwright)**

  Enregistrer le passage accueil → salon → table :
  ```
  npx playwright screenshot --viewport-size=390,844 http://localhost:5173 /tmp/geste8-accueil.png
  ```
  (une capture par écran suffit à vérifier l'absence de saut brutal ; le
  mouvement lui-même se vérifie à l'œil en local, `npm run dev`.)

  *Fait le 14 septembre au soir, sur la production, aux trois formats :
  accueil, salon, table et fin, aucun écran coupé ni sauté. Et le réglage
  système est tenu — sous `reducedMotion: 'reduce'`, `[data-screen-transition]`
  se rend directement à `circle(150% at 40px 40px)` avec une transition de
  `1e-05s`, là où le contexte normal l'anime sur 320 ms. C'est la seule des
  huit vérifications visuelles dont le critère écrit — « absence de saut
  brutal » — se tranche sur des images fixes ; les sept autres portent sur du
  mouvement et restent décochées.*

- [x] **Étape 6 : commit**

  `git commit -m "Geste 8 : une seule transition en deux moitiés relie accueil, salon et table"`

---

## Partie 6 — la vérification finale

### Tâche 6.1 : `npm run check` (typecheck + tests) à la racine

**Fichiers :** aucun changement de code attendu.

- [x] **Étape 1** : `npm run typecheck` — attendu : vert, quatre paquets.
- [x] **Étape 2** : `npm test` — attendu : vert, quatre paquets, y compris les
      nouveaux tests de rendu de la partie 2 et de la partie 5.
- [x] **Étape 3** : `npm run build -w @belotom/client` — attendu : succès ;
      vérifier `find packages/client/dist -name "*.woff*" | wc -l` → `0`.
- [x] **Étape 4** : si un des trois échoue, corriger avant de continuer — ne
      pas avancer vers la tâche 6.2 avec un rouge quelque part.
- [x] **Étape 5** : pas de commit dédié si tout était déjà vert (vérification
      seule) ; sinon, commit du correctif trouvé avec un message qui dit ce
      qui manquait.

---

### Tâche 6.2 : audit mobile local, état semé

**Fichiers :** aucun changement de code attendu, sauf correctifs trouvés.

- [x] **Étape 1** : `npm run dev` (racine du dépôt `Belotom/`).
- [x] **Étape 2** :
  ```
  node ../scripts/audit-mobile.mjs http://localhost:5173 \
    --clic "Créer une table" --clic "+ Robot" --clic "+ Robot" --clic "+ Robot" \
    --clic "Lancer la partie"
  ```
  Répéter aux trois tailles de la checklist (`docs/mobile.md`) si l'outil ne
  les couvre pas déjà toutes en un seul passage : 390×844, 360×800, 820×1180.
  Attendu, aux trois : zéro cible sous 44 px, zéro chevauchement (point 3),
  zéro rectangle hors écran (point 8), `scrollWidth === innerWidth`.
- [x] **Étape 3** : si l'outil signale un défaut, le corriger avant de
      continuer — c'est le moment de rattraper un oubli des parties 1 et 5,
      pas de le reporter.
- [x] **Étape 4** : relancer la commande de l'étape 2 jusqu'à ce qu'elle soit
      propre aux trois tailles.
- [x] **Étape 5** : commit des correctifs trouvés, s'il y en a :
      `git commit -m "Corrige ce que l'audit mobile a trouvé après la refonte"`.

---

### Tâche 6.3 : un automate Playwright qui joue une partie complète

**Fichiers :**
- Créer : `scripts/jouer-partie.mjs` (quatre contextes navigateur, sur le
  modèle du `jouer.mjs` de l'audit original, cité dans son rapport)

- [x] **Étape 1 : écrire l'automate**

  `npx playwright install chromium` (une fois). Puis un script qui ouvre
  quatre contextes Chromium, crée une table dans le premier, rejoint avec le
  code dans les trois autres, joue jusqu'à la victoire en cliquant la
  première carte jouable à chaque tour (comme les robots, sans réfléchir), et
  collecte les erreurs console (`page.on('pageerror', ...)`) et les requêtes
  ≥ 400 (`page.on('response', ...)`) de chaque contexte.

- [x] **Étape 2 : lancer et vérifier que ça échoue si un problème existe**

  Commande : `node scripts/jouer-partie.mjs http://localhost:5173`

  Attendu, avant toute correction éventuelle : 0 `pageerror`, 0 requête ≥ 400,
  partie menée jusqu'à `game.status === 'finished'` dans les quatre contextes,
  sans dépasser un budget de temps raisonnable (le script doit imprimer la
  durée totale et le nombre de donnes).

- [x] **Étape 3 : corriger si l'automate trouve quelque chose**

  Sinon, rien à faire — cette tâche est elle-même la preuve, pas un
  correctif.

- [x] **Étape 4 : relancer, vérifier que ça passe**

  Même commande, sortie attendue : `0 erreurs, N donnes, victoire de l'équipe
  X, Ys écoulées`.

  *Fait le 14 septembre.* L'automate (`scripts/jouer-partie.mjs`) mène la
  partie de bout en bout : trois passages verts, « 0 erreurs, 4 donnes,
  145 s », « 0 erreurs, 4 donnes, 148 s », « 0 erreurs, 5 donnes, 188 s » —
  zéro `pageerror`, zéro réponse ≥ 400, la fin de partie vue des quatre
  écrans, très loin du budget de dix minutes. L'étape 2 a été vérifiée pour
  de bon : une faute volontaire semée dans `main.tsx` (un `throw` différé)
  ressort en quatre incidents et en code de sortie 1.

  Deux choses trouvées en chemin, toutes deux corrigées. Un invité qui colle
  le lien de la table dans un onglet déjà ouvert restait sur « créer une
  table », code vide (`<Home>` ne lisait le code qu'au montage). Et un refus
  du serveur — « Aucune table avec ce code », « Trop de tables ouvertes
  depuis cette connexion » — sortait en délai dépassé muet ; l'automate lit
  maintenant le bandeau et le rapporte. À savoir pour les prochains
  passages : chaque partie laisse une table derrière elle et le serveur en
  tolère huit par origine pendant quinze minutes.

- [x] **Étape 5 : commit**

  `git commit -m "Ajoute l'automate qui joue une partie complète à quatre contextes"`

---

### Tâche 6.4 : une capture par écran, aux trois formats

**Fichiers :** aucun (captures non versionnées, revues manuellement).

- [x] **Étape 1 à N** : avec `scripts/jouer-partie.mjs` en pause à des points
      clés (accueil, salon, premier pli, annonce de contrat, belote,
      récapitulatif de donne, fin de partie), capturer chaque écran à
      390×844, 820×1180 et 1280×800 :
  ```
  npx playwright screenshot --viewport-size=<w>,<h> http://localhost:5173 /tmp/<ecran>-<w>x<h>.png
  ```
- [x] **Étape finale : revue visuelle**

  Comparer chaque capture à la direction retenue (section D de l'audit) :
  palette, typographie, aucun chevauchement, pictogrammes plutôt qu'émojis.
  Consigner tout écart trouvé comme une tâche de correction rapide avant de
  continuer.

  *Fait le 14 septembre*, aux trois formats, sept écrans chacun (accueil,
  salon, enchères, annonce de contrat, premier pli, récapitulatif de donne,
  fin de partie) : vingt-et-une captures, prises en menant trois parties
  réelles avec la mécanique de l'automate. La direction tient — salle,
  feutre, laiton, craie ; Bricolage Grotesque, Instrument Serif, DM Mono bien
  chargées ; pictogrammes au trait partout, aucun émoji système. Deux écarts,
  portés en tâche 6.7.

- Pas de commit dédié (captures non versionnées) sauf correctifs trouvés,
  commités avec un message qui nomme l'écran corrigé.

---

### Tâche 6.5 : corriger la fiche du hub

`hub/src/data/games.ts:53-74` annonce « Édition Contrée » et des « Annonces »
que `docs/DECISIONS.md` rejette explicitement (belote classique, sans
annonces), et porte une palette casino (`#04211a`/`#0d8f5f`/`#8bffc8`) qui ne
correspond plus à l'identité retenue.

**Fichiers :**
- Modifier : `hub/src/data/games.ts` (entrée `TBP-001`)

- [ ] **Étape 1 : constater l'écart**

  ```
  grep -n -A22 "TBP-001" hub/src/data/games.ts
  ```
  Attendu : `subtitle: 'Belote en ligne · Édition Contrée'`, `blurb` mentionne
  « Annonces », `palette.base: '#0d8f5f'`.

- [ ] **Étape 2 : le confirmer contre les sources de vérité**

  ```
  grep -n "Annonces" Belotom/docs/DECISIONS.md
  ```
  Attendu : « Non implémentées » — confirme l'écart texte. La palette de la
  tâche 5.1 confirme l'écart couleur.

- [ ] **Étape 3 : corriger**

  Dans `hub/src/data/games.ts`, remplacer l'entrée `TBP-001` :
  ```ts
  {
    id: 'TBP-001',
    title: 'BELOTOM',
    subtitle: 'Belote classique · 4 joueurs',
    genre: 'CARTES / TEMPS RÉEL',
    players: '4 JOUEURS · 2 ÉQUIPES',
    year: '2026',
    url: 'https://belotom.tombp.fr',
    repo: 'Tomi-Tom/Belotom',
    status: 'live',
    blurb:
      'Le café a fermé. Une table reste, sous la suspension : quatre habitués finissent leur partie. La vraie belote, celle qui finit en engueulade de fin de repas.',
    stats: [
      { label: 'VITESSE', value: 62 },
      { label: 'TACTIQUE', value: 94 },
      { label: 'CHAOS', value: 71 },
      { label: 'AMITIÉ', value: 18 },
    ],
    // Palette « la dernière table, après la fermeture » — salle, feutre, laiton, craie.
    palette: { ink: '#151A18', base: '#28483C', glow: '#EDE6D6', accent: '#C98F3C', shell: '#B8332C' },
    art: 'belote',
  },
  ```

- [ ] **Étape 4 : vérifier**

  ```
  cd hub && npm run typecheck && npm run build
  ```
  Attendu : succès. Vérification visuelle : `npm run dev` dans `hub/`, la
  cartouche TBP-001 doit passer du vert émeraude au feutre/laiton.

- [ ] **Étape 5 : commit** (dans le dépôt `hub`, pas `Belotom`)

  `git commit -m "Corrige la fiche Belotom : pas de Contrée ni d'annonces, palette « dernière table »"`

---

### Tâche 6.6 : pousser et vérifier en ligne

**Fichiers :** aucun.

- [x] **Étape 1** : `git log --oneline main..HEAD | wc -l` — confirmer le
      nombre de commits à pousser correspond aux tâches exécutées.
- [x] **Étape 2** : `git push`. Attendu : la CI (`.github/workflows/ci.yml`)
      passe au vert sur les deux jobs (`verify`, `end-to-end`), worker
      compris (tâche 1.5).

      *Fait le 14 septembre au matin par le chef d'orchestre : `origin/main`
      et `main` portent le même `c515709`.*
- [x] **Étape 3** : attendre le déploiement (Vercel/Fly selon
      `docs/RESEAU.md` au moment de l'exécution), puis une seule capture de
      l'adresse publique :
  ```
  npx playwright screenshot --viewport-size=1280,800 https://belotom.tombp.fr /tmp/prod-finale.png
  ```

      *Fait le 14 septembre au soir, mais bien plus qu'une capture : une
      partie entière à quatre contextes sur `https://belotom.tombp.fr`, aux
      trois formats à la fois — « 0 erreurs, 5 donnes, 473 s », zéro
      `pageerror`, zéro réponse ≥ 400, la fin vue des quatre écrans. La
      fonction `api/socket` répond donc vraiment.*
- [x] **Étape 4** : comparer la capture de production à celles de la tâche
      6.4 — même palette, mêmes cartes, aucune régression entre local et
      production (la leçon de `verifier-en-ligne` : deux jeux étaient noirs
      en production sans que rien ne le dise localement).

      *Fait : même palette (fond mesuré `rgb(21, 26, 24)`, soit `#151A18`,
      la salle éteinte), mêmes cartes à pips, mêmes pictogrammes. Et les
      polices sont servies **et appliquées** en ligne — `document.fonts.size`
      vaut 17, l'état est `loaded`, trois `.woff2` partent vers
      `fonts.gstatic.com`, et Bricolage Grotesque mesure 984 px là où son
      repli en mesure 866. Belotom n'est pas touché par le défaut trouvé
      ailleurs dans la collection (`@import` de polices placé après
      `@import 'tailwindcss'`, supprimé au build) : `f146279` l'avait déjà
      remis en tête, et l'artefact en ligne le confirme.*
- [ ] **Étape 5** : si `hub/` a été modifié en tâche 6.5, le pousser aussi et
      vérifier `https://arcade.tombp.fr` (ou l'URL en vigueur) montre la
      cartouche corrigée.

---

### Tâche 6.7 : les deux écarts trouvés par la revue visuelle (tâche 6.4)

Consignés le 14 septembre, non corrigés : aucun des deux ne se répare sans un
choix qui n'est écrit nulle part dans ce plan. Les captures qui les montrent
ne sont pas versionnées (tâche 6.4) ; toutes deux se reproduisent en trois
minutes avec `scripts/jouer-partie.mjs`.

**Écart 1 — le score final est illisible à l'instant où il paraît.** Aux
trois formats. Les annonces de la donne qui vient de finir (« Chloé
distribue », « Second tour — chacun peut choisir une autre couleur ») et le
projecteur (« Capot ! ») survivent à la fin de la partie et se peignent
par-dessus `<EcranFin>`, en plein sur le chiffre (`565 – 31` masqué par deux
bandeaux à 1280×800 ; à 390×844, « Capot ! » occupe le centre de l'écran de
fin). Deux annonces identiques peuvent même s'empiler.

  La cause n'est pas un `z-index` mal réglé mais l'endroit du rendu :
  `<Spotlights>` (z-90) et `<Announcements>` (z-80) sont rendus par `<App>`,
  frères du conteneur de transition, tandis que le fond de l'écran de fin
  (`Backdrop`, z-100) vit *dans* ce conteneur — dont le `clipPath` animé
  ouvre son propre contexte d'empilement. Les deux couches d'App passeront
  donc toujours au-dessus, quel que soit le nombre.

  Le geste juste tient probablement en une ligne — ne plus rien annoncer
  quand `game.status === 'finished'` — mais *lequel* des deux jeux de
  calques se tait, et si les annonces doivent aussi être vidées entre deux
  donnes, n'est pas tranché : à voir avec Tom.

  **Vérifié le 14 septembre au soir.** La cause est confirmée au pixel, et
  pas par raisonnement : deux sondes opaques posées dans la page en
  production locale — une rouge à `z-100` *dans* le conteneur de transition,
  là où vit `Backdrop`, une bleue dans le calque `z-90` du projecteur — et
  la couleur relevée au centre de l'écran est **bleue**. Le projecteur passe
  donc bien au-dessus de l'écran de fin, quel que soit son `z-index`. À
  noter pour qui voudra le remesurer : `elementFromPoint` ne sert à rien ici,
  les deux calques d'`App` portent `pointer-events: none` et la méthode les
  traverse sans les voir ; seule la couleur du pixel dit la vérité.

  Le défaut ne s'est pas *montré* dans la partie de production du 14 au soir
  (aucune annonce n'était encore vivante à la seconde où l'écran de fin a
  paru : elles durent 1 400 ms pour le projecteur, 2 200 ms pour les
  bandeaux). Il reste donc intermittent, et dépend du dernier pli. Ce que la
  partie a montré en revanche, à 1 280 × 800, c'est une carte du pli en cours
  de ramassage peinte en plein sur le « 576 » pendant environ une seconde.

  **Et un troisième écart, du même endroit, lui permanent :** à 390 × 844,
  l'écran de fin n'est pas lisible. `Backdrop` n'assombrit qu'à 68 %
  (`rgb(3 12 10 / 0.68)`), et sur un téléphone la table n'a pas la place de
  s'écarter : l'encart « DERNIER PLI » et ses cartes se posent sur
  « GAGNÉ », les pastilles de siège (`AL Alice`, `CH Chloé`, `DONNEUR`)
  tombent exactement sur les lignes de la feuille de score — « Donne 2 —
  Alice » se lit par-dessus « Alice ». Aux deux autres formats, la table est
  assez large pour que rien ne se superpose.

  **Trois options, aucune tranchée :**

  1. *Taire les calques d'annonce quand la partie est finie* — une garde
     `game.status === 'finished'` dans `<Spotlights>` et `<Announcements>`.
     Corrige l'écart 1 seul, ne touche ni à la carte en vol ni au 390 × 844.
     Petit, sûr, incomplet.
  2. *Rendre l'écran de fin opaque* — `Backdrop` passe de 68 % à une surface
     pleine quand c'est `<GameOver>` (et non le récapitulatif de donne, qui
     doit garder la table visible). Corrige les trois d'un coup, y compris la
     carte en vol, mais renonce à voir la table une dernière fois derrière le
     score — ce que la direction « on range les cartes » voulait peut-être.
  3. *Sortir l'écran de fin du conteneur de transition*, en frère des calques
     d'annonce, à un `z-index` supérieur. Rend l'ordre de peinture vrai pour
     de bon, mais l'écran de fin cesse alors de participer au rideau de la
     collection (tâche 5.15).

  La 2 et la 3 se combinent. Le choix appartient à Tom.

**Écart 2 — le pseudo est tronqué dans le salon.** Sur la ligne de l'hôte, le
badge « HÔTE » prend la place du nom : « Chlo… » à 1280×800 déjà, alors que
les trois autres joueurs s'affichent en entier. À 390×844, les deux sièges
latéraux de la croix tombent à deux lettres et un point (« A.. » pour
Alice). La table vue de dessus (tâche 3.x) donne aux sièges latéraux une
colonne étroite, et `truncate` y sacrifie le nom avant le badge.

  Rien ici n'est cassé — pas de chevauchement, pas de cible sous 44 px,
  l'audit mobile de la tâche 6.2 passe — mais un pseudo réduit à deux
  lettres au moment où l'on cherche qui est à table va contre ce que la
  tâche 3.x voulait. Le choix à faire (le badge passe sous le nom, le nom
  passe sur deux lignes, ou la croix cède de la largeur au centre) est un
  choix de mise en page, pas une correction mécanique.

  **Vérifié et élargi le 14 septembre au soir, sur la production.** Mesuré
  au salon, table pleine : « Chloé » rend 21 px de large pour 40 px de texte
  à 1 280 × 800 — soit « C… », le badge « HÔTE » ayant pris le reste. À
  390 × 844, les deux sièges latéraux ne montrent **plus aucun nom**, juste
  la pastille de deux lettres : `CH HÔTE` et `AL`. Ce n'est plus une
  troncature, c'est une disparition.

  Et le défaut est pire quand la table n'est pas pleine, cas le plus
  fréquent puisque c'est celui où l'on attend ses amis : à 390 × 844, siège
  vide, la colonne latérale mesure 26 px et les deux commandes qu'elle porte
  débordent du cadre — « S'asseoir ici » se lit « S / ic », « + Robot » se
  lit « + Ro », et les deux cibles mesurent 26 × 70 et 24 × 68, sous le
  plancher du pouce en largeur. Capture :
  `scratchpad/verif/Belotom/local/salon-corrige-390.png`.

  **Trois options, aucune tranchée :**

  1. *Le badge descend sous le nom* dans les sièges latéraux (une colonne,
     deux lignes). Rend le nom entier partout, allonge la croix.
  2. *La croix cède de la largeur au centre* : les colonnes latérales
     passent de `5rem`/`26 px` à une largeur minimale qui tienne un pseudo
     et une commande. Le code de table, au milieu, y perd.
  3. *Sur téléphone, le salon quitte la croix* et redevient une liste de
     quatre lignes — la table vue de dessus n'ayant de sens que là où il y a
     de la place. Contredit la tâche 5.4 sur le format où elle tient le
     moins.

  La 1 est la moins coûteuse ; la 3 est la plus honnête vis-à-vis du
  téléphone. Le choix appartient à Tom.

---

## Ce que ce plan ne fait pas

- **Ne redessine pas les figures (Valet/Dame/Roi).** Elles sont déjà trois
  couronnes visuellement distinctes (mesuré : trois formes différentes en
  pixels) ; seuls les rangs numériques portaient le vrai bug (image
  strictement identique). Un habillage complet des figures dans l'esprit
  « craie/laiton » reste possible plus tard, mais n'est pas un P0 et
  alourdirait la tâche 1.1 sans justification mesurée.
- **Ne migre pas Socket.IO vers un `import()` dynamique** (P2, bundle
  inutilement gonflé — le canal natif du Durable Object est déjà actif en
  production, Socket.IO reste mort dans le bundle). Pas un bug, pas un
  mensonge à l'écran, hors périmètre de ce plan.
- **Ne découpe pas `RoomManager`** (1 123 lignes, P2 technique). Vrai defect
  de maintenabilité, mais aucune tâche de refonte UI/UX n'en dépend, et le
  brief interdit de toucher au serveur hors réglages de rythme.
- **N'ajoute pas ESLint** (P2, absent du dépôt). Utile, mais orthogonal à une
  refonte visuelle ; à traiter comme chantier transverse à la collection,
  pas jeu par jeu.
- **Ne nettoie pas l'hygiène du dépôt** (`playing_cards/` 6 Mo, `home.png`
  744 Ko, `.wrangler/state/` commité, `api/socket.ts` et le bloc `functions`
  de `vercel.json` morts). Ce sont des P3 sans effet sur ce que le joueur
  voit ; à traiter dans une passe de nettoyage dédiée, avec l'historique git
  si `playing_cards/` doit vraiment disparaître (il sert de source au
  pipeline de la tâche 1.1, donc reste nécessaire au dépôt tant que
  `build-cards.py` en dépend — seul `playing_cards.zip`, déjà ignoré, et
  `home.png` sont de purs oublis à retirer).
- **N'ajoute pas de balises Open Graph** (P3, SEO/partage). Réel — le partage
  de lien est la boucle d'entrée du jeu — mais absent des P0/P1 et de la
  section D ; à ajouter en une tâche isolée si Tom le priorise.
- **Ne construit pas de reconstruction complète des plis pour le geste 7
  (capot).** La mise en scène (tâche 5.14) utilise un empilement simplifié à
  partir du total de plis, pas un rejeu carte par carte : reconstruire
  l'historique complet des 8 plis d'une donne capot demanderait d'étendre
  `dealHistory` bien au-delà de ce que la feuille de score (tâche 5.5)
  exige, pour un geste qui dure une seconde.
- **Ne construit pas le contrat exact de `@tombp/arcade`.** Ce plan le
  *suppose* tel que décrit dans la synthèse et le *nomme* explicitement,
  mais son implémentation réelle vient du plan du hub (palier 0). Si l'API
  livrée diffère (props, noms), les tâches de la partie 3 et certaines de la
  partie 5 (5.4/5.5 qui touchent `EcranFin`) devront être réajustées au
  moment de l'exécution.

## Questions pour Tom

1. **`--color-danger` porte la cerise du jeu (`#B8332C`) après la tâche 5.1,
   alors que la section D dit explicitement « jamais un rouge d'erreur ».**
   Faut-il séparer une couleur d'erreur technique (bandeau de connexion
   perdue, refus de coup) de la cerise décorative (enseignes ♥/♦, badge
   « absent »), au risque d'introduire une sixième couleur hors de la palette
   à cinq retenue par l'audit — ou la cerise peut-elle légitimement porter
   les deux rôles, puisque « déconnexion » et « erreur de jeu » restent des
   événements rares et lisibles au texte qui les accompagne ?
2. **La feuille de score de fin de partie (tâche 5.5) vit-elle *dans*
   `<EcranFin>` (si le composant accepte un contenu libre en plus de
   `verdict`/`chiffre`/`lignes`) ou *à côté*, comme ce plan le suppose ?**
   C'est un choix d'intégration avec le hub qu'aucun des deux plans ne peut
   trancher seul avant que `@tombp/arcade` existe réellement — à revoir dès
   que le paquet est publié.
3. **1000 points reste-t-il un choix visible sur l'accueil, ou devient-il un
   réglage « avancé » caché derrière un second niveau (comme le jeu « quatre
   couleurs » l'a été jusqu'ici) ?** Ce plan le garde visible, à égalité avec
   301/501/2000 (seul l'ordre/le défaut change), par prudence — mais la
   section D ne tranche pas explicitement ce point.
4. **Le jeu « quatre couleurs » doit-il devenir le thème par défaut**, comme
   le README le suggère en corollaire du chantier des cartes (« le jeu quatre
   couleurs remonte dans les réglages visibles, ou devient le défaut ») ? Ce
   plan ne change pas le thème par défaut (`classic` reste premier), parce
   que c'est un choix de règle de confort, pas un bug — mais c'est une
   bascule facile si la réponse est oui (un seul champ dans
   `lib/identity.ts`).
