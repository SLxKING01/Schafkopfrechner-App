import { authColors } from '../theme/colors';
import { authRadius, authSpacing } from '../theme/spacing';
import { authTypography } from '../theme/typography';
import type { LockScreenSummary } from '../utils/lockScreenSummary';

/**
 * Tokens for the lock-screen layouts. Widget code runs in its own runtime
 * and cannot import the theme, so the values travel with the props.
 */
export const lockScreenTheme = {
  surface: authColors.tableCard,
  chip: authColors.tableCardElevated,
  border: authColors.borderGold,
  separator: authColors.listSeparator,
  gold: authColors.gold,
  positive: authColors.accentGreen,
  negative: authColors.error,
  text: authColors.textPrimary,
  muted: authColors.textMutedGreen,
  title: authTypography.subhead,
  value: authTypography.label,
  caption: authTypography.caption,
  tiny: authTypography.tiny,
  metric: authTypography.metric,
  gapXs: authSpacing.xs,
  gapSm: authSpacing.sm,
  gapMd: authSpacing.md,
  gapLg: authSpacing.lg,
  radiusChip: authRadius.sm,
  radiusCard: authRadius.sm,
};

export type LockScreenTheme = typeof lockScreenTheme;
export type LockScreenProps = LockScreenSummary & { theme: LockScreenTheme };
