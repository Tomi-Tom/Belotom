import { suitOf, teamOf, type GameView, type RoomView, type Suit } from '@belotom/engine';
import { BoutonSon } from '@tombp/arcade';

import { cardName, rankLabel, suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import { Z } from '../anim/tokens.js';
import { ENSEIGNES } from '../decor/peinture.js';
import { progressText } from '../lib/hud-text.js';
import type { DeckTheme } from '../lib/identity.js';
import { useStore } from '../lib/store.js';
import { HelpButton } from './HelpPanel.js';
import { IconOeil, IconPause, IconSortie } from './Icons.js';

interface HudProps {
  room: RoomView;
  game: GameView;
  compact: boolean;
  ultraCompact: boolean;
  /**
   * Les objets posés dans les coins de la table, comme dans la maquette du
   * Bistrot : l'ardoise du score en haut à gauche, le sous-bock de l'atout en
   * haut à droite sous les plaques des commandes. Seulement sur un écran
   * d'ordinateur assez haut ; ailleurs, la barre d'avant.
   */
  coins?: boolean;
  /** Le tableau de marque, écrit sur l'ardoise. */
  ardoise?: React.ReactNode;
  /** L'antisèche des premières donnes, à la craie sous le score. */
  antiseche?: React.ReactNode;
  onLeave: () => void;
  onAway: () => void;
}

export function Hud({
  room,
  game,
  compact,
  ultraCompact,
  onLeave,
  onAway,
  coins = false,
  ardoise,
  antiseche,
}: HudProps) {
  const theme = useStore((state) => state.deckTheme);
  const pushNotice = useStore((state) => state.pushNotice);
  const myTeam = teamOf(game.seat);
  const them = (1 - myTeam) as 0 | 1;
  const taker = room.players.find((player) => player.seat === game.deal.taker);

  /*
   * La retourne est partie chez le preneur sous les yeux de tous : un joueur
   * attentif s'en souvient, et c'est souvent elle qui décide d'une coupe. Le
   * rappel vient de la vue (`turnUp`), pas d'un souvenir du client : il
   * survit à une reconnexion. Un serveur plus ancien ne la transmet pas — on
   * se tait alors.
   */
  const turnUp = game.deal.turnUp;
  const turnUpHolder =
    turnUp && turnUp.holder !== null
      ? room.players.find((player) => player.seat === turnUp.holder)
      : undefined;
  const turnUpCard = turnUp && turnUpHolder ? turnUp.card : null;
  const turnUpNote = turnUpCard && turnUpHolder && (
    <span
      className="max-w-[11rem] truncate text-[11px]"
      style={{ color: 'var(--text-mid)' }}
      title={`La retourne, ${cardName(turnUpCard)}, est chez ${turnUpHolder.name}`}
    >
      retourne{' '}
      {/* Sur le verre sombre, un pique noir disparaîtrait : la carte s'écrit
          à la craie, comme le reste de la ligne. */}
      <b style={{ color: 'var(--text-hi)' }}>
        {rankLabel(turnUpCard)}
        {suitSymbol(suitOf(turnUpCard))}
      </b>{' '}
      → {turnUpHolder.name}
    </span>
  );

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/#/t/${room.code}`);
      pushNotice('Lien de la table copié');
    } catch {
      pushNotice(`Copie impossible, le code est ${room.code}`, 'error');
    }
  };

  const tableButton = (
    <button
      type="button"
      onClick={copyLink}
      className="glass shrink-0 rounded-xl px-2.5 py-2 text-left transition hover:brightness-125"
      title="Copier le lien d’invitation"
    >
      <span className="block text-[11px] font-semibold" style={{ color: 'var(--text-lo)' }}>
        TABLE
      </span>
      <span className="tnum text-sm font-bold tracking-[0.14em]">{room.code}</span>
    </button>
  );

  // L'avancement reste visible sur tous les formats : sans lui, on ne sait
  // plus où l'on en est dans la manche ni jusqu'où l'on joue.
  const text = progressText({
    dealNumber: game.dealNumber,
    trickNumber: game.deal.trickNumber,
    phase: game.deal.phase,
    targetScore: game.options.targetScore,
    forcedJack: game.options.forcedJack,
  });
  const progress = (
    <p className="text-[12px] leading-tight" style={{ color: 'var(--text-mid)' }}>
      {text.donne}
      {text.pli && ` · ${text.pli}`}
      <span className={compact ? '' : 'block'} style={{ color: 'var(--text-lo)' }}>
        {compact ? ' · ' : ''}
        {text.cible}
        {text.valetForce ? ` · ${text.valetForce}` : ''}
      </span>
    </p>
  );

  // L'atout décide de tous les plis : il occupe le centre de l'écran, à côté
  // des scores, et non un coin. L'enseigne est portée par une tuile blanche —
  // sur le feutre vert, un pique noir disparaîtrait.
  // C'est le contrat qui cède la place, jamais les commandes : la tuile blanche
  // porte l'enseigne, et c'est elle qui décide de tous les plis — elle garde ses
  // 44 px. Les mots à côté, eux, se coupent : « Pique » est déjà écrit sur la
  // tuile, et le preneur porte son propre badge sur son siège.
  const contract = taker && game.deal.trump && (
    <div className="glass flex min-w-0 shrink items-center gap-2.5 rounded-xl py-1 pr-3 pl-1.5">
      <span
        className="grid size-11 shrink-0 place-items-center rounded-lg bg-white leading-none"
        style={{ color: suitColor(game.deal.trump, theme), fontSize: 30 }}
        aria-hidden
      >
        {suitSymbol(game.deal.trump)}
      </span>
      {/* Sous 360 px, ces trois lignes n'avaient plus que trois pixels de large :
          on les replie franchement, et la tuile porte seule le contrat — avec
          son libellé rendu au lecteur d'écran, qui ne dépend pas de la place. */}
      <span className="sr-only">
        Atout {suitLabel(game.deal.trump)}, pris par {taker.name}
      </span>
      {!ultraCompact && (
        <span className="flex min-w-0 flex-col leading-tight" aria-hidden>
          <span className="text-[11px] font-bold tracking-[0.1em]" style={{ color: 'var(--gold)' }}>
            ATOUT
          </span>
          <span className="truncate text-sm font-bold">{suitLabel(game.deal.trump)}</span>
          <span className="max-w-[8rem] truncate text-[11px]" style={{ color: 'var(--text-mid)' }}>
            pris par {taker.name}
          </span>
        </span>
      )}
      {!ultraCompact && turnUpNote && (
        <span className="flex self-stretch items-center border-l pl-2.5" style={{ borderColor: 'var(--border-strong)' }}>
          {turnUpNote}
        </span>
      )}
    </div>
  );

  /*
   * Quatre carrés de 44 px, un code de table et l'atout ne tiennent pas sur
   * 360 pixels : la barre débordait de quarante-six, et c'est la **sortie** qui
   * passait dehors — clipée, donc introuvable, sur les trois formats de
   * téléphone testés. On ne rapetisse rien : on replie ce qui se règle une fois.
   *
   * Le choix du jeu de cartes est une préférence, pas une action de partie : on
   * la pose au premier soir et l'on n'y revient plus. Elle est descendue dans
   * l'onglet « Les cartes » de l'aide, où elle est à sa place — c'est le tableau
   * qu'elle change qui s'y trouve — et la sortie retrouve les siens 44 pixels.
   */
  const buttons = (
    <div className="flex shrink-0 items-center gap-2">
      {game.status === 'playing' && !room.pausedBy && (
        <button
          type="button"
          onClick={onAway}
          className="plaque-bouton text-base"
          title="M’absenter — la table vous attend au lieu de jouer à votre place"
        >
          <IconPause />
          <span className="sr-only">M’absenter</span>
        </button>
      )}
      {/* Savoir qu'on est regardé fait partie de la table : des spectateurs
          invisibles seraient désagréables pour les joueurs et inutiles pour les
          curieux, qui ne se verraient pas eux-mêmes. */}
      {room.spectators.length > 0 && (
        <span
          className="glass grid h-11 place-items-center rounded-xl px-3 text-xs font-semibold"
          title={`Regardent : ${room.spectators.map((watcher) => watcher.name).join(', ')}`}
        >
          <span className="flex items-center gap-1.5">
            <IconOeil className="size-4" /> {room.spectators.length}
          </span>
        </span>
      )}
      {/* Le son partagé de la collection : le bouton pose lui-même l'amorce
          audio sur le premier geste, et le réglage suit l'utilisateur d'un jeu
          à l'autre. Il porte sa propre pastille de 44 px — on ne lui donne que
          le `shrink-0` de la barre, sinon les deux fonds se superposent. */}
      <BoutonSon className="plaque-son shrink-0" />
      {/* L'aide vit à côté des autres réglages : c'est un outil de table, pas
          une action de jeu. */}
      <HelpButton />
      <button
        type="button"
        onClick={onLeave}
        className="plaque-bouton text-base"
        title="Quitter la table"
      >
        <IconSortie />
        <span className="sr-only">Quitter la table</span>
      </button>
    </div>
  );

  /*
   * L'atout, en ligne et jamais tronqué. Sur téléphone, la première rangée
   * appartient aux commandes (quatre cibles de 44 px) : coincé entre elles,
   * le contrat tombait à « C… / pr… ». Il descend sur la rangée de
   * l'avancement, où il a toute la largeur : tuile, couleur, preneur.
   */
  const contractLine = taker && game.deal.trump && (
    <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
      <span
        className="grid size-6 place-items-center rounded-md bg-white text-base leading-none"
        style={{ color: suitColor(game.deal.trump, theme) }}
        aria-hidden
      >
        {suitSymbol(game.deal.trump)}
      </span>
      <span className="sr-only">
        Atout {suitLabel(game.deal.trump)}, pris par {taker.name}
      </span>
      <span className="text-[12px] font-bold" aria-hidden>
        <span style={{ color: 'var(--gold)' }}>Atout</span> {suitLabel(game.deal.trump)}
        <span className="font-semibold" style={{ color: 'var(--text-mid)' }}>
          {' '}
          · {taker.name}
        </span>
      </span>
      {turnUpNote && <span className="flex min-w-0 items-center gap-1.5"> · {turnUpNote}</span>}
    </span>
  );

  if (coins && !compact) {
    return (
      <header className="hud-coins" style={{ zIndex: Z.hud }}>
        <div className="hud-coin hud-coin--gauche">
          <div className="ardoise">
            <div className="ardoise__plaque craie">
              {ardoise}
              <div className="ardoise__pied">{progress}</div>
              {antiseche && <div className="ardoise__antiseche">{antiseche}</div>}
            </div>
          </div>
        </div>
        <div className="hud-coin hud-coin--droite">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={copyLink}
              className="carton-table"
              title="Copier le lien d’invitation"
            >
              <span className="carton-table__titre">table</span>
              <span className="carton-table__code">{room.code}</span>
            </button>
            {buttons}
          </div>
          {taker && game.deal.trump && (
            <SousBock suit={game.deal.trump} takerName={taker.name} theme={theme} note={turnUpNote} />
          )}
        </div>
      </header>
    );
  }

  // En petit écran, tout tenir sur une ligne écrase les libellés : on empile.
  if (compact) {
    return (
      <header className="safe-top safe-x flex flex-col gap-1.5 pb-0.5">
        <div className="flex items-center justify-between gap-2">
          {tableButton}
          {buttons}
        </div>
        <div className="flex items-center justify-between gap-3">
          {contractLine}
          <div className="min-w-0 truncate">{progress}</div>
        </div>
      </header>
    );
  }

  return (
    <header
      className="grid items-center gap-2 px-3 py-2"
      style={{ gridTemplateColumns: '1fr auto 1fr' }}
    >
      <div className="flex min-w-0 items-center gap-2">
        {tableButton}
        {progress}
      </div>
      {/* La cellule centrale existe même sans contrat : sans elle, les boutons
          glisseraient au milieu de la barre tant que personne n'a pris. */}
      <div className="flex justify-center">{contract}</div>
      <div className="flex items-center justify-end gap-2">{buttons}</div>
    </header>
  );
}

/**
 * Le sous-bock de l'atout : un carton de bière rond, imprimé en rouge, la
 * couleur au milieu, le nom du preneur au crayon. Il dit tout le contrat.
 */
function SousBock({
  suit,
  takerName,
  theme,
  note,
}: {
  suit: Suit;
  takerName: string;
  theme: DeckTheme;
  note: React.ReactNode;
}) {
  const nom = suitLabel(suit).toUpperCase();
  const anneau = Array.from({ length: nom.length > 5 ? 2 : 3 }, () => `ATOUT · ${nom} · `).join('');
  const couleur = suitColor(suit, theme);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="sous-bock" role="img" aria-label={`Atout ${suitLabel(suit)}, pris par ${takerName}`}>
        <svg viewBox="0 0 140 140" aria-hidden="true">
          <defs>
            <path id="sous-bock-anneau" d="M70,70 m-53,0 a53,53 0 1,1 106,0 a53,53 0 1,1 -106,0" />
          </defs>
          <circle cx="70" cy="70" r="67" fill="#e9dcc0" />
          <circle cx="70" cy="70" r="67" fill="none" stroke="#cdbb95" strokeWidth="2" />
          <circle cx="70" cy="70" r="61" fill="none" stroke="#b3302a" strokeWidth="2.2" />
          <circle cx="70" cy="70" r="45" fill="none" stroke="#b3302a" strokeWidth="1.2" />
          <text fontFamily="Zilla Slab, Georgia, serif" fontWeight="700" fontSize="11.5" fill="#b3302a" textLength="328" lengthAdjust="spacing">
            <textPath href="#sous-bock-anneau">{anneau}</textPath>
          </text>
          {/* Deux passages d'encre, décalés comme sur un vrai tirage. */}
          <path d={ENSEIGNES[suit]} transform="translate(72.2,61.4) scale(2.7)" fill="#d9a441" />
          <path d={ENSEIGNES[suit]} transform="translate(70,60) scale(2.7)" fill={couleur} />
          <path d="M30,96 A50,50 0 0,0 96,112" fill="none" stroke="#6e2328" strokeOpacity=".28" strokeWidth="3" />
        </svg>
        <span className="sous-bock__crayon" aria-hidden="true">
          {takerName}
        </span>
        <span className="sr-only">
          Atout {suitLabel(suit)}, pris par {takerName}
        </span>
      </div>
      {note && <span className="sous-bock__note">{note}</span>}
    </div>
  );
}
