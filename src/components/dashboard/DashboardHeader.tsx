import { ArrowLeftRight, Spade } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useOwnProfile } from '../../hooks/useOwnProfile';
import { authColors } from '../../theme/colors';
import {
  authControlSizes,
  authInteraction,
  authRadius,
  authSpacing,
} from '../../theme/spacing';
import { authTextStyles, authTypography } from '../../theme/typography';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';
import { PageHeader } from '../ui/PageHeader';

type DashboardHeaderProps = {
  username: string;
  /** The game whose menu this is, as chosen on the start screen. */
  gameLabel: string;
  onProfile: () => void;
  /** Back to the start screen with the mode selection. */
  onModes: () => void;
};

export function DashboardHeader({
  username,
  gameLabel,
  onProfile,
  onModes,
}: DashboardHeaderProps) {
  const { profile } = useOwnProfile();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Modus ${gameLabel}, zur Startseite wechseln`}
        hitSlop={8}
        onPress={onModes}
        style={({ pressed }) => [
          styles.mode,
          pressed && authInteraction.pressed,
        ]}
      >
        <AppIcon icon={Spade} size="xs" color={authColors.gold} />
        <AppText style={styles.modeText}>{gameLabel}</AppText>
        <AppIcon
          icon={ArrowLeftRight}
          size="xs"
          color={authColors.textMutedGreen}
        />
      </Pressable>
      <PageHeader
        title={`Servus, ${username}`}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Profil öffnen"
            onPress={onProfile}
            style={({ pressed }) => [
              styles.avatar,
              pressed && authInteraction.pressed,
            ]}
          >
            {profile ? (
              // Fill the ring's inner circle exactly: field size minus both
              // 1px border edges, so the photo neither covers nor misses it.
              <ProfileAvatar
                profile={profile}
                size={authControlSizes.field - 2}
              />
            ) : (
              <AppText style={styles.avatarText}>
                {username.charAt(0).toUpperCase()}
              </AppText>
            )}
          </Pressable>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  mode: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: authColors.control,
    borderColor: authColors.controlBorder,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.xs + 2,
    marginTop: authSpacing.sm,
    minHeight: authSpacing.xxl,
    paddingHorizontal: authSpacing.md,
  },
  modeText: {
    ...authTextStyles.caption,
    color: authColors.textMutedGreen,
    fontWeight: '600',
  },
  avatar: {
    alignItems: 'center',
    borderColor: authColors.gold,
    borderWidth: 1,
    borderRadius: authRadius.pill,
    height: authControlSizes.field,
    justifyContent: 'center',
    overflow: 'hidden',
    width: authControlSizes.field,
  },
  avatarText: {
    color: authColors.gold,
    fontSize: authTypography.subtitle,
    fontWeight: '600',
  },
});
