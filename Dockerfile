# Le serveur temps réel, en processus qui vit.
#
# C'est la correction de fond du bug de déconnexions. Hébergé en fonctions, le
# serveur n'en est pas un : chaque connexion peut démarrer son propre processus,
# avec ses propres tables en mémoire, et chaque connexion est coupée au bout de
# la durée maximale d'une invocation. Mesuré en production sur belotom.tombp.fr :
# vingt-quatre connexions simultanées ont donné seize processus distincts, et
# toutes les connexions ouvertes tombent ensemble à trois cent quinze secondes.
#
# Une table de belote est un état partagé entre quatre joueurs. Elle a besoin
# d'un processus, pas d'une invocation.

FROM node:22-slim AS build
WORKDIR /app

# Les manifestes d'abord : tant qu'ils ne changent pas, l'installation est
# réutilisée telle quelle d'une image à l'autre.
COPY package.json package-lock.json ./
COPY packages/engine/package.json packages/engine/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
RUN npm ci --workspaces --include-workspace-root

COPY tsconfig.base.json ./
COPY packages/engine packages/engine
COPY packages/server packages/server
RUN npm run build -w @belotom/engine

FROM node:22-slim AS run
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules node_modules
COPY --from=build /app/package.json package.json
COPY --from=build /app/tsconfig.base.json tsconfig.base.json
COPY --from=build /app/packages/engine packages/engine
COPY --from=build /app/packages/server packages/server

# Le client n'est pas embarqué : il reste servi par le CDN, qui fait ça mieux.
# Ce processus ne s'occupe que du temps réel.
EXPOSE 8080
ENV PORT=8080
CMD ["npm", "run", "start"]
