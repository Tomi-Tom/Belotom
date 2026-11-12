import { useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

import { TRICK_PHASES, type Seat } from '@belotom/engine';

import { CRY, Z } from '../anim/tokens.js';
import { placeBox, type BeloteBeat, type Box, type Point, type Sticker } from '../lib/cries.js';
import { useStore } from '../lib/store.js';
import { Card } from './Card.js';
import '../styles/cries.css';

/**
 * Les cris de la table, posés sur le tapis : le coup de tampon de la belote,
 * les autocollants « Coupé ! », « Dix de der », « Capot ! ».
 *
 * La couche couvre la table mais ne capte rien (`pointer-events: none`) : on
 * peut jouer à travers. Chaque cri part du siège qui parle, se pose là où il
 * ne cache ni le pli ni un joueur, vit sa seconde et s'efface seul. Rien
 * n'attend qu'on le ferme : la partie, elle, n'attend jamais.
 */
export function TableCries() {
  const beats = useStore((state) => state.beloteBeats);
  const stickers = useStore((state) => state.stickers);
  const dismissBeat = useStore((state) => state.dismissBeloteBeat);
  const dismissSticker = useStore((state) => state.dismissSticker);
  const reduced = useReducedMotion() ?? false;
  const layer = useRef<HTMLDivElement>(null);

  // Le dernier cri est celui qu'on lit : un seul texte à la fois, le plus
  // récent, pour que le lecteur d'écran ne bégaie pas.
  const latest = [...beats, ...stickers].sort((a, b) => a.id - b.id).at(-1);

  return (
    <div
      ref={layer}
      className="table-cries pointer-events-none absolute inset-0"
      style={{ zIndex: Z.bubbles }}
      data-table-cries
    >
      <p className="sr-only" role="status" aria-live="polite">
        {latest?.speech ?? ''}
      </p>
      {beats.map((beat) => (
        <BeloteStamp key={beat.id} beat={beat} reduced={reduced} layer={layer} onDone={dismissBeat} />
      ))}
      {stickers.map((sticker) => (
        <TableSticker
          key={sticker.id}
          sticker={sticker}
          reduced={reduced}
          layer={layer}
          onDone={dismissSticker}
        />
      ))}
    </div>
  );
}

// ── Mesure et placement ─────────────────────────────────────────────────────

interface Placement {
  /** Centre du cri, dans le repère de la couche. */
  x: number;
  y: number;
  /** L'unité du tapis : un centième du côté du pli, en pixels. */
  u: number;
  /** Réduction appliquée faute de place. */
  scale: number;
  /** Direction, depuis le cri, du siège qui parle (vecteur unitaire). */
  dir: Point;
}

const relative = (rect: DOMRect, origin: DOMRect, pad = 0): Box => ({
  x: rect.left - origin.left - pad,
  y: rect.top - origin.top - pad,
  w: rect.width + pad * 2,
  h: rect.height + pad * 2,
});

/**
 * Où poser un cri de `size` (en unités de tapis) : près du point `t` du
 * chemin entre le siège et le centre du pli (`t = 1` : au centre), loin des
 * cartes du pli, des sièges, des mains et des encarts. S'il n'y a pas de
 * place libre à taille réelle, on essaie un cran plus petit.
 */
function measure(
  layer: HTMLElement | null,
  seat: Seat | null,
  size: { w: number; h: number },
  t: number,
  avoid: boolean,
): Placement {
  const fallback: Placement = { x: 0, y: 0, u: 3, scale: 1, dir: { x: 0, y: -1 } };
  if (!layer || typeof document === 'undefined') return fallback;
  const origin = layer.getBoundingClientRect();
  const table = document.querySelector('[data-table-center]')?.getBoundingClientRect();
  if (!table || table.width === 0) return { ...fallback, x: origin.width / 2, y: origin.height / 2 };
  const u = Math.max(2.4, table.width / 100);
  const center = {
    x: table.left - origin.left + table.width / 2,
    y: table.top - origin.top + table.height / 2,
  };
  const anchor = seat === null ? null : document.querySelector(`[data-seat-anchor="${seat}"]`);
  const seatRect = anchor?.getBoundingClientRect();
  const from = seatRect
    ? { x: seatRect.left - origin.left + seatRect.width / 2, y: seatRect.top - origin.top + seatRect.height / 2 }
    : center;
  const ideal = { x: from.x + (center.x - from.x) * t, y: from.y + (center.y - from.y) * t };

  let chosen = { center: ideal, scale: 1 };
  if (avoid) {
    const boxes = (selector: string, pad: number): Box[] =>
      [...document.querySelectorAll(selector)].map((el) => relative(el.getBoundingClientRect(), origin, pad));
    const obstacles = [
      ...boxes('[data-trick-card]', 6),
      // L'avatar seul ne dit pas tout du siège : son nom et ses jetons sont
      // dessous, d'où la marge généreuse.
      ...boxes('[data-seat-anchor]', 0).map((b) => ({ x: b.x - 60, y: b.y - 8, w: b.w + 120, h: b.h + 70 })),
      ...boxes('[data-seat-hand]', 6),
      ...boxes('[aria-label="Votre main"]', 6),
      ...boxes('[aria-label="Dernier pli"]', 6),
      ...boxes('[aria-label="Tableau de marque"]', 6),
    ];
    const main = layer.parentElement?.querySelector('main')?.getBoundingClientRect();
    const bounds = main ? relative(main, origin) : { x: 0, y: 0, w: origin.width, h: origin.height };
    let best: { center: Point; overlap: number; scale: number } | null = null;
    for (const scale of [1, 0.85, 0.7]) {
      const placed = placeBox({ w: size.w * u * scale, h: size.h * u * scale }, ideal, bounds, obstacles);
      if (!best || placed.overlap < best.overlap - 0.01) best = { ...placed, scale };
      if (placed.overlap === 0) break;
    }
    if (best) chosen = { center: best.center, scale: best.scale };
  }
  const dx = from.x - chosen.center.x;
  const dy = from.y - chosen.center.y;
  const length = Math.hypot(dx, dy);
  const dir = length > 1 ? { x: dx / length, y: dy / length } : { x: 0, y: -1 };
  return { x: chosen.center.x, y: chosen.center.y, u, scale: chosen.scale, dir };
}

function usePlacement(
  layer: RefObject<HTMLDivElement | null>,
  seat: Seat | null,
  size: { w: number; h: number },
  t: number,
  avoid = true,
): Placement | null {
  const [placement, setPlacement] = useState<Placement | null>(null);
  // Mesuré une fois, à la naissance : la carte annoncée est déjà à sa place
  // sur le tapis (sa copie vole encore, mais pas elle), le pli aussi.
  useLayoutEffect(() => {
    setPlacement(measure(layer.current, seat, size, t, avoid));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return placement;
}

/** Retire le cri de la file quand il a fini de vivre. */
function useLifetime(id: number, total: number, onDone: (id: number) => void): void {
  useEffect(() => {
    const timer = setTimeout(() => onDone(id), total);
    return () => clearTimeout(timer);
  }, [id, total, onDone]);
}

const px = (value: number): string => `${Math.round(value * 10) / 10}px`;

function frame(placement: Placement, start: number, total: number, extra: CSSProperties = {}): CSSProperties {
  return {
    left: px(placement.x),
    top: px(placement.y),
    '--u': px(placement.u),
    '--cry-scale': String(placement.scale),
    '--t0': `${start}ms`,
    '--t-out': `${total - 300}ms`,
    ...extra,
  } as CSSProperties;
}

/** Points d'encre projetés au coup de tampon : fixes, donc toujours le même geste. */
const SPLATS = [
  { x: -27, y: -10, s: 1.1 },
  { x: -24, y: 9, s: 0.6 },
  { x: -8, y: 12, s: 0.8 },
  { x: 12, y: -11, s: 0.5 },
  { x: 25, y: -7, s: 0.9 },
  { x: 28, y: 8, s: 0.6 },
  { x: 5, y: 13, s: 0.45 },
];

function Splats({ scale = 1 }: { scale?: number }) {
  return (
    <span className="cry-splats" aria-hidden>
      {SPLATS.map((splat, index) => (
        <span
          key={index}
          className="cry-splat"
          style={
            {
              '--sx': `calc(var(--u) * ${splat.x * scale})`,
              '--sy': `calc(var(--u) * ${splat.y * scale})`,
              '--ss': String(splat.s),
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

/** L'empreinte d'un tampon encreur : cadre double, encre grenue, double frappe. */
function Ink({ text, tone, className = '' }: { text: string; tone: 'rouge' | 'noire'; className?: string }) {
  return (
    <span className={`cry-ink cry-ink--${tone} ${className}`}>
      <span className="cry-ink__text" data-text={text}>
        {text}
      </span>
    </span>
  );
}

// ── Belote, rebelote ────────────────────────────────────────────────────────

const BELOTE_SIZE = { w: 66, h: 30 };
const REBELOTE_SIZE = { w: 80, h: 42 };

/**
 * Le coup de tampon de la belote.
 *
 * Belote : le roi d'atout claque sur le tapis, venu du siège de celui qui
 * annonce, et « Belote ! » est tamponné à l'encre rouge sur un ticket du
 * bistrot. Rebelote : le roi est déjà là, la dame claque de l'autre côté,
 * les deux figures se rejoignent en V, « Rebelote ! » est tamponné à l'encre
 * noire par-dessus, et le jeton « +20 » rebondit — les points ne sont acquis
 * qu'à ce moment-là.
 */
export function BeloteStamp({
  beat,
  reduced,
  layer,
  onDone,
}: {
  beat: BeloteBeat;
  reduced: boolean;
  layer: RefObject<HTMLDivElement | null>;
  onDone: (id: number) => void;
}) {
  const rebelote = beat.step === 'rebelote';
  const total = CRY.delay + (rebelote ? CRY.rebelote : CRY.belote);
  const placement = usePlacement(layer, beat.seat, rebelote ? REBELOTE_SIZE : BELOTE_SIZE, 0.5);
  useLifetime(beat.id, total, onDone);
  if (!placement) return null;

  const reach = 42;
  const { dir } = placement;
  // La dame vient « de l'autre côté » : de la droite, en gardant un peu de
  // la direction du siège pour qu'on sente encore d'où vient l'annonce.
  const qx = 0.9 + dir.x * 0.5;
  const qy = -0.5 + dir.y * 0.5;
  const ql = Math.hypot(qx, qy) || 1;
  const style = frame(placement, CRY.delay, total, {
    // Calé sur le verre de la belote, que la file d'affichage fait sonner.
    '--impact': `${CRY.delay + CRY.impact[beat.step]}ms`,
    '--from-x': `calc(var(--u) * ${(dir.x * reach).toFixed(1)})`,
    '--from-y': `calc(var(--u) * ${(dir.y * reach).toFixed(1)})`,
    '--from-r': `${dir.x >= 0 ? 38 : -38}deg`,
    '--qfrom-x': `calc(var(--u) * ${((qx / ql) * reach).toFixed(1)})`,
    '--qfrom-y': `calc(var(--u) * ${((qy / ql) * reach).toFixed(1)})`,
  } as CSSProperties);

  return (
    <div
      className={`cry cry--belote ${rebelote ? 'cry--rebelote' : ''}`}
      data-cry={beat.step}
      data-seat={beat.seat}
      data-reduced={reduced ? 'true' : undefined}
      style={style}
      aria-hidden
    >
      <div className="cry__life">
        <div className="cry-ticket">
          <span className="cry-ticket__shadow" />
          <span className="cry-ticket__paper">
            {rebelote ? (
              <>
                <Ink text="Belote !" tone="rouge" className="cry-ink--said" />
                <span className="cry-stamp">
                  <Ink text="Rebelote !" tone="noire" />
                </span>
              </>
            ) : (
              <span className="cry-stamp">
                <Ink text="Belote !" tone="rouge" />
              </span>
            )}
            <Splats />
          </span>
        </div>
        <div className="cry-figures">
          <div className="cry-figure cry-figure--king">
            <div className="cry-figure__slam">
              <Card card={`K${beat.trump}`} width={placement.u * 15} />
            </div>
          </div>
          {rebelote && (
            <div className="cry-figure cry-figure--queen">
              <div className="cry-figure__slam">
                <Card card={`Q${beat.trump}`} width={placement.u * 15} />
              </div>
            </div>
          )}
        </div>
        {rebelote && <span className="cry-coin">+20</span>}
      </div>
    </div>
  );
}

// ── Autocollants ────────────────────────────────────────────────────────────

const STICKER_TIMING: Record<Sticker['kind'], { start: number; life: number }> = {
  coupe: { start: CRY.delay, life: CRY.coupe },
  surcoupe: { start: CRY.delay, life: CRY.coupe },
  // Le dernier pli se pose, puis se lit : l'étiquette claque au début de la
  // lecture, avec le cliquetis des jetons du dix de der (`sonsDuPli`).
  'dix-de-der': { start: TRICK_PHASES.land - 100, life: CRY.dixDeDer + 100 },
  capot: { start: CRY.capotDelay, life: CRY.capot },
};

const STICKER_SIZE: Record<Sticker['kind'], { w: number; h: number }> = {
  coupe: { w: 40, h: 22 },
  surcoupe: { w: 46, h: 22 },
  'dix-de-der': { w: 44, h: 20 },
  capot: { w: 80, h: 32 },
};

/** Étoile dentelée de l'autocollant « Coupé ! », dans un repère 200 × 110. */
const STARBURST =
  'M8 55 L26 40 L14 18 L44 24 L56 4 L78 20 L100 2 L118 20 L144 6 L152 28 L186 22 L176 46 L196 60 L174 72 L186 98 L152 90 L140 108 L116 92 L96 108 L76 92 L50 104 L44 84 L12 90 L24 68 Z';

export function TableSticker({
  sticker,
  reduced,
  layer,
  onDone,
}: {
  sticker: Sticker;
  reduced: boolean;
  layer: RefObject<HTMLDivElement | null>;
  onDone: (id: number) => void;
}) {
  const timing = STICKER_TIMING[sticker.kind];
  const total = timing.start + timing.life;
  const capot = sticker.kind === 'capot';
  // Le capot se pose au milieu du tapis, par-dessus tout : c'est le plus fort
  // des cris, et le dernier pli appartient de toute façon à la même équipe.
  const placement = usePlacement(
    layer,
    sticker.seat,
    STICKER_SIZE[sticker.kind],
    sticker.kind === 'dix-de-der' ? 0.45 : 0.5,
    !capot,
  );
  useLifetime(sticker.id, total, onDone);

  // La table tremble sous le capot : un seul coup, à l'impact du tampon.
  useEffect(() => {
    if (!capot || reduced) return;
    const main = layer.current?.parentElement?.querySelector('main');
    if (!main || typeof main.animate !== 'function') return;
    const shake = main.animate(
      [
        { transform: 'none' },
        { transform: 'translate(-5px, 3px) rotate(-0.35deg)' },
        { transform: 'translate(5px, -2px) rotate(0.3deg)' },
        { transform: 'translate(-3px, -2px) rotate(-0.15deg)' },
        { transform: 'translate(2px, 1px)' },
        { transform: 'none' },
      ],
      { duration: 380, delay: CRY.capotDelay + 260, easing: 'linear' },
    );
    return () => shake.cancel();
  }, [capot, reduced, layer]);

  if (!placement) return null;
  const style = frame(placement, timing.start, total, {
    '--from-x': `calc(var(--u) * ${(placement.dir.x * 10).toFixed(1)})`,
    '--from-y': `calc(var(--u) * ${(placement.dir.y * 10).toFixed(1)})`,
  } as CSSProperties);

  return (
    <div
      className={`cry cry--sticker cry--${sticker.kind}`}
      data-cry={sticker.kind}
      data-seat={sticker.seat ?? undefined}
      data-reduced={reduced ? 'true' : undefined}
      style={style}
      aria-hidden
    >
      <div className="cry__life">
        {(sticker.kind === 'coupe' || sticker.kind === 'surcoupe') && (
          <div className="cry-slap cry-burst">
            <svg viewBox="-12 -12 224 134" className="cry-burst__shape" aria-hidden>
              {/* La découpe de l'autocollant, puis l'étoile encrée. */}
              <path d={STARBURST} className="cry-burst__die" />
              <path d={STARBURST} className="cry-burst__star" />
            </svg>
            <span className="cry-burst__text">{sticker.kind === 'coupe' ? 'Coupé !' : 'Surcoupe !'}</span>
          </div>
        )}
        {sticker.kind === 'dix-de-der' && (
          <div className="cry-slap cry-tag">
            <span className="cry-tag__eyelet" />
            <span className="cry-tag__text">Dix de der</span>
            <span className="cry-tag__points">+10</span>
          </div>
        )}
        {capot && (
          <div className="cry-stamp cry-capot">
            <span className="cry-capot__plate">
              <span className="cry-capot__text" data-text="Capot !">
                Capot !
              </span>
            </span>
            <Splats scale={1.5} />
          </div>
        )}
      </div>
    </div>
  );
}
