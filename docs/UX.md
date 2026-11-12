# Belotom — Direction artistique & spécification d'animation

> Cible technique : React 18 + TypeScript + Tailwind CSS 3.4 + `motion/react` (Framer Motion 11+).
> Ce document est une spec d'implémentation. Toutes les valeurs sont normatives : si un chiffre
> n'est pas repris tel quel dans le code, c'est un écart à justifier.

---

## 0. Constats sur les assets (mesurés, pas supposés)

Mesures faites sur `playing_cards/white/*.png` :

| Fait mesuré | Valeur | Conséquence design |
|---|---|---|
| Dimensions | 655 × 930 px | ratio **0.7043** → `height = width × 1.4199` |
| Rayon des coins transparents | 52 px | **7.94 % de la largeur** → `--r-card: calc(var(--card-w) * 0.079)` |
| Couleur d'encre unique | `#FF5555` (255,85,85) | recolorable par simple remap 1 canal |
| Corps de carte (`white/`) | `#FFFFFF` opaque | on n'utilise **que** `white/`, jamais `black/` |
| Corps de carte (`black/`) | `#4D4D4D` | inutile : le dos est fait en CSS |
| Bbox de l'index coin haut-gauche | x 2.1 %→21.8 %, y 4.3 %→24.5 % | bande minimale visible d'une carte en éventail |

**Trois défauts d'assets à traiter au build :**

1. `white/Heats_6_white.png` — faute de frappe (`Heats` au lieu de `Hearts`). Sans impact : la belote
   n'utilise pas le 6. À ignorer par le filtre de rangs.
2. `black/g3771.png` — fichier parasite d'export Inkscape. À exclure.
3. **`white/Pikes_Jack_white.png` a un index bas-droite ♥ au lieu de ♠.** Bug réel, vérifié par
   comparaison avec `Clovers_Jack`. Réglé gratuitement par la décision ci-dessous.

**Décision structurante — les index de coin sont redessinés en CSS.**
Raisons, dans l'ordre d'importance :

- **Les 4 valets sont graphiquement identiques** (même couronne centrale) ; idem, le 10 est un losange
  concentrique, pas 10 pips. **L'illustration centrale n'identifie ni le rang ni la couleur.**
  L'index de coin est donc l'unique source de vérité, et il ne mesure que ~20 % de la largeur.
- À `--card-w: 112px`, le glyphe de rang natif fait ~14 px de haut. Insuffisant.
- Un index HTML permet : taille indépendante de l'échelle de la carte, mode daltonien (lettre de
  couleur), mise en avant de l'atout, et correction du bug ♠/♥ sans retoucher l'asset.

Le build peint donc en blanc les deux zones d'index natives — TL `x[0,24%] y[0,27%]`,
BR `x[76%,100%] y[73%,100%]` (uniquement là où `alpha > 0`, pour préserver les coins ronds) — et le
composant `<Card>` superpose `.card__index` en HTML.

### 0.1 Pipeline de build des assets (`scripts/build-cards.ts`, `sharp`)

```
1. Filtrer : suits ∈ {Pikes→♠, Clovers→♣, Hearts→♥, Tiles→♦}
             ranks ∈ {7,8,9,10,Jack,Queen,King,A}          → 32 fichiers
2. Recolorer l'encre, en préservant l'antialiasing :
     t = clamp((255 - min(R,G,B)) / 170, 0, 1)      // 170 = 255 - 85
     out.rgb = mix(#FFFFFF, suitColor, t)           // out.a = in.a
   suitColor = --suit-red #D8332F pour ♥♦ | --suit-black #1A1F23 pour ♠♣
3. Effacer les index natifs (2 rects blancs, masqués par l'alpha source)
4. Redimensionner : w=224 (@2x de 112) et w=160 (@2x de 80)
5. Émettre AVIF q60 + WebP q82
6. Packer une planche 8 colonnes (rangs) × 4 lignes (couleurs) → 1792 × 1272
   ordre colonnes : 7 8 9 10 J Q K A     ordre lignes : ♠ ♥ ♦ ♣
```

Rendu d'une face (une seule requête réseau pour les 32 cartes) :

```html
<i class="card__face"
   style="--col:4; --row:1"
   aria-hidden="true"></i>
```
```css
.card__face{
  position:absolute; inset:0; border-radius:inherit;
  background-image:image-set(url(/cards.avif) type("image/avif"),
                             url(/cards.webp) type("image/webp"));
  background-size:800% 400%;
  background-position: calc(var(--col) * -100% / 7) calc(var(--row) * -100% / 3);
}
```

Poids cible de la planche : **< 180 Ko en AVIF**. Préchargée via
`<link rel="preload" as="image" href="/cards.avif" fetchpriority="high">` dans le `<head>`.

---

## 1. Parti pris artistique

**« Table de club, pas casino Vegas. »** Feutre vert profond légèrement désaturé, boiserie sombre,
typographie géométrique contemporaine, aucun skeuomorphisme criard (pas de reflets dorés animés, pas
de particules). L'énergie visuelle vient **du mouvement des cartes**, pas de la décoration.

Trois règles non négociables :

1. **La carte est l'unité d'attention.** Tout le reste (HUD, panneaux, avatars) est au maximum à 62 %
   de luminosité du blanc de carte. Rien ne doit rivaliser avec une carte posée.
2. **Aucune information de jeu n'est éphémère.** Dernier pli, preneur, atout, scores, points du pli :
   toujours à l'écran, jamais dans un toast qui disparaît.
3. **Aucune rotation supérieure à ±16° sur une carte lisible.** Les cartes du pli sont *orientées vers*
   leur joueur par leur **décalage** et un **liseré de couleur d'équipe**, pas par une rotation à
   90°/180° qui obligerait à lire à l'envers. (Un réglage « cartes pivotées vers les joueurs » existe
   pour les puristes, désactivé par défaut.)

---

## 2. Design system

### 2.1 Tokens couleur (`src/styles/tokens.css`)

```css
:root{
  /* ── Feutre & table ───────────────────────────────────────── */
  --felt-900:#06211C;  --felt-800:#0A2E27;  --felt-700:#0E3A31;
  --felt-600:#14483D;  --felt-500:#1B5A4B;
  --rail-900:#211510;  --rail-700:#33221A;  --rail-line:#6B4A31;

  /* ── Surfaces HUD (panneaux, cartouches) ──────────────────── */
  --surface-1:#0D1614;  --surface-2:#141F1C;  --surface-3:#1C2A26;
  --surface-glass:rgba(9,20,17,.72);          /* + backdrop-filter:blur(14px) */
  --border-subtle:rgba(255,255,255,.09);
  --border-strong:rgba(255,255,255,.18);

  /* ── Texte ────────────────────────────────────────────────── */
  --text-hi:#F4F7F5;   /* 15.2:1 sur --surface-1 */
  --text-mid:#B7C4BF;  /*  8.1:1 */
  --text-lo:#7E8F89;   /*  4.2:1 → interdit sous 13px */
  --text-inv:#08120F;

  /* ── Équipes ──────────────────────────────────────────────── */
  --team-us:#F2A93B;        --team-us-soft:rgba(242,169,59,.16);
  --team-us-deep:#7A5518;
  --team-them:#58B6F0;      --team-them-soft:rgba(88,182,240,.16);
  --team-them-deep:#1D4A66;

  /* ── Couleurs de cartes ───────────────────────────────────── */
  --suit-red:#D8332F;       /* 4.83:1 sur blanc */
  --suit-black:#1A1F23;     /* 15.9:1 sur blanc */

  /* ── Accents & états ──────────────────────────────────────── */
  --gold:#C9A227;           --gold-soft:rgba(201,162,39,.22);
  --ok:#3FBF8F;             --warn:#E8A13A;          --danger:#E0504A;
  --playable:#3FBF8F;       --playable-glow:rgba(63,191,143,.55);

  /* ── Rayons ───────────────────────────────────────────────── */
  --r-xs:4px; --r-sm:8px; --r-md:12px; --r-lg:18px; --r-xl:26px; --r-full:999px;
  --r-card:calc(var(--card-w) * 0.079);   /* mesuré sur l'asset */

  /* ── Ombres ───────────────────────────────────────────────── */
  --shadow-card:0 1px 2px rgba(4,12,10,.28), 0 6px 14px -6px rgba(4,12,10,.45);
  --shadow-card-lift:0 6px 10px rgba(4,12,10,.30), 0 22px 40px -12px rgba(4,12,10,.62);
  --shadow-flight:0 28px 52px -14px rgba(0,0,0,.62);
  --shadow-panel:0 2px 4px rgba(0,0,0,.25), 0 18px 40px -20px rgba(0,0,0,.7);
  --shadow-felt-inset:inset 0 0 140px rgba(0,0,0,.55);
}
```

Fond de table (un seul élément, peint une fois, jamais animé) :

```css
.felt{
  background:
    radial-gradient(120% 82% at 50% 34%, var(--felt-500) 0%, var(--felt-700) 42%,
                    var(--felt-800) 72%, var(--felt-900) 100%),
    var(--felt-700);
  box-shadow:var(--shadow-felt-inset);
}
.felt::after{ /* grain feutre — statique, opacity 0.05, jamais animé */
  content:""; position:absolute; inset:0; pointer-events:none; opacity:.05;
  background-image:url("data:image/svg+xml,…feTurbulence baseFrequency='0.9'…");
  mix-blend-mode:overlay;
}
```

### 2.2 Typographie

| Rôle | Police | Justification |
|---|---|---|
| Interface, titres, noms | **Outfit** (variable 300–800) | Grotesque géométrique : ses formes circulaires (o, e, a) répondent directement au vocabulaire graphique des illustrations de cartes (losanges, cœurs concentriques). Apertures ouvertes → lisible à 11 px sur fond sombre. Une seule ressource variable = 1 fichier. |
| Chiffres : scores, timers, compteurs, points | **JetBrains Mono** 400/700 | Chiffres **tabulaires** stricts : un score qui passe de 82 à 96 ne décale rien. Le `0` barré évite la confusion 0/O sur les compteurs. |

Chargement auto-hébergé (pas de requête Google, meilleur LCP) :
`@fontsource-variable/outfit` + `@fontsource/jetbrains-mono` (400, 700), `font-display: swap`.
Fallback : `system-ui, "Segoe UI", Roboto, sans-serif` / `ui-monospace, SFMono-Regular, monospace`.

Échelle (desktop / mobile) :

| Token | Taille | Poids | Interlettrage | Usage |
|---|---|---|---|---|
| `display-l` | 40 / 28 px | 700 | -0.02em | Titre accueil, « Partie terminée » |
| `display-m` | 28 / 22 px | 700 | -0.015em | Titres de modale |
| `title` | 20 / 18 px | 600 | -0.01em | Nom de room, section |
| `body` | 15 / 14 px | 400 | 0 | Textes courants |
| `label` | 13 / 12 px | 600 | +0.06em | Étiquettes de champ, boutons |
| `micro` | 11 / 11 px | 700 | +0.09em, uppercase | « DERNIER PLI », « PRENEUR » |
| `score` | 34 / 26 px | 700 mono | 0 | Scores d'équipe |
| `counter` | 13 / 12 px | 700 mono | 0 | Cartes restantes, points du pli |

### 2.3 Échelle de profondeur (`z-index`)

| z | Couche |
|---|---|
| 0 | Feutre |
| 5 | Vignette / grain |
| 10 | Rail HUD (barre haute, panneaux latéraux) |
| 20 | Avatars des sièges |
| 25 | Anneau de timer |
| 30 | Dos de cartes des adversaires, paquet |
| 40–43 | Cartes du pli en cours (`z = 40 + ordre de pose`) |
| 50 | Encart « dernier pli » |
| 60–68 | Main locale (`z = 60 + index`) |
| 70 | **Carte en vol** (portal `#flight-layer`) |
| 80 | Badges, toasts, annonces |
| 90 | Overlay de phase (enchères) |
| 100 | Modales fin de manche / fin de partie |
| 110 | Tooltips |

À exposer en Tailwind : `theme.extend.zIndex = { felt:0, rail:10, seat:20, back:30, trick:40, lasttrick:50, hand:60, flight:70, badge:80, phase:90, modal:100, tip:110 }`.

### 2.4 Le dos de carte — 100 % CSS, 2 pseudo-éléments, aucune image

Conçu pour être **identifiable à 30 px de large** (taille mobile d'un dos adverse) : lecture dominée
par le contraste bleu-nuit / marge blanche, la rosace dorée n'apparaît qu'au-delà de 44 px.

```css
.card-back{
  position:relative;
  width:var(--card-w);
  height:calc(var(--card-w) * 1.4199);
  border-radius:var(--r-card);
  background:#FFFFFF;                       /* même marge blanche que les faces */
  box-shadow:var(--shadow-card);
  overflow:hidden;
  contain:paint;
}
/* Panneau imprimé */
.card-back::before{
  content:""; position:absolute;
  inset:calc(var(--card-w) * 0.045);
  border-radius:calc(var(--card-w) * 0.042);
  background:
    radial-gradient(circle at 50% 50%, var(--gold-soft) 0 5.5%, transparent 6%),
    radial-gradient(circle at 50% 50%, transparent 0 10.5%,
                    rgba(201,162,39,.30) 10.5% 11.6%, transparent 12%),
    repeating-linear-gradient( 45deg, rgba(255,255,255,.075) 0 1px, transparent 1px 9px),
    repeating-linear-gradient(-45deg, rgba(255,255,255,.075) 0 1px, transparent 1px 9px),
    radial-gradient(128% 92% at 50% 0%, #26406E 0%, #16233C 56%, #101A2E 100%);
}
/* Double filet doré */
.card-back::after{
  content:""; position:absolute;
  inset:calc(var(--card-w) * 0.105);
  border-radius:calc(var(--card-w) * 0.028);
  border:1px solid rgba(201,162,39,.52);
  box-shadow:inset 0 0 0 3px rgba(201,162,39,.16),
             0 0 0 3px rgba(255,255,255,.045);
}
/* Variante « paquet » : légèrement plus sombre pour se détacher du feutre */
.card-back--deck::before{ filter:brightness(.88); }
```

Aucun de ces dégradés n'est jamais animé (coût de repaint). Les dos qui volent n'animent que
`transform` / `opacity`.

### 2.5 Anatomie du composant `<Card>`

```html
<div class="card" style="--card-w:112px" data-suit="hearts" data-rank="J">
  <i class="card__face" style="--col:4;--row:1"></i>
  <span class="card__index">          <!-- redessiné, cf. §0 -->
    <b class="card__rank">V</b>
    <b class="card__suit">♥</b>
  </span>
  <span class="card__trump" hidden>♥</span>   <!-- pastille atout, coin bas-droit -->
  <span class="sr-only">Valet de cœur, atout</span>
</div>
```

```css
.card{
  position:relative; width:var(--card-w);
  height:calc(var(--card-w) * 1.4199);
  border-radius:var(--r-card);
  box-shadow:var(--shadow-card);
  color:var(--suit-black);
  will-change:auto;                 /* passé à `transform` uniquement pendant un vol */
}
.card[data-suit="hearts"], .card[data-suit="diamonds"]{ color:var(--suit-red); }

.card__index{
  position:absolute; left:5%; top:3.4%;
  display:flex; flex-direction:column; align-items:center; line-height:.92;
  font-family:Outfit, sans-serif; font-weight:800;
}
.card__rank{ font-size:calc(var(--card-w) * 0.235); }   /* 26px @ w=112 */
.card__suit{ font-size:calc(var(--card-w) * 0.205); }   /* 23px @ w=112 */

/* Atout : liseré or + pastille. Indispensable car les 4 valets sont
   graphiquement identiques (cf. §0). */
.card--trump::after{
  content:""; position:absolute; inset:0; border-radius:inherit;
  box-shadow:inset 0 0 0 2px var(--gold), inset 0 0 14px -4px var(--gold-soft);
}
.card--trump .card__trump{
  display:grid; place-items:center;
  position:absolute; right:5%; bottom:4%;
  width:calc(var(--card-w) * .22); height:calc(var(--card-w) * .22);
  border-radius:var(--r-full); background:var(--gold); color:var(--text-inv);
  font-size:calc(var(--card-w) * .14);
}
```

**Mode daltonien** (réglage) : `html[data-cb="on"] .card__rank::after{ content:attr(data-letter) }`
ajoute la lettre de couleur (**P**ique / **C**œur / **K**arreau / **T**rèfle) sous le glyphe, et le
♦ passe en `#E07B1F` (orange) pendant que ♥ reste `#D8332F` — deuil/protanopie discriminables.

### 2.6 Jouable vs non jouable

| État | Style | Notes |
|---|---|---|
| **Jouable** | `opacity:1`, `filter:none`, `translateY:0`, liseré haut `inset 0 2px 0 var(--playable)` à 45 % | curseur `pointer` |
| **Jouable + survolée** | `translateY:-22px`, `scale:1.06`, `--shadow-card-lift`, `z:68` | spring, cf. §5.9 |
| **Non jouable** | `opacity:.52`, `filter:grayscale(.68) brightness(.62)`, `translateY:+10px` | `aria-disabled="true"`, clic → shake §5.10 |
| **Sélectionnée (mobile)** | `translateY:-34px`, anneau `2px var(--playable)`, badge « Jouer ↑ » | 2e tap = pose |
| **Pas mon tour** | main entière `opacity:.85`, aucune carte marquée jouable | le liseré vert n'apparaît **que** pendant mon tour |

> Le `filter: grayscale()` n'est appliqué **que** lors des changements de tour (≤ 8 nœuds, 1 fois par
> pli), jamais pendant un vol de carte.

### 2.7 Avatars & sièges

```
    ┌───────────────────┐
    │      ╭─────╮      │   • Cercle 60px desktop / 44px mobile
    │      │ ML  │      │   • Anneau 2px couleur d'équipe (--team-us / --team-them)
    │      ╰─────╯      │   • Anneau 3px + halo 0 0 0 6px team-soft si joueur actif
    │  Marie-Lou     ⬤8 │   • Fond : hsl(hash(pseudo) % 360, 38%, 26%)
    │  ♥ PRENEUR        │   • Initiales : Outfit 700, 40 % du diamètre
    └───────────────────┘   • Pastille compteur : cercle 22px, --surface-3, mono 700
```

- **Badge preneur** : cartouche 22 px de haut collé sous le nom, fond `--gold`, texte `--text-inv`,
  contenu `♥ PRENEUR` — **le glyphe d'atout est dans le badge**, pas ailleurs. Exigence produit
  « atout à côté de l'avatar du preneur » satisfaite littéralement, et non dupliquée : un seul
  emplacement canonique + un rappel dans le bandeau haut.
- **Anneau de timer** : `<svg>` superposé, `r = rayon + 5`, `stroke-width 3`, `strokeLinecap round`,
  couleur `--team-*` → `--warn` à 33 % restant → `--danger` à 15 %.
- **Statut** : point 8 px en bas-droite — `--ok` connecté, `--warn` reconnexion, `--text-lo` absent.
- **Partenaire** : liseré supplémentaire pointillé `--team-us` autour de l'avatar haut, pour que
  « qui est mon partenaire » soit lisible en 0.2 s.

### 2.8 Géométrie des cartes par contexte

`height = width × 1.4199` partout.

| Contexte | ≥1024px | 768–1023 | 480–767 | <480 |
|---|---|---|---|---|
| Main locale | **112 × 159** | 96 × 136 | 84 × 119 | **76 × 108** |
| Pli central | **96 × 136** | 84 × 119 | 72 × 102 | **64 × 91** |
| Dos adversaire / paquet | 46 × 65 | 40 × 57 | 34 × 48 | 30 × 43 |
| Encart dernier pli | 38 × 54 | 34 × 48 | 30 × 43 | 26 × 37 |
| Carte retournée (enchères) | 104 × 148 | 96 × 136 | 88 × 125 | 80 × 114 |

**Plancher absolu : 64 px de large pour toute carte cliquable** (en dessous, l'index CSS descend sous
15 px et devient illisible). Si la hauteur disponible ne le permet pas, on réduit l'éventail à
`translateY` positif plutôt que de descendre sous 64 px.

### 2.9 Éventail de la main locale — formule exacte

```ts
const N = cards.length;                       // 1..8
const step   = isMobile ? 38 : 62;            // px entre deux cartes
const spread = Math.min(6 * (N - 1), 42);     // degrés, plafonné
const R      = isMobile ? 300 : 420;          // rayon d'arc virtuel (px)

const angle = (i: number) => -spread / 2 + (spread / Math.max(N - 1, 1)) * i;
const x     = (i: number) => (i - (N - 1) / 2) * step;
const y     = (i: number) => R * (1 - Math.cos((angle(i) * Math.PI) / 180));
// transform: translate(x, y) rotate(angle)   — transform-origin: 50% 50%
```

- Desktop, N=8 : largeur totale `62×7 + 112 = 546 px`, montée aux extrémités `420×(1−cos21°) ≈ 28 px`.
- Mobile, N=8 : `38×7 + 76 = 342 px` (tient dans 360 px moins 12 px de marge),
  montée `300×(1−cos15°) ≈ 10 px`.
- **Recouvrement toujours par la droite** : la carte `i+1` passe **au-dessus** de `i`, donc la bande
  visible est le bord **gauche** — exactement là où se trouve l'index. Bande visible = 62 px desktop /
  38 px mobile, largement au-dessus des 22 % (25 px / 17 px) requis par l'index.
- **Zone de clic** : chaque carte a un `::before` de `width: step` aligné à gauche ; la dernière carte
  reçoit la largeur pleine. Cible tactile mobile = 38 × 108 px (le côté long compense la largeur, ce
  qui est acceptable pour une liste horizontale contiguë sans espace mort).

### 2.10 Emplacements du pli central

Offsets depuis le centre de la zone de pli (desktop / mobile), rotation, liseré :

| Siège | Offset | Rotation | Liseré 3px |
|---|---|---|---|
| S (vous) | `( 0, +64) / ( 0, +46)` | `-4°` | bas, `--team-us` |
| N (partenaire) | `( 0, -64) / ( 0, -46)` | `+6°` | haut, `--team-us` |
| O (gauche) | `(-78, 0) / (-54, 0)` | `-13°` | gauche, `--team-them` |
| E (droite) | `(+78, 0) / (+54, 0)` | `+13°` | droite, `--team-them` |

`z-index = 40 + ordre de pose` : la carte d'entame reste dessous, la dernière posée dessus — lecture
naturelle de la chronologie du pli. La **carte maîtresse provisoire** porte un anneau
`inset 0 0 0 2px var(--ok)` mis à jour à chaque pose.

### 2.11 Breakpoints

| Nom | Largeur | Bascule de layout |
|---|---|---|
| `xs` | < 480 | Table compacte, dernier pli en pastille repliée |
| `sm` | 480–767 | Table compacte, dernier pli en bandeau |
| `md` | 768–1023 | Table pleine, panneaux latéraux repliés en cartouches |
| `lg` | ≥ 1024 | Layout de référence (panneaux latéraux fixes) |
| `xl` | ≥ 1440 | Idem `lg`, `--card-w` +8 %, marges élargies |

Bascule **orientation**, pas seulement largeur :
`@media (orientation:portrait) and (max-width:900px)` → layout mobile.
`@media (orientation:landscape) and (max-height:520px)` → mode « paysage bas » : HUD haut réduit à
40 px, panneaux latéraux en overlay au tap.

### 2.12 Extrait `tailwind.config.ts`

```ts
export default {
  theme: {
    extend: {
      colors: {
        felt:{900:'#06211C',800:'#0A2E27',700:'#0E3A31',600:'#14483D',500:'#1B5A4B'},
        rail:{900:'#211510',700:'#33221A',line:'#6B4A31'},
        surf:{1:'#0D1614',2:'#141F1C',3:'#1C2A26'},
        ink:{hi:'#F4F7F5',mid:'#B7C4BF',lo:'#7E8F89',inv:'#08120F'},
        us:{DEFAULT:'#F2A93B',deep:'#7A5518'},
        them:{DEFAULT:'#58B6F0',deep:'#1D4A66'},
        suit:{red:'#D8332F',black:'#1A1F23'},
        gold:'#C9A227', ok:'#3FBF8F', warn:'#E8A13A', danger:'#E0504A',
      },
      fontFamily:{ sans:['"Outfit Variable"','Outfit','system-ui','sans-serif'],
                   mono:['"JetBrains Mono"','ui-monospace','monospace'] },
      borderRadius:{ card:'var(--r-card)', xl2:'26px' },
      boxShadow:{ card:'var(--shadow-card)', lift:'var(--shadow-card-lift)',
                  flight:'var(--shadow-flight)', panel:'var(--shadow-panel)' },
      aspectRatio:{ card:'655 / 930' },
      transitionTimingFunction:{
        'out-quart':'cubic-bezier(0.16,1,0.30,1)',
        'in-out-quart':'cubic-bezier(0.65,0,0.35,1)',
        'back-out':'cubic-bezier(0.34,1.56,0.64,1)',
        'in-quad':'cubic-bezier(0.55,0.09,0.68,0.53)',
      },
    },
  },
}
```

---

## 3. Écrans — wireframes

### 3.1 Accueil — desktop (≥1024)

```
┌────────────────────────────────────────────────────────────────────────────────┐
│                                                                                │
│                          ♠  B E L O T O M  ♥                    display-l      │
│                     La belote entre potes, sans compte.          body/ink-mid  │
│                                                                                │
│              ┌──────────────────────────────────────────────┐                  │
│              │  VOTRE PSEUDO                       label    │                  │
│              │  ┌────────────────────────────────┐ ┌─────┐  │                  │
│              │  │ Tom                            │ │ 🎲  │  │ 48px h           │
│              │  └────────────────────────────────┘ └─────┘  │ dé = aléatoire   │
│              │                                              │                  │
│              │  ┌──────────────────────────────────────────┐│                  │
│              │  │      CRÉER UNE PARTIE                    ││ 52px, gold       │
│              │  └──────────────────────────────────────────┘│                  │
│              │              ── ou rejoindre ──               │                  │
│              │  ┌───────────────────────┐ ┌────────────────┐│                  │
│              │  │ CODE   [ K 7 M 2 ]    │ │   REJOINDRE    ││ 4 cases mono 28px│
│              │  └───────────────────────┘ └────────────────┘│                  │
│              └──────────────────────────────────────────────┘                  │
│                                                                                │
│         3 cartes en éventail flottent lentement en fond (décor, ±3°)           │
│                                                                                │
│   Règles ·  Raccourcis ·  v0.4.0                                    micro/lo   │
└────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Accueil — mobile portrait (<480)

```
┌──────────────────────────────┐
│                              │
│      ♠ BELOTOM ♥             │  28px
│   La belote entre potes.     │
│                              │
│  VOTRE PSEUDO                │
│ ┌──────────────────┐┌──────┐ │
│ │ Tom              ││  🎲  │ │ 48px
│ └──────────────────┘└──────┘ │
│                              │
│ ┌──────────────────────────┐ │
│ │     CRÉER UNE PARTIE     │ │ 56px
│ └──────────────────────────┘ │
│        ── ou ──              │
│ ┌──────────────────────────┐ │
│ │  CODE  [K][7][M][2]      │ │ cases 52×56
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │        REJOINDRE         │ │ 56px, secondaire
│ └──────────────────────────┘ │
│                              │
│   Règles · v0.4.0            │
└──────────────────────────────┘
```

### 3.3 Lobby — desktop

```
┌────────────────────────────────────────────────────────────────────────────────┐
│ ←  Salon  ·  CODE  K7M2  [copier]                              3/4 joueurs     │
├───────────────────────────────────────────┬────────────────────────────────────┤
│                                           │  OPTIONS DE PARTIE                 │
│      ÉQUIPE NOUS  (ambre)                 │                                    │
│  ┌─────────────────┐ ┌─────────────────┐  │  Score cible                       │
│  │ ╭───╮           │ │  + Siège libre  │  │  ┌────┐┌────┐┌────┐┌──────────┐    │
│  │ │TB │ Tom  ★hôte│ │   (pointillés)  │  │  │301 ││501 ││1000││ perso ⌨ │    │
│  │ ╰───╯   ⬤ prêt  │ │                 │  │  └────┘└────┘└────┘└──────────┘    │
│  └─────────────────┘ └─────────────────┘  │        ▲ sélectionné = gold        │
│                                           │                                    │
│      ÉQUIPE EUX  (azur)                   │  Valet forcé  ⚑non officiel [ ●——] │
│  ┌─────────────────┐ ┌─────────────────┐  │  ⓘ Si la carte retournée est un    │
│  │ ╭───╮           │ │ ╭───╮           │  │    valet, le 1er à parler prend    │
│  │ │AN │ Ana       │ │ │LU │ Luc       │  │    d'office à cette couleur.       │
│  │ ╰───╯   ⬤ prêt  │ │ ╰───╯   ○ …     │  │    Pas de 2e tour d'enchères.      │
│  └─────────────────┘ └─────────────────┘  │  Durée de tour     [20s ▾]         │
│                                           │  Annonces          [ ●——]          │
│   ⇄  Changer d'équipe    ⤨ Mélanger       ├────────────────────────────────────┤
│                                           │ ┌────────────────────────────────┐ │
│   Glisser un avatar sur un siège libre    │ │      LANCER LA PARTIE          │ │
│   pour le déplacer.                       │ └────────────────────────────────┘ │
│                                           │ Désactivé tant que 4/4 + tous prêts│
├───────────────────────────────────────────┴────────────────────────────────────┤
│  💬  Ana : on part sur du 1000 ?                                  [chat repliable]│
└────────────────────────────────────────────────────────────────────────────────┘
```

### 3.4 Lobby — mobile portrait

```
┌──────────────────────────────┐
│ ←  K7M2 [copier]      3/4    │
├──────────────────────────────┤
│ NOUS                         │
│ ┌────────────┐┌────────────┐ │
│ │╭──╮ Tom ★  ││ + libre    │ │ 96px h
│ │╰──╯  ⬤     ││ (pointillé)│ │
│ └────────────┘└────────────┘ │
│ EUX                          │
│ ┌────────────┐┌────────────┐ │
│ │╭──╮ Ana    ││╭──╮ Luc    │ │
│ │╰──╯  ⬤     ││╰──╯  ○     │ │
│ └────────────┘└────────────┘ │
│      [ ⇄ Changer d'équipe ]  │
├──────────────────────────────┤
│ OPTIONS            [▾ replié]│
│ Score cible                  │
│ [301][501][1000][perso]      │ chips 44px
│ Valet forcé ⚑non off. [ ●——] │
│ ⓘ aide sur tap               │
│ Durée de tour        [20s ▾] │
├──────────────────────────────┤
│ ┌──────────────────────────┐ │ sticky bottom
│ │     LANCER LA PARTIE     │ │ 56px
│ └──────────────────────────┘ │
│ 💬 3                         │ FAB chat
└──────────────────────────────┘
```

### 3.5 Table de jeu — desktop (1440 × 900)

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ ⌂ │ Donne 4  ·  Pli 5/8 │      NOUS 82  —  47 EUX      │ ♥ Preneur : Marie │ ⚙ ⛶ ⏻ │ 56
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                  ╭────────╮                                            │
│                                  │  MA    │◜ anneau timer                              │
│                                  ╰────────╯                                            │
│                                  Marie  ⬤8                                             │
│                                 ┌ ♥ PRENEUR ┐   ← badge or, atout DANS le badge        │
│                                  ▤▤▤▤▤▤ (dos, chevauchés 9px)                          │
│                                                                                        │
│ ┌──────────────────┐                    ┌───────┐                    ┌──────────────┐  │
│ │ DERNIER PLI      │                    │  N ▦  │                    │ ANNONCES     │  │
│ │ ┌─┐┌─┐┌─┐┌─┐     │                    └───────┘                    │ Marie        │  │
│ │ │♠││♠││♥││♠│     │       ┌───────┐              ┌───────┐          │  Belote ♥    │  │
│ │ │A││10││7││K│     │       │  O ▦  │              │  E ▦  │          │ Tom          │  │
│ │ └─┘└─┘└─┘└─┘     │       └───────┘              └───────┘          │  Cent 100    │  │
│ │ ⚑ Luc  · 21 pts  │                    ┌───────┐                    └──────────────┘  │
│ └──────────────────┘                    │  S ▦  │                                      │
│  panneau persistant                     └───────┘                    ┌──────────────┐  │
│  z:50 — jamais masqué                                                │ POINTS MANCHE│  │
│ ╭────╮                             Pli en cours : 23 pts             │ Nous 44      │  │
│ │ LU │ Luc  ⬤4                                                       │ Eux  21      │  │
│ ╰────╯ ▤▤▤▤              ╭────╮                                      │ Chien 0      │  │
│  (gauche)                │ AN │ Ana ⬤4  ▤▤▤▤   (droite)              └──────────────┘  │
│                          ╰────╯                                                        │
│                                                                                        │
│                            ╭────────╮  ⏱ 12s   ← anneau + valeur mono                  │
│                            │  TOM   │                                                  │
│                            ╰────────╯                                                  │
│         ┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐┌──┐                                               │
│         │V♥││9♥││A♠││10││R ││D ││8 ││7 │   ← éventail, 112px, step 62px                │
│         │▓▓││▓▓││  ││░░││░░││░░││░░││░░│   ▓ = jouable  ░ = grisée+descendue           │
│         └──┘└──┘└──┘└──┘└──┘└──┘└──┘└──┘                                               │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

Zone d'enchères (overlay `z:90`, remplace la zone centrale, la main reste visible et grisée) :

```
                    ┌──────────────────────────────────────┐
                    │  ENCHÈRES — Tour 1        ⏱ 15s      │
                    │                                      │
                    │            ┌────────┐                │
                    │            │   ♥    │  carte retournée│
                    │            │   10   │  104×148        │
                    │            └────────┘                │
                    │      Marie a passé · Luc a passé     │
                    │                                      │
                    │  ┌──────────────┐ ┌───────────────┐  │
                    │  │  PRENDRE ♥   │ │    PASSER     │  │
                    │  └──────────────┘ └───────────────┘  │
                    └──────────────────────────────────────┘

Tour 2 → la rangée de boutons devient 4 chips + PASSER, avec le nom écrit (§7.3) :
   [ ♠ Pique ] [ ♥ Cœur ] [ ♦ Carreau ] [ ♣ Trèfle ]        [ PASSER ]
   (la couleur de la retourne est désactivée)  chips 96×64, glyphe 30px,
   fond blanc, couleur = --suit-*, anneau gold au survol
```

**Cas « valet forcé » (option `forcedJack`, cf. RULES.md D40).** Si la retourne est un valet et que
l'option est active, il n'y a **aucune parole** : `P0` (joueur à droite du donneur) prend d'office.
L'overlay ne doit alors afficher **ni PRENDRE ni PASSER** — un bouton qui serait systématiquement
refusé est un mensonge d'interface. À la place, un panneau constatif de 1 400 ms :

```
                    ┌──────────────────────────────────────┐
                    │  ⚑ VALET FORCÉ                        │
                    │            ┌────────┐                 │
                    │            │   ♥ V  │ ← flip normal   │
                    │            └────────┘                 │
                    │   Luc prend d'office à ♥              │
                    │   (pas de 2e tour)                    │
                    └──────────────────────────────────────┘
```

Chronologie : flip de la retourne (§5.1c, 320 ms) → révélation du valet → 260 ms de pause →
titre « VALET FORCÉ » en `backOut` → 900 ms de lecture → enchaînement direct sur §5.6 (badge preneur)
puis §5.2 (complément). Événement de file : `{ kind:'take', forced:true }`, durée **2 100 ms**.
Rappel produit : `forcedJack` est **désactivé par défaut** et étiqueté « non officiel » dans le lobby.

### 3.6 Table de jeu — mobile portrait (390 × 844)

```
┌──────────────────────────────┐
│ ⌂ D4·P5 │ 82 — 47 │ ♥ Marie ⚙│ 44  bandeau compact, atout + preneur inline
├──────────────────────────────┤
│        ╭────╮                │
│        │ MA │ Marie ⬤8       │ 44px avatar
│        ╰────╯ ┌♥ PRENEUR┐    │
│         ▤▤▤▤                 │
│ ╭──╮                    ╭──╮ │
│ │LU│                    │AN│ │ opposants collés aux bords
│ │⬤4│      ┌──────┐      │⬤4│ │
│ ╰──╯      │ N ▦  │      ╰──╯ │
│  ▤▤       └──────┘       ▤▤  │
│      ┌────┐     ┌────┐       │
│      │O ▦ │     │E ▦ │       │ pli : 64×91
│      └────┘     └────┘       │
│           ┌──────┐           │
│           │ S ▦  │           │
│           └──────┘           │
│         Pli : 23 pts         │
├──────────────────────────────┤
│ ⚑ Luc  ┌─┐┌─┐┌─┐┌─┐  21 pts ▴│ 56  ← DERNIER PLI, bandeau permanent
├──────────────────────────────┤      cartes 26×37 ; ▴ = déplie une feuille
│      ╭────╮  ⏱12s            │
│      │TOM │                  │
│      ╰────╯                  │
│  ┌─┐┌─┐┌─┐┌─┐┌─┐┌─┐┌─┐┌─┐    │
│  │V││9││A││1││R││D││8││7│    │ 76×108, step 38
│  │▓││▓││ ││░││░││░││░││░│    │
│  └─┘└─┘└─┘└─┘└─┘└─┘└─┘└─┘    │
└──────────────────────────────┘
```

Choix mobile clés :

- Le **dernier pli reste un bandeau horizontal permanent** de 56 px entre le pli et la main :
  c'est l'exigence produit la plus coûteuse en place, on la paie en pleine largeur plutôt qu'en
  pastille cachée. Le tap sur `▴` ouvre une feuille détaillée (qui a joué quoi, points).
- Les **adversaires sont plaqués aux bords** (x = 4 px), avatar 44 px, dos réduits à 3 max +
  compteur numérique — le compteur mono fait foi, l'empilement de dos est décoratif.
- Le badge preneur + atout apparaît **deux fois** : sous l'avatar du preneur ET dans le bandeau
  haut. Sur mobile la duplication est justifiée (l'avatar du preneur peut être hors de la zone de
  regard pendant qu'on choisit sa carte).
- **Tap → sélection (carte montée à −34 px) → 2e tap sur la carte = pose.** Un tap ailleurs annule.
  Alternative : glisser la carte au-delà de 60 px vers le haut = pose directe.
- Annonces : toast en haut, 2 s (cf. §5.7), la liste complète est dans la feuille du menu.

### 3.7 Fin de manche — desktop

```
       ┌─────────────────────────────────────────────────────────────┐
       │                    MANCHE 4 TERMINÉE                        │
       │           Preneur : Marie  ·  Atout ♥  ·  Contrat 82        │
       ├───────────────────────────────┬─────────────────────────────┤
       │            NOUS               │             EUX             │
       │  Plis .................. 68   │  Plis ................. 44  │
       │  Dix de der ............ 10   │  Dix de der ............  0 │
       │  Belote/Rebelote ....... 20   │  Belote/Rebelote .......  0 │
       │  Annonces .............. 20   │  Annonces .............. 50 │
       │  ─────────────────────────    │  ────────────────────────   │
       │  Manche .............. +118   │  Manche .............. +94  │
       │  ▸ contrat rempli ✓           │                             │
       ├───────────────────────────────┴─────────────────────────────┤
       │   TOTAL      NOUS  200  ▸ 318          EUX  141  ▸ 235      │  compteur animé
       │   ▰▰▰▰▰▰▰▰▰▰▰▰▰▱▱▱▱▱▱▱  318 / 1000                          │  barre progression
       ├─────────────────────────────────────────────────────────────┤
       │   [ Détail des 8 plis ▾ ]              [ MANCHE SUIVANTE ]  │
       │                                          auto dans 8s ⟳     │
       └─────────────────────────────────────────────────────────────┘
```

Si le contrat chute : bandeau `--danger` en haut de la colonne du preneur, mention
« **Dedans** — 162 pts pour EUX », et la ligne « Plis » du preneur est barrée.

### 3.8 Fin de manche — mobile

```
┌──────────────────────────────┐
│  MANCHE 4 TERMINÉE           │
│  Marie · ♥ · contrat rempli ✓│
├──────────────────────────────┤
│         NOUS   │   EUX       │
│ Plis      68   │    44       │
│ Dix der   10   │     0       │
│ Belote    20   │     0       │
│ Annonces  20   │    50       │
│ ───────────────┼──────────   │
│ Manche  +118   │   +94       │
├──────────────────────────────┤
│ TOTAL   318    │   235       │  score 26px mono
│ ▰▰▰▰▰▰▰▰▰▱▱▱  318/1000       │
├──────────────────────────────┤
│ [ Détail des plis ▾ ]        │
│ ┌──────────────────────────┐ │ sticky
│ │  MANCHE SUIVANTE   (8s)  │ │ 56px + anneau de compte à rebours
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### 3.9 Fin de partie — desktop / mobile

```
DESKTOP                                          MOBILE
┌───────────────────────────────────────────┐   ┌──────────────────────────┐
│      ✦  NOUS  L'EMPORTE  ✦                │   │      ✦ NOUS ✦            │
│         1012  —  786                      │   │   1012 — 786             │
│                                           │   │                          │
│   ╭────╮   ╭────╮                         │   │  ╭──╮ ╭──╮  vainqueurs   │
│   │TOM │   │ MA │   ← vainqueurs, halo or │   │  │TO│ │MA│              │
│   ╰────╯   ╰────╯                         │   │  ╰──╯ ╰──╯              │
│                                           │   ├──────────────────────────┤
│  ┌─────────────────────────────────────┐  │   │ M1  120 —  84            │
│  │ MANCHE   NOUS    EUX    PRENEUR     │  │   │ M2   82 — 152 ♠ Luc      │
│  │   1       120     84    ♥ Marie     │  │   │ M3  ...                  │
│  │   2        82    152    ♠ Luc  ✗    │  │   ├──────────────────────────┤
│  │   …                                 │  │   │ [ REVANCHE ]  56px       │
│  └─────────────────────────────────────┘  │   │ [ Quitter ]              │
│  [ REVANCHE (mêmes équipes) ]  [ Quitter ]│   └──────────────────────────┘
└───────────────────────────────────────────┘
```

Le tableau des manches est scrollable ; la ligne du preneur qui a chuté porte `✗` en `--danger`.
Confettis : **non**. À la place, un balayage lumineux unique sur le bandeau des vainqueurs
(§5.8) — cohérent avec le parti pris « club, pas casino ».

---

## 4. Tokens d'animation

```ts
// src/anim/tokens.ts
export const D = {
  instant: 90,    // hover, focus
  fast:    160,   // apparition badge, changement de compteur
  base:    260,   // pose de carte (joueur local)
  travel:  300,   // vol adversaire → centre
  slow:    420,   // ramassage du pli
  flip:    320,   // retournement d'une carte
  dealCard:220,   // vol d'une carte lors de la distribution
  hold:    700,   // temps de lecture du pli complet avant ramassage
} as const;

export const E = {
  outQuart:   [0.16, 1, 0.30, 1],      // arrivées — décélération franche
  inOutQuart: [0.65, 0, 0.35, 1],      // flips
  backOut:    [0.34, 1.56, 0.64, 1],   // badges, annonces
  inQuad:     [0.55, 0.09, 0.68, 0.53],// départs (carte qui quitte la main)
  linear:     'linear',                 // timer uniquement
} as const;

export const S = {
  lift:    { type:'spring', stiffness:520, damping:34, mass:0.7 },  // ~180ms
  land:    { type:'spring', stiffness:300, damping:30, mass:0.8 },  // ~380ms
  settle:  { type:'spring', stiffness:220, damping:26, mass:0.9 },  // ~480ms
  reflow:  { type:'spring', stiffness:380, damping:32, mass:0.7 },  // ré-éventail
} as const;
```

Ces objets sont **la seule source de durées**. La file d'événements (§6) les lit pour calculer les
temps cumulés : jamais de nombre magique dans un composant.

---

## 5. Spécification des animations

### 5.0 Tableau de synthèse

| # | Animation | Propriétés animées | Durée | Easing | Stagger | Bloquante |
|---|---|---|---|---|---|---|
| 5.1 | Distribution salve 1 (5 cartes ×4) | x, y, rotate, scale, opacity | **2 020 ms** | `outQuart` | 40 ms intra-paquet, 150 ms inter-paquet | ✅ |
| 5.1c | Flip carte retournée | rotateY, boxShadow | 320 ms (+120 delay) | `inOutQuart` | — | ✅ |
| 5.2 | Distribution complément (3 ×4) | idem | **1 280 ms** | `outQuart` | 40 / 140 ms | ✅ |
| 5.3 | Pose joueur local | layout (FLIP), rotate, scale | ~380 ms | `S.land` | — | ✅ |
| 5.3b | Ré-éventail de la main | layout | 300 ms | `S.reflow` | 18 ms | ❌ (parallèle) |
| 5.4 | Pose adversaire | x, y, rotateY, scale | 120 + 300 ms | `inQuad` → `outQuart` | — | ✅ |
| 5.5 | Ramassage du pli | y, x, rotate, scale, opacity | 700 + 180 + 260 = **1 140 ms** | `outQuart` → `inQuad` | 30 ms | ✅ |
| 5.5b | Bascule encart dernier pli | opacity, y | 200 ms | `outQuart` | — | ❌ |
| 5.6 | Badge preneur + atout | scale, opacity, y | 340 ms | `backOut` | — | ❌ (620 ms verrouillés) |
| 5.7 | Belote / Rebelote / annonce | scale, opacity, y | in 260 / out 180 ms, hold 1 800 | `backOut` / `inQuad` | 90 ms si multiples | ❌ |
| 5.8 | Fin de manche | opacity, y, scale + compteurs | 340 ms + 900 ms de comptage | `outQuart` | 60 ms par ligne | ✅ |
| 5.8b | Fin de partie | opacity, scale, balayage | 420 + 700 ms | `outQuart` | 80 ms | ✅ |
| 5.9 | Hover / lift carte jouable | y, scale, shadow | ~180 ms | `S.lift` | — | ❌ |
| 5.10 | Coup illégal (shake) | x, boxShadow | 380 ms | keyframes | — | ❌ |
| 5.11 | Pulse du joueur actif | scale, opacity | 1 600 ms en boucle | `easeInOut` | — | ❌ |
| 5.12 | Anneau de timer | pathLength | durée du tour | `linear` | — | ❌ |

**Budget de tour complet** (4 poses + ramassage) : `4 × 380 + 1 140 ≈ 2 660 ms`. Avec un timer de 20 s,
la marge est confortable ; c'est le rythme cible.

---

### 5.1 Distribution — première salve

**Choréographie** (3 puis 2, sens horaire à partir du joueur à gauche du donneur, convention belote) :

```
t=0      paquet A → joueur 1 : 3 cartes (stagger 40ms)   [dur 300ms]
t=150    paquet A → joueur 2 : 3 cartes
t=300    paquet A → joueur 3 : 3 cartes
t=450    paquet A → joueur 4 : 3 cartes                  [fin 750ms]
t=850    paquet B → joueur 1 : 2 cartes (stagger 40ms)   [dur 260ms]
t=980    paquet B → joueur 2 : 2 cartes
t=1110   paquet B → joueur 3 : 2 cartes
t=1240   paquet B → joueur 4 : 2 cartes                  [fin 1500ms]
t=1620   carte retournée : vol paquet → centre           [dur 200ms]
t=1820   flip 320ms                                      [fin 2140ms → arrondi 2020 en mode rapide]
```

Chaque carte part de la position du paquet (à côté du donneur), arrive dos visible pour les 3
adversaires, **face visible pour le joueur local** (pas de flip individuel : la carte arrive déjà
face, la rotation de 8° masque la transition).

```tsx
const dealVariants = {
  inDeck: { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 },
  toSeat: (c: {x:number;y:number;rot:number;i:number;seatDelay:number}) => ({
    x: c.x, y: c.y, rotate: c.rot, scale: 1,
    transition: {
      duration: D.dealCard / 1000,
      ease: E.outQuart,
      delay: (c.seatDelay + c.i * 40) / 1000,
    },
  }),
};

<motion.div
  key={card.id}
  custom={geom}
  variants={dealVariants}
  initial="inDeck"
  animate="toSeat"
  style={{ position:'absolute', left: deck.x, top: deck.y, zIndex: 70 }}
  onAnimationStart={() => { el.style.willChange = 'transform'; }}
  onAnimationComplete={() => { el.style.willChange = 'auto'; }}
/>
```

Détails :

- **Arc de vol** : au lieu d'un `translate` droit, animer `y` avec une keyframe intermédiaire
  `y: [deckY, midY - 26, targetY]` et `times: [0, 0.55, 1]` → la carte « saute » légèrement.
  Coût nul, gain de vivacité important.
- **Rotation d'arrivée** : `rotate` cible = angle final dans l'éventail (§2.9) pour le joueur local ;
  pour les adversaires, `rotate` = angle du paquet de dos (`-6° + i*3°`).
- **Son** (si activé) : un `deal.wav` de 60 ms par carte, gain −12 dB, désactivé si `hold` du système.
- **Pas de `AnimatePresence`** ici : les 32 cartes sont montées d'un coup, invisibles (`opacity:0`),
  et révélées par le variant. On évite 32 insertions DOM pendant l'animation.

### 5.1c Flip de la carte retournée

```tsx
<motion.div style={{ perspective: 1000 }}>
  <motion.div
    style={{ transformStyle:'preserve-3d', position:'relative' }}
    initial={{ rotateY: 0 }}
    animate={{ rotateY: 180 }}
    transition={{ duration: D.flip/1000, ease: E.inOutQuart, delay: 0.12 }}
  >
    <div style={{ backfaceVisibility:'hidden' }}><CardBack/></div>
    <div style={{ backfaceVisibility:'hidden', transform:'rotateY(180deg)',
                  position:'absolute', inset:0 }}><CardFace card={upcard}/></div>
  </motion.div>
</motion.div>
```

Accompagné d'un **scale 1 → 1.12 → 1** (`times:[0,0.5,1]`, même durée) : la carte « se soulève »
pendant la rotation, ce qui masque l'aplatissement à 90°. Ombre portée : une div sœur en
`position:absolute` dont `opacity` passe de .5 à .9 puis .55 — on n'anime **jamais** `box-shadow`.

### 5.2 Distribution du complément (après la prise)

```
t=0     carte retournée → main du preneur, flip inverse 260ms
t=300   preneur : +2 cartes   (les 3 autres : +3)
t=430   joueur suivant : +3
t=560   joueur suivant : +3
t=690   joueur suivant : +3          → fin ≈ 1 280 ms
```

Le **ré-éventail** de la main locale est simultané : les cartes existantes se réorganisent via
`layout` + `S.reflow` pendant que les nouvelles arrivent. Les nouvelles cartes sont insérées **à leur
place triée** (tri par couleur puis force, atout à gauche) — pas ajoutées à droite puis retriées.

### 5.3 Le joueur local pose une carte

**Mécanisme : `layoutId` partagé.** La carte reste le *même* composant React, elle change simplement
de conteneur (`HandFan` → `TrickSlot`). Framer fait le FLIP.

```tsx
<LayoutGroup id="table">
  {/* dans la main */}
  {hand.map((c,i)=>(
    <motion.div key={c.id} layoutId={c.id} layout
      style={{ zIndex: 60 + i }}
      animate={{ x:x(i), y:y(i), rotate:angle(i) }}
      transition={S.reflow}
      whileHover={playable ? { y: y(i) - 22, scale: 1.06, zIndex: 68 } : undefined}
      onClick={()=>play(c)}
    />
  ))}

  {/* dans le pli */}
  {trick.map(p=>(
    <motion.div key={p.card.id} layoutId={p.card.id} layout
      style={{ zIndex: 40 + p.order }}
      initial={false}
      animate={{ rotate: SLOT[p.seat].rot, scale: 1 }}
      transition={S.land}
    />
  ))}
</LayoutGroup>
```

Points d'implémentation impératifs :

1. **`layoutId` = `card.id`** (ex. `"H-J"`), stable sur toute la manche.
2. La **taille change** (112 → 96 px). Framer anime le `layout` (width/height) par
   `scaleX/scaleY` sur le parent + contre-scale sur les enfants : ajouter `layout="position"` sur
   `.card__index` **non** — au contraire, on veut que l'index rétrécisse avec la carte. On laisse le
   scale se propager, et on désactive `layoutScroll`.
3. **Phase d'engagement** (0–90 ms avant le vol) : `scale 1.06 → 1.10` + `y −8` sur `S.lift`. Ça donne
   la sensation que la carte « décolle » avant de partir. La logique métier (envoi WS) part
   immédiatement, pas au bout des 90 ms.
4. **Atterrissage** : à `onLayoutAnimationComplete`, jouer un micro-impact — l'ombre sœur passe
   `opacity .9 → .55` en 120 ms `outQuart` et le slot fait `scale [1, 0.985, 1]` en 140 ms.
5. Les cartes restantes se ré-éventaillent en parallèle (`S.reflow`, stagger 18 ms depuis la position
   du trou) — **non bloquant**, la file (§6) n'attend pas.

**Optimistic UI** : la carte part *avant* l'ACK serveur. Si le serveur refuse (désync), on rejoue
5.10 (shake) et la carte revient à sa place via `layoutId` en 260 ms `outQuart`.

### 5.4 Un adversaire pose une carte

3 temps. La carte n'existe pas côté client avant la pose : on la crée dans le `#flight-layer` (portal,
`z:70`).

```tsx
const oppPlay = {
  initial: { x: hand.x, y: hand.y, rotate: hand.rot, scale: 1, rotateY: 0 },
  animate: {
    x: [hand.x, hand.x + out.dx, slot.x],
    y: [hand.y, hand.y + out.dy, slot.y],
    rotate: [hand.rot, hand.rot * 0.6, slot.rot],
    rotateY: [0, 0, 180],
    scale: [1, 1.34, 1],            // 46px → 96px : on scale le nœud, pas la largeur CSS
    transition: {
      duration: (120 + D.travel) / 1000,     // 420 ms
      times: [0, 0.285, 1],                   // 120ms de sortie puis 300ms de vol
      ease: [E.inQuad, E.outQuart],
      rotateY: { duration: 0.24, delay: 0.10, ease: E.inOutQuart },
    },
  },
};
```

- **`out.dx/dy`** = 40 px dans la direction du centre : la carte « sort » de la main avant de voler.
- **Flip en vol** : démarre à `t = 100 ms` (24 % du parcours), dure 240 ms, se termine à 340 ms —
  la carte est donc **face visible 80 ms avant l'atterrissage**, ce qui laisse le temps de la lire
  pendant qu'elle se stabilise. C'est le réglage à ne pas rater : un flip qui finit à l'impact donne
  une impression de « pop » désagréable.
- `perspective: 1200px` sur le `#flight-layer`, pas sur chaque carte.
- Le compteur de cartes de l'adversaire décrémente à `t = 120 ms` (au moment où la carte quitte la
  main), avec un `scale [1, 1.25, 1]` de 200 ms sur la pastille.
- À `onAnimationComplete`, la carte est démontée du flight-layer et remontée dans le `TrickSlot` avec
  `initial={false}` : aucun saut visuel car les positions coïncident.

### 5.5 Ramassage du pli

> **Valeurs en vigueur** : `packages/engine/src/pacing.ts` (`TRICK_PHASES` : pose 300,
> lecture 650, regroupement 450, ramassage 300 ms ; +600 ms de lecture au huitième pli pour le
> badge « +10 de der »). Le serveur et le client lisent ces mêmes durées ; le schéma ci-dessous
> est la spécification d'origine.

```
t=0      4e carte posée
t=0      la carte maîtresse reçoit un anneau --ok (160ms) + l'avatar du gagnant pulse
t=700    HOLD terminé (temps de lecture)
t=700    regroupement : les 4 cartes convergent vers le centre exact,
         rotate → 0±3° (aléatoire déterministe seedé par l'id du pli), stagger 30ms   [180ms]
t=880    envol : translate vers l'avatar du gagnant, scale → 0.52,
         opacity 1 → 0 sur les 80 derniers ms                                          [260ms]
t=880    en parallèle : l'encart « dernier pli » cross-fade (200ms)
t=880    en parallèle : le compteur « points du pli » s'incrémente (tween 260ms)
t=1140   fin
```

```tsx
<AnimatePresence>
  {trick.map((p, i) => (
    <motion.div key={p.card.id} layoutId={p.card.id}
      exit={{
        x: winner.x, y: winner.y, scale: 0.52, rotate: 0, opacity: 0,
        transition: {
          duration: (180 + D.base) / 1000,
          times: [0, 0.41, 1],
          ease: E.inQuad,
          delay: (D.hold + i * 30) / 1000,
          opacity: { duration: 0.08, delay: (D.hold + 180 + 180) / 1000 },
        },
      }}
    />
  ))}
</AnimatePresence>
```

- Le `hold` de **700 ms** passe à **450 ms** si la file d'événements a plus de 2 éléments en attente
  (rattrapage après reconnexion), et à **1 100 ms** si `prefers-reduced-motion` (§7).
- L'avatar du gagnant reçoit simultanément un `scale [1, 1.08, 1]` de 320 ms `backOut` et son anneau
  clignote une fois en `--ok`.
- **Sur le dernier pli de la manche** (pli 8) : pas d'envol vers l'avatar, les 4 cartes montent
  directement vers le centre haut et se fondent dans la modale de fin de manche (§5.8).

### 5.5b Encart « dernier pli »

Persistant, `z:50`, jamais masqué par une autre couche que les modales.

```tsx
<AnimatePresence mode="wait">
  <motion.div key={lastTrick.id}
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    exit   ={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.2, ease: E.outQuart }}
  >
    {/* 4 mini-cartes 38×54, ordre = ordre de pose,
        celle du gagnant : anneau 2px --ok + drapeau ⚑ */}
  </motion.div>
</AnimatePresence>
```

Contenu obligatoire : les 4 cartes dans l'ordre de pose, l'initiale du joueur sous chaque carte, le
nom du gagnant, et les points du pli. Au survol/tap : tooltip « Luc a coupé au 9 d'atout ».

### 5.6 Annonce de la prise / badge d'atout

```tsx
const trumpBadge = {
  hidden:  { scale: 0.4, opacity: 0, y: 6 },
  visible: { scale: 1, opacity: 1, y: 0,
             transition: { duration: 0.34, ease: E.backOut } },
};
```

Séquence complète (620 ms, la file est verrouillée pendant ce temps) :

```
t=0    la carte retournée glisse de 24px vers l'avatar du preneur, scale 1→0.42, opacity→0  [280ms]
t=180  le badge ♥ PRENEUR apparaît (backOut, 340ms) sous l'avatar
t=200  un halo --gold-soft se diffuse depuis l'avatar : boxShadow simulé par une div sœur
       scale 0.6→1.9, opacity .5→0                                                          [420ms]
t=200  le glyphe d'atout apparaît aussi dans le bandeau haut (fade 160ms)
t=200  les cartes d'atout dans ma main reçoivent .card--trump : liseré or, stagger 40ms      [200ms]
t=620  fin
```

Le stagger sur mes propres cartes d'atout est le détail qui « fait le jeu » : je comprends
instantanément ma force.

### 5.7 Belote / Rebelote / déclarations

Deux surfaces distinctes :

1. **Toast éphémère** (`z:80`), ancré au-dessus de l'avatar de l'annonceur, 220 × 44 px :

```tsx
<motion.div
  initial={{ scale: 0.6, opacity: 0, y: 10 }}
  animate={{ scale: 1, opacity: 1, y: 0, transition:{ duration:.26, ease:E.backOut } }}
  exit   ={{ scale: 0.9, opacity: 0, y: -6, transition:{ duration:.18, ease:E.inQuad } }}
>
  ♥ BELOTE
</motion.div>
```
Durée de vie : 1 800 ms. Si plusieurs annonces se suivent, elles se **cumulent verticalement** avec
90 ms de stagger, max 3 visibles.

2. **Journal persistant** (panneau « ANNONCES », desktop droite / feuille mobile) : chaque annonce y
   reste jusqu'à la fin de la manche. **Rien ne dépend du toast** — respect de la règle #2 (§1).

Belote et Rebelote sont visuellement liées : le badge Rebelote apparaît avec un fil pointillé or de
2 px reliant les deux entrées du journal.

### 5.8 Fin de manche

```
t=0    overlay : backdrop-filter blur 0→10px + opacity 0→1                       [240ms outQuart]
t=80   panneau : y 24→0, scale .96→1, opacity 0→1                                [340ms outQuart]
t=280  lignes de score : stagger 60ms, y 10→0 + opacity                          [6 lignes = 360ms]
t=640  compteurs de total : tween numérique 200→318                              [900ms outQuart]
t=640  barre de progression : scaleX                                             [900ms, même ease]
t=1540 bouton « Manche suivante » : opacity + scale backOut                       [260ms]
t=1800 démarrage du compte à rebours auto (8s, anneau linear)
```

Le tween numérique utilise `useMotionValue` + `animate()` + `useTransform(v => Math.round(v))` —
**pas** un `setInterval`. Chiffres en JetBrains Mono tabulaire → zéro reflow.

### 5.8b Fin de partie

Identique à 5.8 pour l'overlay, plus :

- Les avatars des vainqueurs entrent avec `S.settle` et un stagger de 80 ms.
- **Balayage lumineux** unique sur le bandeau : un `linear-gradient(105deg, transparent 40%,
  rgba(255,255,255,.16) 50%, transparent 60%)` dont on anime `backgroundPosition` de `-140%` à `240%`
  en 700 ms `outQuart`, **une seule fois** (pas de boucle).
- Le tableau des manches apparaît ligne par ligne, stagger 40 ms, max 8 lignes animées puis le reste
  sans animation (perf).

### 5.9 Hover / lift d'une carte jouable

```tsx
whileHover={{ y: baseY - 22, scale: 1.06, zIndex: 68, transition: S.lift }}
whileTap  ={{ y: baseY - 12, scale: 1.02, transition: { duration: 0.08 } }}
```

- **Uniquement si `playable === true` et `isMyTurn === true`.** Sur une carte non jouable, le hover
  déclenche à la place un `cursor: not-allowed` + tooltip « Vous devez fournir à ♠ ».
- Les cartes voisines s'écartent de ±7 px (`x`) pour dégager la carte survolée — `S.lift`, appliqué
  seulement aux 2 voisines immédiates (limite le nombre de nœuds animés).
- L'ombre passe de `--shadow-card` à `--shadow-card-lift` : implémenté par **deux divs d'ombre
  superposées** dont on croise l'`opacity` (0/1 → 1/0) en 180 ms. Jamais d'animation de `box-shadow`.
- Pas de `whileHover` sur tactile : détection via `@media (hover:hover)`, sinon 5.9 est remplacé par
  la sélection en 2 taps (§3.6).

### 5.10 Coup illégal

```tsx
const shake = {
  x: [0, -9, 8, -6, 4, -2, 0],
  transition: { duration: 0.38, ease: 'easeInOut', times:[0,.14,.3,.46,.62,.8,1] },
};
```
Simultanément :
- anneau `inset 0 0 0 2px var(--danger)` : `opacity 0→1→0` sur 380 ms ;
- un tooltip `--danger` apparaît 1 400 ms au-dessus de la carte : « Vous devez couper » /
  « Vous devez fournir à ♦ » / « Ce n'est pas votre tour » — **message explicite de la règle violée**,
  jamais un générique « coup interdit » ;
- vibration `navigator.vibrate(18)` sur mobile si autorisée ;
- les cartes **réellement jouables** pulsent une fois : `scale [1, 1.04, 1]`, 260 ms, stagger 30 ms.
  C'est la réponse pédagogique : on ne dit pas seulement « non », on montre « voilà ».

### 5.11 Pulse du joueur actif

```tsx
<motion.div
  animate={{ scale: [1, 1.06, 1], opacity: [.45, .12, .45] }}
  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
  className="absolute inset-[-6px] rounded-full ring-2 ring-[--team-color]"
/>
```
Un seul élément animé par joueur actif (donc **un seul dans toute l'appli**). Halo derrière l'avatar,
`pointer-events:none`. Stoppé (`repeat: 0`) dès que la file d'événements est non vide, pour ne pas
distraire pendant un vol de carte.

### 5.12 Anneau de timer

```tsx
<motion.circle
  r={radius + 5} pathLength={1} strokeLinecap="round" strokeWidth={3}
  initial={{ pathLength: 1 }}
  animate={{ pathLength: 0 }}
  transition={{ duration: turnMs / 1000, ease: 'linear' }}
  style={{ rotate: -90, stroke: strokeColor }}
/>
```
- `strokeColor` : `--team-*` → `--warn` à 33 % → `--danger` à 15 % (transition CSS 200 ms).
- Sous 5 s, la valeur numérique mono apparaît à côté de l'avatar et pulse à 1 Hz.
- Resynchronisation serveur : si l'écart dépasse 400 ms, on saute (`pathLength` en `duration: 0.15`)
  au lieu d'accélérer — un timer qui accélère est plus perturbant qu'un timer qui saute.

---

## 6. Orchestration : la file d'événements

**Problème** : le serveur peut envoyer 3 événements en 40 ms (pose + fin de pli + début de tour).
Les jouer simultanément casse la lisibilité. **Solution** : un état visuel qui *retarde* l'état
autoritaire.

```
  WebSocket ──► authoritativeState (immédiat, source de vérité, jamais rendu directement)
                      │
                      └─► enqueue(AnimEvent)
                                │
                       AnimationQueue (FIFO, 1 événement bloquant à la fois)
                                │
                                └─► visualState ──► React render
```

```ts
// src/anim/queue.ts
type AnimEvent =
  | { kind:'deal';      phase:1|2;             blocking:true }
  | { kind:'bid';       seat:Seat; action:Bid;  blocking:true }
  | { kind:'take';      seat:Seat; trump:Suit; forced?:boolean; blocking:true }
  | { kind:'play';      seat:Seat; card:CardId; blocking:true }
  | { kind:'trickEnd';  winner:Seat; points:number; blocking:true }
  | { kind:'announce';  seat:Seat; kind2:'belote'|'rebelote'|'declaration'; blocking:false }
  | { kind:'roundEnd';  payload:RoundResult;    blocking:true }
  | { kind:'gameEnd';   payload:GameResult;     blocking:true };

const DURATION: Record<AnimEvent['kind'], (e:AnimEvent)=>number> = {
  deal:      e => e.phase === 1 ? 2020 : 1280,
  bid:       () => 260,
  take:      e => e.forced ? 2100 : 620,   // « valet forcé » : panneau constatif
  play:      e => e.seat === 'S' ? 380 : 420,
  trickEnd:  () => D.hold + 180 + D.base,   // 1140
  announce:  () => 0,                        // non bloquant
  roundEnd:  () => 1800,
  gameEnd:   () => 1400,
};
```

Règles de la file :

1. **Un seul événement bloquant à la fois.** Les non bloquants (`announce`) sont joués immédiatement,
   en parallèle.
2. **Acquittement, pas minuterie aveugle.** Le composant appelle `queue.ack(eventId)` dans
   `onAnimationComplete`. Un **watchdog** de `DURATION + 250 ms` force l'avancement si l'ACK
   n'arrive pas (onglet en arrière-plan, animation avortée).
3. **Rattrapage** : si `queue.length > 2`, un facteur global `speed = 0.6` est appliqué à toutes les
   durées (`transition.duration *= speed`, `D.hold` → 450 ms). Si `queue.length > 6` (reconnexion),
   `speed = 0` : on applique l'état final sans animation, sauf pour le **dernier** événement.
4. **Onglet caché** : `document.visibilityState === 'hidden'` → `speed = 0`. Au retour, on rend l'état
   courant, jamais un rattrapage de 12 animations.
5. **Le timer et le pulse ne passent jamais par la file** (ce sont des états continus, pas des
   événements).
6. **Barrière de phase** : `roundEnd` et `gameEnd` vident les événements non bloquants en attente
   avant de démarrer.

```ts
export function useAnimationQueue() {
  const [current, setCurrent] = useState<QueuedEvent|null>(null);
  const pending = useRef<QueuedEvent[]>([]);
  const speed = useRef(1);

  const drain = useCallback(() => {
    if (current) return;
    const next = pending.current.shift();
    if (!next) return;
    setCurrent(next);
    const ms = DURATION[next.kind](next) * speed.current;
    next.watchdog = window.setTimeout(() => ack(next.id), ms + 250);
  }, [current]);

  const ack = (id:string) => {
    if (current?.id !== id) return;
    clearTimeout(current.watchdog);
    applyToVisualState(current);
    setCurrent(null);          // useEffect → drain()
  };
  // …
}
```

Un composant **ne lit jamais** `authoritativeState` pour l'affichage. Exception unique : la
surbrillance « jouable » de ma main, calculée sur l'état autoritaire pour que je puisse préparer mon
coup pendant que l'animation adverse se termine (mais le clic reste bloqué jusqu'à `queue.idle`).

---

## 7. Accessibilité

### 7.1 `prefers-reduced-motion`

Un seul point de bascule, dans le provider Framer :

```tsx
const reduce = useReducedMotion();
<MotionConfig reducedMotion="user" transition={reduce ? { duration: 0.12 } : undefined}>
```

| Animation | Comportement en mouvement réduit |
|---|---|
| Distribution | Les cartes **apparaissent** à leur place, fade 120 ms, stagger 30 ms. Durée totale ≤ 600 ms. |
| Pose (local & adverse) | Cross-fade 140 ms : disparition dans la main, apparition dans le slot. Pas de trajet. |
| Flip | Cross-fade dos↔face 160 ms. Pas de `rotateY`. |
| Ramassage | **Le hold passe à 1 100 ms** (compensation : on ne voit plus le mouvement, il faut plus de temps de lecture), puis fade-out 160 ms. |
| Badge atout, toasts | `opacity` seulement, pas de `scale`/`backOut`. |
| Shake illégal | Remplacé par un flash d'anneau `--danger` (opacity 0→1→0, 300 ms) + tooltip. |
| Pulse joueur actif | Anneau statique 3 px + point plein, aucune boucle. |
| Timer | Anneau statique par paliers de 10 % + **valeur numérique toujours visible**. |
| Balayage fin de partie | Supprimé. |

Aucune information n'est portée **uniquement** par le mouvement : c'est le critère d'acceptation.

### 7.2 Contrastes (WCAG 2.2 AA)

| Paire | Ratio | Verdict |
|---|---|---|
| `--text-hi` sur `--surface-1` | 15.2:1 | ✅ AAA |
| `--text-mid` sur `--surface-1` | 8.1:1 | ✅ AAA |
| `--text-lo` sur `--surface-1` | 4.2:1 | ⚠️ **interdit sous 13 px** et jamais pour une info de jeu |
| `--suit-red` sur blanc de carte | 4.83:1 | ✅ AA |
| `--suit-black` sur blanc de carte | 15.9:1 | ✅ AAA |
| `--team-us` sur `--felt-700` | 7.9:1 | ✅ |
| `--team-them` sur `--felt-700` | 7.4:1 | ✅ |
| `--gold` texte sur `--surface-2` | 6.1:1 | ✅ |
| `--text-inv` sur `--gold` (badge preneur) | 9.8:1 | ✅ |

Les états ne sont **jamais** signalés par la seule couleur :
- jouable = liseré vert **+ position surélevée** + `aria-disabled` absent ;
- non jouable = désaturation **+ enfoncement de 10 px** + `aria-disabled="true"` ;
- atout = or **+ pastille glyphe** ♥ dans le coin ;
- équipe = couleur **+ position** (nous = bas/haut, eux = gauche/droite) **+ libellé « NOUS »/« EUX »**.

### 7.3 Couleur des enseignes : symbole + couleur + texte

Chaque carte porte trois canaux redondants : le **glyphe** (♠♥♦♣), la **couleur**, et le
`aria-label` complet (« Valet de cœur, atout, jouable »). Le mode daltonien (§2.5) ajoute la lettre.
Les boutons de choix de couleur au 2e tour d'enchères affichent **glyphe + nom écrit** :
`[♠ Pique] [♥ Cœur] [♦ Carreau] [♣ Trèfle]`.

### 7.4 Clavier & lecteurs d'écran

| Touche | Action |
|---|---|
| `←` `→` | Parcourir la main (roving tabindex, une seule carte dans l'ordre de tabulation) |
| `Entrée` / `Espace` | Jouer la carte focalisée |
| `1`–`8` | Jouer la n-ième carte |
| `P` | Passer (enchères) · `T` : prendre |
| `L` | Annoncer le dernier pli au lecteur d'écran |
| `Échap` | Fermer une feuille / annuler une sélection |

- Anneau de focus : `outline: 3px solid #FFFFFF; outline-offset: 3px` — blanc pur, visible sur le
  feutre **et** sur le blanc de carte grâce à l'offset qui l'assied sur le fond sombre.
- `role="log" aria-live="polite"` sur le journal des annonces et sur un `<div class="sr-only">` qui
  narre chaque événement : « Ana joue le 10 de pique. Luc remporte le pli, 21 points. »
- La table est un `role="application"` avec `aria-roledescription="table de belote"`.
- Cible tactile : 44 × 44 px minimum sur tous les boutons ; les cartes de la main dérogent en largeur
  (38 px) mais compensent en hauteur (108 px) et sont contiguës, sans zone morte.

### 7.5 Tailles minimales

- Carte cliquable : **64 px de large** (plancher absolu, §2.8).
- Texte d'information de jeu : **12 px** minimum, en poids 600.
- Compteur de cartes restantes : toujours un **chiffre**, jamais uniquement une pile de dos.

---

## 8. Performance — comment tenir 60 fps

1. **Seules `transform` et `opacity` sont animées.** Zéro animation de `box-shadow`, `filter`,
   `background`, `width`, `height`, `top`, `left`. Les ombres se croisent en `opacity` sur deux
   couches préexistantes.
2. **`will-change: transform` est posé au démarrage d'une animation et retiré à sa fin**
   (`onAnimationStart` / `onAnimationComplete`). Jamais en CSS statique sur 32 nœuds.
3. **Plafond de nœuds animés simultanément : 12.** La distribution (le pire cas) anime au maximum
   3 cartes en vol grâce au stagger inter-paquets.
4. **`#flight-layer`** : un unique conteneur `position:fixed; inset:0; pointer-events:none;
   perspective:1200px; contain:strict`. Les cartes en vol y sont téléportées → aucune promotion de
   couche sur les conteneurs de jeu.
5. **`contain: paint`** sur `.card`, `.card-back`, les panneaux HUD et l'encart dernier pli.
6. **La planche sprite est préchargée** ; aucune carte ne peut apparaître avant son décodage
   (`await img.decode()` avant la première distribution).
7. **`LayoutGroup` + `layoutDependency={trickVersion}`** : sans ça, Framer remesure tous les nœuds à
   chaque render. Avec, il ne remesure que quand la version du pli change.
8. Le **grain du feutre** est un SVG data-URI de 180 octets, peint une fois, en `opacity: .05` — pas
   un PNG de bruit ni une animation.
9. **Pas de `backdrop-filter` sur la table** (coûteux sur GPU intégré) : réservé aux overlays de fin
   de manche/partie, quand plus rien d'autre ne bouge.
10. Budget vérifiable : profil Chrome DevTools « CPU 4× slowdown », scénario = distribution complète
    + 8 plis. Critère : **aucune frame > 20 ms**, `Layout Shift` cumulé = 0.

---

## 9. Checklist d'implémentation

- [ ] `scripts/build-cards.ts` : filtrage 32 cartes, recolorisation, effacement des index natifs,
      planche 8×4, AVIF + WebP.
- [ ] `tokens.css` + `tailwind.config.ts` conformes §2.1 / §2.12.
- [ ] `<Card>` avec index HTML, variante atout, mode daltonien, `aria-label` complet.
- [ ] `<CardBack>` 100 % CSS, lisible à 30 px.
- [ ] `anim/tokens.ts` — **aucune durée en dur ailleurs dans le code**.
- [ ] `useAnimationQueue` avec ACK + watchdog + rattrapage + gestion `visibilitychange`.
- [ ] `LayoutGroup` global avec `layoutId = card.id` stable sur la manche.
- [ ] `#flight-layer` en portal.
- [ ] Encart dernier pli : présent sur **tous** les breakpoints, jamais masqué.
- [ ] Badge preneur + glyphe d'atout collé à l'avatar (et dupliqué dans le bandeau **uniquement**
      en portrait).
- [ ] Parcours clavier complet de la main.
- [ ] Passage complet du jeu en `prefers-reduced-motion: reduce` sans perte d'information.
- [ ] Profil DevTools 4× slowdown : aucune frame > 20 ms.
- [ ] Cas `forcedJack` : aucun bouton PRENDRE/PASSER affiché, panneau constatif de 2 100 ms.
- [ ] Libellés d'enchères conformes à `docs/RULES.md` (D40, D41) — toute divergence de vocabulaire
      entre l'UI et le moteur est un bug.
