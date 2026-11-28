# Où vit une table

## Aujourd'hui

- **La page** est servie par Vercel, rebâtie à chaque poussée sur `main`
  (`vercel.json`). Son build pose `VITE_CHANNEL_URL`, l'adresse du salon.
- **Les tables** vivent dans le Worker Cloudflare `belotom-salon`
  (`packages/worker`), dans **un seul** Durable Object (`idFromName`, nom fixe).
  Il importe le concentrateur et le gestionnaire de `@belotom/server` tels
  quels : `Hub` aiguille, `RoomManager` tient les tables.
- **Le canal** est un WebSocket nu sur `/ws` : des cadres `req` / `ack` / `ev`
  (`packages/engine/src/transport.ts`), et côté client un `Channel` qui corrèle
  les accusés et se reconnecte seul (`channel.ts`).
- **En développement**, `npm run dev` lance le client Vite et un petit salon
  Node sur `ws` (port 3001, `packages/server/src/ws-node.ts`) qui monte le même
  `Hub` et le même `RoomManager` : le protocole est identique à celui du
  Worker. Vite relaie `/ws` jusqu'à lui, le client n'a rien à configurer.

Le worker se déploie depuis `packages/worker` (`npx wrangler deploy`) ; sa
santé se lit sur `https://belotom-salon.yamstom-worker.workers.dev/health`.

## Pourquoi un Durable Object

Le salon a d'abord tourné dans une fonction Vercel. Mesuré en production :
vingt-quatre connexions simultanées réparties sur seize processus, donc des
tables introuvables d'un processus à l'autre (« aucune table avec ce code »),
et toutes les connexions coupées ensemble au plafond d'invocation (315 s).

Un Durable Object est le contraire d'une fonction : **unique** — toutes les
tables au même endroit — et **sans invocation** — aucune connexion bornée dans
le temps. Vérifié : 360 secondes sans échanger un octet, zéro coupure
(`npm run smoke:endurance -w @belotom/server` avec `BELOTOM_CHANNEL_URL`).

## Éprouver

```sh
# une partie complète à quatre, sur un salon Node monté pour l'occasion
npm run smoke:ws -w @belotom/server

# la même contre le Worker déployé
BELOTOM_CHANNEL_URL=wss://belotom-salon.yamstom-worker.workers.dev/ws npm run smoke:ws -w @belotom/server
```

## Ce qui reste

**La durabilité entre deux déploiements.** Les tables vivent dans la mémoire de
l'objet : déployer le worker les perd. Le stockage de l'objet est fait pour ça,
et Yamstom montre le chemin — son gestionnaire passe par une interface de
magasin dont le stockage d'un Durable Object n'est qu'une implémentation.

**L'hibernation.** Sans elle, l'objet reste éveillé tant qu'une connexion est
ouverte. Le palier gratuit couvre très largement le trafic actuel, mais pas un
onglet oublié ouvert des semaines. L'activer demande de reconstruire le
concentrateur après chaque éviction et de sortir toutes les échéances dans
l'état.
