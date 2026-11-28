# Belotom

La belote classique en ligne : on crée une table, on partage le code, et on joue à quatre en deux équipes de deux.

## Stack

| Brique | Choix | Pourquoi |
| --- | --- | --- |
| Moteur de règles | TypeScript pur, sans dépendance | testable seul, partagé entre serveur et client |
| Temps réel | WebSocket natif, salon dans un Durable Object Cloudflare | une seule instance pour toutes les tables, aucune connexion bornée dans le temps |
| Client | React 19 + Vite + Tailwind CSS 4 + Motion | itération rapide, animations fluides |
| Tests | Vitest | les règles de belote sont un terrain à pièges, elles sont couvertes ligne à ligne |

Le serveur est **l'unique autorité** : il ne transmet à chaque joueur que ce qu'il a le droit de voir (sa main, le dos des cartes des autres) et revalide chaque action avec le moteur. Le client rejoue les mêmes règles uniquement pour l'affichage (griser les cartes injouables).

## Organisation

```
packages/
  engine/   moteur de belote (cartes, obligations de jeu, enchères, décompte)
  server/   le salon : tables, robots, concentrateur — partagé avec le Worker, + serveur Node local
  worker/   le salon en production (Cloudflare Worker + Durable Object)
  client/   interface de jeu React
scripts/
  build-cards.py   recolorisation et optimisation des cartes vers WebP
docs/
  RULES.md      contrat d'implémentation des règles, tiré du règlement FFB
  UX.md         direction artistique et spécification des animations
  DECISIONS.md  choix faits là où la demande laissait une zone d'ombre
  HEBERGEMENT.md  où vivent la page et les tables
playing_cards/     PNG sources fournis (non servis en production)
```

## Démarrage

```bash
npm install
npm run dev          # salon local sur :3001 + client sur :5173 (Vite relaie /ws)
```

Puis ouvrir http://localhost:5173. Pour jouer à moins de quatre, le salon propose **« + Robot »** sur chaque place libre : les robots sont tenus par le serveur, ils ne voient que leur propre main et jouent tout seuls. Un robot prend aussi la main d'un joueur déconnecté au bout de quinze secondes, et la lui rend dès son retour.

## En ligne

**https://belotom.tombp.fr** — la page est servie par Vercel (à chaque poussée sur `main`), les tables vivent dans le Worker Cloudflare `belotom-salon` ; le build vise son canal par `VITE_CHANNEL_URL`, posée dans `vercel.json`. Voir `docs/HEBERGEMENT.md`.

Les parties vivent en mémoire de l'objet : redéployer le worker ferme les tables en cours (voir `docs/DECISIONS.md`).

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | serveur et client en parallèle, avec rechargement à chaud |
| `npm test` | tests du moteur de règles |
| `npm run typecheck` | vérification TypeScript des quatre paquets |
| `npm run build` | build de production du client |
| `npm run cards` | régénère les assets de cartes depuis `playing_cards/` (nécessite Pillow + numpy) |
| `npm run bots -w @belotom/server -- CODE` | connecte des robots depuis l'extérieur, pour éprouver le chemin réseau |
| `npm run smoke:ws -w @belotom/server` | fait jouer quatre clients jusqu'à la victoire, sur un salon local monté pour l'occasion |

Pour viser le Worker plutôt que le salon local : `BOTS_URL=wss://belotom-salon.yamstom-worker.workers.dev/ws`, ou `BELOTOM_CHANNEL_URL=…` pour `smoke:ws` et `smoke:endurance`.

## Assets de cartes

Les PNG fournis utilisent une encre unique corail pour les quatre couleurs, ce qui rend un coeur et un pique indistinguables en jeu. `scripts/build-cards.py` recolorise chaque couleur en préservant l'anti-aliasing et produit deux jeux en WebP :

- `classic` — pique et trèfle noirs, coeur et carreau rouges ;
- `four` — quatre couleurs distinctes, plus lisible en jeu rapide.

Le jeu est sélectionnable depuis les réglages du client.
