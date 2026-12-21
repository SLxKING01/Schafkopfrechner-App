import { act } from 'react';

import { PersonalBalanceOverview } from '../components/statistics/PersonalBalanceOverview';
import type { StatisticsEntry } from '../utils/statistics';

const renderer = jest.requireActual('react-test-renderer');

const entry = (createdAt: string, cents: number) =>
  ({
    playerId: 'a',
    round: { createdAt, deltas: { a: cents } },
  }) as unknown as StatisticsEntry;

async function labels(entries: StatisticsEntry[]) {
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <PersonalBalanceOverview
        entries={entries}
        summary={{ balance: 0, count: entries.length, wins: 0 }}
      />,
    );
  });
  const found = new Set<string>(
    view.root
      .findAll(
        (node: { props: { accessibilityLabel?: string } }) =>
          !!node.props.accessibilityLabel,
      )
      .map(
        (node: { props: { accessibilityLabel: string } }) =>
          node.props.accessibilityLabel,
      ),
  );
  await act(async () => view.unmount());
  return [...found].map((label) => label.split(':')[0]);
}

it('shows curve, best and worst day only from the second day on', async () => {
  const one = [
    entry('2026-12-01T18:00:00', 50),
    entry('2026-12-01T19:00:00', -20),
  ];
  expect(await labels(one)).toEqual(['Ø je Spiel', 'Letzter Spieltag']);
  expect(await labels([...one, entry('2026-12-08T18:00:00', 10)])).toEqual([
    'Spielbilanz im Verlauf',
    'Ø je Spiel',
    'Bester Tag',
    'Schlechtester Tag',
  ]);
  expect(await labels([])).toEqual(['Ø je Spiel']);
});
