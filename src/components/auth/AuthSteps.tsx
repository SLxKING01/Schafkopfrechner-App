import { Check } from 'lucide-react-native';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { authColors, authSpacing } from '../../theme';
import { authTypography } from '../../theme/typography';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';

/**
 * A short row of steps such as "Registriert → E-Mail bestätigen → Anmelden".
 * Steps before `current` show as done, `current` is highlighted.
 */
export function AuthSteps({
  steps,
  current,
}: {
  steps: string[];
  current: number;
}) {
  return (
    <View
      accessibilityLabel={`Schritt ${current + 1} von ${steps.length}: ${steps[current]}`}
      accessible
      style={styles.row}
    >
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <Fragment key={step}>
            {index > 0 ? <View style={styles.line} /> : null}
            <View style={styles.step}>
              {done ? (
                <AppIcon
                  icon={Check}
                  size="xs"
                  weight="strong"
                  color={authColors.goldHighlight}
                />
              ) : null}
              <AppText
                numberOfLines={1}
                style={[
                  styles.label,
                  done && styles.done,
                  active && styles.active,
                ]}
              >
                {step}
              </AppText>
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: authSpacing.sm,
    justifyContent: 'center',
  },
  step: { alignItems: 'center', flexDirection: 'row', gap: 3 },
  line: {
    backgroundColor: authColors.controlSeparator,
    height: 1,
    width: 14,
  },
  label: {
    color: authColors.textFaint,
    fontSize: authTypography.control,
  },
  done: { color: authColors.goldHighlight },
  active: { color: authColors.textPrimary, fontWeight: '600' },
});
