import type { LucideProps } from 'lucide-react-native';
import type { ComponentType, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { authColors } from '../../theme/colors';
import { authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';

type EmptyGameStateProps = {
  icon: ComponentType<LucideProps>;
  title: string;
  message: string;
  /** Optional main action below the message, e.g. a GoldButton. */
  action?: ReactNode;
};

export function EmptyGameState({
  icon: Icon,
  title,
  message,
  action,
}: EmptyGameStateProps) {
  return (
    <View style={styles.card}>
      <AppIcon icon={Icon} size="xl" color={authColors.goldHighlight} />
      <AppText style={styles.title}>{title}</AppText>
      <AppText style={styles.message}>{message}</AppText>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    backgroundColor: 'rgba(13, 27, 19, 0.7)',
    borderColor: authColors.borderSoft,
    borderRadius: authRadius.xl,
    borderWidth: 1,
    padding: authSpacing.xl,
  },
  title: {
    color: authColors.textPrimary,
    fontSize: authTypography.body,
    fontWeight: '900',
    marginTop: authSpacing.md,
  },
  message: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
    lineHeight: 19,
    marginTop: authSpacing.xs,
    textAlign: 'center',
  },
  action: {
    alignSelf: 'stretch',
    marginTop: authSpacing.lg,
  },
});
