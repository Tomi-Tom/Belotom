import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';

import { useRetour } from '../../lib/retour.js';
import { IconFermer } from '../Icons.js';

/**
 * Ce qui se consulte, au téléphone : une ardoise décrochée du mur (`haut`) ou
 * un carton posé au bord de la table (`bas`).
 *
 * On la ferme en touchant à côté, avec sa croix, avec le bouton « retour » du
 * téléphone ou la touche Échap.
 */
export function FeuillePoche({
  ouverte,
  titre,
  cote,
  onFermer,
  children,
}: {
  ouverte: boolean;
  titre: string;
  cote: 'haut' | 'bas';
  onFermer: () => void;
  children: React.ReactNode;
}) {
  useRetour(ouverte, onFermer);
  useEffect(() => {
    if (!ouverte) return;
    const touche = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onFermer();
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [ouverte, onFermer]);

  if (typeof document === 'undefined') return null;
  const dehors = cote === 'haut' ? '-104%' : '104%';
  return createPortal(
    <AnimatePresence>
      {ouverte && (
        <motion.div
          className="feuille-poche"
          data-cote={cote}
          role="dialog"
          aria-modal="true"
          aria-label={titre}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <button type="button" className="feuille-poche__voile" aria-label="Fermer" onClick={onFermer} />
          <motion.div
            className="feuille-poche__corps menu-ardoise craie"
            initial={{ y: dehors }}
            animate={{ y: 0 }}
            exit={{ y: dehors }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          >
            <header className="feuille-poche__tete">
              <h2>{titre}</h2>
              <button type="button" className="feuille-poche__croix" aria-label="Fermer" onClick={onFermer} autoFocus>
                <IconFermer />
              </button>
            </header>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
