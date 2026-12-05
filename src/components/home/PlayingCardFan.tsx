import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { authColors, authTypography } from '../../theme';
import type { CardSuit } from '../../types/game';
import { CARD_SUIT_PATHS } from '../game/CardSuitIcon';
import { AppText } from '../ui/AppText';

const SUIT_COLORS: Record<CardSuit, string> = {
  eichel: authColors.suitEichel,
  gras: authColors.suitGras,
  herz: authColors.suitHerz,
  schellen: authColors.suitSchellen,
};

export type FanCard = { suit: CardSuit; rank: string };

const SIZES = {
  /** Schafkopf mode card */
  md: {
    width: 60,
    height: 92,
    radius: 8,
    inset: 4,
    corner: 5,
    pip: 9,
    center: 28,
    centerTop: 22,
    step: 30,
  },
  /** Watten mode card */
  sm: {
    width: 48,
    height: 74,
    radius: 7,
    inset: 3,
    corner: 4,
    pip: 8,
    center: 22,
    centerTop: 20,
    step: 24,
  },
} as const;

function Suit({ suit, size }: { suit: CardSuit; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path
        d={CARD_SUIT_PATHS[suit]}
        fill={SUIT_COLORS[suit]}
        stroke={authColors.cardInk}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CornerIndex({
  card,
  size,
  style,
}: {
  card: FanCard;
  size: keyof typeof SIZES;
  style: StyleProp<ViewStyle>;
}) {
  const m = SIZES[size];
  return (
    <View style={[styles.index, style]}>
      <AppText
        variant="tiny"
        style={[styles.rank, size === 'sm' && styles.rankSmall]}
      >
        {card.rank}
      </AppText>
      <Suit suit={card.suit} size={m.pip} />
    </View>
  );
}

/**
 * Fanned playing cards for the start screen. Cards are drawn left to right;
 * the last card lies on top. `angles` holds one rotation (deg) per card.
 */
export function PlayingCardFan({
  cards,
  angles,
  size = 'md',
  accessibilityLabel,
}: {
  cards: FanCard[];
  angles: number[];
  size?: keyof typeof SIZES;
  accessibilityLabel: string;
}) {
  const m = SIZES[size];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{
        width: m.step * (cards.length - 1) + m.width,
        height: m.height + 20,
      }}
    >
      {cards.map((card, i) => (
        <View
          key={`${card.suit}-${card.rank}`}
          style={[
            styles.card,
            {
              zIndex: i + 1,
              left: i * m.step,
              width: m.width,
              height: m.height,
              borderRadius: m.radius,
              transform: [{ rotate: `${angles[i] ?? 0}deg` }],
            },
          ]}
        >
          <View
            style={[
              styles.frame,
              {
                top: m.inset,
                right: m.inset,
                bottom: m.inset,
                left: m.inset,
                borderRadius: m.radius - 3,
              },
            ]}
          />
          <CornerIndex
            card={card}
            size={size}
            style={{ top: m.corner, left: m.corner }}
          />
          <View style={[styles.center, { top: m.centerTop }]}>
            <Suit suit={card.suit} size={m.center} />
          </View>
          <CornerIndex
            card={card}
            size={size}
            style={[styles.flipped, { bottom: m.corner, right: m.corner }]}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    top: 0,
    backgroundColor: authColors.cardFace,
    borderColor: authColors.cardBorder,
    borderWidth: 1,
    boxShadow: '-2px 2px 8px rgba(0, 0, 0, 0.35)',
    // Pivot well below the card so the fan forms an arc like a held hand.
    transformOrigin: '50% 170%',
  },
  frame: {
    position: 'absolute',
    borderColor: authColors.cardFrame,
    borderWidth: 1,
  },
  index: { position: 'absolute', alignItems: 'center', gap: 1 },
  flipped: { transform: [{ rotate: '180deg' }] },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  rank: { color: authColors.cardInk, fontWeight: '800', lineHeight: 11 },
  rankSmall: { fontSize: authTypography.micro, lineHeight: 10 },
});
