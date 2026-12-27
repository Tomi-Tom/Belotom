/**
 * L'aide en jeu : l'ordre des cartes, leurs points, et les règles.
 *
 * La belote a une particularité qui déroute tous les débutants et que même les
 * habitués vérifient : **une carte ne vaut pas la même chose selon qu'elle est
 * à l'atout ou non**. Le valet passe de deux points à vingt, le neuf de zéro à
 * quatorze, et l'ordre de force change avec eux. C'est exactement le genre de
 * chose qu'on garde sur un coin de table en papier, et qui manquait ici.
 *
 * Le tableau n'est pas écrit à la main : il est **calculé par le moteur**, avec
 * `pointsOf` et `strengthOf`. Une antisèche qui se trompe est pire que pas
 * d'antisèche du tout, et une antisèche recopiée finit toujours par diverger du
 * code qu'elle décrit. Ici, elle ne peut pas : si le barème changeait, le
 * tableau changerait avec.
 */

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type JSX } from 'react';

import { useReglageAmbiance } from '../audio/ambiance.js';

import {
  BELOTE_BONUS,
  LAST_TRICK_BONUS,
  RANKS,
  TOTAL_CARD_POINTS,
  TOTAL_DEAL_POINTS,
  pointsOf,
  strengthOf,
  type Card,
  type Rank,
} from '@belotom/engine';

import { useRetour } from '../lib/retour.js';
import { useStore } from '../lib/store.js';
import { useTelephone } from '../lib/telephone.js';
import { NOMS, PALIERS, qualite, useQualite, type Choix } from '../lib/qualite/index.js';
import { IconFermer } from './Icons.js';

/** Le nom parlé de chaque rang : « valet », pas « J ». */
const RANK_LABEL: Record<Rank, string> = {
  A: 'As',
  '10': 'Dix',
  K: 'Roi',
  Q: 'Dame',
  J: 'Valet',
  '9': 'Neuf',
  '8': 'Huit',
  '7': 'Sept',
};

/**
 * L'ordre et les points d'un rang, tels que le moteur les applique.
 *
 * On interroge le moteur sur une couleur arbitraire — le pique — une fois comme
 * atout, une fois comme couleur ordinaire. Le résultat ne dépend pas de la
 * couleur choisie, seulement de son statut.
 */
function tableFor(asTrump: boolean): { rank: Rank; label: string; points: number }[] {
  const trump = 'S' as const;
  const other = 'H' as const;
  return [...RANKS]
    .map((rank) => {
      const card = `${rank}${asTrump ? trump : other}` as Card;
      return {
        rank,
        label: RANK_LABEL[rank],
        points: pointsOf(card, trump),
        strength: strengthOf(card, trump),
      };
    })
    .sort((a, b) => b.strength - a.strength)
    .map(({ rank, label, points }) => ({ rank, label, points }));
}

/** Le rang tel qu'il s'écrit sur la carte : « V », pas « Valet ». */
const RANK_SIGNE: Record<Rank, string> = {
  A: 'A',
  '10': '10',
  K: 'R',
  Q: 'D',
  J: 'V',
  '9': '9',
  '8': '8',
  '7': '7',
};

/**
 * L'ordre de force, en une ligne — la même donnée que les échelles du panneau,
 * calculée par le moteur, mais assez courte pour tenir en filigrane sur le
 * tapis. C'est ce qu'on garde sur un coin de table les premières parties, et
 * qu'on n'ouvre plus ensuite.
 */
export function OrdreAtout({ className = '' }: { className?: string }) {
  const signes = (asTrump: boolean) =>
    tableFor(asTrump)
      .map((row) => RANK_SIGNE[row.rank])
      .join(' · ');
  return (
    <p className={`text-[11px] leading-tight ${className}`.trim()}>
      <span className="font-semibold">Ordre à l’atout</span> {signes(true)}
      <span aria-hidden="true"> — </span>
      <span className="font-semibold">à la couleur</span> {signes(false)}
    </p>
  );
}

function Ladder({ title, hint, rows }: {
  title: string;
  hint: string;
  rows: { rank: Rank; label: string; points: number }[];
}): JSX.Element {
  return (
    <div className="help-ladder">
      <h4 className="help-ladder-title">{title}</h4>
      <p className="help-ladder-hint">{hint}</p>
      <ol className="help-rows">
        {rows.map((row, index) => (
          <li key={row.rank} className={`help-row${row.points === 0 ? ' help-row--nil' : ''}`}>
            <span className="help-rank-index">{index + 1}</span>
            <span className="help-rank">{row.label}</span>
            <span className="help-points tnum">
              {row.points}
              <span className="help-points-unit"> pt{row.points > 1 ? 's' : ''}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Les règles, dans l'ordre où on les rencontre. Exporté pour les tests. */
export const HELP_RULES: { title: string; body: string }[] = [
  {
    title: 'La donne',
    body: 'Trente-deux cartes, huit par joueur, distribuées en deux fois. Une carte est retournée : c’est elle qu’on propose comme atout au premier tour.',
  },
  {
    title: 'Les enchères',
    body: 'Premier tour : chacun peut prendre à la couleur retournée. Si les quatre passent, second tour : chacun peut choisir une autre couleur. Si personne ne prend, on redonne.',
  },
  {
    title: 'Fournir',
    body: 'On doit toujours jouer la couleur demandée si on l’a. À défaut, on doit couper à l’atout — sauf si son partenaire tient déjà le pli : on joue alors ce qu’on veut.',
  },
  {
    title: 'Monter à l’atout (même sur son partenaire)',
    body: 'Quand l’atout est demandé, on doit jouer un atout plus fort que le plus fort déjà posé si on en a un — même quand c’est son partenaire qui tient le pli. Sinon, on fournit un atout plus petit.',
  },
  {
    title: 'Couper, surcouper, pisser',
    body: 'Si un adversaire a déjà coupé, on doit surcouper, c’est-à-dire mettre un atout plus fort, si on le peut. Si on ne le peut pas, il faut quand même jouer un atout plus petit : c’est « pisser ». Le moteur fait respecter ces règles, les plus oubliées de la belote.',
  },
  {
    title: 'Belote et rebelote',
    body: `Le roi et la dame d’atout dans la même main valent ${String(BELOTE_BONUS)} points. « Belote » s’annonce toute seule quand on joue la première des deux, « Rebelote » à la seconde. Ces points restent acquis à qui les détient, même s’il chute.`,
  },
  {
    title: 'Le décompte',
    body: `Les cartes valent ${String(TOTAL_CARD_POINTS)} points en tout, plus ${String(LAST_TRICK_BONUS)} au dernier pli, soit ${String(TOTAL_DEAL_POINTS)} par donne. Le preneur doit faire plus que la défense. Moins : il chute, la défense marque ${String(TOTAL_DEAL_POINTS)}. Égalité : litige — la défense marque ses points, ceux du preneur sont mis en jeu pour la donne suivante. Dans tous les cas, la belote reste acquise à qui l’a annoncée.`,
  },
  {
    title: 'Le capot',
    body: 'Une équipe qui remporte les huit plis fait capot : 252 points. La belote reste acquise à qui la détient, même capoté.',
  },
];

/**
 * Le choix du jeu de cartes, descendu de la barre du haut.
 *
 * Il y occupait un carré de 44 px pour une préférence qu'on règle une fois dans
 * sa vie, et c'est la sortie de table qui payait la place — elle débordait de
 * l'écran sur les trois formats de téléphone. Ici, le réglage voisine avec le
 * tableau qu'il colore : on voit ce qu'on change au moment où on le change.
 *
 * Deux boutons plutôt qu'une bascule : sur un jeu qu'on ne connaît pas, « passer
 * au quatre couleurs » ne dit pas où l'on est, seulement où l'on va.
 */
function DeckPicker(): JSX.Element {
  const theme = useStore((state) => state.deckTheme);
  const setTheme = useStore((state) => state.setDeckTheme);
  const options = [
    { id: 'bistrot' as const, label: 'Le Bistrot', swatch: ['#231c17', '#b3302a', '#2f4a68', '#d9a441'] },
    { id: 'classic' as const, label: 'Classique', swatch: ['var(--color-suit-black)', 'var(--color-suit-red)', 'var(--color-suit-red)', 'var(--color-suit-black)'] },
    { id: 'four' as const, label: 'Quatre couleurs', swatch: ['var(--color-suit-black)', 'var(--color-suit-red)', 'var(--color-suit-blue)', 'var(--color-suit-green)'] },
  ];
  return (
    <div className="help-deck">
      <span className="help-deck-label">Jeu de cartes</span>
      <div className="help-deck-picks">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`help-deck-pick${theme === option.id ? ' help-deck-pick--on' : ''}`}
            aria-pressed={theme === option.id}
            onClick={() => setTheme(option.id)}
          >
            <span className="help-deck-swatch" aria-hidden="true">
              {option.swatch.map((color, index) => (
                <span key={index} style={{ background: color }} />
              ))}
            </span>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * L'ambiance de café, à côté du jeu de cartes : une préférence de table qu'on
 * règle une fois. Deux boutons, comme pour le jeu — « avec » et « sans » disent
 * où l'on est.
 */
function AmbiancePicker(): JSX.Element {
  const [active, setActive] = useReglageAmbiance();
  const options = [
    { id: true, label: 'Avec' },
    { id: false, label: 'Sans' },
  ];
  return (
    <div className="help-deck">
      <span className="help-deck-label">Ambiance de café</span>
      <div className="help-deck-picks">
        {options.map((option) => (
          <button
            key={option.label}
            type="button"
            className={`help-deck-pick${active === option.id ? ' help-deck-pick--on' : ''}`}
            aria-pressed={active === option.id}
            onClick={() => setActive(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Le rendu de la table : automatique, ou imposé par le joueur. Le choix
 * s'applique tout de suite et se retient d'une visite à l'autre.
 */
export function RenduPicker(): JSX.Element {
  const { choix, palier } = useQualite();
  const options: Array<{ id: Choix; label: string }> = [
    { id: 'auto', label: `Auto (${NOMS[palier]})` },
    ...PALIERS.map((id) => ({ id, label: NOMS[id] })),
  ];
  return (
    <div className="help-deck">
      <span className="help-deck-label">Rendu</span>
      <div className="rendu-picks">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className="rendu-pick"
            aria-pressed={choix === option.id}
            onClick={() => qualite().choisir(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function HelpPanel({ onClose }: { onClose: () => void }): JSX.Element {
  const [tab, setTab] = useState<'cartes' | 'regles'>('cartes');
  // Au téléphone, le bouton « retour » referme l'aide au lieu de quitter le jeu.
  useRetour(useTelephone(), onClose);

  // Échap ferme, comme partout : une aide dont on ne sort pas est une gêne.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <motion.div
      className="help-veil"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Aide"
    >
      <button type="button" className="help-veil-close" aria-label="Fermer l’aide" onClick={onClose} />

      {/* La carte du café, qu'on tend par-dessus la table : elle arrive vite —
          c'est le joueur qui l'a demandée — et se pose de biais. */}
      <motion.div
        className="help-panel carte-menu"
        data-fenetre="aide"
        initial={{ opacity: 0, y: 28, rotate: 3 }}
        animate={{ opacity: 1, y: 0, rotate: -0.6 }}
        exit={{ opacity: 0, y: 16, rotate: 1.5 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      >
        <p className="carte-menu__enseigne" aria-hidden="true">
          La carte
        </p>
        <header className="help-head">
          <div className="help-tabs" role="tablist" aria-label="Sections de l’aide">
            {(['cartes', 'regles'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`help-tab${tab === id ? ' help-tab--on' : ''}`}
                onClick={() => setTab(id)}
              >
                {id === 'cartes' ? 'Les cartes' : 'Les règles'}
              </button>
            ))}
          </div>
          <button type="button" className="help-close" onClick={onClose} aria-label="Fermer">
            <IconFermer />
          </button>
        </header>

        {tab === 'cartes' ? (
          <>
            <DeckPicker />
            <AmbiancePicker />
            <RenduPicker />
            <div className="help-ladders">
              <Ladder
                title="À l’atout"
                hint="Le valet et le neuf montent tout en haut."
                rows={tableFor(true)}
              />
              <Ladder
                title="À la couleur"
                hint="L’ordre habituel, l’as devant."
                rows={tableFor(false)}
              />
            </div>
            <p className="help-foot">
              {TOTAL_CARD_POINTS} points de cartes, {LAST_TRICK_BONUS} au dernier pli, soit{' '}
              {TOTAL_DEAL_POINTS} par donne. Belote et rebelote ajoutent {BELOTE_BONUS} points.
            </p>
          </>
        ) : (
          <div className="help-rules">
            {HELP_RULES.map((rule) => (
              <section key={rule.title}>
                <h4>{rule.title}</h4>
                <p>{rule.body}</p>
              </section>
            ))}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

/** Le bouton qui l'ouvre, et la couche qui la porte. */
export function HelpButton(): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="help-button"
        onClick={() => setOpen(true)}
        title="Aide — ordre des cartes et règles"
        aria-label="Ouvrir l’aide"
      >
        ?
      </button>
      <AnimatePresence>{open && <HelpPanel onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}
