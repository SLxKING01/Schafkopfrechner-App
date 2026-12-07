import { act, useState } from 'react';
import { Switch } from 'react-native';

import { TableSettingsEditor } from '../components/game/TableSettingsEditor';
import {
  createDefaultTableSettings,
  gameRuleDefinitions,
  getGameRules,
} from '../constants/tableSettings';

const renderer = jest.requireActual('react-test-renderer');
jest.setTimeout(30000);
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  return new Proxy(native, {
    get: (target, key) => (key === 'Modal' ? target.View : target[key]),
  });
});

it('offers neither house rules nor a Stoß factor, and toggles the misdeal penalty', async () => {
  let observed = createDefaultTableSettings();
  function Editor() {
    const [settings, setSettings] = useState(observed);
    return (
      <TableSettingsEditor
        settings={settings}
        onChange={(next) => {
          observed = next;
          setSettings(next);
        }}
      />
    );
  }
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<Editor />);
  });
  const text = JSON.stringify(view.toJSON());
  expect(text).not.toContain('Hausregeln');
  expect(text).not.toContain('Stoß');
  expect(text).toContain('Grundeinstellungen');
  expect(text).not.toContain('Bonusregeln');
  const misdeal = view.root
    .findAllByType(Switch)
    .find(
      (node: { props: { accessibilityLabel?: string } }) =>
        node.props.accessibilityLabel === 'Strafe bei zweimaligem Vergeben',
    )!;
  await act(async () => misdeal.props.onValueChange(true));
  expect(observed.misdealPenaltyEnabled).toBe(true);
  expect(observed.bonusRules.stoss).toEqual(
    createDefaultTableSettings().bonusRules.stoss,
  );
  expect(getGameRules(observed, 'rufspiel').laufendeMin).toBe(3);
  await act(async () => view.unmount());
});
jest.mock('lucide-react-native', () => {
  const View = jest.requireActual('react-native').View;
  return { Info: View, Minus: View, Plus: View, X: View };
});

it('uses the agreed tariffs and includes Ramsch among the base games', () => {
  const settings = createDefaultTableSettings();
  for (const [id, entry] of Object.entries(settings.games)) {
    expect(entry.value).toBe(
      ['rufspiel', 'ramsch', 'stock'].includes(id) ? 0.2 : 0.5,
    );
  }
  expect(gameRuleDefinitions.find(({ id }) => id === 'ramsch')?.section).toBe(
    'base',
  );
  for (const id of ['laufende', 'schneider', 'schwarz'] as const) {
    expect(settings.bonusRules[id].value).toBe(0.1);
  }
  expect(settings.bonusRules.stoss.value).toBe(2);
  expect(settings.bonusRules.leger.value).toBe(2);
});

it('steps, edits and rounds tariffs, and preserves tariffs when toggled', async () => {
  function Editor() {
    const [settings, setSettings] = useState(createDefaultTableSettings);
    return <TableSettingsEditor settings={settings} onChange={setSettings} />;
  }
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<Editor />);
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (node: { props: { onPress?: unknown } }) =>
          typeof node.props.onPress === 'function',
      )!;
  const amount = (value: string) => button(`Rufspiel: ${value} Euro`);
  for (const value of ['0,30', '0,40', '0,50']) {
    await act(async () =>
      button('Rufspiel: Tarif um 0,10 € erhöhen').props.onPress(),
    );
    expect(amount(value)).toBeTruthy();
  }
  for (let i = 0; i < 5; i++) {
    await act(async () =>
      button('Rufspiel: Tarif um 0,10 € senken').props.onPress(),
    );
  }
  expect(amount('0,00')).toBeTruthy();
  expect(button('Rufspiel: Tarif um 0,10 € senken').props.disabled).toBe(true);
  await act(async () =>
    button('Rufspiel: Tarif um 0,10 € erhöhen').props.onPress(),
  );
  const toggle = () =>
    view.root
      .findAllByType(Switch)
      .find(
        (node: { props: { accessibilityLabel?: string } }) =>
          node.props.accessibilityLabel === 'Rufspiel aktivieren',
      )!;
  await act(async () => toggle().props.onValueChange(false));
  expect(button('Rufspiel: Tarif um 0,10 € erhöhen').props.disabled).toBe(true);
  await act(async () => toggle().props.onValueChange(true));
  expect(amount('0,10')).toBeTruthy();
  const typeTariff = async (value: string) => {
    const input = view.root
      .findAllByProps({ accessibilityLabel: 'Rufspiel: Tarif in Euro' })
      .find(
        (node: { props: { onChangeText?: unknown } }) =>
          typeof node.props.onChangeText === 'function',
      )!;
    await act(async () => input.props.onChangeText(value));
  };
  await act(async () => amount('0,10').props.onPress());
  await typeTariff('');
  await act(async () => button('Übernehmen').props.onPress());
  expect(
    view.root.findAllByProps({ accessibilityRole: 'alert' }).length,
  ).toBeGreaterThan(0);
  await typeTariff('0.34');
  await act(async () => button('Übernehmen').props.onPress());
  await act(async () => amount('0,30').props.onPress());
  await typeTariff('0,35');
  await act(async () => button('Abbrechen').props.onPress());
  await act(async () => amount('0,30').props.onPress());
  await typeTariff('0,35');
  await act(async () => button('Übernehmen').props.onPress());
  expect(amount('0,40')).toBeTruthy();
  expect(
    view.root
      .findAllByType(Switch)
      .some(
        (node: { props: { accessibilityLabel?: string } }) =>
          node.props.accessibilityLabel === 'Stoß aktivieren',
      ),
  ).toBe(false);
  expect(
    view.root
      .findAllByType(Switch)
      .some(
        (node: { props: { accessibilityLabel?: string } }) =>
          node.props.accessibilityLabel === 'Leger aktivieren',
      ),
  ).toBe(true);
  await act(async () => button('Leger: Faktor erhöhen').props.onPress());
  expect(
    view.root.findAllByProps({ accessibilityLabel: 'Leger: Faktor 3' }).length,
  ).toBeGreaterThan(0);
  await act(async () => view.unmount());
});

it('offers exclusive Stock/Ramsch/off choices and an independent first stake proposal', async () => {
  let observed = createDefaultTableSettings();
  observed.games.rufspiel.value = 0.35;
  function Editor() {
    const [settings, setSettings] = useState(observed);
    return (
      <TableSettingsEditor
        settings={settings}
        onChange={(next) => {
          observed = next;
          setSettings(next);
        }}
      />
    );
  }
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<Editor />);
  });
  const button = (label: string) =>
    view.root
      .findAllByProps({ accessibilityLabel: label })
      .find(
        (n: { props: { onPress?: unknown } }) =>
          typeof n.props.onPress === 'function',
      )!;
  const press = async (label: string) =>
    act(async () => button(label).props.onPress());
  const switchLabels = view.root
    .findAllByType(Switch)
    .map(
      (node: { props: { accessibilityLabel?: string } }) =>
        node.props.accessibilityLabel,
    );
  expect(switchLabels).not.toContain('Stock aktivieren');
  expect(switchLabels).not.toContain('Ramsch aktivieren');
  await press('Weiter-Regel Stock');
  expect(observed.games.stock).toMatchObject({ enabled: true, value: 0.35 });
  expect(observed.games.ramsch.enabled).toBe(false);
  await press('Stock: Tarif um 0,10 € erhöhen');
  expect(observed.games.stock.value).toBe(0.45);
  expect(observed.games.rufspiel.value).toBe(0.35);
  await press('Weiter-Regel Ramsch');
  expect(observed.games.ramsch.enabled).toBe(true);
  expect(observed.games.stock.enabled).toBe(false);
  expect(button('Stock: Tarif um 0,10 € erhöhen').props.disabled).toBe(true);
  await press('Weiter-Regel Beides aus');
  expect(observed.games.stock.enabled).toBe(false);
  expect(observed.games.ramsch.enabled).toBe(false);
  await press('Weiter-Regel Stock');
  expect(observed.games.stock.value).toBe(0.45);
  expect(observed.games.rufspiel.enabled).toBe(true);
  await act(async () => view.unmount());
});
it('explains a funded Stock mode-switch refusal while allowing changes to future stakes', async () => {
  let observed = createDefaultTableSettings();
  observed.games.stock.enabled = true;
  observed.stockStakeConfigured = true;
  function Editor() {
    const [settings, setSettings] = useState(observed);
    return (
      <TableSettingsEditor
        stockBalanceCents={80}
        settings={settings}
        onChange={(next) => {
          observed = next;
          setSettings(next);
        }}
      />
    );
  }
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<Editor />);
  });
  const press = async (label: string) =>
    act(async () =>
      view.root
        .findAllByProps({ accessibilityLabel: label })
        .find(
          (n: { props: { onPress?: unknown } }) =>
            typeof n.props.onPress === 'function',
        )!
        .props.onPress(),
    );
  await press('Weiter-Regel Ramsch');
  expect(observed.games.stock.enabled).toBe(true);
  expect(observed.games.ramsch.enabled).toBe(false);
  expect(
    view.root.findAllByProps({ accessibilityRole: 'alert' }).length,
  ).toBeGreaterThan(0);
  await press('Stock: Tarif um 0,10 € erhöhen');
  expect(observed.games.stock.value).toBe(0.3);
  await act(async () => view.unmount());
});
