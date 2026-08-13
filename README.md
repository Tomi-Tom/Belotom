# Belotom

La belote classique en ligne : on crée une table, on partage le code, et on joue à quatre en deux équipes de deux.

## Stack

| Brique | Choix | Pourquoi |
| --- | --- | --- |
| Moteur de règles | TypeScript pur, sans dépendance | testable seul, partagé entre serveur et client |
| Serveur | Node + Express + Socket.IO | temps réel bidirectionnel, autorité unique sur l'état de jeu |
| Client | React 19 + Vite + Tailwind CSS 4 + Motion | itération rapide, animations fluides |
| Tests | Vitest | les règles de belote sont un terrain à pièges, elles sont couvertes ligne à ligne |

Le serveur est **l'unique autorité** : il ne transmet à chaque joueur que ce qu'il a le droit de voir (sa main, le dos des cartes des autres) et revalide chaque action avec le moteur. Le client rejoue les mêmes règles uniquement pour l'affichage (griser les cartes injouables).

## Organisation

```
packages/
  engine/   moteur de belote (cartes, obligations de jeu, enchères, décompte)
  server/   rooms, protocole Socket.IO, parties en mémoire
  client/   interface de jeu React
scripts/
  build-cards.py   recolorisation et optimisation des cartes vers WebP
docs/
  RULES.md      contrat d'implémentation des règles, tiré du règlement FFB
  UX.md         direction artistique et spécification des animations
  DECISIONS.md  choix faits là où la demande laissait une zone d'ombre
playing_cards/     PNG sources fournis (non servis en production)
```

## Démarrage

```bash
npm install
npm run dev          # serveur sur :3001 + client sur :5173
```

Puis ouvrir http://localhost:5173. Pour jouer à moins de quatre, le salon propose **« + Robot »** sur chaque place libre : les robots sont tenus par le serveur, ils ne voient que leur propre main et jouent tout seuls. Un robot prend aussi la main d'un joueur déconnecté au bout de quinze secondes, et la lui rend dès son retour.

## En ligne

**https://belotom.vercel.app** — déployé, jouable.

```bash
npx vercel deploy --prod       # redéploie
```

Le canal temps réel vit sous `/api/socket` (`api/socket.ts` exporte le serveur, la plateforme gère l'écoute), le client buildé est servi en statique. Serveur et client dérivent le même chemin, il n'y a rien à accorder à la main.

### Ou chez soi, sur un seul port

```bash
npm run build     # moteur + client
npm start         # sert le client et le temps réel sur le même port
```

Le serveur écoute sur `PORT` (3001 par défaut) et sert `packages/client/dist` s'il existe : une seule origine, donc pas de CORS à configurer. C'est aussi la façon de jouer sur un réseau local, sans rien déployer.

Dans les deux cas, les parties vivent en mémoire : un redéploiement ou un redémarrage ferme les tables en cours (voir `docs/DECISIONS.md`).

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | serveur et client en parallèle, avec rechargement à chaud |
| `npm test` | tests du moteur de règles |
| `npm run typecheck` | vérification TypeScript des trois paquets |
| `npm run build` | build de production du client |
| `npm run cards` | régénère les assets de cartes depuis `playing_cards/` (nécessite Pillow + numpy) |
| `npm run bots -w @belotom/server -- CODE` | connecte des robots depuis l'extérieur, pour éprouver le chemin réseau |
| `npm run smoke -w @belotom/server` | fait jouer quatre clients Socket.IO jusqu'à la victoire |

Les deux derniers scripts visent le serveur local par défaut ; `BOTS_URL` / `SMOKE_URL` et `BOTS_PATH` / `SMOKE_PATH` les pointent ailleurs :

```bash
SMOKE_URL=https://belotom.vercel.app SMOKE_PATH=/api/socket npm run smoke -w @belotom/server
```

## Assets de cartes

Les PNG fournis utilisent une encre unique corail pour les quatre couleurs, ce qui rend un coeur et un pique indistinguables en jeu. `scripts/build-cards.py` recolorise chaque couleur en préservant l'anti-aliasing et produit deux jeux en WebP :

- `classic` — pique et trèfle noirs, coeur et carreau rouges ;
- `four` — quatre couleurs distinctes, plus lisible en jeu rapide.

Le jeu est sélectionnable depuis les réglages du client.
