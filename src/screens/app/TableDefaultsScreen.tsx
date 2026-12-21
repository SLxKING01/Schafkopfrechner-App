import { LinearGradient } from 'expo-linear-gradient';
import { RotateCcw } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { GoldButton } from '../../components/auth/GoldButton';
import { TableSettingsEditor } from '../../components/game/TableSettingsEditor';
import { AppButton } from '../../components/ui/AppButton';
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
import { authTextStyles, authTypography } from '../../theme/typography';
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
  const insets = useSafeAreaInsets();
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
        <AppText accessibilityRole="header" style={styles.title}>
          Standard-Regeln
        </AppText>

        <Animated.View entering={formEntering} style={styles.card}>
          <TableSettingsEditor settings={editorSettings} onChange={change} />
          <Pressable
            accessibilityRole="button"
            onPress={confirmReset}
            style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
          >
            <AppIcon icon={RotateCcw} size="sm" color={c.textMuted} />
            <AppText style={styles.resetText}>
              Auf App-Standard zurücksetzen
            </AppText>
          </Pressable>
        </Animated.View>
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, authSpacing.md) },
        ]}
      >
        <AppButton
          title="Abbrechen"
          variant="secondary"
          onPress={() => navigation.goBack()}
          style={styles.cancel}
        />
        <GoldButton
          title="Speichern"
          accessibilityLabel="Standards speichern"
          onPress={() => {
            save(game, draft[game]);
            navigation.goBack();
          }}
          style={styles.save}
        />
      </View>
    </AuthBackground>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: authSpacing.xl,
    paddingHorizontal: authSpacing.xl,
    paddingTop: authSpacing.lg,
  },
  title: {
    ...authTextStyles.pageTitle,
  },
  card: {
    backgroundColor: c.tableCard,
    borderColor: c.borderGold,
    borderRadius: authRadius.lg,
    borderWidth: 1,
    gap: authSpacing.lg,
    marginTop: authSpacing.lg,
    padding: authSpacing.lg,
  },
  reset: {
    alignItems: 'center',
    borderColor: c.borderSoft,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.sm,
    justifyContent: 'center',
    minHeight: authControlSizes.touch,
    paddingHorizontal: authSpacing.lg,
  },
  resetText: { color: c.textMuted, fontSize: authTypography.label },
  bottomBar: {
    backgroundColor: c.background,
    borderTopColor: c.borderSoft,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: authSpacing.md,
    paddingHorizontal: authSpacing.xl,
    paddingTop: authSpacing.md,
  },
  cancel: { flex: 1, minHeight: 56 },
  save: { flex: 2 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.97 }] },
});
