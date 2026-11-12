import { motion } from 'motion/react';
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

function FlyingCard({ flight }: { flight: Flight }) {
  const land = useFlights((state) => state.land);
  const { from, to } = flight;
  const width = to.width;
  const height = width * 1.42;
  const scale = from.width / to.width;

  const face =
    flight.face === null ? (
      <CardBack width={width} />
    ) : (
      <Card card={flight.face} width={width} trump={flight.trump} />
    );

  return (
    <motion.div
      className="card-flight absolute"
      style={{
        left: to.cx - width / 2,
        top: to.cy - height / 2,
        width,
        height,
        transformStyle: flight.flip || flight.hide ? 'preserve-3d' : undefined,
      }}
      initial={{
        x: from.cx - to.cx,
        y: from.cy - to.cy,
        rotate: from.rotate,
        scale,
        rotateY: flight.flip ? 180 : 0,
      }}
      animate={{ x: 0, y: 0, rotate: to.rotate, scale: 1, rotateY: flight.hide ? 180 : 0 }}
      transition={{ ...(flight.transition ?? SPRING.flight), delay: flight.delay ?? 0 }}
      onAnimationComplete={() => land(flight.id)}
    >
      {flight.flip || flight.hide ? (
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
}
