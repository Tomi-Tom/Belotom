import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { BID_BUBBLE_MS, type Seat } from '@belotom/engine';

import { SPRING, Z } from '../anim/tokens.js';
import { suitColor, suitSymbol } from '../lib/cards.js';
import { useStore, type Announcement } from '../lib/store.js';

/**
 * Les paroles des joueurs, à leur siège : « Passe », « Je prends », « Je
 * donne ».
 *
 * Une bulle naît près de l'avatar, du côté du tapis, et s'efface après
 * `BID_BUBBLE_MS`. Elle vit dans un portail au calque des bulles : au-dessus du
 * panneau d'enchères qui, sur téléphone, recouvre les sièges.
 */
export function SeatBubbles() {
  const announcements = useStore((state) => state.announcements);
  const bubbles = announcements.filter((a) => a.kind === 'bubble' && a.seat !== undefined);
  // La dernière parole de chaque siège : un joueur ne dit qu'une chose à la fois.
  const latest = new Map<Seat, Announcement>();
  for (const bubble of bubbles) latest.set(bubble.seat!, bubble);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-0" style={{ zIndex: Z.bubbles }} role="status" aria-live="polite">
      <AnimatePresence>
        {[...latest.values()].map((bubble) => (
          <Bubble key={bubble.id} bubble={bubble} />
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

type Side = 'up' | 'down' | 'left' | 'right';

/**
 * Où poser la bulle : à côté de l'avatar, jamais dessous — le nom et les
 * jetons du siège y sont écrits. Un voisin de côté parle vers le tapis ; le
 * joueur d'en face et soi-même parlent sur le côté, à droite tant qu'il y a
 * la place.
 */
export function bubblePlacement(
  avatar: { x: number; y: number; width: number; height: number },
  center: { x: number; y: number },
  viewportWidth = typeof innerWidth === 'number' ? innerWidth : 1920,
): { x: number; y: number; side: Side } {
  const cx = avatar.x + avatar.width / 2;
  const cy = avatar.y + avatar.height / 2;
  const dx = center.x - cx;
  const dy = center.y - cy;
  const gap = 10;
  const right = { x: avatar.x + avatar.width + gap, y: cy, side: 'right' as const };
  const left = { x: avatar.x - gap, y: cy, side: 'left' as const };
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? right : left;
  // En face ou en bas : à droite, sauf contre le bord de l'écran.
  return right.x + 120 <= viewportWidth ? right : left;
}

const ORIGIN: Record<Side, { translate: string; origin: string }> = {
  up: { translate: 'translate(-50%, -100%)', origin: '50% 100%' },
  down: { translate: 'translate(-50%, 0)', origin: '50% 0%' },
  left: { translate: 'translate(-100%, -50%)', origin: '100% 50%' },
  right: { translate: 'translate(0, -50%)', origin: '0% 50%' },
};

function Bubble({ bubble }: { bubble: Announcement }) {
  const theme = useStore((state) => state.deckTheme);
  const dismiss = useStore((state) => state.dismissAnnouncement);

  // Une minuterie par bulle, armée à sa naissance et jamais réarmée par un
  // autre rendu (le défaut B6 de l'audit des règles, ici évité d'emblée).
  useEffect(() => {
    const timer = setTimeout(() => dismiss(bubble.id), BID_BUBBLE_MS);
    return () => clearTimeout(timer);
  }, [bubble.id, dismiss]);
  const [place, setPlace] = useState<ReturnType<typeof bubblePlacement> | null>(null);

  useLayoutEffect(() => {
    const avatar = document.querySelector(`[data-seat-anchor="${bubble.seat}"]`);
    if (!avatar) return;
    const a = avatar.getBoundingClientRect();
    const table = document.querySelector('[data-table-center]')?.getBoundingClientRect();
    const center = table
      ? { x: table.left + table.width / 2, y: table.top + table.height / 2 }
      : { x: innerWidth / 2, y: innerHeight / 2 };
    setPlace(bubblePlacement({ x: a.left, y: a.top, width: a.width, height: a.height }, center));
  }, [bubble.seat]);

  if (!place) return null;
  const { translate, origin } = ORIGIN[place.side];
  const taken = bubble.tone === 'gold';
  return (
    <div className="absolute" style={{ left: place.x, top: place.y, transform: translate }}>
      <motion.div
        // « Passe » est posé ; « Je prends » rebondit : c'est un événement.
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.16 } }}
        transition={taken ? SPRING.badge : SPRING.spotlight}
        style={{
          transformOrigin: origin,
          background: taken ? 'var(--gold)' : 'var(--color-ink-hi)',
          color: taken ? '#000' : 'var(--color-surface-1)',
          boxShadow: 'var(--shadow-panel)',
        }}
        className="seat-bubble flex items-center gap-1.5 rounded-2xl px-3 py-1.5 text-sm font-bold whitespace-nowrap"
        data-seat-bubble={bubble.seat}
      >
        {bubble.text}
        {bubble.suit && (
          <span
            className="grid size-6 place-items-center rounded-md bg-white text-base leading-none"
            style={{ color: suitColor(bubble.suit, theme) }}
            aria-hidden
          >
            {suitSymbol(bubble.suit)}
          </span>
        )}
        <span className="sr-only">{bubble.detail}</span>
      </motion.div>
    </div>
  );
}
