import { motion } from 'motion/react';
import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { SPRING, Z } from '../anim/tokens.js';
import { useFlights, type Flight } from '../anim/flight.js';
import { Card, CardBack } from './Card.js';

/**
 * La couche de vol : toutes les cartes en trajet, au-dessus de la table.
 *
 * Un portail en `position: fixed`, hors de tout contexte d'empilement de
 * l'écran : une carte en l'air passe devant la main, le bandeau du tour, les
 * dos adverses et l'encart du dernier pli, quel que soit le chemin. Elle reste
 * sous les bulles d'annonce et les fenêtres (voir `Z`).
 */
export function FlightLayer({ masque = false }: { masque?: boolean }) {
  const flights = useFlights((state) => state.flights);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="pointer-events-none fixed inset-0"
      style={{ zIndex: Z.flight, perspective: 1200, visibility: masque ? 'hidden' : undefined }}
      data-flight-layer
      aria-hidden
    >
      {flights.map((flight) => (
        <FlyingCard key={flight.id} flight={flight} />
      ))}
    </div>,
    document.body,
  );
}

/**
 * Mémorisée : chaque atterrissage change la liste des vols, et sans cela les
 * vingt cartes d'une distribution se re-rendaient à chaque carte posée.
 */
const FlyingCard = memo(function FlyingCard({ flight }: { flight: Flight }) {
  const land = useFlights((state) => state.land);
  const { from, to } = flight;
  const width = to.width;
  const height = width * 1.42;
  const scale = from.width / to.width;
  const turning = Boolean(flight.flip || flight.hide);
  /*
   * Le contact se lit sur la trajectoire : la première image où la copie est
   * à quelques pixels de sa place. Un ressort met encore des centaines de
   * millisecondes à se calmer après ; le bruit, lui, est au contact.
   */
  const touched = useRef(false);
  const touch = (): void => {
    if (touched.current) return;
    touched.current = true;
    flight.onTouch?.();
  };
  const contact = Math.max(3, width * 0.04);
  const [waiting, setWaiting] = useState(Boolean(flight.delay));
  useEffect(() => {
    if (!flight.delay) return;
    const timer = setTimeout(() => setWaiting(false), flight.delay * 1000);
    return () => clearTimeout(timer);
  }, [flight.delay]);

  const face =
    flight.face === null ? (
      <CardBack width={width} />
    ) : (
      <Card card={flight.face} width={width} trump={flight.trump} />
    );

  return (
    <motion.div
      // En attente sur le paquet, la carte n'a pas d'ombre levée : vingt
      // ombres floues empilées au même endroit coûtaient plus que le vol.
      className={`card-flight absolute ${waiting ? 'card-flight--waiting' : ''}`}
      style={{
        left: to.cx - width / 2,
        top: to.cy - height / 2,
        width,
        height,
        transformStyle: turning ? 'preserve-3d' : undefined,
      }}
      initial={{
        x: from.cx - to.cx,
        y: from.cy - to.cy,
        rotate: from.rotate,
        scale,
        // Seules les cartes qui se retournent passent en 3D : une
        // transformation 3D coûte une couche à part entière.
        ...(turning ? { rotateY: flight.flip ? 180 : 0 } : {}),
      }}
      animate={{
        x: 0,
        y: 0,
        rotate: to.rotate,
        scale: 1,
        ...(turning ? { rotateY: flight.hide ? 180 : 0 } : {}),
      }}
      transition={{ ...(flight.transition ?? SPRING.flight), delay: flight.delay ?? 0 }}
      onUpdate={
        flight.onTouch
          ? (latest) => {
              const x = Number(latest.x ?? 0);
              const y = Number(latest.y ?? 0);
              if (Math.hypot(x, y) <= contact) touch();
            }
          : undefined
      }
      onAnimationComplete={() => {
        touch();
        land(flight.id);
      }}
    >
      {turning ? (
        <>
          <div className="card-flight__face">{face}</div>
          <div className="card-flight__face card-flight__face--back">
            <CardBack width={width} />
          </div>
        </>
      ) : (
        face
      )}
    </motion.div>
  );
});
