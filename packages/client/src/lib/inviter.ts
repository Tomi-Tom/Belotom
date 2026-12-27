/** Inviter à sa table : la feuille de partage du téléphone, sinon la copie du lien. */

import { useStore } from './store.js';

export async function inviter(code: string): Promise<void> {
  const url = `${location.origin}/#/t/${code}`;
  const { pushNotice } = useStore.getState();
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Belotom', text: `Une belote ? Table ${code}.`, url });
      return;
    } catch (erreur) {
      // Feuille refermée sans choisir : rien à dire, rien à copier.
      if (erreur instanceof DOMException && erreur.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    pushNotice('Lien d’invitation copié');
  } catch {
    pushNotice(`Partagez le code ${code}`);
  }
}
