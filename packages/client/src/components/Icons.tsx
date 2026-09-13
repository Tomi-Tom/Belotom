/**
 * Les pictogrammes de la table, dessinés au trait.
 *
 * Un émoji système n'est pas un dessin : c'est une image que le téléphone de
 * chacun rend à sa façon — bleu sur Android, gris sur Windows, en couleur sur
 * iOS — au milieu d'une interface en laiton et en craie. Six formes au trait
 * de 1,5 px, en `currentColor`, prennent la couleur de ce qui les entoure et
 * ne changent pas d'un appareil à l'autre.
 *
 * Tous sont `aria-hidden` : le libellé accessible est porté par le bouton qui
 * les contient, jamais par le dessin.
 */

interface IconProps {
  className?: string;
}

export function IconPause({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
      aria-hidden="true"
    >
      <rect x="6" y="4" width="3" height="12" rx="1" />
      <rect x="11" y="4" width="3" height="12" rx="1" />
    </svg>
  );
}

export function IconSortie({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" strokeLinecap="round" />
      <path d="M12 7l4 3-4 3M16 10H8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconOeil({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
      aria-hidden="true"
    >
      <path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5Z" strokeLinejoin="round" />
      <circle cx="10" cy="10" r="2.2" />
    </svg>
  );
}

export function IconTelephone({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
      aria-hidden="true"
    >
      <rect x="6" y="2" width="8" height="16" rx="2" />
      <path d="M9 16h2" strokeLinecap="round" />
    </svg>
  );
}

/** Les deux flèches croisées du mélange des équipes. */
export function IconEchange({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 7h11l-3-3M17 13H6l3 3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** La croix de fermeture d'un panneau. */
export function IconFermer({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
      aria-hidden="true"
    >
      <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" strokeLinecap="round" />
    </svg>
  );
}
