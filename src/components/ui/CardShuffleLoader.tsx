import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { authColors } from '../../theme';
import type { CardSuit } from '../../types/game';
import { CardSuitIcon } from '../game/CardSuitIcon';

const SUITS: CardSuit[] = [
  'eichel',
  'gras',
  'herz',
  'schellen',
  'eichel',
  'gras',
];

// Offsets below are in "card units": 46 units are one card width.
const UNITS_PER_CARD = 46;
const MOVE_MS = 370;
const MOVE_EASING = Easing.bezier(0.45, 0, 0.55, 1);

type Pose = { x: number; y: number; r: number; z: number };

const stacked = (slot: number): Pose => ({
  x: 0,
  y: -slot * 1.5,
  r: 0,
  z: slot,
});

/**
 * Loading motion: a small Schafkopf deck is riffled, squared up and then
 * cut twice (the top card travels under the stack), in an endless loop.
 * With reduced motion the squared stack only breathes in opacity.
 */
export function CardShuffleLoader({
  size = 60,
  accessibilityLabel = 'Wird geladen',
}: {
  /** Height of one card in px. */
  size?: number;
  accessibilityLabel?: string;
}) {
  const reduceMotion = useReducedMotion();
  const [poses, setPoses] = useState<Pose[]>(() =>
    SUITS.map((_, i) => stacked(i)),
  );

  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    let active = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          timers.delete(timer);
          resolve();
        }, ms);
        timers.add(timer);
      });
    const place = (updates: [card: number, pose: Pose][]) => {
      if (!active) return;
      setPoses((current) => {
        const next = current.slice();
        for (const [card, pose] of updates) next[card] = pose;
        return next;
      });
    };
    // order[slot] = card index, bottom of the stack first.
    const square = (order: number[]) =>
      place(order.map((card, slot) => [card, stacked(slot)]));

    async function loop() {
      let order = SUITS.map((_, i) => i);
      square(order);
      while (active) {
        await wait(450);

        // Riffle: split into two halves, then let them fall in alternately.
        const left = order.slice(0, 3);
        const right = order.slice(3);
        place([
          ...left.map((card, i): [number, Pose] => [
            card,
            { x: -30, y: -i * 2, r: -6, z: i },
          ]),
          ...right.map((card, i): [number, Pose] => [
            card,
            { x: 30, y: -i * 2, r: 6, z: i },
          ]),
        ]);
        await wait(500);
        const riffled = left.flatMap((card, i) => [card, right[i]]);
        for (let i = 0; i < riffled.length && active; i += 1) {
          const fromRight = i % 2 === 1;
          place([
            [
              riffled[i],
              {
                x: fromRight ? 3 : -3,
                y: -i * 1.5 - 4,
                r: fromRight ? 2 : -2,
                z: 10 + i,
              },
            ],
          ]);
          await wait(130);
        }
        await wait(250);
        order = riffled;
        square(order);
        await wait(500);

        // Cut twice: the top card lifts off and slides under the stack.
        for (let cut = 0; cut < 2 && active; cut += 1) {
          const top = order[order.length - 1];
          place([[top, { x: 22, y: -40, r: 5, z: 50 }]]);
          await wait(360);
          place([[top, { x: -18, y: 3, r: -4, z: -1 }]]);
          await wait(340);
          order = [top, ...order.slice(0, -1)];
          square(order);
          await wait(400);
        }
      }
    }

    void loop();
    return () => {
      active = false;
      timers.forEach(clearTimeout);
    };
  }, [reduceMotion]);

  const width = size * 0.7;
  const unit = width / UNITS_PER_CARD;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.stage,
        { height: size + 66 * unit, width: width + 90 * unit },
      ]}
    >
      {SUITS.map((suit, card) => (
        <ShuffleCard
          key={card}
          suit={suit}
          pose={poses[card]}
          unit={unit}
          width={width}
          height={size}
          top={50 * unit}
          reduceMotion={reduceMotion}
        />
      ))}
    </View>
  );
}

function ShuffleCard({
  suit,
  pose,
  unit,
  width,
  height,
  top,
  reduceMotion,
}: {
  suit: CardSuit;
  pose: Pose;
  unit: number;
  width: number;
  height: number;
  top: number;
  reduceMotion: boolean;
}) {
  const x = useSharedValue(pose.x);
  const y = useSharedValue(pose.y);
  const r = useSharedValue(pose.r);
  const opacity = useSharedValue(1);

  useEffect(() => {
    const config = { duration: MOVE_MS, easing: MOVE_EASING };
    x.set(withTiming(pose.x, config));
    y.set(withTiming(pose.y, config));
    r.set(withTiming(pose.r, config));
  }, [pose.x, pose.y, pose.r, x, y, r]);

  useEffect(() => {
    opacity.set(
      reduceMotion
        ? withRepeat(
            withTiming(0.55, { duration: 900, easing: MOVE_EASING }),
            -1,
            true,
          )
        : 1,
    );
  }, [reduceMotion, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() * unit },
      { translateY: y.get() * unit },
      { rotate: `${r.get()}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.card,
        {
          borderRadius: width * 0.15,
          height,
          left: 45 * unit,
          top,
          width,
          zIndex: pose.z + 1,
        },
        animatedStyle,
      ]}
    >
      <CardSuitIcon suit={suit} color={authColors.gold} size={width * 0.52} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignSelf: 'center',
  },
  card: {
    alignItems: 'center',
    backgroundColor: authColors.surface,
    borderColor: authColors.gold,
    borderWidth: 1.5,
    justifyContent: 'center',
    position: 'absolute',
  },
});
