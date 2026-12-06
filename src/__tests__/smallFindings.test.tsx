import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { MatchHistoryCard } from '../components/game/MatchHistoryCard';
import {
  allowedPaymentActions,
  paymentState,
} from '../services/shared/settlementEvents';
import type { GameTable, Player, Settlement } from '../types/game';

jest.mock('../lib/supabase', () => ({ supabase: {} }));

const table = {
  id: 't',
  shared: { userId: 'owner', ownerId: 'owner' },
} as unknown as GameTable;
const players = [
  { id: 'host', name: 'Host', userId: 'owner' },
  { id: 'guest', name: 'Gast' },
  { id: 'friend', name: 'Freund', userId: 'friend-account' },
] as Player[];
const payment = (from: string, to: string) =>
  ({ id: `${from}-${to}`, fromPlayerId: from, toPlayerId: to }) as Settlement;
const actions = (p: Settlement) =>
  allowedPaymentActions(p, paymentState(p, []), players, table, 'owner');

it('only offers to confirm the money when a guest pays the creator', () => {
  expect(actions(payment('guest', 'host'))).toEqual(['confirm']);
});

it('still offers both steps where the creator stands for one side only', () => {
  expect(actions(payment('host', 'friend'))).toEqual(['report']);
  expect(actions(payment('friend', 'host'))).toEqual(['confirm']);
});

it('uses the plural when several players win a round', () => {
  const text = (winnerCount?: number) => {
    let view!: ReactTestRenderer;
    act(() => {
      view = create(
        <MatchHistoryCard
          roundNumber={1}
          gameType="Rufspiel"
          winner="SLX01 & Abs"
          winnerCount={winnerCount}
          losers="A & B"
          amount="0,20 €"
          time="20:00"
        />,
      );
    });
    return JSON.stringify(view.toJSON());
  };
  expect(text(2)).toContain('SLX01 & Abs gewinnen');
  expect(text(1)).toContain('gewinnt');
});
