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
