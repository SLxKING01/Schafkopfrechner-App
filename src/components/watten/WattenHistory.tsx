/**
 * Watten history (concept 2.4, 6): two levels, the hands of the running
 * Partie (each can be removed) and the finished or discarded Partien.
 */
import { ChevronLeft, Trash2 } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { authColors } from '../../theme/colors';
import { authControlSizes, authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import type {
  GameRound,
  WattenPair,
  WattenPartie,
  WattenState,
} from '../../types/game';
import { activeHands, wattenScore } from '../../utils/watten';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';
import { formatWattenAmount } from './WattenBoard';

type Props = {
  watten: WattenState;
  rounds: GameRound[];
  pairLabel: (pair: WattenPair) => string;
  onDeleteHand: (handId: string, label: string) => void;
  onClose: () => void;
};

function time(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : `${String(date.getHours()).padStart(2, '0')}:${String(
        date.getMinutes(),
      ).padStart(2, '0')}`;
}

export function WattenHistory({
  watten,
  rounds,
  pairLabel,
  onDeleteHand,
  onClose,
}: Props) {
  const current = watten.current;
  const hands = current ? activeHands(current).slice().reverse() : [];
  const partien = watten.partien.slice().reverse();
  return (
    <Modal visible animationType="none" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} testID="watten-history">
        <View style={styles.header}>
          <Pressable
            testID="watten-history-close"
            accessibilityRole="button"
            accessibilityLabel="Spielverlauf schließen"
            onPress={onClose}
            style={styles.back}
          >
            <AppIcon icon={ChevronLeft} size="lg" />
          </Pressable>
          <AppText accessibilityRole="header" style={styles.title}>
            Spielverlauf
          </AppText>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {current ? (
            <View style={styles.section}>
              <AppText style={styles.sectionTitle}>
                Partie {current.number} läuft ·{' '}
                {wattenScore(current).join(' : ')}
              </AppText>
              {hands.length === 0 ? (
                <AppText style={styles.note}>Noch kein Spiel gezählt.</AppText>
              ) : (
                hands.map((hand, index) => {
                  const pair = pairLabel(current.teams[hand.team]);
                  const label = `${pair} +${hand.points}`;
                  return (
                    <View key={hand.id} style={styles.row}>
                      <AppText style={styles.rowNumber}>
                        {hands.length - index}.
                      </AppText>
                      <View style={styles.rowBody}>
                        <AppText numberOfLines={1} style={styles.rowTitle}>
                          {pair}
                        </AppText>
                        <AppText style={styles.note}>
                          {time(hand.createdAt)}
                        </AppText>
                      </View>
                      <AppText style={styles.points}>+{hand.points}</AppText>
                      <Pressable
                        testID={`watten-history-delete-${hand.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Spiel löschen: ${label}`}
                        hitSlop={authSpacing.xs}
                        onPress={() => onDeleteHand(hand.id, label)}
                        style={styles.delete}
                      >
                        <AppIcon
                          icon={Trash2}
                          size="sm"
                          color={authColors.textMuted}
                        />
                      </Pressable>
                    </View>
                  );
                })
              )}
            </View>
          ) : null}
          <View style={styles.section}>
            <AppText style={styles.sectionTitle}>Partien</AppText>
            {partien.length === 0 ? (
              <AppText style={styles.note}>
                Noch keine Partie abgeschlossen.
              </AppText>
            ) : (
              partien.map((partie) => (
                <PartieRow
                  key={partie.id}
                  partie={partie}
                  round={rounds.find((r) => r.id === partie.roundId)}
                  pairLabel={pairLabel}
                />
              ))
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function PartieRow({
  partie,
  round,
  pairLabel,
}: {
  partie: WattenPartie;
  round?: GameRound;
  pairLabel: (pair: WattenPair) => string;
}) {
  const result = round?.wattenResult;
  const score = result?.score ?? wattenScore(partie);
  const winner = result ? (score[0] > score[1] ? 0 : 1) : null;
  const reason =
    result?.reason === 'schneider'
      ? `Schneider ×${result.factor}`
      : result?.reason === 'retourSchneider'
        ? `Retourschneider ×${result.factor}`
        : null;
  const detail = partie.discardedAt
    ? 'Verworfen, ohne Geld'
    : [
        reason,
        round
          ? `${formatWattenAmount(round.amount / (round.loserIds?.length || 2))} je Verlierer`
          : null,
      ]
        .filter(Boolean)
        .join(' · ');
  return (
    <View
      testID={`watten-history-partie-${partie.number}`}
      style={[styles.partie, partie.discardedAt && styles.discarded]}
    >
      <View style={styles.rowBody}>
        <AppText style={styles.rowTitle}>
          Partie {partie.number}
          {winner !== null
            ? ` · ${pairLabel(partie.teams[winner])} gewinnen`
            : ''}
        </AppText>
        <AppText numberOfLines={1} style={styles.note}>
          {pairLabel(partie.teams[0])} gegen {pairLabel(partie.teams[1])}
        </AppText>
        {detail ? <AppText style={styles.note}>{detail}</AppText> : null}
      </View>
      <AppText style={styles.points}>
        {score[0]} : {score[1]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: authColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.sm,
    padding: authSpacing.lg,
  },
  back: {
    width: authControlSizes.touch,
    minHeight: authControlSizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: authTypography.subtitle,
    fontWeight: '600',
    color: authColors.textPrimary,
  },
  content: {
    padding: authSpacing.lg,
    gap: authSpacing.xl,
    paddingBottom: authSpacing.xxl,
  },
  section: { gap: authSpacing.sm },
  sectionTitle: {
    fontSize: authTypography.caption,
    fontWeight: '600',
    color: authColors.goldHighlight,
  },
  note: { fontSize: authTypography.caption, color: authColors.textSecondary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.md,
    minHeight: authControlSizes.touch,
    borderBottomWidth: 1,
    borderBottomColor: authColors.borderSoft,
  },
  rowNumber: {
    width: 28,
    fontSize: authTypography.caption,
    color: authColors.textFaint,
    fontVariant: ['tabular-nums'],
  },
  rowBody: { flex: 1, minWidth: 0, gap: authSpacing.xs },
  rowTitle: { fontSize: authTypography.body, fontWeight: '600' },
  points: {
    fontSize: authTypography.body,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  delete: {
    width: authControlSizes.touch,
    minHeight: authControlSizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partie: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: authSpacing.md,
    padding: authSpacing.md,
    borderRadius: authRadius.sm,
    borderWidth: 1,
    borderColor: authColors.borderSoft,
    backgroundColor: authColors.surface,
  },
  discarded: { opacity: 0.6 },
});
