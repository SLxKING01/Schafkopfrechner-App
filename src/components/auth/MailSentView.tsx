import { AtSign, Check, Info, Mail } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { authColors, authRadius, authSpacing } from '../../theme';
import { authTypography } from '../../theme/typography';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';
import { Notice } from '../ui/Notice';
import { GoldButton } from './GoldButton';

const RESEND_COOLDOWN_SECONDS = 60;
const BADGE_SIZE = 72;

/**
 * Shown after an e-mail was sent (sign-up confirmation, password reset):
 * a large mail badge, the address as a chip, the way back as the one main
 * button, and "Erneut senden" as a quiet link with a cooldown below it.
 */
export function MailSentView({
  email,
  message,
  onResend,
  backLabel,
  onBack,
}: {
  email: string;
  message: string;
  onResend: () => Promise<string | null>;
  backLabel: string;
  onBack: () => void;
}) {
  const [wait, setWait] = useState(RESEND_COOLDOWN_SECONDS);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    if (busy || wait > 0) return;
    setBusy(true);
    setResult(undefined);
    const error = await onResend().catch(
      () => 'Die E-Mail konnte nicht gesendet werden.',
    );
    setBusy(false);
    setWait(RESEND_COOLDOWN_SECONDS);
    setResult(
      error
        ? { ok: false, text: error }
        : { ok: true, text: 'Wir haben die E-Mail erneut gesendet.' },
    );
  }

  const canResend = !busy && wait <= 0;
  const resendLabel = busy
    ? 'Wird gesendet …'
    : wait > 0
      ? `Erneut senden · ${wait} s`
      : 'Erneut senden';

  return (
    <View style={styles.stack}>
      <View style={styles.head}>
        <View style={styles.badge}>
          <AppIcon icon={Mail} size="hero" color={authColors.goldHighlight} />
          <View style={styles.badgeCheck}>
            <AppIcon
              icon={Check}
              size="xs"
              weight="strong"
              color={authColors.onGold}
            />
          </View>
        </View>
        <AppText accessibilityLiveRegion="polite" style={styles.message}>
          {message}
        </AppText>
        {email ? (
          <View style={styles.chip}>
            <AppIcon icon={AtSign} size="xs" color={authColors.goldHighlight} />
            <AppText selectable numberOfLines={1} style={styles.email}>
              {email}
            </AppText>
          </View>
        ) : null}
      </View>

      {result ? (
        <Notice tone={result.ok ? 'success' : 'error'}>{result.text}</Notice>
      ) : null}

      <GoldButton title={backLabel} onPress={onBack} />

      <View style={styles.hints}>
        <View style={styles.resendRow}>
          <AppText style={styles.hint}>Keine E-Mail bekommen?</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canResend, busy }}
            disabled={!canResend}
            hitSlop={8}
            onPress={() => void resend()}
          >
            {({ pressed }) => (
              <AppText
                numberOfLines={1}
                style={[
                  styles.resend,
                  canResend ? styles.resendActive : styles.resendWaiting,
                  pressed && styles.pressed,
                ]}
              >
                {resendLabel}
              </AppText>
            )}
          </Pressable>
        </View>
        <View style={styles.spamRow}>
          <AppIcon icon={Info} size="xs" color={authColors.textSecondary} />
          <AppText style={styles.spam}>
            Schau auch im Spam-Ordner nach. Es kann ein paar Minuten dauern.
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: authSpacing.lg },
  head: {
    alignItems: 'center',
    gap: authSpacing.sm,
    paddingTop: authSpacing.xs,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: authColors.selectedSurface,
    borderColor: authColors.inputFocused,
    borderRadius: BADGE_SIZE / 2,
    borderWidth: 1.5,
    height: BADGE_SIZE,
    justifyContent: 'center',
    marginBottom: authSpacing.sm,
    width: BADGE_SIZE,
  },
  badgeCheck: {
    alignItems: 'center',
    backgroundColor: authColors.goldHighlight,
    borderColor: authColors.background,
    borderRadius: 13,
    borderWidth: 3,
    bottom: -3,
    height: 26,
    justifyContent: 'center',
    position: 'absolute',
    right: -3,
    width: 26,
  },
  message: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
    lineHeight: 19,
    textAlign: 'center',
  },
  chip: {
    alignItems: 'center',
    backgroundColor: authColors.selectedSurface,
    borderColor: authColors.borderGold,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.xs + 2,
    maxWidth: '100%',
    paddingHorizontal: authSpacing.md + 2,
    paddingVertical: authSpacing.sm - 1,
  },
  email: {
    color: authColors.goldHighlight,
    flexShrink: 1,
    fontSize: authTypography.label,
    fontWeight: '700',
  },
  hints: { alignItems: 'center', gap: authSpacing.xs },
  resendRow: {
    columnGap: authSpacing.xs + 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    rowGap: 2,
  },
  hint: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
    lineHeight: 19,
  },
  resend: {
    fontSize: authTypography.caption,
    fontWeight: '700',
    lineHeight: 19,
  },
  resendActive: {
    color: authColors.goldHighlight,
    textDecorationLine: 'underline',
  },
  resendWaiting: { color: authColors.textFaint },
  pressed: { opacity: 0.7 },
  spamRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: authSpacing.xs,
    justifyContent: 'center',
    paddingHorizontal: authSpacing.sm,
  },
  spam: {
    color: authColors.textMuted,
    flexShrink: 1,
    fontSize: authTypography.tiny,
    lineHeight: 16,
  },
});
