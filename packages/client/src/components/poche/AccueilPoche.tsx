import { motion } from 'motion/react';
import { useRef, useState } from 'react';

import { LienArcade, Rideau } from '@tombp/arcade';

import { OptionsEditor, type Accueil } from '../../screens/Home.js';
import { useRetour } from '../../lib/retour.js';
import { Signature } from '../Signature.js';
import { FeuillePoche } from './FeuillePoche.js';

/**
 * L'accueil en une main : la plaque du café, la table et ses cartes, et sous
 * le pouce ce qu'il faut pour s'asseoir. Rien ne défile. Les réglages de la
 * partie et le crédit sont repliés.
 *
 * Le nom déjà connu ne se redemande pas : il s'affiche, on le touche pour le
 * changer.
 */
export function AccueilPoche({ accueil, invite }: { accueil: Accueil; invite: boolean }) {
  const { name, setName, code, setCode, options, setOptions, mode, setMode, busy, depart, setDepart, submit } =
    accueil;
  const [reglages, setReglages] = useState(false);
  const champNom = useRef<HTMLInputElement>(null);
  const champCode = useRef<HTMLInputElement>(null);
  const rejoint = mode === 'join';
  // « Retour » ramène du code à l'accueil — sauf si l'on vient d'une invitation.
  useRetour(rejoint && !invite, () => setMode('create'));

  const envoyer = (event: React.FormEvent): void => {
    // Un bouton éteint n'explique rien : on le laisse vivant, et il mène au
    // champ qui manque.
    if (rejoint && code.trim().length !== 4) {
      event.preventDefault();
      champCode.current?.focus();
      return;
    }
    if (name.trim() === '') {
      event.preventDefault();
      champNom.current?.focus();
      return;
    }
    void submit(event);
  };

  return (
    <div className="felt accueil-poche">
      <Rideau sens="ouverture" />
      {depart && <Rideau sens="fermeture" />}

      <div className="accueil-poche__barre">
        <LienArcade id="TBP-001" surDepart={() => setDepart(true)} />
        <Signature />
      </div>

      <div className="accueil-poche__table">
        <motion.div
          className="plaque-emaillee"
          initial={{ y: -40, rotate: -6, opacity: 0 }}
          animate={{ y: 0, rotate: -1.4, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 20 }}
        >
          <h1 className="plaque-emaillee__titre">Belotom</h1>
          <span className="plaque-emaillee__sous-titre">La belote à quatre, sur la table du fond.</span>
        </motion.div>
        <div className="accueil-poche__cartes" aria-hidden="true">
          {['JS', 'KH', 'QH', '9D'].map((carte, i) => (
            <motion.img
              key={carte}
              src={`/cards/bistrot/${carte}.svg`}
              alt=""
              initial={{ y: 120, rotate: 0, opacity: 0 }}
              animate={{ y: Math.abs(i - 1.5) * 9, rotate: (i - 1.5) * 11, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 240, damping: 22, delay: 0.12 + i * 0.06 }}
            />
          ))}
        </div>
      </div>

      <form onSubmit={envoyer} className="accueil-poche__comptoir menu-ardoise craie">
        {rejoint && (
          <label className="accueil-poche__champ">
            <span>{invite ? 'On vous attend à la table' : 'Le code'}</span>
            <input
              ref={champCode}
              value={code}
              onChange={(event) =>
                setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))
              }
              placeholder="ABCD"
              autoFocus={!invite}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              className="accueil-poche__code"
            />
          </label>
        )}
        <label className="accueil-poche__champ">
          <span>Votre pseudo</span>
          <input
            ref={champNom}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={16}
            placeholder="Jeannot"
            autoComplete="nickname"
            enterKeyHint="go"
          />
        </label>
        {!rejoint && (
          <button type="button" className="accueil-poche__reglages" onClick={() => setReglages(true)}>
            <span>
              Partie en <b>{options.targetScore}</b>
              {options.forcedJack ? ' · valet forcé' : ''}
            </span>
            <span className="accueil-poche__changer">changer</span>
          </button>
        )}
        <button type="submit" disabled={busy} className="bouton-ocre">
          {rejoint ? 'Rejoindre la table' : 'Créer la table'}
        </button>
        <button
          type="button"
          className="accueil-poche__autre"
          onClick={() => setMode(rejoint ? 'create' : 'join')}
        >
          {rejoint ? 'Ouvrir ma propre table' : 'J’ai un code'}
        </button>
      </form>

      <FeuillePoche ouverte={reglages} titre="La partie" cote="bas" onFermer={() => setReglages(false)}>
        <OptionsEditor options={options} onChange={setOptions} />
        <button type="button" className="bouton-ocre" onClick={() => setReglages(false)}>
          C’est bon
        </button>
      </FeuillePoche>
    </div>
  );
}
