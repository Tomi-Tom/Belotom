#!/usr/bin/env python3
"""Pipeline d'assets des cartes.

Les PNG sources (`playing_cards/white/*.png`) sont des cartes 655x930 dont
l'encre est un aplat unique corail `(255, 85, 85)` sur fond blanc opaque, avec
des coins arrondis transparents. Deux traitements sont nécessaires :

1. **Recolorisation.** Toutes les couleurs partagent la même encre corail : on
   ne distingue pas un coeur d'un pique d'un coup d'oeil. Chaque couleur est
   donc repeinte, en préservant l'anti-aliasing.
2. **Effacement des index de coin.** L'illustration centrale est identique pour
   toutes les valeurs numériques d'une même couleur (l'as et le 10 de trèfle
   sont indiscernables) : le rang n'est porté que par les index de coin, trop
   petits pour être lus à la taille d'une main. Ils sont effacés ici et
   redessinés en HTML/CSS côté client, ce qui les rend lisibles à toute échelle
   et permet d'y greffer le marquage d'atout.

Deux jeux sont produits :
  - `classic` : pique/trèfle noirs, coeur/carreau rouges ;
  - `four`    : quatre couleurs distinctes (confort de lecture en jeu rapide).

Sortie : `packages/client/public/cards/<theme>/<ID>.webp` (ex. `AS.webp`).
Usage : `npm run cards`
"""

from __future__ import annotations

import sys
from pathlib import Path

try:
    import numpy as np
    from PIL import Image
except ImportError:  # pragma: no cover
    sys.exit("Pillow et numpy sont requis : pip3 install Pillow numpy")

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "playing_cards" / "white"
OUTPUT = ROOT / "packages" / "client" / "public" / "cards"

# Encre et fond des PNG sources.
INK_GREEN = 85
BG = np.array([255.0, 255.0, 255.0])

# Zone d'index d'un coin, mesurée sur l'union des 52 cartes sources (l'encre y
# tient dans 15..145 x 40..228) et arrondie avec de la marge.
CORNER_W, CORNER_H = 190, 260

# Nom de fichier source -> lettre de couleur utilisée par le moteur.
SUITS = {"Pikes": "S", "Hearts": "H", "Tiles": "D", "Clovers": "C"}
# Nom de fichier source -> rang utilisé par le moteur (32 cartes de belote).
RANKS = {"7": "7", "8": "8", "9": "9", "10": "10", "Jack": "J", "Queen": "Q", "King": "K", "A": "A"}

THEMES = {
    "classic": {"S": (28, 36, 49), "C": (28, 36, 49), "H": (198, 32, 53), "D": (198, 32, 53)},
    "four": {"S": (28, 36, 49), "C": (16, 128, 79), "H": (198, 32, 53), "D": (29, 111, 203)},
}

CARD_WIDTH = 340
CARD_HEIGHT = 483

# Certaines sources sont mal nommées à l'origine.
FILENAME_FIXES = {"Hearts_6": "Heats_6"}


def source_path(suit_name: str, rank_name: str) -> Path:
    stem = f"{suit_name}_{rank_name}"
    stem = FILENAME_FIXES.get(stem, stem)
    return SOURCE / f"{stem}_white.png"


def blank_indices(image: Image.Image) -> Image.Image:
    """Efface les index haut-gauche et bas-droite, en gardant les coins arrondis.

    Seules les composantes RVB sont repeintes : le canal alpha est laissé
    intact, sinon les coins arrondis redeviendraient carrés.
    """
    data = np.array(image)
    height, width = data.shape[0], data.shape[1]
    data[0:CORNER_H, 0:CORNER_W, :3] = 255
    data[height - CORNER_H : height, width - CORNER_W : width, :3] = 255
    return Image.fromarray(data, "RGBA")


def recolor(image: Image.Image, target: tuple[int, int, int]) -> Image.Image:
    """Remplace l'encre corail par `target` en préservant l'anti-aliasing.

    Le canal vert passe de 255 (fond) à 85 (encre) : il donne directement le
    taux de couverture de l'encre, qu'on utilise pour interpoler entre le fond
    blanc et la couleur cible.
    """
    data = np.asarray(image, dtype=np.float32)
    coverage = np.clip((255.0 - data[:, :, 1]) / (255.0 - INK_GREEN), 0.0, 1.0)[:, :, None]
    rgb = BG + (np.array(target, dtype=np.float32) - BG) * coverage
    data[:, :, :3] = rgb
    return Image.fromarray(data.round().astype(np.uint8), "RGBA")


def main() -> int:
    if not SOURCE.is_dir():
        sys.exit(f"Dossier source introuvable : {SOURCE}")

    sources: dict[str, Image.Image] = {}
    for suit_name, suit in SUITS.items():
        for rank_name, rank in RANKS.items():
            path = source_path(suit_name, rank_name)
            if not path.is_file():
                sys.exit(f"Carte source manquante : {path}")
            sources[f"{rank}{suit}"] = blank_indices(Image.open(path).convert("RGBA"))

    count = 0
    for theme, palette in THEMES.items():
        out_dir = OUTPUT / theme
        out_dir.mkdir(parents=True, exist_ok=True)
        for card_id, source in sources.items():
            image = recolor(source, palette[card_id[-1]])
            image = image.resize((CARD_WIDTH, CARD_HEIGHT), Image.LANCZOS)
            image.save(out_dir / f"{card_id}.webp", "WEBP", quality=92, method=6)
            count += 1
        print(f"  {theme:8s} -> {out_dir.relative_to(ROOT)}")

    print(f"{count} cartes générées.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
