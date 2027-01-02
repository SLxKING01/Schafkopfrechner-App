/**
 * Building blocks of the Watten counting screen (concept 2.2): the beer-mat
 * columns, the point keys and the overlays for Partie end and pairing.
 * They only draw and report taps; the screen holds the state.
 */
import { Plus, Trophy, Undo2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import {
  AnimatedPressable,
  usePressFeedback,
} from '../../hooks/usePressFeedback';
import { authColors } from '../../theme/colors';
import {
  authControlSizes,
  authInteraction,
  authRadius,
  authSpacing,
} from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import type { WattenHand, WattenTeam } from '../../types/game';
import { WATTEN_POINT_KEYS } from '../../utils/watten';
import { AmountStepper } from '../game/AmountStepper';
import { AppButton } from '../ui/AppButton';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';
import { InteractionSheet } from '../ui/InteractionSheet';

export const WATTEN_MORE_KEYS = [6, 7, 8, 9, 10] as const;
// Generous enough for a relaxed double tap at the table, short enough that
// two separate taps on the same side are not read as one.
export const DOUBLE_TAP_MS = 400;
// Each game gets an even share of the column, between these two heights:
// a few games spread out, a long Partie closes up before the oldest drop out.
const ROW_MIN = 46;
const ROW_MAX = 64;
const KEY_HEIGHT = authControlSizes.primaryButton;

export function formatWattenAmount(amount: number) {
  return `${amount.toFixed(2).replace('.', ',')} €`;
}

/** Calls onDouble for two taps in quick succession. */
function useDoubleTap(onDouble?: () => void) {
  const last = useRef(0);
  return () => {
    const now = Date.now();
    if (onDouble && now - last.current < DOUBLE_TAP_MS) {
      last.current = 0;
      onDouble();
      return;
    }
    last.current = now;
  };
}

type ColumnProps = {
  team: WattenTeam;
  label: string;
  hands: WattenHand[];
  /** Running total after each game (default), or each game's own points. */
  sum?: boolean;
  rotated?: boolean;
  /** The Gespannt-Strich runs through the pair's points. */
  stroke?: boolean;
  /** Let the stroke light up once when it appears (drawn by the app). */
  glow?: boolean;
  onDoubleTap?: () => void;
};

/** The vertical Gespannt-Strich through a pair's points, as on a beer mat. */
function TensionStroke({ glow }: { glow?: boolean }) {
  const [light] = useState(() => new Animated.Value(glow ? 1 : 0));
  useEffect(() => {
    if (!glow) return;
    const run = Animated.timing(light, {
      toValue: 0,
      duration: 1600,
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [glow, light]);
  return (
    <View testID="watten-stroke" pointerEvents="none" style={styles.stroke}>
      <Animated.View style={[styles.strokeGlow, { opacity: light }]} />
      <View style={styles.strokeLine} />
    </View>
  );
}

/**
 * One side of the middle line, like a beer mat: the pair's score after each
 * of its games, or the points of each game, oldest first from the far end.
 * The latest entry is gold.
 * When they no longer fit, the oldest drop out at the start.
 */
export function WattenColumn({
  team,
  label,
  hands,
  sum = true,
  rotated,
  stroke,
  glow,
  onDoubleTap,
}: ColumnProps) {
  const [height, setHeight] = useState(0);
  const max = Math.max(1, Math.floor(height / ROW_MIN));
  const entries = hands.map((hand, index) => ({
    id: hand.id,
    value: sum
      ? hands
          .slice(0, index + 1)
          .reduce((total, entry) => total + entry.points, 0)
      : hand.points,
  }));
  const shown = height ? entries.slice(-max) : entries;
  const lastId = hands.at(-1)?.id;
  const rowHeight = Math.min(
    ROW_MAX,
    Math.max(ROW_MIN, height / Math.max(1, shown.length)),
  );
  const tap = useDoubleTap(onDoubleTap);
  // Light up only a stroke that appears now, not one already there on open.
  const [strokeWasOff, setStrokeWasOff] = useState(!stroke);
  if (!stroke && !strokeWasOff) setStrokeWasOff(true);
  return (
    <Pressable
      testID={`watten-column-${team}`}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${entries.map((entry) => entry.value).join(', ') || 'noch keine Spiele'}`}
      accessibilityHint="Doppelt tippen bucht 2 Punkte"
      onPress={tap}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      style={[styles.column, rotated && styles.rotated]}
    >
      <View style={styles.points}>
        {shown.map((entry) => (
          <AppText
            key={entry.id}
            style={[
              styles.point,
              { lineHeight: rowHeight },
              entry.id === lastId && styles.pointCurrent,
            ]}
          >
            {entry.value}
          </AppText>
        ))}
        {stroke ? <TensionStroke glow={glow && strokeWasOff} /> : null}
      </View>
    </Pressable>
  );
}

type KeysProps = {
  values: readonly number[];
  onPick: (points: number) => void;
  disabled?: boolean;
  teamLabel?: string;
};

/** One row of point keys across the full width. */
export function WattenKeys({ values, onPick, disabled, teamLabel }: KeysProps) {
  return (
    <View style={styles.keys}>
      {values.map((points) => (
        <Pressable
          key={points}
          testID={`watten-key-${points}`}
          accessibilityRole="button"
          accessibilityLabel={
            teamLabel ? `${points} Punkte für ${teamLabel}` : `${points} Punkte`
          }
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => onPick(points)}
          style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
        >
          {({ pressed }) => (
            <AppText style={[styles.keyText, pressed && styles.keyTextPressed]}>
              {points}
            </AppText>
          )}
        </Pressable>
      ))}
    </View>
  );
}

type LinkProps = {
  label: string;
  onPress: () => void;
  icon?: 'more';
  text?: string;
  testID?: string;
  active?: boolean;
  disabled?: boolean;
};

export function WattenLink({
  label,
  onPress,
  icon,
  text,
  testID,
  active,
  disabled,
}: LinkProps) {
  const color = active ? authColors.goldHighlight : authColors.textMuted;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={authSpacing.sm}
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        (pressed || disabled) && styles.linkPressed,
      ]}
    >
      {icon ? <AppIcon icon={Plus} size="sm" color={color} /> : null}
      {text ? (
        <AppText style={[styles.linkText, { color }]}>{text}</AppText>
      ) : null}
    </Pressable>
  );
}

/** Takes back the pair's last game. Full touch size, apart from "mehr". */
function WattenUndoButton({
  testID,
  label,
  disabled,
  onPress,
}: {
  testID: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { onPressIn, onPressOut, pressStyle } = usePressFeedback(disabled);
  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.undo, pressStyle]}
    >
      <AppIcon
        icon={Undo2}
        size="lg"
        color={disabled ? authColors.textFaint : authColors.textPrimary}
      />
    </AnimatedPressable>
  );
}

export function TensionChip() {
  return (
    <View style={styles.chip}>
      <AppText style={styles.chipText}>gespannt</AppText>
    </View>
  );
}

/**
 * Draws the Gespannt-Strich by hand. Only offered while the pair is gespannt
 * and has no stroke; an outline button, gold is kept for the stroke itself.
 */
export function WattenMarkButton({
  team,
  label,
  disabled,
  onPress,
}: {
  team: WattenTeam;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={`watten-mark-${team}`}
      accessibilityRole="button"
      accessibilityLabel={`Gespannt-Strich für ${label} setzen`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.markButton,
        (pressed || disabled) && styles.linkPressed,
      ]}
    >
      <View style={styles.markIcon} />
      <AppText style={styles.markText}>Gespannt-Strich setzen</AppText>
    </Pressable>
  );
}

type EndProps = {
  team: WattenTeam;
  label: string;
  score: number;
  tense: boolean;
  /** By hand: the pair is gespannt and may draw its stroke. */
  canMark?: boolean;
  onMark?: () => void;
  info: string;
  rotated?: boolean;
  disabled?: boolean;
  onPick: (points: number) => void;
  onUndo: () => void;
  canUndo: boolean;
};

/** The keys and the slim bar at one pair's end. */
export function WattenTeamEnd({
  team,
  label,
  score,
  tense,
  info,
  rotated,
  disabled,
  onPick,
  onUndo,
  canUndo,
  canMark,
  onMark,
}: EndProps) {
  const [more, setMore] = useState(false);
  return (
    <View
      testID={`watten-end-${team}`}
      style={[styles.end, rotated && styles.rotated]}
    >
      <View style={styles.bar}>
        <AppText numberOfLines={1} style={styles.barName}>
          {label}
        </AppText>
        <AppText style={styles.barScore}>{score}</AppText>
        {tense ? <TensionChip /> : null}
        <View style={styles.spacer} />
        {/* The names need the room more once "gespannt" stands here. */}
        {tense ? null : (
          <AppText numberOfLines={1} style={styles.barInfo}>
            {info}
          </AppText>
        )}
        <WattenLink
          testID={`watten-more-${team}`}
          label={more ? 'Tasten 2 bis 5' : 'Mehr Punkte, 6 bis 10'}
          icon="more"
          text={more ? '2–5' : 'mehr'}
          active={more}
          onPress={() => setMore((value) => !value)}
        />
        <WattenUndoButton
          testID={`watten-undo-${team}`}
          label={`Letztes Spiel von ${label} zurück`}
          disabled={!canUndo}
          onPress={onUndo}
        />
      </View>
      {canMark && onMark ? (
        <WattenMarkButton
          team={team}
          label={label}
          disabled={disabled}
          onPress={onMark}
        />
      ) : null}
      <WattenKeys
        values={more ? WATTEN_MORE_KEYS : WATTEN_POINT_KEYS}
        disabled={disabled}
        teamLabel={label}
        onPick={(points) => {
          setMore(false);
          onPick(points);
        }}
      />
    </View>
  );
}

export type PartieEndInfo = {
  number: number;
  winnerLabel: string;
  loserLabel: string;
  score: [number, number];
  reason?: 'schneider' | 'retourSchneider';
  factor: number;
  amountPerPlayer: number;
};

function PartieEndHalf({
  info,
  rotated,
  onBook,
  onUndo,
}: {
  info: PartieEndInfo;
  rotated?: boolean;
  onBook?: () => void;
  onUndo?: () => void;
}) {
  const reason =
    info.reason === 'schneider'
      ? `Schneider ×${info.factor}`
      : info.reason === 'retourSchneider'
        ? `Retourschneider ×${info.factor}`
        : null;
  return (
    <View style={[styles.endHalf, rotated && styles.rotated]}>
      <AppText style={styles.endCaption}>
        Partie {info.number} · {info.winnerLabel} gewinnen
      </AppText>
      <AppText style={styles.endScore}>
        {info.score[0]} : {info.score[1]}
      </AppText>
      {reason ? <AppText style={styles.endReason}>{reason}</AppText> : null}
      <AppText style={styles.endAmount}>
        {info.loserLabel} zahlen je{' '}
        <AppText style={styles.endAmountValue}>
          {formatWattenAmount(info.amountPerPlayer)}
        </AppText>
      </AppText>
      {onBook && onUndo ? (
        <View style={styles.endActions}>
          <Pressable
            testID="watten-end-undo"
            accessibilityRole="button"
            accessibilityLabel="Letztes Spiel zurücknehmen"
            onPress={onUndo}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.linkPressed,
            ]}
          >
            <AppText style={styles.secondaryText}>Zurücknehmen</AppText>
          </Pressable>
          <Pressable
            testID="watten-end-book"
            accessibilityRole="button"
            accessibilityLabel="Partie werten"
            onPress={onBook}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.linkPressed,
            ]}
          >
            <AppText style={styles.primaryText}>Partie werten</AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** Partie end, shown to both ends (top half turned). */
export function WattenPartieEnd({
  info,
  onBook,
  onUndo,
}: {
  info: PartieEndInfo;
  onBook: () => void;
  onUndo: () => void;
}) {
  return (
    <View testID="watten-partie-end" style={styles.overlay}>
      <PartieEndHalf info={info} rotated />
      <View style={styles.overlayLine} />
      <PartieEndHalf info={info} onBook={onBook} onUndo={onUndo} />
    </View>
  );
}

/** A short notice at a shared table: read only, offline, counting alone. */
export function WattenNotice({
  text,
  action,
  secondary,
}: {
  text: string;
  action?: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
}) {
  return (
    <View
      testID="watten-notice"
      accessibilityRole="alert"
      style={styles.notice}
    >
      <AppText style={styles.noticeText}>{text}</AppText>
      {action ? (
        <Pressable
          testID="watten-notice-action"
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && authInteraction.pressed,
          ]}
        >
          <AppText style={styles.primaryText}>{action.label}</AppText>
        </Pressable>
      ) : null}
      {secondary ? (
        <WattenLink
          testID="watten-notice-secondary"
          label={secondary.label}
          text={secondary.label}
          onPress={secondary.onPress}
        />
      ) : null}
    </View>
  );
}

/** Explains the double tap once, the first time a Partie is counted. */
export function WattenDoubleTapTip({ onDone }: { onDone: () => void }) {
  return (
    <View testID="watten-tip" style={styles.tipBackdrop}>
      <View style={styles.tipCard}>
        <AppText
          style={styles.tipTitle}
          accessibilityHint="Zweimal schnell auf eure Seite tippen gibt eurem Paar 2 Punkte."
        >
          2× tippen = 2 Punkte
        </AppText>
        <Pressable
          testID="watten-tip-done"
          accessibilityRole="button"
          accessibilityLabel="OK"
          onPress={onDone}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && authInteraction.pressed,
          ]}
        >
          <AppText style={styles.primaryText}>OK</AppText>
        </Pressable>
      </View>
    </View>
  );
}

export type StandingRow = {
  id: string;
  name: string;
  rank: number;
  wins: number;
  /** Euro won or lost this evening so far. */
  amount: number;
  /** What the Partie just booked changed; left out when only looking. */
  delta?: number;
};

const signed = (amount: number) =>
  `${amount > 0 ? '+' : amount < 0 ? '−' : ''}${Math.abs(amount).toFixed(2).replace('.', ',')}`;

const partienCount = (partien: number) =>
  partien === 0
    ? 'Noch keine Partie gewertet'
    : `nach ${partien} ${partien === 1 ? 'Partie' : 'Partien'}`;

/**
 * One line per player: place, name over a bar of the Partien won, money.
 * Whoever leads with a gain carries the trophy, like on the settlement.
 */
function StandingsTable({
  rows,
  partien,
}: {
  rows: StandingRow[];
  partien: number;
}) {
  return (
    <View style={styles.standings}>
      {rows.map((row, index) => {
        const wins = `${row.wins} ${row.wins === 1 ? 'Sieg' : 'Siege'}`;
        const leads = row.rank === 1 && row.amount > 0;
        const share = partien > 0 ? Math.min(1, row.wins / partien) : 0;
        return (
          <View
            key={row.id}
            testID={`watten-standing-${row.id}`}
            accessible
            accessibilityLabel={`Platz ${row.rank}, ${row.name}, ${wins}, ${signed(row.amount)} €${
              row.delta === undefined
                ? ''
                : `, letzte Partie ${signed(row.delta)} €`
            }`}
            style={[styles.standingRow, index > 0 && styles.standingLine]}
          >
            <View
              style={[styles.standingRank, leads && styles.standingRankLead]}
            >
              {leads ? (
                <AppIcon
                  icon={Trophy}
                  size="sm"
                  color={authColors.goldHighlight}
                />
              ) : (
                <AppText style={styles.standingRankText}>{row.rank}</AppText>
              )}
            </View>
            <View style={styles.standingCopy}>
              <AppText numberOfLines={1} style={styles.standingName}>
                {row.name}
              </AppText>
              <View style={styles.standingWinsLine}>
                <View style={styles.standingTrack}>
                  {share > 0 ? (
                    <View
                      style={[
                        styles.standingFill,
                        { width: `${share * 100}%` },
                      ]}
                    />
                  ) : null}
                </View>
                <AppText style={styles.standingWins}>{wins}</AppText>
              </View>
            </View>
            <View style={styles.standingMoney}>
              <AppText
                style={[
                  styles.standingAmount,
                  row.amount > 0
                    ? styles.plus
                    : row.amount < 0
                      ? styles.minus
                      : styles.zero,
                ]}
              >
                {signed(row.amount)} €
              </AppText>
              {row.delta === undefined ? null : (
                <AppText style={styles.standingDelta}>
                  {signed(row.delta)}
                </AppText>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** The evening so far, opened with the trophy button at any time. */
export function WattenStandingsSheet({
  rows,
  partien,
  onClose,
}: {
  rows: StandingRow[];
  partien: number;
  onClose: () => void;
}) {
  return (
    <InteractionSheet visible onClose={onClose}>
      <View testID="watten-standings-sheet" style={styles.standingsSheet}>
        <View style={styles.stepHead}>
          <AppText accessibilityRole="header" style={styles.pairingTitle}>
            Zwischenstand
          </AppText>
          <AppText style={styles.endCaption}>{partienCount(partien)}</AppText>
        </View>
        {partien > 0 ? <StandingsTable rows={rows} partien={partien} /> : null}
      </View>
    </InteractionSheet>
  );
}

/**
 * After "Partie werten": the evening so far, best first, with what the last
 * Partie changed. Upright although each pair counts at its own end, since
 * everybody looks at the same phone now.
 */
export function WattenStandings({
  number,
  winnerLabel,
  score,
  rows,
  partien,
  onNext,
  onEndEvening,
}: {
  number: number;
  winnerLabel: string;
  score: [number, number];
  rows: StandingRow[];
  partien: number;
  onNext: () => void;
  onEndEvening?: () => void;
}) {
  return (
    <View testID="watten-standings" style={styles.overlay}>
      <View style={styles.step}>
        <View style={styles.stepHead}>
          <AppText style={styles.endCaption}>
            Partie {number} · {winnerLabel} gewinnen{' '}
            <AppText style={styles.headScore}>
              {score[0]} : {score[1]}
            </AppText>
          </AppText>
          <AppText style={styles.pairingTitle}>Zwischenstand</AppText>
          <AppText style={styles.endCaption}>{partienCount(partien)}</AppText>
        </View>
        <StandingsTable rows={rows} partien={partien} />
        <View style={styles.stepFoot}>
          <AppButton
            title="Nächste Partie"
            onPress={onNext}
            style={styles.mainButton}
          />
          {onEndEvening ? (
            <Pressable
              testID="watten-standings-end-evening"
              accessibilityRole="button"
              accessibilityLabel="Abend beenden"
              onPress={onEndEvening}
              style={({ pressed }) => [
                styles.footLink,
                pressed && styles.linkPressed,
              ]}
            >
              <AppText style={styles.footLinkText}>Abend beenden</AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export type PairingOption = { left: string; right: string };
export type LastPartieInfo = {
  winnerLabel: string;
  score: [number, number];
};

/**
 * "Wer spielt mit wem?": the three pairings as large buttons. The pairing of
 * the last Partie comes first and is marked, since pairs mostly stay.
 */
export function WattenPairingPicker({
  number,
  options,
  lastIndex,
  lastPartie,
  stake,
  onPick,
  onLeave,
  onEndEvening,
}: {
  number: number;
  options: PairingOption[];
  lastIndex?: number;
  lastPartie?: LastPartieInfo;
  /** Amount for the next Partie: the table amount, raised for this one only. */
  stake?: {
    value: number;
    min: number;
    max: number;
    onChange: (value: number) => void;
  };
  onPick: (index: number) => void;
  onLeave: () => void;
  onEndEvening?: () => void;
}) {
  const order = options.map((_, index) => index);
  if (lastIndex !== undefined && lastIndex > 0 && lastIndex < options.length)
    order.unshift(...order.splice(lastIndex, 1));
  return (
    <View testID="watten-pairing" style={styles.overlay}>
      <View style={styles.step}>
        <View style={styles.stepHead}>
          <AppText style={styles.endCaption}>Partie {number}</AppText>
          <AppText style={styles.pairingTitle}>Wer spielt mit wem?</AppText>
          {lastPartie ? (
            <AppText testID="watten-last-partie" style={styles.endCaption}>
              Zuletzt: {lastPartie.winnerLabel}{' '}
              <AppText style={styles.pairingScore}>
                {lastPartie.score[0]} : {lastPartie.score[1]}
              </AppText>
            </AppText>
          ) : null}
        </View>
        {stake ? (
          <View testID="watten-stake" style={styles.stake}>
            <AppText style={styles.stakeTitle}>
              Betrag für nächste Partie:
            </AppText>
            <AmountStepper
              label="Betrag für nächste Partie"
              value={stake.value}
              min={stake.min}
              max={stake.max}
              highlight={
                Math.round(stake.value * 100) > Math.round(stake.min * 100)
              }
              onChange={stake.onChange}
            />
          </View>
        ) : null}
        <View style={styles.pairings}>
          {order.map((index) => {
            const { left, right } = options[index];
            const last = index === lastIndex;
            return (
              <Pressable
                key={`${left}|${right}`}
                testID={`watten-pairing-${index}`}
                accessibilityRole="button"
                accessibilityLabel={`${left} gegen ${right}${last ? ', wie zuletzt' : ''}`}
                onPress={() => onPick(index)}
                style={({ pressed }) => [
                  styles.pairingButton,
                  last && styles.pairingButtonLast,
                  pressed && styles.linkPressed,
                ]}
              >
                {last ? (
                  <View style={styles.pairingBadge}>
                    <AppText style={styles.pairingBadgeText}>
                      wie zuletzt
                    </AppText>
                  </View>
                ) : null}
                <AppText numberOfLines={1} style={styles.pairingName}>
                  {left}
                </AppText>
                <AppText style={styles.pairingVs}>gegen</AppText>
                <AppText numberOfLines={1} style={styles.pairingName}>
                  {right}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.stepFoot}>
          {onEndEvening ? (
            <Pressable
              testID="watten-pairing-end-evening"
              accessibilityRole="button"
              accessibilityLabel="Abend beenden"
              onPress={onEndEvening}
              style={({ pressed }) => [
                styles.pairingEndButton,
                pressed && styles.linkPressed,
              ]}
            >
              <AppText style={styles.pairingEndText}>Abend beenden</AppText>
            </Pressable>
          ) : null}
          <WattenLink
            testID="watten-pairing-leave"
            label="Zur Tischübersicht"
            text="Zur Tischübersicht"
            onPress={onLeave}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rotated: { transform: [{ rotate: '180deg' }] },
  column: {
    flex: 1,
    alignItems: 'center',
    overflow: 'hidden',
    paddingVertical: authSpacing.xs,
    marginHorizontal: authSpacing.sm,
    borderRadius: authRadius.sm,
  },
  point: {
    fontSize: authTypography.tally,
    fontWeight: '500',
    color: authColors.textFaint,
    fontVariant: ['tabular-nums'],
  },
  pointCurrent: { color: authColors.goldHighlight, fontWeight: '700' },
  points: { alignItems: 'center' },
  stroke: {
    position: 'absolute',
    left: '50%',
    top: authSpacing.md,
    bottom: authSpacing.md,
    width: 12,
    marginLeft: -6,
    alignItems: 'center',
  },
  strokeLine: {
    width: 3,
    height: '100%',
    borderRadius: 2,
    backgroundColor: authColors.gold,
  },
  strokeGlow: {
    ...StyleSheet.absoluteFill,
    borderRadius: authRadius.pill,
    backgroundColor: authColors.goldHighlight,
    opacity: 0.5,
  },
  markButton: {
    minHeight: authControlSizes.touch,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    borderColor: authColors.borderGold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: authSpacing.sm,
    paddingHorizontal: authSpacing.lg,
  },
  markIcon: {
    width: 3,
    height: 20,
    borderRadius: 2,
    backgroundColor: authColors.gold,
  },
  markText: { fontSize: authTypography.label, fontWeight: '600' },
  keys: { flexDirection: 'row', gap: authSpacing.sm },
  key: {
    flex: 1,
    height: KEY_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: authRadius.sm,
    borderWidth: 1,
    borderColor: authColors.borderGold,
    backgroundColor: authColors.controlMuted,
  },
  keyPressed: { backgroundColor: authColors.gold },
  keyText: {
    fontSize: authTypography.metric,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  keyTextPressed: { color: authColors.onGold },
  link: {
    minHeight: authControlSizes.counter,
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.xs,
    paddingHorizontal: authSpacing.xs,
  },
  linkPressed: authInteraction.pressed,
  undo: {
    width: authControlSizes.touch,
    height: authControlSizes.touch,
    borderRadius: authRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.controlMuted,
    borderWidth: 1,
    borderColor: authColors.controlSeparator,
  },
  linkText: { fontSize: authTypography.caption },
  chip: {
    borderWidth: 1,
    borderColor: authColors.borderGold,
    borderRadius: authRadius.pill,
    paddingHorizontal: authSpacing.sm,
  },
  chipText: {
    fontSize: authTypography.tiny,
    color: authColors.goldHighlight,
  },
  end: {
    paddingHorizontal: authSpacing.md,
    paddingTop: authSpacing.md,
    paddingBottom: authSpacing.md,
    gap: authSpacing.sm,
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: authSpacing.sm },
  barName: {
    fontSize: authTypography.body,
    fontWeight: '700',
    flexShrink: 1,
  },
  barScore: {
    fontSize: authTypography.subtitle,
    fontWeight: '900',
    color: authColors.goldHighlight,
    fontVariant: ['tabular-nums'],
  },
  barInfo: {
    fontSize: authTypography.tiny,
    color: authColors.textMutedGreen,
    flexShrink: 1,
  },
  spacer: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: authColors.tableBackground,
  },
  notice: {
    maxWidth: 380,
    gap: authSpacing.sm,
    padding: authSpacing.md,
    borderRadius: authRadius.md,
    borderWidth: 1,
    borderColor: authColors.borderGold,
    backgroundColor: authColors.tableBackground,
    alignItems: 'center',
  },
  noticeText: {
    fontSize: authTypography.caption,
    color: authColors.textSecondary,
    textAlign: 'center',
  },
  tipBackdrop: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: authSpacing.xl,
    backgroundColor: authColors.overlay,
  },
  tipCard: {
    maxWidth: 360,
    gap: authSpacing.md,
    padding: authSpacing.lg,
    borderRadius: authRadius.md,
    borderWidth: 1,
    borderColor: authColors.borderGold,
    backgroundColor: authColors.tableBackground,
  },
  tipTitle: {
    fontSize: authTypography.subtitle,
    fontWeight: '600',
    color: authColors.goldHighlight,
    textAlign: 'center',
  },
  overlayLine: {
    height: 2,
    marginHorizontal: authSpacing.xxl,
    backgroundColor: authColors.borderGold,
  },
  endHalf: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: authSpacing.lg,
    gap: authSpacing.xs,
  },
  endCaption: {
    fontSize: authTypography.caption,
    color: authColors.textMutedGreen,
    textAlign: 'center',
  },
  endScore: {
    fontSize: authTypography.amount,
    lineHeight: 44,
    fontWeight: '700',
    color: authColors.goldHighlight,
    fontVariant: ['tabular-nums'],
  },
  endReason: {
    fontSize: authTypography.caption,
    color: authColors.goldHighlight,
  },
  endAmount: {
    fontSize: authTypography.label,
    color: authColors.textMutedGreen,
    textAlign: 'center',
    marginTop: authSpacing.xs,
  },
  endAmountValue: { color: authColors.textPrimary, fontWeight: '600' },
  endActions: {
    flexDirection: 'row',
    gap: authSpacing.sm,
    marginTop: authSpacing.lg,
  },
  primaryButton: {
    minHeight: authControlSizes.touch,
    paddingHorizontal: authSpacing.lg,
    borderRadius: authRadius.sm,
    backgroundColor: authColors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontSize: authTypography.label,
    fontWeight: '600',
    color: authColors.onGold,
  },
  secondaryButton: {
    minHeight: authControlSizes.touch,
    paddingHorizontal: authSpacing.lg,
    borderRadius: authRadius.sm,
    borderWidth: 1,
    borderColor: authColors.controlSeparator,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: authTypography.label },
  // Steps without a header (styleguide "Abstände"): 48 below the status bar,
  // 16 at the sides, blocks 12 apart, the foot actions at the bottom.
  step: {
    flex: 1,
    paddingTop: 48,
    paddingHorizontal: authSpacing.lg,
    paddingBottom: authSpacing.lg,
    gap: authSpacing.md,
  },
  stepHead: { gap: authSpacing.xs },
  headScore: {
    fontSize: authTypography.caption,
    color: authColors.textPrimary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  stepFoot: {
    marginTop: 'auto',
    alignItems: 'center',
    gap: authSpacing.sm,
  },
  mainButton: { alignSelf: 'stretch' },
  footLink: {
    minHeight: authControlSizes.touch,
    paddingHorizontal: authSpacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footLinkText: { fontSize: authTypography.label, fontWeight: '600' },
  standingsSheet: {
    gap: authSpacing.lg,
    paddingHorizontal: authSpacing.lg,
    paddingTop: authSpacing.sm,
  },
  standings: {
    backgroundColor: authColors.tableCard,
    borderRadius: authRadius.md,
    paddingHorizontal: authSpacing.md,
    paddingVertical: authSpacing.xs,
  },
  standingRow: {
    minHeight: authControlSizes.playerRow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.md,
    paddingVertical: authSpacing.md,
  },
  standingLine: {
    borderTopWidth: 1,
    borderTopColor: authColors.listSeparator,
  },
  standingRank: {
    width: 32,
    height: 32,
    borderRadius: authRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.tableCardElevated,
  },
  standingRankLead: { backgroundColor: authColors.selectedSurface },
  standingRankText: {
    fontSize: authTypography.caption,
    fontWeight: '700',
    color: authColors.textMutedGreen,
    fontVariant: ['tabular-nums'],
  },
  standingCopy: { flex: 1, minWidth: 0, gap: authSpacing.xs },
  standingName: { fontSize: authTypography.body, fontWeight: '700' },
  standingWinsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.sm,
  },
  // The track of StatBar: same height, same colors.
  standingTrack: {
    flex: 1,
    height: 6,
    borderRadius: authRadius.pill,
    backgroundColor: authColors.borderSoft,
    overflow: 'hidden',
  },
  standingFill: {
    height: '100%',
    borderRadius: authRadius.pill,
    backgroundColor: authColors.accentGreen,
  },
  // Wide enough for "10 Siege", so all tracks end at the same point.
  standingWins: {
    minWidth: 56,
    fontSize: authTypography.caption,
    color: authColors.textMutedGreen,
    fontVariant: ['tabular-nums'],
  },
  standingMoney: { minWidth: 76, alignItems: 'flex-end' },
  standingAmount: {
    fontSize: authTypography.subhead,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  standingDelta: {
    fontSize: authTypography.tiny,
    color: authColors.textMutedGreen,
    fontVariant: ['tabular-nums'],
  },
  plus: { color: authColors.accentGreen },
  minus: { color: authColors.error },
  zero: { color: authColors.textMuted },
  stake: {
    alignItems: 'center',
    gap: authSpacing.md,
    paddingVertical: authSpacing.xs,
  },
  stakeTitle: {
    fontSize: authTypography.body,
    fontWeight: '700',
    textAlign: 'center',
  },
  pairings: { gap: authSpacing.md },
  pairingTitle: {
    fontSize: authTypography.subtitle,
    fontWeight: '600',
    textAlign: 'center',
  },
  pairingScore: {
    fontSize: authTypography.caption,
    color: authColors.goldHighlight,
    fontVariant: ['tabular-nums'],
  },
  pairingButton: {
    minHeight: authControlSizes.primaryButton,
    paddingHorizontal: authSpacing.sm,
    borderRadius: authRadius.sm,
    borderWidth: 1,
    borderColor: authColors.borderGold,
    backgroundColor: authColors.controlMuted,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pairingButtonLast: {
    borderColor: authColors.goldHighlight,
    backgroundColor: authColors.selectedSurface,
  },
  // Equal outer columns keep "gegen" on one axis in every row.
  pairingName: {
    flex: 1,
    fontSize: authTypography.label,
    fontWeight: '600',
    textAlign: 'center',
  },
  pairingVs: {
    width: 48,
    fontSize: authTypography.tiny,
    color: authColors.textMutedGreen,
    textAlign: 'center',
  },
  pairingBadge: {
    position: 'absolute',
    top: -10,
    alignSelf: 'center',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pairingBadgeText: {
    fontSize: authTypography.tiny,
    fontWeight: '600',
    color: authColors.onGold,
    backgroundColor: authColors.goldHighlight,
    borderRadius: authRadius.pill,
    overflow: 'hidden',
    paddingHorizontal: authSpacing.sm,
  },
  pairingEndButton: {
    minHeight: authControlSizes.touch,
    paddingHorizontal: authSpacing.xl,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    borderColor: authColors.borderGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pairingEndText: {
    fontSize: authTypography.label,
    fontWeight: '600',
    color: authColors.goldHighlight,
  },
});
