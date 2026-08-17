/**
 * La signature de l'auteur.
 *
 * Un jeu a quelqu'un derrière lui, et le dire tient en trois mots. Elle emprunte
 * la retenue du retour au hub — même échelle, même gris de tapis — parce qu'un
 * crédit qui se voit plus que les cartes est un crédit mal placé.
 *
 * Le site s'ouvre à côté : on ne quitte pas une partie en ligne, où trois autres
 * joueurs attendent, pour aller lire une page perso. `noreferrer` par principe,
 * la table n'a pas à se présenter au site d'arrivée.
 */

const SITE_URL = 'https://www.tombp.fr';

export function Signature({ className = '' }: { className?: string }) {
  return (
    <p className={`text-[11px] tracking-wide ${className}`} style={{ color: 'var(--text-lo)' }}>
      fait par{' '}
      <a
        href={SITE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="signature-name font-semibold"
      >
        Tomi-Tom
        <span className="sr-only"> (nouvel onglet)</span>
      </a>
    </p>
  );
}
