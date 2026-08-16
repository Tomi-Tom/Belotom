# Les déconnexions, et les tables introuvables

> **Statut : diagnostic mesuré, correction partielle en place, correction de
> fond en attente d'une décision d'hébergement.**

Deux symptômes étaient rapportés depuis la production :

1. pendant les parties, des déconnexions frappent **tous les joueurs en même
   temps**, régulièrement ;
2. rejoindre une table donne parfois « aucune table avec ce code », **alors que
   la table vient d'être créée**.

Ils n'avaient pas l'air liés. Ils le sont : les deux viennent de ce que le
serveur est déployé comme une **fonction**, alors qu'une table de belote est un
**état partagé qui doit vivre au même endroit pour quatre personnes**.

## Ce qui a été mesuré

Trois sondes, en production, contre `belotom.tombp.fr`. Le serveur a été
instrumenté pour dire qui répond : un identifiant tiré au chargement du module,
exposé par l'évènement `debug:instance`.

### Les connexions sont coupées à trois cent quinze secondes

Deux clients ouverts en même temps, laissés inactifs :

```
  316.1s client0 COUPÉ après 314.9s — transport close
  316.1s client1 COUPÉ après 315.0s — transport close
```

Une seconde observation, indépendante, a donné exactement la même valeur : le
client persistant tombe à `315s`. C'est `maxDuration: 300` de `vercel.json`,
plus la marge de la plateforme. La coupure est donc **structurelle et
synchronisée** : toutes les connexions portées par la même invocation tombent
ensemble, ce qui décrit le premier symptôme au mot près.

Le processus, lui, survit : il répondait encore à `538s` de vie. Ce n'est donc
pas le serveur qui meurt, c'est chaque connexion qui atteint son plafond.

### La concurrence, pas le hasard

Une première mesure avait donné six connexions sur un seul processus, ce qui
semblait innocenter la plateforme. C'était un coup de chance, et il fallait le
corriger : en **séquentiel** — une connexion, une seconde et demie d'attente, la
suivante — dix tentatives sur dix réussissent, parce que l'instance chaude est
réutilisée tant qu'elle est libre. Dès que les connexions arrivent **ensemble**,
d'autres processus démarrent.

C'est exactement pourquoi le bug paraît capricieux : il ne se reproduit pas
quand on teste seul, et il frappe quand quatre amis cliquent sur le lien en même
temps. L'intermittence n'est pas du hasard, c'est de la concurrence.

### Sous la charge, il y a autant de processus que de joueurs

Vingt-quatre connexions ouvertes d'un seul coup :

```
  16 processus distinct(s)

  table ZEKD créée sur fae5132e
  REFUSÉ depuis db890547 : « Aucune table avec ce code »  ← le bug est reproduit
```

Chaque processus a ses propres tables, en mémoire. Quatre amis qui cliquent en
même temps peuvent atterrir sur quatre processus différents : ils ne se voient
pas, et celui qui tape le code lit exactement le message rapporté.

### Une table de salon était détruite à la première coupure

Indépendamment de la plateforme, le code détruisait une table dès que son
dernier socket se fermait :

```js
// En lobby, une déconnexion libère simplement la place.
if (room.status === 'lobby') {
  room.players = room.players.filter((candidate) => candidate !== player);
  if (room.players.length === 0) {
    this.destroy(room);
```

Le cas le plus courant du jeu : on ouvre une table, on envoie le code, on attend.
La moindre coupure — dont celle de trois cent quinze secondes, qui arrive toute
seule — détruisait la table avant que quiconque n'arrive. Le délai de quinze
minutes prévu pour les tables vides n'avait jamais l'occasion de s'appliquer.

### Le premier symptôme déclenche le second

Les deux ne sont pas seulement de la même cause, ils s'enchaînent. À la coupure
des trois cent quinze secondes, le client se reconnecte — mais ce nouveau
handshake peut atterrir sur une **autre** instance, où la table n'existe pas. Le
joueur lit alors « aucune table avec ce code » pour la partie qu'il était en
train de jouer, et se retrouve à l'accueil.

## Ce qui est corrigé

| Correction | Effet |
| --- | --- |
| Une place de salon garde son occupant **quarante-cinq secondes** après une coupure, avec son jeton, son siège et son rôle d'hôte | Une coupure ne coûte plus la table ni la place |
| La table n'est plus détruite à la déconnexion : elle vit jusqu'au ménage périodique | Le code reste valable pendant un quart d'heure |
| Le client **réessaie** sa reprise au lieu d'abandonner au premier échec | Plus d'écran mort après un recyclage |
| `request()` refuse d'émettre sur un socket fermé, et un accusé tardif ne résout plus une promesse déjà rejetée | Une action ne part plus deux fois |
| La reconnexion repart en 250 ms au lieu d'une seconde, plafonnée à trois | La coupure de cinq minutes devient un clignotement |
| Au troisième échec de reprise, la connexion est **rouverte** au lieu d'être réessayée | Refait le tirage du processus, et retombe souvent sur celui qui détient la table |

Ces corrections rendent le jeu utilisable. Elles ne suppriment pas la cause.

## Ce qui reste à décider

La cause tient en une phrase : **une fonction n'est pas un serveur**. Tant que
le temps réel vit dans une fonction, chaque connexion aura une durée maximale et
chaque montée en charge éclatera l'état en autant de mémoires séparées.

Deux voies, et une seule tient.

**Partager l'état entre les processus** (Redis chez Upstash, ou équivalent).
Cela réglerait « aucune table avec ce code », mais **pas** les coupures à cinq
minutes, qui viennent du plafond d'invocation. Il faudrait en plus réécrire tout
`RoomManager` autour d'un stockage asynchrone, minuteries comprises. Beaucoup de
travail pour ne corriger qu'un symptôme sur deux.

**Sortir le serveur temps réel des fonctions.** Un processus qui vit, une seule
machine, l'état en mémoire comme aujourd'hui. Le client reste sur le CDN et vise
le serveur par `VITE_SERVER_URL`. C'est la seule option qui corrige les deux
symptômes, et c'est aussi la moins coûteuse en code : `RoomManager` ne bouge pas
d'une ligne.

Le nécessaire est prêt dans le dépôt : `Dockerfile` et `fly.toml`, réglés pour
une machine unique qui ne s'endort pas — deux machines réintroduiraient
exactement le bug qu'on corrige. Il ne manque qu'un compte et un
`fly launch`.

## Pour les autres jeux du rack

Yamstom, Motustom, MastomMind, Lutom et Bataillotom partagent cette architecture,
donc ce bug. Belotom sert de banc d'essai : ce qui marche ici se répliquera.
