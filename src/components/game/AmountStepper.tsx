/**
 * A euro amount on its own, as the same value control as the tariff rows of
 * TableSettingsEditor (styleguide "Wert-Regler"): dark field with a fine gold
 * edge, gold − and +, 10-cent steps, a tap on the amount opens the keyboard.
 * Every step ticks like a picker wheel, with a firmer bump at min or max.
 */
import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { stepHaptic } from '../../lib/stepHaptics';
import { authColors } from '../../theme/colors';
import { authInteraction, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import { parseCustomAmountCents } from '../../utils/customRound';
import { AppButton } from '../ui/AppButton';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';

const STEP_HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };
const format = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export function AmountStepper({
  label,
  value,
  min,
  max,
  highlight,
  onChange,
}: {
  /** What the amount is, for screen readers ("Betrag für nächste Partie"). */
  label: string;
  value: number;
  /** Lowest amount in euro; − stops there. */
  min: number;
  max: number;
  /** A changed amount is shown gold. */
  highlight?: boolean;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cents = Math.round(value * 100);
  const minCents = Math.round(min * 100);
  const maxCents = Math.round(max * 100);
  const draftCents = draft === null ? null : parseCustomAmountCents(draft);
  const roundedDraft =
    draftCents === null ? null : Math.round(draftCents / 10) * 10;

  const close = () => {
    setDraft(null);
    setError(null);
  };
  const confirm = () => {
    if (roundedDraft === null || !Number.isSafeInteger(roundedDraft)) {
      setError('Gib einen gültigen Eurobetrag ein, z. B. 1,00.');
      return;
    }
    if (roundedDraft < minCents) {
      setError(`Nicht weniger als ${format(minCents)} €.`);
      return;
    }
    if (roundedDraft > maxCents) {
      setError(`Höchstens ${format(maxCents)} €.`);
      return;
    }
    onChange(roundedDraft / 100);
    close();
  };

  if (draft !== null)
    return (
      <View style={styles.editor}>
        <TextInput
          accessibilityLabel={`${label} in Euro`}
          autoFocus
          selectTextOnFocus
          keyboardType="decimal-pad"
          returnKeyType="done"
          value={draft}
          onChangeText={(next) => {
            setDraft(next);
            setError(null);
          }}
          onSubmitEditing={confirm}
          style={[styles.valueBox, styles.valueText, styles.input]}
        />
        {error ? (
          <AppText accessibilityRole="alert" style={styles.note}>
            {error}
          </AppText>
        ) : draftCents !== null &&
          roundedDraft !== null &&
          roundedDraft !== draftCents ? (
          <AppText accessibilityLiveRegion="polite" style={styles.note}>
            Beträge gehen in 10-Cent-Schritten: wird {format(roundedDraft)} €.
          </AppText>
        ) : null}
        <View style={styles.actions}>
          <AppButton
            title="Abbrechen"
            variant="secondary"
            onPress={close}
            style={styles.flex}
          />
          <AppButton title="Übernehmen" onPress={confirm} style={styles.flex} />
        </View>
      </View>
    );

  const canDecrease = cents > minCents;
  const canIncrease = cents < maxCents;
  const step = (next: number) => {
    stepHaptic(next === minCents || next === maxCents);
    onChange(next / 100);
  };
  return (
    <View style={styles.valueBox}>
      <Pressable
        testID="amount-decrease"
        accessibilityLabel={`${label}: um 0,10 € senken`}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canDecrease }}
        disabled={!canDecrease}
        hitSlop={STEP_HIT_SLOP}
        onPress={() => step(Math.max(minCents, cents - 10))}
        style={({ pressed }) => [
          styles.stepButton,
          !canDecrease && styles.stepDisabled,
          pressed && authInteraction.pressed,
        ]}
      >
        <AppIcon icon={Minus} size="sm" color={authColors.goldHighlight} />
      </Pressable>
      <Pressable
        testID="amount-value"
        accessibilityLabel={`${label}: ${format(cents)} Euro`}
        accessibilityHint="Betrag per Tastatur bearbeiten"
        accessibilityRole="button"
        onPress={() => setDraft(format(cents))}
        style={styles.valueSlot}
      >
        <Text style={[styles.valueText, highlight && styles.valueHighlight]}>
          {format(cents)} €
        </Text>
      </Pressable>
      <Pressable
        testID="amount-increase"
        accessibilityLabel={`${label}: um 0,10 € erhöhen`}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canIncrease }}
        disabled={!canIncrease}
        hitSlop={STEP_HIT_SLOP}
        onPress={() => step(Math.min(maxCents, cents + 10))}
        style={({ pressed }) => [
          styles.stepButton,
          !canIncrease && styles.stepDisabled,
          pressed && authInteraction.pressed,
        ]}
      >
        <AppIcon icon={Plus} size="sm" color={authColors.goldHighlight} />
      </Pressable>
    </View>
  );
}

// Same measures as valueBox / stepButton / valueSlot in TableSettingsEditor.
const styles = StyleSheet.create({
  valueBox: {
    alignItems: 'center',
    backgroundColor: 'rgba(7, 17, 11, 0.72)',
    borderColor: 'rgba(242, 201, 76, 0.16)',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    height: 40,
  },
  stepButton: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 36,
  },
  stepDisabled: { opacity: 0.35 },
  valueSlot: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    minWidth: 56,
  },
  valueText: {
    color: authColors.textPrimary,
    fontSize: authTypography.label,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    textAlign: 'center',
  },
  valueHighlight: { color: authColors.goldHighlight },
  editor: { alignSelf: 'stretch', alignItems: 'center', gap: authSpacing.sm },
  input: {
    minHeight: 40,
    paddingHorizontal: authSpacing.sm,
    textAlign: 'right',
    width: 124,
  },
  note: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
    textAlign: 'center',
  },
  actions: { flexDirection: 'row', gap: authSpacing.sm, alignSelf: 'stretch' },
  flex: { flex: 1 },
});
