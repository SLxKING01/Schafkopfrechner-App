import { LinearGradient } from 'expo-linear-gradient';
import { Check, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { TableSettingsEditor } from '../../components/game/TableSettingsEditor';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { appAlert } from '../../lib/appAlert';
import type { AppStackScreenProps } from '../../navigation/types';
import {
  appTableDefaults,
  currentTableDefaults,
  type TableDefaults,
  useTableDefaultsStore,
} from '../../store/tableDefaultsStore';
import { authColors } from '../../theme/colors';
import { formEntering } from '../../theme/motion';
import { authControlSizes, authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import type { TableSettings } from '../../types/game';

type TableDefaultsScreenProps = AppStackScreenProps<'TableDefaults'>;

const GAME_NAMES: Record<keyof TableDefaults, string> = {
  schafkopf: 'Schafkopf',
  watten: 'Watten',
};

const c = authColors;

/** Rules every brand-new table starts with (#87). Stored on this device. */
export function TableDefaultsScreen({
  navigation,
  route,
}: TableDefaultsScreenProps) {
  // Only the game chosen on the start screen; the other one is not touched.
  const game = route.params?.game === 'watten' ? 'watten' : 'schafkopf';
  const name = GAME_NAMES[game];
  const save = useTableDefaultsStore((state) => state.save);
  const reset = useTableDefaultsStore((state) => state.reset);
  const [draft, setDraft] = useState<TableDefaults>(currentTableDefaults);

  const editorSettings = useMemo<TableSettings>(
    () =>
      game === 'watten'
        ? { ...draft.schafkopf, watten: draft.watten }
        : draft.schafkopf,
    [draft, game],
  );
  const change = ({ watten, ...schafkopf }: TableSettings) =>
    setDraft((current) =>
      game === 'watten'
        ? watten
          ? { ...current, watten }
          : current
        : { ...current, schafkopf },
    );

  const confirmReset = () =>
    appAlert(
      'Auf App-Standard zurücksetzen?',
      `Neue ${name}-Tische starten dann wieder mit den Regeln der App. Laufende Tische bleiben, wie sie sind.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Zurücksetzen',
          style: 'destructive',
          onPress: () => {
            reset(game);
            setDraft((current) => ({
              ...current,
              [game]: appTableDefaults()[game],
            }));
          },
        },
      ],
    );

  return (
    <AuthBackground>
      <LinearGradient
        colors={[
          c.tableBackground,
          c.tableBackgroundMid,
          c.tableBackgroundSoft,
        ]}
        locations={[0, 0.5, 1]}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={formEntering} style={styles.header}>
          <View style={styles.titleBlock}>
            <AppText style={styles.kicker}>Standard-Tischeinstellungen</AppText>
            <AppText accessibilityRole="header" style={styles.title}>
              Regeln für neue {name}-Tische
            </AppText>
          </View>
          <Pressable
            accessibilityLabel="Schließen"
            accessibilityRole="button"
            onPress={() => navigation.goBack()}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressed,
            ]}
          >
            <AppIcon
              icon={X}
              size="lg"
              weight="strong"
              color={c.goldHighlight}
            />
          </Pressable>
        </Animated.View>

        <Animated.View entering={formEntering} style={styles.card}>
          <TableSettingsEditor settings={editorSettings} onChange={change} />
          <Pressable
            accessibilityRole="button"
            onPress={confirmReset}
            style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
          >
            <AppText style={styles.resetText}>
              Auf App-Standard zurücksetzen
            </AppText>
          </Pressable>
        </Animated.View>
      </ScrollView>

      <View style={styles.bottomActions}>
        <Pressable
          accessibilityLabel="Abbrechen"
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.floatingButton,
            styles.cancelFloating,
            pressed && styles.floatingPressed,
          ]}
        >
          <AppIcon icon={X} size="xl" weight="strong" color={c.textMuted} />
        </Pressable>
        <Pressable
          accessibilityLabel="Standards speichern"
          accessibilityRole="button"
          onPress={() => {
            save(game, draft[game]);
            navigation.goBack();
          }}
          style={({ pressed }) => [
            styles.floatingButton,
            styles.saveFloating,
            pressed && styles.floatingPressed,
          ]}
        >
          <AppIcon icon={Check} size="xl" weight="strong" color={c.onGold} />
        </Pressable>
      </View>
    </AuthBackground>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 134,
    paddingHorizontal: authSpacing.xl,
    paddingTop: authSpacing.lg,
  },
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 86,
  },
  titleBlock: { flex: 1, paddingRight: authSpacing.md },
  kicker: {
    color: c.goldHighlight,
    fontSize: authTypography.caption,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  title: {
    color: c.textPrimary,
    fontSize: authTypography.title,
    fontWeight: '900',
    marginTop: authSpacing.xs,
  },
  iconButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(26, 45, 36, 0.72)',
    borderColor: c.borderGold,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  card: {
    backgroundColor: c.tableCard,
    borderColor: c.borderGold,
    borderRadius: authRadius.lg,
    borderWidth: 1,
    gap: authSpacing.lg,
    marginTop: authSpacing.xl,
    padding: authSpacing.lg,
  },
  reset: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: authControlSizes.touch,
  },
  resetText: { color: c.textMuted, fontSize: authTypography.label },
  bottomActions: {
    alignItems: 'center',
    bottom: authSpacing.xl,
    flexDirection: 'row',
    gap: authSpacing.xxl,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
  },
  floatingButton: {
    alignItems: 'center',
    borderRadius: authRadius.pill,
    elevation: 12,
    height: 70,
    justifyContent: 'center',
    shadowColor: c.shadow,
    shadowOffset: { height: 12, width: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 18,
    width: 70,
  },
  cancelFloating: {
    backgroundColor: 'rgba(245, 245, 245, 0.1)',
    borderColor: 'rgba(245, 245, 245, 0.12)',
    borderWidth: 1,
  },
  saveFloating: {
    backgroundColor: c.accentGreen,
    shadowColor: c.accentGreen,
    shadowOpacity: 0.32,
  },
  floatingPressed: { opacity: 0.86, transform: [{ scale: 0.94 }] },
  pressed: { opacity: 0.78, transform: [{ scale: 0.97 }] },
});
