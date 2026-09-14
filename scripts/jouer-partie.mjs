#!/usr/bin/env node
/**
 * Quatre navigateurs qui jouent une partie entière, sans réfléchir.
 *
 * C'est la seule vérification qui traverse tout : le serveur, le moteur, le
 * réseau, et les quatre écrans à la fois. Un test de rendu monte un composant
 * sur une fixture ; celui-ci fait ce que font quatre personnes, et il voit ce
 * qu'aucun test unitaire ne peut voir — une erreur de console au vingtième
 * pli, une requête qui part en 500 à la troisième donne, une partie qui
 * n'arrive jamais à sa fin.
 *
 * La stratégie est celle du robot le plus bête : passer au premier tour des
 * enchères, prendre au second dès qu'on a la parole — sinon les quatre
 * passent deux fois et la donne se redonne indéfiniment — et jouer la
 * première carte que la table déclare jouable. On ne cherche pas à bien
 * jouer : on cherche à finir.
 *
 *   node scripts/jouer-partie.mjs http://localhost:5173
 *
 * Chaque passage laisse une table derrière lui, et le serveur en tolère huit
 * par origine pendant un quart d'heure : au neuvième lancement d'affilée sur
 * le même serveur de développement, c'est lui qui refuse, pas le jeu. On le
 * lit dans le message rapporté.
 *
 * Sortie : le nombre d'erreurs, de donnes, l'équipe gagnante et la durée. Un
 * échec sort en code 1.
 */

import { chromium } from 'playwright';

const URL = process.argv[2] ?? 'http://localhost:5173';
/** Au-delà, ce n'est plus une partie longue : c'est une partie bloquée. */
const BUDGET_MS = 10 * 60 * 1000;
const NOMS = ['Chloé', 'Denis', 'Alice', 'Bruno'];

const vert = (s) => `\x1b[32m${s}\x1b[0m`;
const rouge = (s) => `\x1b[31m${s}\x1b[0m`;

/** Un joueur : son contexte, sa page, et ce que sa page a signalé de travers. */
async function ouvrir(navigateur, nom, incidents, adresse) {
  const contexte = await navigateur.newContext({ viewport: { width: 1280, height: 800 } });
  await contexte.addInitScript(
    ([cle, valeur]) => window.localStorage.setItem(cle, JSON.stringify(valeur)),
    ['belotom.name', nom],
  );
  const page = await contexte.newPage();
  page.on('pageerror', (erreur) => incidents.push(`${nom} — erreur : ${erreur.message}`));
  page.on('response', (reponse) => {
    if (reponse.status() >= 400) incidents.push(`${nom} — ${reponse.status()} ${reponse.url()}`);
  });
  await page.goto(adresse, { waitUntil: 'networkidle', timeout: 60_000 });
  return { nom, contexte, page };
}

/**
 * Clique si la cible est là et vivante, et dit si elle l'était.
 *
 * `count()` interroge le DOM une fois et rend la main : c'est ce qui rend la
 * boucle tenable. Un `click()` à court délai sur une cible absente attend son
 * délai entier — trois joueurs sur quatre n'ont rien à faire à un instant
 * donné, et cette attente-là, multipliée par quatre sondes et par quelques
 * centaines de tours, dépassait à elle seule le budget de la partie.
 */
async function cliquer(page, selecteur) {
  const cible = page.locator(selecteur).first();
  if ((await cible.count()) === 0) return false;
  try {
    await cible.click({ timeout: 2_000 });
    return true;
  } catch {
    // La table a bougé entre la vue et le clic : ce n'est pas un incident, le
    // tour suivant reverra l'état réel.
    return false;
  }
}

/** Ce qui est cliquable, dans l'ordre où il faut le tenter. */
const GESTES = [
  // Second tour des enchères : on prend la première couleur proposée. À
  // tenter avant « Passer », qui est présent aux deux tours.
  ['pris', 'button[title^="Prendre à"]:not(:disabled)'],
  // Premier tour : on passe, toujours.
  ['passé', 'button:not(:disabled):text-is("Passer")'],
  // En jeu : la première carte que la table déclare jouable.
  ['joué', '.card--playable'],
  // Entre deux donnes : le récapitulatif attend qu'on le referme.
  ['prêt', 'button:not(:disabled):has-text("Donne suivante")'],
];

/**
 * Un tour de boucle pour un joueur : enchérir, ou jouer, ou rien.
 *
 * Rien est le cas normal : trois joueurs sur quatre n'ont rien à faire à un
 * instant donné, et c'est la page qui décide, pas l'automate.
 */
async function agir({ page }) {
  for (const [geste, selecteur] of GESTES) {
    if (await cliquer(page, selecteur)) return geste;
  }
  return null;
}

/**
 * Attend que la table s'ouvre — ou dit pourquoi elle ne s'ouvre pas.
 *
 * Un `waitForSelector` seul rend un délai dépassé et rien d'autre, alors que
 * le serveur a presque toujours expliqué son refus dans un bandeau : table
 * inconnue, table pleine, trop de tables ouvertes depuis cette connexion. Ce
 * message-là vaut vingt secondes d'attente muette, et il s'efface au bout de
 * quelques secondes — on le guette donc au lieu de le chercher après coup.
 */
async function attendreLaTable(page, quoi) {
  const echeance = Date.now() + 20_000;
  while (Date.now() < echeance) {
    if ((await page.locator('[aria-label="Disposition de la table"]').count()) > 0) return;
    const bandeaux = await page.locator('[role="status"][aria-live="polite"]').allInnerTexts();
    const dit = bandeaux.join(' ').trim();
    if (dit) throw new Error(`${quoi} : « ${dit} »`);
    await page.waitForTimeout(150);
  }
  throw new Error(`${quoi} : la table ne s'ouvre pas, et rien n'est dit`);
}

/** Ce que la page dit de la fin de partie, ou `null` tant qu'elle n'y est pas. */
const lireFin = (page) =>
  page.evaluate(() => {
    const fin = document.querySelector('.arcade-fin');
    if (!fin) return null;
    return {
      verdict: fin.querySelector('.arcade-fin-verdict')?.textContent ?? '',
      lignes: [...fin.querySelectorAll('.arcade-fin-lignes li')].map((l) => l.textContent ?? ''),
      donnes: fin.querySelectorAll('.arcade-fin-libre li').length,
    };
  });

async function main() {
  const debut = Date.now();
  const incidents = [];
  const navigateur = await chromium.launch();
  const joueurs = [];

  try {
    // L'hôte crée la table ; les trois autres arrivent par le lien
    // d'invitation, page neuve, comme des invités réels — la table n'étant pas
    // pleine, `room:join` les assoit d'office, il n'y a pas de siège à choisir.
    const hote = await ouvrir(navigateur, NOMS[0], incidents, URL);
    joueurs.push(hote);
    await hote.page.getByRole('button', { name: 'Créer la table' }).click();
    await attendreLaTable(hote.page, 'création de la table');
    const code = await hote.page.evaluate(() => location.hash.replace('#/t/', ''));
    if (!/^[A-Z0-9]{4}$/.test(code)) throw new Error(`code de table illisible : « ${code} »`);

    for (const nom of NOMS.slice(1)) {
      const invite = await ouvrir(navigateur, nom, incidents, `${URL}/#/t/${code}`);
      joueurs.push(invite);
      await invite.page.getByRole('button', { name: 'Rejoindre la table' }).click();
      await attendreLaTable(invite.page, `${nom} rejoint la table`);
    }

    await hote.page.getByRole('button', { name: 'Lancer la partie' }).click({ timeout: 20_000 });

    // La partie. On interroge la structure de l'écran de fin plutôt que le
    // texte de la table : un libellé change, `.arcade-fin` non.
    let fin = null;
    while (Date.now() - debut < BUDGET_MS) {
      for (const joueur of joueurs) await agir(joueur);

      fin = await lireFin(hote.page);
      if (fin) break;
      await hote.page.waitForTimeout(120);
    }

    // La fin doit être vue des quatre écrans, pas seulement de celui qui
    // menait la boucle : une partie finie chez l'hôte et bloquée chez un autre
    // est exactement le genre de chose que cet automate existe pour voir.
    if (fin) {
      for (const joueur of joueurs.slice(1)) {
        await joueur.page
          .waitForSelector('.arcade-fin', { timeout: 15_000 })
          .catch(() => incidents.push(`${joueur.nom} — la partie ne se termine pas sur son écran`));
      }
    }

    const secondes = Math.round((Date.now() - debut) / 1000);
    if (fin === null) incidents.push(`partie non terminée après ${secondes} s`);
    const vainqueur = fin?.lignes[0] ?? 'aucun';
    const donnes = fin?.donnes ?? 0;

    console.log(
      incidents.length === 0
        ? vert(`0 erreurs, ${donnes} donnes, ${vainqueur}, ${secondes} s écoulées`)
        : rouge(`${incidents.length} incident(s), ${donnes} donnes, ${secondes} s écoulées`),
    );
    for (const incident of incidents) console.log(`  ${incident}`);
    process.exitCode = incidents.length === 0 ? 0 : 1;
  } finally {
    await navigateur.close();
  }
}

await main();
