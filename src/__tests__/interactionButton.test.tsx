import { act } from 'react';
import { StyleSheet, View } from 'react-native';

import { GoldButton } from '../components/auth/GoldButton';

const renderer = jest.requireActual('react-test-renderer');
let mockReducedMotion = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: jest.requireActual('react-native').View,
    createAnimatedComponent: (component: unknown) => component,
  },
  Easing: {
    bezier: () => (t: number) => t,
    out: (easing: unknown) => easing,
    quad: (t: number) => t,
  },
  useReducedMotion: () => mockReducedMotion,
  useSharedValue: (value: number) => {
    const ref = jest.requireActual('react').useRef({
      value,
      set(next: number) {
        this.value = next;
      },
    });
    return ref.current;
  },
  // Runs the style worklet on every render, enough to read the target state.
  useAnimatedStyle: (worklet: () => object) => worklet(),
  withTiming: (value: number) => value,
}));

const pressStyle = (view: ReturnType<typeof renderer.create>) =>
  StyleSheet.flatten(view.root.findAllByType(View)[0].props.style);

it.each([false, true])(
  'sinks while pressed and returns on release with reduced motion %s',
  async (reduceMotion) => {
    mockReducedMotion = reduceMotion;
    const onPress = jest.fn();
    // A fresh element each time so React re-renders and re-reads the style.
    const element = () => <GoldButton title="Weiter" onPress={onPress} />;
    let view: ReturnType<typeof renderer.create>;
    await act(async () => {
      view = renderer.create(element());
    });
    const button = view.root.findByProps({ accessibilityLabel: 'Weiter' });
    await act(async () => {
      button.props.onPressIn();
      view.update(element());
    });
    expect(pressStyle(view).opacity).toBeCloseTo(0.9);
    expect(pressStyle(view).transform).toEqual([
      { scale: reduceMotion ? 1 : 0.96 },
    ]);
    await act(async () => {
      button.props.onPressOut();
      view.update(element());
    });
    expect(pressStyle(view).opacity).toBe(1);
    expect(pressStyle(view).transform).toEqual([{ scale: 1 }]);
    await act(async () => view.unmount());
    mockReducedMotion = false;
  },
);

it('blocks interaction while loading even when disabled was not supplied', async () => {
  const onPress = jest.fn();
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(
      <GoldButton title="Speichern" loading onPress={onPress} />,
    );
  });
  expect(
    view.root.findByProps({ accessibilityLabel: 'Speichern' }).props.disabled,
  ).toBe(true);
  await act(async () => {
    view.update(<GoldButton title="Speichern" onPress={onPress} />);
  });
  expect(
    view.root.findByProps({ accessibilityLabel: 'Speichern' }).props.disabled,
  ).toBe(false);
  await act(async () => view.unmount());
});
