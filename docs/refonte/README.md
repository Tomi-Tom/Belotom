# La refonte — Belotom

Ce dossier est la copie, dans ce dépôt, de ce que la refonte de la collection
a produit pour ce jeu. L'original et les onze autres vivent dans le dépôt
[`Tomi-Tom/mini-games-docs`](https://github.com/Tomi-Tom/mini-games-docs),
sous `docs/refonte/`.

| Document | Ce qu'il contient |
|---|---|
| [`audit.md`](audit.md) | L'audit du 8 septembre 2026 : chiffres, défauts par gravité, ce qu'il ne faut pas casser, direction d'identité |
| [`plan.md`](plan.md) | Le plan d'implémentation, tâche par tâche, avec ses tests, ses commandes et ses commits |
| [`synthese-collection.md`](synthese-collection.md) | Ce que les douze audits disent ensemble, le système commun `@tombp/arcade`, l'ordre des paliers |
| [`decisions.md`](decisions.md) | Les questions posées à Tom et sa réponse du 8 septembre : **les défauts des plans, partout** |




## Où en est-on

**Vague 1, lancée le 8 septembre 2026, terminée le 13 septembre 2026.** Le
périmètre de cette vague pour ce dépôt : les parties 1, 2 et 4 du plan
(corrections qui rendent le jeu vrai, socle de test de rendu, rythme). Les
parties 3, 5 et 6 (paquet commun, identité et motion, vérification finale)
forment la vague 2, qui attend la publication de `@tombp/arcade` : rien n'y a
été commencé, la première tâche à ouvrir sera la 3.1.

**Commits de la vague 1**, dans l'ordre du plan (chacun est une tâche,
testée) :

- 1.1 `8a8a6c5` Donne un vrai corps aux cartes numériques : sept trèfles pour un 7, un seul pour l'as
- 1.2 `4277f4d` Ajoute clampBoxSize : une taille se borne à la place réelle, pas l'inverse
- 1.3 `cba4daf` Donne sa rangée au tapis : le pli se réduit avant de recouvrir un siège
- 1.4 `62e9d01` Replie le libellé d'atout sous 360 px au lieu de le réduire à un liseré
- 1.5 `4212fe8` Fait entrer le worker — le code qui sert la production — dans le typecheck et les tests
- 1.6 `5523dc6` Le bandeau de connexion perdue respecte l'encoche, comme le reste de la barre du haut
- 2.1 `0e5caf1` Installe jsdom et Testing Library : le socle qui manquait pour rendre un composant
- 2.2 `76330dc` Extrait la traduction du HUD en module pur, testable sans navigateur
- 2.3 `6a5b83e` Premier test de rendu : monte le HUD sur une fixture, plus aucun composant à zéro test
- 2.4 — vérification seule, déjà satisfaite par `4212fe8` : aucun diff, donc aucun commit
- 4.1 `1e6c036` Simule le rythme d'une partie, moteur pur, pour chiffrer le choix du score par défaut
- 4.2 `9d301b2` Passe le score cible par défaut à 501 : 1000 était le format le plus long, offert par défaut

(`7a51e36` a déposé ces documents et l'état de la pause ; ce n'est pas une
tâche du plan.)

**État de l'arbre à la fin de la vague :** rien en cours, `npm run typecheck`
et `npm test` verts à la racine — 221 tests passés, 3 ignorés, sur les quatre
paquets. Deux chiffres à retenir pour la suite : la simulation (tâche 4.1)
mesure 5,4 donnes en moyenne pour 501 points contre 11,1 pour 1000 ; et deux
tests du moteur (`bot.test.ts`, `invariants.test.ts`, inchangés depuis août)
tournent à 48–49 s pour un délai de 60 s, plus un à 4,9 s pour 5 s. Ils
échouent si une autre suite lourde tourne en même temps sur la machine ; ce
n'est pas une régression, seulement un délai serré.

## Reprendre

1. Lire `plan.md`, repérer la première tâche dont le commit n'est pas dans la
   liste ci-dessus (les messages de commit nomment ce qu'ils font).
2. Regarder le travail en cours : s'il correspond à cette tâche, le terminer
   (test, typecheck, commit) ; sinon le mettre de côté.
3. Continuer tâche par tâche, avec `superpowers:executing-plans` : le test
   d'abord, un commit par tâche, `npm run check` toutes les cinq tâches, push
   à la fin.
4. Les parties qui adoptent `@tombp/arcade` attendent que le paquet soit
   publié (voir `synthese-collection.md` et `decisions.md`).
