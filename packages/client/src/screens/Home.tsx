import { motion } from 'motion/react';
import { useEffect, useId, useState } from 'react';

import { TARGET_SCORE_CHOICES, type GameOptions } from '@belotom/engine';
import { LienArcade, Rideau } from '@tombp/arcade';

import { Z } from '../anim/tokens.js';
import { Signature } from '../components/Signature.js';
import { createRoom, joinRoom } from '../lib/actions.js';
import { loadName } from '../lib/identity.js';

const DEFAULT_OPTIONS: GameOptions = { targetScore: 501, forcedJack: false };

export function Home({ initialCode }: { initialCode: string }) {
  const [name, setName] = useState(loadName());
  const [code, setCode] = useState(initialCode);
  const [options, setOptions] = useState<GameOptions>(DEFAULT_OPTIONS);
  const [mode, setMode] = useState<'join' | 'create'>(initialCode ? 'join' : 'create');
  const [busy, setBusy] = useState(false);
  /* Le rideau de départ : le navigateur suit le lien pendant qu'il se ferme,
     et il reste en place — le démonter rallumerait la table pendant que le hub
     charge. */
  const [depart, setDepart] = useState(false);

  /*
    Le code peut arriver après le montage : coller un lien d'invitation dans
    un onglet déjà ouvert ne recharge rien, seul le fragment change. `App` le
    relit et le repasse ici, mais l'état de départ, lui, était figé — l'écran
    restait sur « créer une table », le champ du code vide, alors que
    l'adresse en nommait une. On ne rebascule que vers « rejoindre » : un code
    qui disparaît (on quitte la table) ne doit pas effacer ce qui est en train
    d'être tapé.
  */
  useEffect(() => {
    if (!initialCode) return;
    setCode(initialCode);
    setMode('join');
  }, [initialCode]);

  const trimmed = name.trim();
  const canSubmit = trimmed.length > 0 && (mode === 'create' || code.trim().length === 4) && !busy;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    // Les actions signalent elles-mêmes leurs échecs au joueur.
    if (mode === 'create') await createRoom(trimmed, options);
    else await joinRoom(code, trimmed);
    setBusy(false);
  };

  return (
    <div className="felt relative min-h-full overflow-auto">
      {/* L'autre moitié du geste : le hub écrase le tube en un point, la table
          le rouvre. Même durée, même courbe — c'est le paquet qui les tient. */}
      <Rideau sens="ouverture" />
      {depart && <Rideau sens="fermeture" />}
      {/*
        Le dos de boîte du Bistrot : la plaque émaillée du café, et le menu du
        soir écrit à la craie sur l'ardoise — c'est là qu'on s'inscrit. Le
        paquet attend sur le tapis, à droite.
      */}
      <motion.main
        initial={{ y: 18, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 24 }}
        className="accueil"
        style={{ zIndex: Z.hud }}
      >
        <div>
          <div className="plaque-emaillee">
            <h1 className="plaque-emaillee__titre">Belotom</h1>
            <span className="plaque-emaillee__sous-titre">La belote à quatre, sur la table du fond.</span>
          </div>

          <form onSubmit={submit} className="menu-ardoise craie flex flex-col gap-3">
            <div>
              <p className="menu-ardoise__jour">Ce soir, belote</p>
              {/* Le pitch du jeu, comme la fiche du hub. */}
              <p className="menu-ardoise__plat">Quatre habitués finissent leur partie.</p>
            </div>
            <Field label="Votre pseudo">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={16}
                autoFocus
                placeholder="Jeannot"
                autoComplete="nickname"
                className="w-full outline-none"
              />
            </Field>

            <div className="onglets-craie flex">
              <Tab active={mode === 'create'} onClick={() => setMode('create')}>
                Ouvrir une table
              </Tab>
              <Tab active={mode === 'join'} onClick={() => setMode('join')}>
                Rejoindre une table
              </Tab>
            </div>

            {mode === 'join' ? (
              <Field label="Code de la table">
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase().slice(0, 4))}
                  placeholder="ABCD"
                  className="tnum w-full text-center tracking-[0.35em] outline-none"
                />
              </Field>
            ) : (
              <OptionsEditor options={options} onChange={setOptions} />
            )}

            <button type="submit" disabled={!canSubmit} className="bouton-ocre">
              {mode === 'create' ? 'Créer la table' : 'Rejoindre la table'}
            </button>
          </form>

          <div className="accueil__lien flex items-center gap-4">
            <LienArcade id="TBP-001" surDepart={() => setDepart(true)} />
            {/* Le nom de l'auteur se lit à l'entrée, avant la partie : au
                milieu d'une donne, personne ne le cherche. */}
            <Signature />
          </div>
        </div>

        <div className="accueil__paquet" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <img
              key={i}
              src="/cards/bistrot/back.svg"
              alt=""
              style={{ transform: `translate(${i * 1.2}px, ${-i * 1.6}px) rotate(${-4 + i * 0.8}deg)` }}
            />
          ))}
          <img src="/cards/bistrot/KH.svg" alt="" style={{ transform: 'translate(120px, -30px) rotate(14deg)' }} />
          <img src="/cards/bistrot/QH.svg" alt="" style={{ transform: 'translate(150px, 20px) rotate(24deg)' }} />
        </div>
      </motion.main>
    </div>
  );
}

export function OptionsEditor({
  options,
  onChange,
  disabled = false,
}: {
  options: GameOptions;
  onChange: (options: GameOptions) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Groupe label="Partie en">
        <div className="grid grid-cols-4 gap-1.5">
          {TARGET_SCORE_CHOICES.map((score) => (
            <button
              key={score}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...options, targetScore: score })}
              /* Quatre choix serrés sur une ligne : la hauteur est le seul
                 degré de liberté qui reste pour atteindre le plancher du pouce. */
              aria-pressed={options.targetScore === score}
              className="choix-craie tnum min-h-11 rounded-xl py-2 text-sm font-bold transition disabled:opacity-50"
              style={
                options.targetScore === score
                  ? { background: 'var(--gold)', color: '#000' }
                  : { background: 'var(--color-surface-2)' }
              }
            >
              {score}
            </button>
          ))}
        </div>
      </Groupe>

      <label
        className="option-craie flex cursor-pointer items-start gap-3 rounded-xl p-3"
        style={{ background: 'var(--color-surface-2)', opacity: disabled ? 0.6 : 1 }}
      >
        <input
          type="checkbox"
          checked={options.forcedJack}
          disabled={disabled}
          onChange={(event) => onChange({ ...options, forcedJack: event.target.checked })}
          /* `shrink-0` : sans lui la case à cocher se laissait comprimer par le
             texte à côté et se rendait en rectangle de neuf pixels — on ne
             voyait plus si elle était cochée. La cible, elle, est le `label`
             entier, qui fait toute la largeur du cadre. */
          className="mt-0.5 size-4 shrink-0 accent-[var(--gold)]"
        />
        <span>
          <span className="block text-sm font-semibold">Valet forcé</span>
          <span className="block text-xs" style={{ color: 'var(--text-lo)' }}>
            Si la carte retournée est un valet, le premier joueur à parler est obligé de prendre.
          </span>
        </span>
      </label>
    </div>
  );
}

/**
 * Le même intitulé, au-dessus d'un groupe de boutons.
 *
 * `<Field>` rend un `<label>` : juste au-dessus d'un champ unique, faux
 * au-dessus des quatre choix de score. Le navigateur accroche alors
 * l'intitulé au premier bouton du lot, qui s'annonce « PARTIE EN 501 1000
 * 2000 » — l'intitulé du groupe et les trois autres chiffres — au lieu de
 * « 301 ». Le joueur qui écoute la page entend le premier choix sous le nom
 * des trois autres, et le groupe, lui, n'a aucun nom. Un ensemble de
 * commandes se nomme avec `role="group"`, qui ne s'accroche à rien.
 */
function Groupe({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1.5">
      <span
        id={id}
        className="text-[11px] font-bold tracking-[0.09em]"
        style={{ color: 'var(--text-lo)' }}
      >
        {label.toUpperCase()}
      </span>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-bold tracking-[0.09em]" style={{ color: 'var(--text-lo)' }}>
        {label.toUpperCase()}
      </span>
      {children}
    </label>
  );
}

function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="min-h-11 flex-1 rounded-lg py-2 text-xs font-bold transition"
      style={active ? { background: 'var(--color-surface-3)' } : { color: 'var(--text-lo)' }}
    >
      {children}
    </button>
  );
}
