/**
 * Ce que crie la table : « Belote ! », « Rebelote ! », « Coupé ! », « Dix de
 * der », « Capot ! ».
 *
 * Ce ne sont pas des fenêtres. La belote est une annonce en plein écran, que
 * la partie attend ; les autres sont des autocollants posés sur le tapis, à
 * côté de celui qui parle, qui ne retiennent rien. Aucun ne capte de clic.
 *
 * Ce module ne fait que des calculs : quels cris tirer d'un envoi du serveur,
 * ce qu'on lit à voix haute, et où poser un autocollant pour qu'il ne couvre
 * ni le pli ni un siège.
 */

import {
  partnerOf,
  strengthOf,
  suitOf,
  teamOf,
  type GameEvent,
  type PlayedCard,
  type RoomView,
  type Seat,
  type Suit,
} from '@belotom/engine';

/** Un temps de la belote : le roi ou la dame d'atout vient d'être posé. */
export interface BeloteBeat {
  id: number;
  seat: Seat;
  step: 'belote' | 'rebelote';
  /** Atout de la donne : le roi et la dame peints sont de cette couleur. */
  trump: Suit;
  /** Celui qui annonce, tel qu'on l'écrit sur l'annonce. */
  name: string;
  /** Ce que lit le lecteur d'écran. */
  speech: string;
}

export type StickerKind = 'coupe' | 'surcoupe' | 'dix-de-der' | 'capot';

/** Un petit cri de table : coupe, dix de der, capot. */
export interface Sticker {
  id: number;
  kind: StickerKind;
  /** Celui qui coupe, ou le gagnant du dernier pli ; `null` au capot. */
  seat: Seat | null;
  speech: string;
  /**
   * Retard supplémentaire, quand l'annonce de la belote du même envoi passe
   * d'abord en plein écran.
   */
  delay?: number;
}

/**
 * Une carte d'atout posée sur une autre couleur : c'est une coupe. Sur un pli
 * déjà coupé, elle ne mérite d'être criée que si elle passe devant
 * (surcoupe) ; une sous-coupe est un aveu, pas un exploit.
 */
export function cutKind(
  before: readonly PlayedCard[],
  played: PlayedCard,
  trump: Suit,
): 'coupe' | 'surcoupe' | null {
  const lead = before[0];
  if (!lead) return null;
  if (suitOf(lead.card) === trump || suitOf(played.card) !== trump) return null;
  const trumps = before.filter((p) => suitOf(p.card) === trump);
  if (trumps.length === 0) return 'coupe';
  const best = Math.max(...trumps.map((p) => strengthOf(p.card, trump)));
  return strengthOf(played.card, trump) > best ? 'surcoupe' : null;
}

function nameOf(room: RoomView, seat: Seat): string {
  return room.players.find((player) => player.seat === seat)?.name ?? `Siège ${seat + 1}`;
}

/** « Inès : belote. » puis « Inès : rebelote. 20 points pour Inès et Bilal. » */
export function beloteSpeech(room: RoomView, seat: Seat, step: 'belote' | 'rebelote'): string {
  const name = nameOf(room, seat);
  if (step === 'belote') return `${name} : belote.`;
  return `${name} : rebelote. 20 points pour ${name} et ${nameOf(room, partnerOf(seat))}.`;
}

export interface Cries {
  beats: Omit<BeloteBeat, 'id'>[];
  stickers: Omit<Sticker, 'id'>[];
}

/**
 * Les cris d'un envoi du serveur.
 *
 * `trickBefore` est le pli tel qu'il était affiché avant l'envoi : c'est lui
 * qui dit quelle couleur a été demandée. Les cris se gênent parfois : un roi
 * d'atout qui coupe dit « Belote ! », pas « Coupé ! » ; au capot, le dernier
 * pli ne crie pas son dix de der, le capot l'emporte.
 */
export function criesOf(
  events: readonly GameEvent[],
  room: RoomView,
  trump: Suit | null,
  trickBefore: readonly PlayedCard[],
): Cries {
  const beats: Cries['beats'] = [];
  const stickers: Cries['stickers'] = [];
  let trick = [...trickBefore];
  const capot = events.some(
    (e) => e.type === 'deal-end' && (e.result.kind === 'capot-takers' || e.result.kind === 'capot-defense'),
  );
  const beloteSeats = new Set(events.flatMap((e) => (e.type === 'belote' ? [e.seat] : [])));

  for (const event of events) {
    switch (event.type) {
      case 'card-played': {
        const played = { seat: event.seat, card: event.card };
        const kind = trump ? cutKind(trick, played, trump) : null;
        if (kind && !beloteSeats.has(event.seat)) {
          stickers.push({
            kind,
            seat: event.seat,
            speech: `${nameOf(room, event.seat)} ${kind === 'coupe' ? 'coupe' : 'surcoupe'}.`,
          });
        }
        trick = [...trick, played];
        break;
      }
      case 'belote':
        if (!trump) break;
        beats.push({
          seat: event.seat,
          step: event.step,
          trump,
          name: nameOf(room, event.seat),
          speech: beloteSpeech(room, event.seat, event.step),
        });
        break;
      case 'trick-end':
        trick = [];
        if (event.trick.index === 7 && !capot) {
          stickers.push({
            kind: 'dix-de-der',
            seat: event.trick.winner,
            speech: `Dix de der pour ${nameOf(room, event.trick.winner)}.`,
          });
        }
        break;
      case 'deal-end': {
        if (!capot) break;
        const team = event.result.tricksWon[0] === 8 ? 0 : 1;
        const pair = ([0, 1, 2, 3] as Seat[]).filter((seat) => teamOf(seat) === team);
        stickers.push({
          kind: 'capot',
          seat: null,
          speech: `Capot ! ${pair.map((seat) => nameOf(room, seat)).join(' et ')} font les huit plis.`,
        });
        break;
      }
      default:
        break;
    }
  }
  return { beats, stickers };
}

// ── Où poser un autocollant ──────────────────────────────────────────────────────

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Le centre d'une boîte de taille `size`, le plus près possible de `ideal`,
 * dans `bounds`, sans toucher aux `obstacles` (le pli, les sièges, la main).
 *
 * On balaie une grille : chaque recouvrement coûte bien plus cher que la
 * distance, si bien qu'une place libre l'emporte toujours sur une place
 * proche mais encombrée. Faute de place libre, la moins encombrée.
 */
export function placeBox(
  size: { w: number; h: number },
  ideal: Point,
  bounds: Box,
  obstacles: readonly Box[],
  step = 8,
): { center: Point; overlap: number } {
  const half = { w: size.w / 2, h: size.h / 2 };
  const minX = bounds.x + half.w;
  const maxX = Math.max(minX, bounds.x + bounds.w - half.w);
  const minY = bounds.y + half.h;
  const maxY = Math.max(minY, bounds.y + bounds.h - half.h);
  let best = { center: { x: ideal.x, y: ideal.y }, overlap: Infinity, cost: Infinity };
  for (let y = minY; y <= maxY + 0.5; y += step) {
    for (let x = minX; x <= maxX + 0.5; x += step) {
      const box = { x: x - half.w, y: y - half.h, w: size.w, h: size.h };
      let covered = 0;
      for (const obstacle of obstacles) covered += overlap(box, obstacle);
      const fraction = covered / (size.w * size.h);
      const cost = fraction * 100_000 + Math.hypot(x - ideal.x, y - ideal.y);
      if (cost < best.cost) best = { center: { x, y }, overlap: fraction, cost };
    }
  }
  return { center: best.center, overlap: best.overlap };
}
