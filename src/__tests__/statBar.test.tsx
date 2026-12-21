import { act } from 'react';
import { StyleSheet } from 'react-native';
import renderer, { type ReactTestRenderer } from 'react-test-renderer';

import { StatBar } from '../components/statistics/StatBar';
import { money } from '../components/statistics/StatisticsPanels';

function fill(ui: ReactTestRenderer) {
  return StyleSheet.flatten(
    ui.root.findByProps({ testID: 'stat-bar-fill' }).props.style,
  );
}

it('draws gains to the right, losses to the left and shares from the start', async () => {
  let ui!: ReactTestRenderer;
  await act(async () => {
    ui = renderer.create(<StatBar label="Solo" value="+5,40 €" fraction={1} />);
  });
  expect(fill(ui)).toMatchObject({ left: '50%', width: '50%' });

  await act(async () => {
    ui.update(<StatBar label="Rufspiel" value="−1,80 €" fraction={-0.5} />);
  });
  expect(fill(ui)).toMatchObject({ right: '50%', width: '25%' });

  await act(async () => {
    ui.update(
      <StatBar kind="share" label="Vorhand" value="50 %" fraction={0.5} />,
    );
  });
  expect(fill(ui)).toMatchObject({ left: 0, width: '50%' });
  await act(async () => ui.unmount());
});

it('writes losses with a real minus sign', () => {
  expect(money(-180)).toBe('\u22121,80 €');
  expect(money(180)).toBe('+1,80 €');
});
