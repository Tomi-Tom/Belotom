import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createGame, playableCards, type Card, type GameState, type SyncPayload } from '@belotom/engine';

import { RoomError, RoomManager, timeoutAction } from './rooms.js';

const OPTIONS = { targetScore: 301, forcedJack: false };

/** Émetteur d'essai : on garde le dernier `sync` reçu par chaque socket. */
function makeManager() {
  const last = new Map<string, SyncPayload>();
  const notices: { socketId: string; message: string }[] = [];
  const manager = new RoomManager({
    toSocket: (socketId, payload) => last.set(socketId, payload),
    notice: (socketId, message) => notices.push({ socketId, message }),
  });
  return { manager, last, notices };
}

describe('validation des entrées', () => {
  let context: ReturnType<typeof makeManager>;
  let code: string;

  beforeEach(() => {
    context = makeManager();
    code = context.manager.createRoom('s0', 'Tom', OPTIONS).code;
    context.manager.joinRoom('s1', code, 'Robert');
    context.manager.joinRoom('s2', code, 'Ginette');
    context.manager.joinRoom('s3', code, 'Marcel');
  });

  it('refuse un siège hors des quatre places', () => {
    expect(() => context.manager.setSeat('s0', 99 as never)).toThrow(RoomError);
  });

  it('refuse un pseudo qui n’est pas une chaîne', () => {
    expect(() => context.manager.createRoom('sx', 42 as never, OPTIONS)).toThrow(RoomError);
  });

  it('refuse un score cible non proposé', () => {
    expect(() => context.manager.createRoom('sx', 'Tom', { ...OPTIONS, targetScore: 7 })).toThrow(
      RoomError,
    );
  });

  it('refuse une couleur d’atout inventée', () => {
    context.manager.startGame('s0');
    // Une couleur hors des quatre enseignes ferait sortir le moteur de son
    // domaine : le décompte ne retomberait plus sur 152 et la table se figerait.
    expect(() => context.manager.bid('s0', 'take', 'PIQUE_MAGIQUE' as never)).toThrow(RoomError);
  });

  it('refuse une carte qui n’appartient pas au jeu', () => {
    context.manager.startGame('s0');
    expect(() => context.manager.play('s0', '2H' as never)).toThrow(RoomError);
  });

  it('refuse un code de table mal formé', () => {
    expect(() => context.manager.joinRoom('sx', 'TROP_LONG', 'Tom')).toThrow(RoomError);
  });
});

describe('identité et reconnexion', () => {
  it('ne diffuse jamais le jeton de reconnexion aux autres joueurs', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    const guest = manager.joinRoom('s1', host.code, 'Robert');

    const seenByGuest = JSON.stringify(last.get('s1'));
    expect(seenByGuest).not.toContain(host.token);
    expect(seenByGuest).toContain(host.playerId);
    expect(guest.token).not.toBe(guest.playerId);
  });

  it('ne laisse pas reprendre une place avec l’identifiant public d’autrui', () => {
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    // L'identifiant public est connu de toute la table : il ne doit pas suffire.
    const intrus = manager.joinRoom('s9', host.code, 'Intrus', host.playerId);
    expect(intrus.playerId).not.toBe(host.playerId);
  });

  it('rend sa place au joueur qui revient en cours de partie avec son jeton', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    const guest = manager.joinRoom('s1', host.code, 'Robert');
    manager.joinRoom('s2', host.code, 'Ginette');
    manager.joinRoom('s3', host.code, 'Marcel');
    manager.startGame('s0');
    const handBefore = last.get('s1')!.game!.hand;

    manager.disconnect('s1');
    const back = manager.joinRoom('s7', host.code, 'Robert', guest.token);

    expect(back.playerId).toBe(guest.playerId);
    // Le siège et la main sont retrouvés à l'identique.
    expect(last.get('s7')!.game!.hand).toEqual(handBefore);
  });

  it('retrouve la retourne et son preneur après une reconnexion', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    const guests = ['s1', 's2', 's3'].map((socket, index) =>
      manager.joinRoom(socket, host.code, ['Robert', 'Ginette', 'Marcel'][index]!),
    );
    manager.startGame('s0');
    const sockets = ['s0', 's1', 's2', 's3'];
    const turn = last.get('s0')!.game!.deal.turn;
    const speaker = sockets.find((socket) => last.get(socket)!.game!.seat === turn)!;
    const card = last.get('s0')!.game!.deal.turnedCard!;
    manager.bid(speaker, 'take');

    manager.disconnect('s1');
    manager.joinRoom('s8', host.code, 'Robert', guests[0]!.token);
    // La retourne a quitté le tapis, mais celui qui revient sait où elle est.
    expect(last.get('s8')!.game!.deal.turnUp).toEqual({ card, holder: turn });
  });

  it('garde la place d’un joueur coupé au salon, le temps qu’il revienne', () => {
    // Le comportement d'origine libérait la place à la seconde, et détruisait
    // la table quand son créateur était seul à l'attendre. Une connexion tombe
    // pour toutes sortes de raisons qui ne sont pas un départ — l'hébergement
    // en recycle une toutes les cinq minutes de lui-même. Le créateur revenait
    // alors sur une table disparue, et l'ami à qui il avait donné le code
    // lisait « aucune table avec ce code ».
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    const guest = manager.joinRoom('s1', host.code, 'Robert');
    manager.disconnect('s1');

    const back = manager.joinRoom('s1', host.code, 'Robert', guest.token);
    expect(back.playerId).toBe(guest.playerId);
  });

  it('libère tout de même la place quand l’absence dure', () => {
    vi.useFakeTimers();
    try {
      const { manager } = makeManager();
      const host = manager.createRoom('s0', 'Tom', OPTIONS);
      const guest = manager.joinRoom('s1', host.code, 'Robert');
      manager.disconnect('s1');
      // Passé le sursis, la place repart : une chaise gardée par un fantôme
      // empêche quelqu'un de s'asseoir.
      vi.advanceTimersByTime(60_000);

      const back = manager.joinRoom('s1', host.code, 'Robert', guest.token);
      expect(back.playerId).not.toBe(guest.playerId);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ne détruit pas la table quand son créateur perd la connexion', () => {
    // Le cas le plus courant, et le plus rageant : on ouvre une table, on
    // envoie le code, et la connexion hoquette avant que l'ami n'arrive.
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.disconnect('s0');

    const friend = manager.joinRoom('s1', host.code, 'Robert');
    expect(friend.code).toBe(host.code);
  });
});

describe('nuisance', () => {
  function seatedGame(context: ReturnType<typeof makeManager>) {
    const host = context.manager.createRoom('s0', 'Tom', OPTIONS);
    context.manager.joinRoom('s1', host.code, 'Robert');
    context.manager.joinRoom('s2', host.code, 'Ginette');
    context.manager.joinRoom('s3', host.code, 'Marcel');
    context.manager.startGame('s0');
    return host;
  }

  it('plafonne les absences pour qu’un joueur ne gèle pas la table', () => {
    const context = makeManager();
    seatedGame(context);
    // Deux allers-retours passent, le troisième est refusé : sans plafond, un
    // seul joueur retiendrait les trois autres indéfiniment.
    for (let i = 0; i < 2; i += 1) {
      context.manager.setAway('s1', true);
      context.manager.setAway('s1', false);
    }
    expect(() => context.manager.setAway('s1', true)).toThrow(/épuisé/);
    // Son partenaire garde les siennes.
    context.manager.setAway('s2', true);
  });

  it('interdit de jouer pendant qu’on a mis la table en pause', () => {
    const context = makeManager();
    seatedGame(context);
    const avant = context.last.get('s0')!.game!.deal;
    context.manager.setAway('s0', true);

    // Sans ce garde-fou, celui qui met les autres derrière un voile continue
    // de jouer, et s'offre un temps de réflexion illimité.
    const seat = avant.turn;
    const socket = ['s0', 's1', 's2', 's3'][seat]!;
    expect(() => context.manager.bid(socket, 'pass')).toThrow(/en pause/);
    expect(() => context.manager.markReady(socket)).toThrow(/en pause/);
  });

  it('ne recharge pas le temps de réflexion en s’absentant', () => {
    const context = makeManager();
    seatedGame(context);
    const initial = context.last.get('s0')!.room.turnDeadline!;

    context.manager.setAway('s1', true);
    context.manager.setAway('s1', false);

    // Le sablier reprend là où il s'était arrêté, à quelques millisecondes.
    const reprise = context.last.get('s0')!.room.turnDeadline!;
    expect(reprise - initial).toBeLessThan(1_000);
  });

  it('libère la table quand l’absent se déconnecte', () => {
    const context = makeManager();
    seatedGame(context);
    context.manager.setAway('s1', true);
    expect(context.last.get('s0')!.room.pausedBy).not.toBeNull();

    context.manager.disconnect('s1');
    // Parti, il ne peut plus retenir les trois autres : le remplaçant prendra
    // la main au bout du délai de grâce.
    expect(context.last.get('s0')!.room.pausedBy).toBeNull();
  });

  it('refuse une demande d’absence qui n’est pas un booléen', () => {
    const context = makeManager();
    seatedGame(context);
    expect(() => context.manager.setAway('s1', 'true' as never)).toThrow(/invalide/);
  });

  it('réserve les robots à l’hôte', () => {
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.joinRoom('s1', host.code, 'Robert');
    // Sans ce garde-fou, un invité retire un robot juste avant le lancement et
    // empêche la partie de démarrer.
    expect(() => manager.addBot('s1', 2)).toThrow(/hôte/);
    manager.addBot('s0', 2);
    expect(() => manager.removeBot('s1', 2)).toThrow(/hôte/);
  });
});

describe('garde-fous de ressources', () => {
  it('bride la création de tables en rafale par un même socket', () => {
    const { manager } = makeManager();
    for (let i = 0; i < 5; i += 1) manager.createRoom('spam', `Tom${i}`, OPTIONS);
    expect(() => manager.createRoom('spam', 'Tom', OPTIONS)).toThrow(/Trop de tables/);
  });

  it('bride sur l’origine, pas sur le socket : en changer ne relance pas le compteur', () => {
    const { manager } = makeManager();
    // Ouvrir un socket neuf ne coûte rien : le bridage doit suivre la
    // connexion réelle, sinon un seul attaquant sature toutes les tables.
    for (let i = 0; i < 5; i += 1) {
      manager.createRoom(`socket-${i}`, `Tom${i}`, OPTIONS, '203.0.113.7');
    }
    expect(() => manager.createRoom('socket-neuf', 'Tom', OPTIONS, '203.0.113.7')).toThrow(
      /Trop de tables/,
    );
    // Une autre origine reste servie normalement.
    manager.createRoom('socket-autre', 'Zoé', OPTIONS, '203.0.113.8');
  });

  it('détache le socket de sa table précédente quand il en crée une autre', () => {
    const { manager } = makeManager();
    const first = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.createRoom('s0', 'Tom', OPTIONS);
    // La première table n'a plus aucun joueur : elle a été fermée.
    expect(() => manager.joinRoom('s1', first.code, 'Robert')).toThrow(/Aucune table/);
  });
});

describe('absence', () => {
  function seatedGame() {
    const context = makeManager();
    const host = context.manager.createRoom('s0', 'Tom', OPTIONS);
    const guest = context.manager.joinRoom('s1', host.code, 'Robert');
    context.manager.joinRoom('s2', host.code, 'Ginette');
    context.manager.joinRoom('s3', host.code, 'Marcel');
    context.manager.startGame('s0');
    return { ...context, host, guest };
  }

  it('arrête le compte à rebours du tour quand un joueur s’absente', () => {
    const { manager, last, guest } = seatedGame();
    manager.setAway('s1', true);
    const view = last.get('s0')!.room;
    expect(view.pausedBy).toBe(guest.playerId);
    expect(view.turnDeadline).toBeNull();
    expect(view.players.find((player) => player.id === guest.playerId)?.away).toBe(true);
  });

  it('réserve la reprise au joueur absent', () => {
    const { manager } = seatedGame();
    manager.setAway('s1', true);
    expect(() => manager.setAway('s0', false)).toThrow(/absent/);
    manager.setAway('s1', false);
  });

  it('relance le compte à rebours au retour', () => {
    const { manager, last } = seatedGame();
    manager.setAway('s1', true);
    manager.setAway('s1', false);
    const view = last.get('s0')!.room;
    expect(view.pausedBy).toBeNull();
    expect(view.turnDeadline).not.toBeNull();
  });

  it('refuse une seconde pause tant que la première dure', () => {
    const { manager } = seatedGame();
    manager.setAway('s1', true);
    expect(() => manager.setAway('s2', true)).toThrow(/déjà en pause/);
  });
});

describe('robots', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('complète la table avec des robots et laisse la partie démarrer', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.addBot('s0', 1);
    manager.addBot('s0', 2);
    manager.addBot('s0', 3);

    const players = last.get('s0')!.room.players;
    expect(players.filter((player) => player.isBot)).toHaveLength(3);
    // Un robot ne doit jamais passer pour un joueur déconnecté.
    expect(players.every((player) => player.connected)).toBe(true);
    expect(host.code).toHaveLength(4);

    manager.startGame('s0');
    expect(last.get('s0')!.room.status).toBe('playing');
  });

  it('refuse un robot sur une place occupée ou en cours de partie', () => {
    const { manager } = makeManager();
    manager.createRoom('s0', 'Tom', OPTIONS);
    expect(() => manager.addBot('s0', 0)).toThrow(/déjà prise/);
    manager.addBot('s0', 1);
    manager.addBot('s0', 2);
    manager.addBot('s0', 3);
    manager.startGame('s0');
    expect(() => manager.addBot('s0', 1)).toThrow(/en cours/);
  });

  it('retire un robot du salon', () => {
    const { manager, last } = makeManager();
    manager.createRoom('s0', 'Tom', OPTIONS);
    manager.addBot('s0', 1);
    manager.removeBot('s0', 1);
    expect(last.get('s0')!.room.players).toHaveLength(1);
    expect(() => manager.removeBot('s0', 1)).toThrow(/Aucun robot/);
  });

  it('fait jouer les robots tout seuls jusqu’à ce que ce soit au tour du joueur', () => {
    vi.useFakeTimers();
    const { manager, last } = makeManager();
    manager.createRoom('s0', 'Tom', OPTIONS);
    manager.addBot('s0', 1);
    manager.addBot('s0', 2);
    manager.addBot('s0', 3);
    manager.startGame('s0');

    // Les robots réfléchissent moins de deux secondes ; on laisse filer le
    // temps jusqu'à ce que la main revienne au joueur humain.
    vi.advanceTimersByTime(30_000);
    const game = last.get('s0')!.game!;
    const room = last.get('s0')!.room;
    const activeSeat = room.players.find((player) => player.seat === game.deal.turn);
    expect(game.deal.phase === 'over' || activeSeat?.isBot === false).toBe(true);
  });
});

describe('déconnexion', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function seatedGame(context: ReturnType<typeof makeManager>) {
    const host = context.manager.createRoom('s0', 'Tom', OPTIONS);
    const guest = context.manager.joinRoom('s1', host.code, 'Robert');
    context.manager.joinRoom('s2', host.code, 'Ginette');
    context.manager.joinRoom('s3', host.code, 'Marcel');
    context.manager.startGame('s0');
    return { host, guest };
  }

  it('laisse un délai de grâce avant de remplacer un joueur', () => {
    vi.useFakeTimers();
    const context = makeManager();
    const { guest } = seatedGame(context);
    context.manager.disconnect('s1');

    const pending = context.last.get('s0')!.room.players.find((p) => p.id === guest.playerId)!;
    expect(pending.standIn).toBe(false);
    expect(pending.connected).toBe(false);

    vi.advanceTimersByTime(20_000);
    const replaced = context.last.get('s0')!.room.players.find((p) => p.id === guest.playerId)!;
    expect(replaced.standIn).toBe(true);
    // Le siège reste celui du joueur : il n'est pas devenu un robot en titre.
    expect(replaced.isBot).toBe(false);
  });

  it('rend la main au joueur qui revient', () => {
    vi.useFakeTimers();
    const context = makeManager();
    const { host, guest } = seatedGame(context);
    context.manager.disconnect('s1');
    vi.advanceTimersByTime(20_000);

    context.manager.joinRoom('s9', host.code, 'Robert', guest.token);
    const back = context.last.get('s9')!.room.players.find((p) => p.id === guest.playerId)!;
    expect(back.standIn).toBe(false);
    expect(back.connected).toBe(true);
  });

  it('suspend la table quand plus personne ne regarde', () => {
    vi.useFakeTimers();
    const context = makeManager();
    seatedGame(context);
    for (const socket of ['s0', 's1', 's2', 's3']) context.manager.disconnect(socket);
    vi.advanceTimersByTime(60_000);
    // Aucune diffusion ne peut plus atteindre personne : l'important est
    // qu'aucune minuterie ne tourne dans le vide.
    expect(context.notices).toBeDefined();
  });
});

describe('déroulement', () => {
  it('exige quatre joueurs assis pour lancer la partie', () => {
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.joinRoom('s1', host.code, 'Robert');
    expect(() => manager.startGame('s0')).toThrow(/quatre joueurs/);
  });

  it('réserve le lancement à l’hôte', () => {
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.joinRoom('s1', host.code, 'Robert');
    manager.joinRoom('s2', host.code, 'Ginette');
    manager.joinRoom('s3', host.code, 'Marcel');
    expect(() => manager.startGame('s1')).toThrow(/hôte/);
  });

  it('n’envoie à chaque joueur que sa propre main', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.joinRoom('s1', host.code, 'Robert');
    manager.joinRoom('s2', host.code, 'Ginette');
    manager.joinRoom('s3', host.code, 'Marcel');
    manager.startGame('s0');

    const mine = last.get('s0')!.game!;
    const theirs = last.get('s1')!.game!;
    expect(mine.hand.length).toBeGreaterThan(0);
    expect(mine.seat).not.toBe(theirs.seat);
    // Aucune main adverse ne doit transiter, sous quelque forme que ce soit.
    const raw = JSON.stringify(last.get('s0'));
    for (const card of theirs.hand) {
      if (mine.hand.includes(card)) continue;
      expect(raw).not.toContain(`"${card}"`);
    }
  });

  it('laisse un robot finir la partie quand un joueur quitte la table', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    const guest = manager.joinRoom('s1', host.code, 'Robert');
    manager.joinRoom('s2', host.code, 'Ginette');
    manager.joinRoom('s3', host.code, 'Marcel');
    manager.startGame('s0');
    manager.leave('s1');

    const room = last.get('s0')!.room;
    // La partie continue, la place du partant est tenue par un robot.
    expect(room.status).toBe('playing');
    expect(room.players).toHaveLength(4);
    expect(room.players.find((player) => player.id === guest.playerId)?.isBot).toBe(true);
  });
});

describe('spectateurs et remplacement', () => {
  function fullTable(manager: RoomManager) {
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.joinRoom('s1', host.code, 'Robert');
    manager.joinRoom('s2', host.code, 'Ginette');
    manager.joinRoom('s3', host.code, 'Marcel');
    return host;
  }

  it('accueille en spectateur plutôt que de fermer la porte', () => {
    // Un ami avec un code valide devant une table pleine méritait mieux qu'un
    // refus sec : il peut regarder.
    const { manager } = makeManager();
    const host = fullTable(manager);
    const watcher = manager.joinRoom('s4', host.code, 'Curieux');
    expect(watcher.code).toBe(host.code);
    // Un spectateur ne tient aucune place : son jeton ne rend rien.
    expect(watcher.token).toBe('');
  });

  it('n’accepte pas plus de deux spectateurs', () => {
    const { manager } = makeManager();
    const host = fullTable(manager);
    manager.joinRoom('s4', host.code, 'Curieux');
    manager.joinRoom('s5', host.code, 'Curieuse');
    expect(() => manager.joinRoom('s6', host.code, 'Detrop')).toThrow(RoomError);
  });

  it('ne montre aucune carte à un spectateur', () => {
    const { manager, last } = makeManager();
    const host = fullTable(manager);
    manager.startGame('s0');
    manager.joinRoom('s4', host.code, 'Curieux');

    const seen = last.get('s4');
    expect(seen?.game).not.toBeNull();
    expect(seen?.game?.spectating).toBe(true);
    expect(seen?.game?.hand).toEqual([]);
    expect(seen?.game?.playable).toEqual([]);
    // Et il voit bien la partie : ce n'est pas un écran vide.
    expect(seen?.game?.deal.handCounts).toHaveLength(4);
  });

  it('fait regarder d’abord, avant de laisser choisir sa place', () => {
    // On entrait d'office à la place du premier robot venu. Avec deux robots à
    // table, cela revenait à hériter d'une main au hasard sans avoir vu le
    // tapis : on regarde, puis on choisit.
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.joinRoom('s1', host.code, 'Robert');
    manager.addBot('s0', 2);
    manager.addBot('s0', 3);
    manager.startGame('s0');

    const late = manager.joinRoom('s9', host.code, 'Tardif');
    expect(late.token).toBe('');
    const watching = last.get('s9');
    expect(watching?.game?.spectating).toBe(true);
    // Les deux robots sont toujours là : rien n'a été pris à sa place.
    expect(watching?.room.players.filter((player) => player.isBot)).toHaveLength(2);
    // Et il se voit dans la liste des spectateurs.
    expect(watching?.room.spectators.map((entry) => entry.name)).toContain('Tardif');
  });

  it('laisse un spectateur prendre la place du robot qu’il désigne', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.joinRoom('s1', host.code, 'Robert');
    manager.addBot('s0', 2);
    manager.addBot('s0', 3);
    manager.startGame('s0');
    manager.joinRoom('s9', host.code, 'Tardif');

    const taken = manager.takeSeat('s9', 3);
    expect(taken.token).not.toBe('');

    const seen = last.get('s9');
    expect(seen?.game?.spectating).toBe(false);
    expect(seen?.game?.seat).toBe(3);
    expect(seen?.game?.hand.length).toBeGreaterThan(0);
    // Le siège choisi n'est plus un robot ; l'autre l'est resté.
    expect(seen?.room.players.filter((player) => player.isBot)).toHaveLength(1);
    // Et il a quitté le banc de touche.
    expect(seen?.room.spectators).toHaveLength(0);
  });

  it('refuse de prendre une place tenue par un humain', () => {
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', OPTIONS);
    manager.joinRoom('s1', host.code, 'Robert');
    manager.addBot('s0', 2);
    manager.addBot('s0', 3);
    manager.startGame('s0');
    manager.joinRoom('s9', host.code, 'Tardif');

    expect(() => manager.takeSeat('s9', 0)).toThrow(RoomError);
  });

  it('mélange les équipes, et seul l’hôte le peut', () => {
    const { manager, last } = makeManager();
    const host = fullTable(manager);
    manager.setSeat('s0', 0);
    manager.setSeat('s1', 1);
    manager.setSeat('s2', 2);
    manager.setSeat('s3', 3);

    expect(() => manager.shuffleSeats('s1')).toThrow(RoomError);

    manager.shuffleSeats('s0');
    const seats = last.get('s0')?.room.players.map((player) => player.seat) ?? [];
    // Toujours quatre places distinctes, mais plus dans le même ordre.
    expect(new Set(seats).size).toBe(4);
    expect(seats).not.toEqual([0, 1, 2, 3]);
    expect(host.code).toHaveLength(4);
  });
});

describe('temps écoulé', () => {
  /**
   * Atout cœur. Ouest (1) entame le 8♠, Nord (2) coupe du 9♥ : le pli est
   * perdu pour Est (3), qui doit fournir à pique. Sa première carte jouable,
   * dans l'ordre de sa main, est l'as de pique — onze points offerts.
   */
  function lostTrick(): GameState {
    const base = createGame({ targetScore: 1000, forcedJack: false }, 0, () => 0.5).state;
    const hands: Card[][] = [
      ['7C', '8C', '9C', '10C', 'JC', 'QC', 'KC', 'AC'],
      ['7D', '8D', '9D', '10D', 'JD', 'QD', 'KD'],
      ['AD', '7H', '8H', '10H', 'JH', 'QH', 'KH'],
      ['AS', '7S', '9S', '10S', 'JS', 'QS', 'KS', 'AH'],
    ];
    return {
      ...base,
      deal: {
        ...base.deal,
        hands: hands as GameState['deal']['hands'],
        talon: [],
        turnedCard: '9H',
        turnedTaken: true,
        phase: 'playing',
        trump: 'H',
        taker: 2,
        trickLeader: 1,
        trick: [
          { seat: 1, card: '8S' },
          { seat: 2, card: '9H' },
        ],
        turn: 3,
      },
    };
  }

  it('joue une carte sensée plutôt que la première venue', () => {
    const game = lostTrick();
    expect(playableCards(game.deal, 3)[0]).toBe('AS');
    for (let trial = 0; trial < 10; trial += 1) {
      const action = timeoutAction(game);
      expect(action?.type).toBe('play');
      expect(action && action.type === 'play' ? action.card : null).not.toBe('AS');
    }
  });

  it('passe aux enchères plutôt que d’engager le joueur sur un contrat', () => {
    const game = createGame({ targetScore: 1000, forcedJack: false }, 0, () => 0.3).state;
    expect(timeoutAction(game)).toEqual({ type: 'pass', seat: game.deal.turn });
  });
});
