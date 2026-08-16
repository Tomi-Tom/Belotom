# Où vit une table, et pourquoi plus dans une fonction

## Deux maux, une seule cause

Le client de ce jeu portait déjà le diagnostic, mesuré en production :

> vingt-quatre connexions simultanées ont donné seize processus, et une table
> créée sur l'un était introuvable depuis l'autre

Et le même hébergement coupe toute connexion au bout de la durée maximale d'une
invocation — 300 s, le plafond du plan Hobby, déclaré dans `vercel.json`.

Les deux viennent du même choix : le serveur est une **fonction**. Une fonction
se duplique à la demande, donc les tables s'éparpillent ; et elle a une durée de
vie bornée, donc les connexions tombent.

## La sortie

Un **Durable Object** répond aux deux d'un coup, parce qu'il est exactement le
contraire d'une fonction : **unique** et **durable**.

- `idFromName('salon')` est déterministe : toutes les connexions du monde
  atterrissent sur le même objet. Une table créée par l'un est visible par tous.
- Un objet n'a pas d'invocation, donc aucune connexion n'est bornée dans le
  temps.

**Vérifié** : 360 secondes sans échanger un octet, zéro coupure, connexion
jamais rouverte, table intacte au réveil (`npm run smoke:endurance`).

## Ce qui a changé, et ce qui n'a pas changé

**Le gestionnaire de tables n'a pas bougé.** Il garde ses tables en mémoire et
travaille de façon synchrone. Dans un processus dupliqué, c'était le défaut ;
dans un objet unique et monofilaire, c'est exactement ce qu'il faut. Toute la
logique de belote est intacte, et ses 43 tests aussi.

**Socket.IO a été remplacé** par un canal WebSocket nu, parce qu'il ne tourne pas
sur un Worker. Trois pièces, dans le moteur avec le reste du contrat réseau :
le cadrage des messages (`transport.ts`), le canal client (`channel.ts`), et le
concentrateur serveur (`hub.ts`), qui ne connaît que `send` et `close` — c'est ce
qui lui permet de tourner aussi bien derrière Node que dans un Worker.

**Le client choisit son transport au build.** Sans `VITE_CHANNEL_URL`, rien ne
change : Socket.IO, comme aujourd'hui. Avec, le canal natif vers le Durable
Object. Le reste de l'application ne voit pas la différence.

## Allumer

```
VITE_CHANNEL_URL=https://belotom-salon.<sous-domaine>.workers.dev
```

à poser dans le build Vercel. Le client reste servi par Vercel ; seul le socket
déménage.

Le worker se déploie depuis `packages/worker` :

```sh
npm run deploy -w @belotom/worker
```

## Éprouver

```sh
# une partie complète à quatre, sur le serveur Node local
npm run smoke:ws -w @belotom/server

# la même contre le Durable Object déployé
BELOTOM_CHANNEL_URL=wss://…/ws npm run smoke:ws -w @belotom/server

# six minutes sans rien envoyer : le plafond existe-t-il encore ?
BELOTOM_CHANNEL_URL=wss://…/ws npx tsx packages/server/src/smoke-endurance.ts
```

Le canal natif est **éteint par défaut** sur le serveur Node
(`BELOTOM_NATIVE_CHANNEL=1` pour l'allumer) : les deux transports ont chacun leur
gestionnaire, donc leurs tables, et une table ouverte sur l'un est invisible
depuis l'autre. Tant que la bascule n'est pas faite, mieux vaut qu'ils ne se
croisent pas.

## Ce qui reste

**La durabilité entre deux déploiements.** Les tables vivent dans la mémoire de
l'objet : déployer le worker les perd, comme aujourd'hui sur Vercel. Le stockage
de l'objet est fait pour ça, et Yamstom montre le chemin — son gestionnaire passe
par une interface de magasin dont le stockage d'un Durable Object n'est qu'une
implémentation. C'est le prochain pas, et il ne touchera ni le protocole ni le
client.

**L'hibernation.** Sans elle, l'objet reste éveillé tant qu'une connexion est
ouverte, et sa durée est comptée. Le palier gratuit offre environ 28 heures
d'objet éveillé par jour — très largement de quoi couvrir le trafic actuel, mais
pas un onglet oublié ouvert des semaines. L'activer demande de reconstruire le
concentrateur après chaque éviction et de sortir toutes les échéances dans
l'état.

**Le contournement devenu inutile.** `App.tsx` force une reconnexion après trois
échecs de reprise, pour « refaire le tirage du processus ». Derrière un objet
unique il n'y a plus de tirage : ce code peut disparaître une fois la bascule
confirmée.
