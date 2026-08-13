import { useEffect, useState } from 'react';

const SIZE = 52;
const RADIUS = 23;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Anneau de temps restant autour de l'avatar du joueur actif.
 * Le décompte est piloté par l'échéance envoyée par le serveur, jamais par une
 * durée locale : un onglet mis en veille ne dérive donc pas.
 */
export function TurnRing({
  deadline,
  totalMs,
  accent,
}: {
  deadline: number | null;
  totalMs: number;
  accent: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadline === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadline]);

  const remaining = deadline === null ? totalMs : Math.max(0, deadline - now);
  const ratio = totalMs > 0 ? Math.min(1, remaining / totalMs) : 0;
  const urgent = remaining < 10_000;

  return (
    <svg
      className="pointer-events-none absolute -inset-1"
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden
    >
      <circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={RADIUS}
        fill="none"
        stroke="rgb(255 255 255 / 0.12)"
        strokeWidth="2"
      />
      <circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={RADIUS}
        fill="none"
        stroke={urgent ? 'var(--color-danger)' : accent}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE * (1 - ratio)}
        transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
        style={{ transition: 'stroke-dashoffset 250ms linear' }}
      />
    </svg>
  );
}
