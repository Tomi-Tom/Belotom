import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';

interface TimerBarProps {
  /** Horodatage (ms) de l'échéance, ou `null` si aucun compte à rebours. */
  deadline: number | null;
  /** Durée totale du compte à rebours, pour situer le remplissage. */
  totalMs: number;
  /** Couleur de la barre ; passe au rouge sur la fin. */
  accent: string;
  /** Épaisseur en pixels. */
  height?: number;
  /** Largeur CSS ; par défaut la barre occupe son conteneur. */
  width?: number | string;
  label: string;
  /** Le fond de la piste : clair sur le bois, sombre sur un papier crème. */
  track?: string;
}

/** En deçà, l'échéance devient pressante et la barre vire au rouge. */
const URGENT_MS = 10_000;

/**
 * Barre de temps qui se remplit jusqu'à l'échéance.
 *
 * L'anneau autour de l'avatar dit qui joue et depuis combien de temps ; cette
 * barre dit la même chose à l'endroit où le regard se trouve, et surtout elle
 * se lit en périphérie : une surface qui grandit se perçoit sans être fixée.
 *
 * Le remplissage est confié à une seule transition linéaire calée sur le temps
 * restant, plutôt qu'à un rendu par image : rien ne s'anime en JavaScript.
 */
export function TimerBar({
  deadline,
  totalMs,
  accent,
  height = 4,
  width = '100%',
  label,
  track = 'rgb(255 255 255 / 0.12)',
}: TimerBarProps) {
  // L'instant de référence se recale à chaque nouvelle échéance : figé au
  // montage, il aurait fait croire à des tours de plus en plus longs.
  const now = useMemo(() => Date.now(), [deadline]);
  const [urgent, setUrgent] = useState(false);

  const remaining = deadline === null ? totalMs : Math.max(0, deadline - now);
  const elapsed = Math.min(1, Math.max(0, 1 - remaining / totalMs));

  useEffect(() => {
    if (deadline === null) return;
    const delay = deadline - Date.now() - URGENT_MS;
    setUrgent(delay <= 0);
    if (delay <= 0) return;
    const id = setTimeout(() => setUrgent(true), delay);
    return () => clearTimeout(id);
  }, [deadline]);

  return (
    <div
      className="overflow-hidden rounded-full"
      style={{ width, height, background: track }}
      role="timer"
      aria-label={label}
    >
      <motion.div
        // La clé porte l'échéance : chaque nouveau tour repart de zéro.
        key={deadline ?? 'idle'}
        className="h-full origin-left rounded-full"
        style={{ background: urgent ? 'var(--color-error)' : accent }}
        initial={{ scaleX: elapsed }}
        animate={{ scaleX: 1 }}
        transition={{ duration: remaining / 1000, ease: 'linear' }}
      />
    </div>
  );
}
