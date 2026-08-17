/**
 * Le chemin du retour vers le hub des mini-jeux.
 *
 * Un jeu qui ne se quitte pas est un cul-de-sac : une fois la partie finie, on
 * doit pouvoir repartir choisir autre chose sans passer par la barre d'adresse.
 * Volontairement discret, il ne doit jamais concurrencer les actions de jeu.
 */

const HUB_URL = 'https://arcade.tombp.fr';

export function BackToHub({ className = '' }: { className?: string }) {
  return (
    <a
      href={HUB_URL}
      /* Discret ne veut pas dire minuscule : 26 px de haut, c'est un lien qu'on
         rate au pouce et qu'on retape deux fois. La teinte reste en retrait, la
         cible atteint le plancher. */
      className={`group inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wide transition ${className}`}
      style={{ background: 'var(--color-surface-2)', color: 'var(--text-mid)' }}
      title="Retour au hub des mini-jeux"
    >
      <span
        aria-hidden="true"
        className="size-2 rotate-45 transition group-hover:scale-125"
        style={{ background: 'var(--gold)' }}
      />
      Arcade
    </a>
  );
}
