# Belotom

**TBP-001** · La belote en ligne, à quatre joueurs en deux équipes de deux. On crée une table, on
partage le code, on joue ; les places vides peuvent être tenues par des robots.

- En ligne : https://belotom.tombp.fr
- Statut : jouable, affiché dans l'arcade (https://arcade.tombp.fr)
- Dépôt : https://github.com/Tomi-Tom/Belotom

## Reprendre en 2 minutes

Il faut **Node 24** (celui des contrôles automatiques). `package.json` annonce « 20 ou plus », mais
Vitest, jsdom et Wrangler, dans les versions verrouillées, demandent au moins 22.22.

```bash
npm install
npm run dev          # salon local sur le port 3001 + page sur http://localhost:5173
```

`npm run dev` compile le moteur, puis lance les deux ensemble. Séparément : `npm run dev:server`
et `npm run dev:client`. Pour jouer seul, « + Robot » remplit les places libres du salon.

Avant de livrer, dans cet ordre (le premier compile le moteur dont les tests ont besoin) :

```bash
npm run typecheck                        # les quatre paquets
npm test                                 # moteur, serveur, client, worker
npm run build                            # la page de production
npm run smoke:ws -w @belotom/server      # quatre clients jouent une partie entière sur un salon local
```

`.github/workflows/ci.yml` rejoue ces contrôles à chaque push sur `main` et sur chaque pull request.

Autres outils :

| Commande | Effet |
|---|---|
| `npm run smoke:endurance -w @belotom/server` | garde une connexion ouverte six minutes ; exige `BELOTOM_CHANNEL_URL`, l'adresse du salon à éprouver |
| `npm run bots -w @belotom/server -- CODE` | fait entrer des robots par le réseau dans la table CODE |
| `node scripts/jouer-partie.mjs http://localhost:5173` | quatre vrais navigateurs jouent une partie (Playwright) |
| `npm run cards` | refabrique les images de cartes (Python 3, Pillow et numpy) |

## Où est quoi

```
packages/
  engine/   les règles, en TypeScript pur : ni réseau, ni horloge
  server/   le salon : tables, robots, délais. Partagé avec le worker, + un salon Node local
  worker/   le salon en production (Cloudflare Worker + Durable Object)
  client/   la page (React, Vite, Tailwind)
playing_cards/   images de cartes d'origine, non servies en ligne
scripts/         fabrication et vérification des cartes, partie jouée au navigateur
docs/            règles, interface, décisions, hébergement
vendor/          copie figée du paquet commun @tombp/arcade
```

À ouvrir en premier :

- **Règles** : `packages/engine/src/game.ts` (déroulé), `rules.ts` (cartes jouables), `scoring.ts` (décompte)
- **Ce que chacun a le droit de voir** : `packages/engine/src/views.ts`
- **Réseau** : `packages/engine/src/protocol.ts` (messages), `transport.ts` et `channel.ts` (connexion)
- **Serveur** : `packages/server/src/rooms.ts` (tables), `hub.ts` (aiguillage des messages)
- **Production** : `packages/worker/src/index.ts`, `porte.ts` (sites admis, limite de débit)
- **Page** : `packages/client/src/main.tsx`, `App.tsx`, puis `screens/Home.tsx`, `Lobby.tsx`, `Table.tsx`
- **État côté page** : `packages/client/src/lib/store.ts` ; **styles** : `packages/client/src/styles/`

## Comment ça marche

1. Le joueur clique une carte : `packages/client/src/lib/actions.ts` envoie `game:play` par WebSocket
   (une connexion qui reste ouverte) sur `/ws`.
2. Le serveur rejoue l'action dans le moteur. **Il est seul à décider** ; la page applique les mêmes
   règles uniquement pour griser les cartes injouables.
3. Il renvoie à chacun un `sync` filtré : sa main, et le dos des cartes des autres.
4. La page met les `sync` en file et les affiche au rythme des animations. Elle est donc
   volontairement un peu en retard sur le serveur.

**État.** Les tables vivent en mémoire dans un seul Durable Object (un petit serveur à exemplaire
unique chez Cloudflare). Rien n'est enregistré.

**Coupure.** Le navigateur garde un jeton secret (`belotom.tokens`) qui rend la place au retour. En
partie, un robot joue pour l'absent après 15 s et rend la main dès qu'il revient. Au salon, la place
est gardée 45 s. Un joueur présent mais inactif est joué d'office après 45 s. Une table sans personne
disparaît après 15 min.

**Robots.** Tenus par le serveur, ils ne reçoivent que la vue de leur siège (`packages/engine/src/bot.ts`).

## L'univers et le téléphone

**Le téléphone a ses propres écrans**, dans `packages/client/src/components/poche/`.
L'ordinateur et la tablette gardent les leurs.

« Le Bistrot » : un café de village à 18 h, chêne ciré, tapis bordeaux, score à la craie. Polices
Ultra, Kalam et Zilla Slab. Le décor est dans `packages/client/src/decor/`. Trois jeux de cartes au
choix : bistrot (par défaut), classique, quatre couleurs.

Sur téléphone, `packages/client/src/lib/layout.ts` calcule la taille et la place des cartes ;
`styles/table.css` gère les encoches et le format couché, `styles/index.css` la hauteur d'écran.

## Mise en ligne

- **La page part toute seule** : chaque push sur `main` est reconstruit par Vercel (`vercel.json`).
- **Le serveur se déploie à la main**, après `npx wrangler login` une fois :

```bash
npm run build -w @belotom/engine && npm run deploy -w @belotom/worker
```

Santé du serveur : https://belotom-salon.yamstom-worker.workers.dev/health

Variables (noms seulement) : `VITE_CHANNEL_URL` (adresse du serveur, posée dans `vercel.json`),
`ORIGINES` (sites admis, dans `packages/worker/wrangler.jsonc`), `PORT` (salon local) ; pour les
essais, `BOTS_URL`, `BELOTOM_CHANNEL_URL`, `BELOTOM_HOLD_MS`.

## Pièges connus

- **Redéployer le worker ferme toutes les tables en cours.**
- Si le protocole change, page et worker doivent partir ensemble : Vercel ne déploie pas le worker.
- Les dessins d'origine ne portent pas la valeur de la carte (l'as et le 10 sont identiques). Elle est
  effacée à la fabrication puis redessinée en CSS : ne pas la retirer.
- `scripts/jouer-partie.mjs` laisse une table à chaque passage ; le serveur en refuse après huit en un quart d'heure.
- Changer une fiche au hub ne change rien ici tant que l'archive de `vendor/` n'est pas remplacée.

## Documentation, crédits

- [docs/RULES.md](docs/RULES.md) : les règles, tirées du règlement de la Fédération française de belote
- [docs/DECISIONS.md](docs/DECISIONS.md) : les choix et leurs raisons
- [docs/HEBERGEMENT.md](docs/HEBERGEMENT.md) : où vivent la page et les tables
- [docs/UX.md](docs/UX.md) : interface et animations (certains fichiers cités n'existent plus)
- [Licences des sons](packages/client/public/sounds/LICENCES.md) : tout est en CC0 (domaine public).
  Sons : Kenney.nl et contributeurs Freesound (dazza007, HowardV, ailett, florian_reinke, Breviceps,
  Matias44)
