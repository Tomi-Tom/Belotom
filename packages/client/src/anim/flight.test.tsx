import { render } from '@testing-library/react';
import { useRef, useState } from 'react';
import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  forgetOrigins,
  rememberOrigin,
  takeOrigin,
  useFlightLanding,
  useFlights,
  useFlightSource,
} from './flight.js';

const ici = { cx: 10, cy: 500, width: 80, rotate: -4 };

function Depart({ id }: { id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useFlightSource(ref, id);
  return <div ref={ref} data-testid={`depart-${id}`} />;
}

function Arrivee({ id }: { id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useFlightLanding(ref, id, { face: '7S' });
  return <div ref={ref} data-testid={`arrivee-${id}`} />;
}

/** Une carte qui passe de la main au pli dans un seul rendu, comme en jeu. */
function Table() {
  const [jouee, setJouee] = useState(false);
  return (
    <>
      <button onClick={() => setJouee(true)}>jouer</button>
      {jouee ? <Arrivee id="1:7S" /> : <Depart id="1:7S" />}
    </>
  );
}

describe('cartes en vol', () => {
  beforeEach(() => {
    // jsdom ne fait pas de mise en page : la main est en bas, le pli au centre.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const y = this.dataset.testid?.startsWith('depart') ? 600 : 300;
      return { left: 100, top: y, width: 80, height: 114, right: 180, bottom: y + 114, x: 100, y, toJSON: () => ({}) };
    });
    forgetOrigins();
    useFlights.setState({ flights: [] });
  });

  it("note le départ d'une carte qui quitte l'écran, et ne le rend qu'une fois", () => {
    rememberOrigin('a', ici);
    expect(takeOrigin('a')).toEqual(ici);
    expect(takeOrigin('a')).toBeUndefined();
  });

  it("fait voler la carte de son départ jusqu'à l'arrivée, cachée pendant le trajet", () => {
    const { getByText, getByTestId } = render(<Table />);
    act(() => getByText('jouer').click());
    const vols = useFlights.getState().flights;
    expect(vols).toHaveLength(1);
    expect(vols[0]!.face).toBe('7S');
    const arrivee = getByTestId('arrivee-1:7S');
    expect(arrivee.style.visibility).toBe('hidden');
    act(() => useFlights.getState().land(vols[0]!.id));
    expect(arrivee.style.visibility).toBe('');
    expect(useFlights.getState().flights).toHaveLength(0);
  });

  it("n'invente pas de vol quand rien n'est parti", () => {
    render(<Arrivee id="2:AH" />);
    expect(useFlights.getState().flights).toHaveLength(0);
  });
});
