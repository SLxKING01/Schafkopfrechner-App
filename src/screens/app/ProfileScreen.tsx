import {
  type NavigationProp,
  useFocusEffect,
  useNavigation,
  useScrollToTop,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ChevronRight,
  CreditCard,
  FileText,
  KeyRound,
  LifeBuoy,
  LogOut,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react-native';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { GoldButton } from '../../components/auth/GoldButton';
import { ProfileAvatar } from '../../components/profile/ProfileAvatar';
import { AppButton } from '../../components/ui/AppButton';
import { AppIcon, type AppIconComponent } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { appVersion } from '../../constants/appVersion';
import { openSupport } from '../../constants/legal';
import { PROFILE_ACCENTS } from '../../constants/profileCustomization';
import { useOwnProfile } from '../../hooks/useOwnProfile';
import { appAlert } from '../../lib/appAlert';
import { supabase } from '../../lib/supabase';
import type {
  AppStackParamList,
  AuthStackParamList,
} from '../../navigation/types';
import { deleteAccount } from '../../services/auth/deleteAccount';
import {
  localDataSafeForSignOut,
  signOutAccount,
} from '../../services/auth/signOutAccount';
import { useAuthStore } from '../../store/authStore';
import { refreshFriends, useFriendsStore } from '../../store/friendsStore';
import { useGameModeStore } from '../../store/gameModeStore';
import { refreshOwnProfile } from '../../store/profileStore';
import { authColors } from '../../theme/colors';
import { authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';

type SettingRow = {
  icon: AppIconComponent;
  title: string;
  /** Short status on the right, e.g. „gesetzt“. */
  value?: string;
  /** Gold count on the right, e.g. open friend requests. */
  count?: number;
  onPress?: () => void;
};

export function ProfileScreen() {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scrollRef);
  const navigation =
    useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const user = useAuthStore((state) => state.user);
  const { profile, displayName: username, loading, error } = useOwnProfile();
  const accentColor = PROFILE_ACCENTS[profile?.accentId ?? 'forestGreen'];
  const email = user?.email ?? 'Nicht gesetzt';
  const userId = user?.id;
  const game = useGameModeStore((state) => state.game);
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [paypalSet, setPaypalSet] = useState<boolean | null>(null);
  const openProfileEditor = () => navigation.navigate('EditProfile');
  // Guests run inside the auth stack, so Login/Register are reachable by name.
  const openAuth = (screen: 'Login' | 'Register') =>
    (navigation as unknown as NavigationProp<AuthStackParamList>).navigate(
      screen,
    );
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      void refreshOwnProfile(userId);
      // For the number of open requests.
      void refreshFriends(userId);
      let active = true;
      void supabase.rpc('sk_get_paypal_me').then(({ data, error }) => {
        if (active && !error) setPaypalSet(!!data);
      });
      return () => {
        active = false;
      };
    }, [userId]),
  );

  async function finishLogout() {
    setSigningOut(true);
    const { error } = await signOutAccount();
    setSigningOut(false);
    if (error) appAlert('Abmelden fehlgeschlagen', error.message);
  }

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    const safe = await localDataSafeForSignOut();
    setSigningOut(false);
    if (safe) return finishLogout();
    // Signing out removes the account's data from this device.
    appAlert(
      'Daten nicht gesichert',
      'Einige Spieldaten sind noch nicht in der Cloud. Beim Abmelden gehen sie verloren.',
      [
        { text: 'Angemeldet bleiben', style: 'cancel' },
        {
          text: 'Trotzdem abmelden',
          style: 'destructive',
          onPress: () => void finishLogout(),
        },
      ],
    );
  }

  const newRequests = useFriendsStore((state) =>
    userId && state.ownerId === userId
      ? (state.state?.incoming.length ?? 0)
      : 0,
  );
  // Defaults for new tables of the game chosen on the start screen.
  const rulesRow: SettingRow = {
    icon: SlidersHorizontal,
    title: 'Standard-Regeln',
    onPress: () => navigation.navigate('TableDefaults', { game }),
  };

  const accountRows: SettingRow[] = [
    {
      icon: Users,
      title: 'Freunde',
      count: newRequests,
      onPress: () => navigation.navigate('Friends'),
    },
    {
      icon: CreditCard,
      title: 'PayPal.Me',
      value: paypalSet === null ? undefined : paypalSet ? 'gesetzt' : 'fehlt',
      onPress: () => navigation.navigate('PayPalMe'),
    },
    rulesRow,
    {
      icon: KeyRound,
      title: 'Passwort zurücksetzen',
      onPress: () =>
        navigation.navigate('RequestPassword', {
          email: user?.email,
          fromAccount: true,
        }),
    },
  ];

  function confirmDeleteAccount() {
    const title = 'Konto endgültig löschen?';
    const message =
      'Profil, Freunde, PayPal.Me-Link und Cloud-Sicherung werden gelöscht. ' +
      'Deine gemeinsamen Tische übernimmt ein anderes Mitglied, sonst werden sie gelöscht.\n\n' +
      'Das lässt sich nicht rückgängig machen.';

    appAlert(title, message, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Endgültig löschen',
        style: 'destructive',
        onPress: () => void runDeleteAccount(),
      },
    ]);
  }

  async function runDeleteAccount() {
    if (deleting) return;
    setDeleting(true);
    const result = await deleteAccount();
    setDeleting(false);

    if (!result.ok) {
      const text = `Dein Konto wurde nicht gelöscht. ${result.message}`;
      appAlert('Löschen fehlgeschlagen', text);
    }
  }

  const helpRows: SettingRow[] = [
    {
      icon: LifeBuoy,
      title: 'Hilfe & Kontakt',
      onPress: () => void openSupport(),
    },
    {
      icon: ShieldCheck,
      title: 'Datenschutz',
      onPress: () => navigation.navigate('Legal', { page: 'privacy' }),
    },
    {
      icon: FileText,
      title: 'Impressum',
      onPress: () => navigation.navigate('Legal', { page: 'imprint' }),
    },
  ];

  return (
    <AuthBackground>
      <ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}
      >
        <PageHeader title="Profil" />
        {!userId ? (
          <View style={[styles.profileHeader, styles.guestCard]}>
            <View style={styles.guestRow}>
              <ProfileAvatar profile={profile} size={56} />
              <View style={styles.profileCopy}>
                <AppText style={styles.name}>Du spielst als Gast</AppText>
                <AppText style={styles.email}>
                  Deine Tische liegen nur auf diesem Gerät. Mit einem Account
                  werden sie gesichert und du kannst mit Freunden spielen.
                </AppText>
              </View>
            </View>
            <GoldButton title="Anmelden" onPress={() => openAuth('Login')} />
            <AppButton
              title="Account erstellen"
              variant="secondary"
              onPress={() => openAuth('Register')}
            />
          </View>
        ) : null}
        {userId ? (
          <View
            style={[
              styles.profileHeader,
              styles.profileCard,
              { borderColor: accentColor },
            ]}
          >
            <View style={styles.guestRow}>
              <View style={styles.avatarWrap}>
                <View
                  style={[styles.avatarGlow, { backgroundColor: accentColor }]}
                />
                <Pressable
                  accessibilityLabel="Profil bearbeiten"
                  accessibilityRole="button"
                  onPress={openProfileEditor}
                  style={({ pressed }) => [
                    styles.avatarButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <ProfileAvatar profile={profile} size={64} />
                </Pressable>
              </View>
              <View style={styles.profileCopy}>
                <AppText numberOfLines={1} style={styles.name}>
                  {username}
                </AppText>
                <AppText numberOfLines={1} style={styles.email}>
                  {email}
                </AppText>
              </View>
            </View>
            <AppButton
              title="Profil bearbeiten"
              variant="secondary"
              icon={
                <AppIcon
                  icon={Pencil}
                  size="sm"
                  color={authColors.goldHighlight}
                />
              }
              onPress={openProfileEditor}
            />
          </View>
        ) : null}

        {userId ? (
          <>
            {loading && !profile ? (
              <Notice tone="info">Profil wird geladen …</Notice>
            ) : null}
            {error ? (
              <Notice>{`Profil konnte nicht aktualisiert werden. ${error}`}</Notice>
            ) : null}
            <SettingsList rows={accountRows} />
          </>
        ) : (
          <SettingsList rows={[rulesRow]} />
        )}
        <SettingsList rows={helpRows} />
        {userId ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleLogout()}
              disabled={signingOut}
              style={({ pressed }) => [
                styles.logout,
                pressed && styles.pressed,
              ]}
            >
              <AppIcon icon={LogOut} size="sm" color={authColors.error} />
              <AppText style={styles.logoutText}>Abmelden</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={deleting ? undefined : confirmDeleteAccount}
              disabled={deleting}
              style={({ pressed }) => [
                styles.deleteLink,
                pressed && styles.pressed,
              ]}
            >
              <AppText style={styles.deleteLinkText}>
                {deleting ? 'Konto wird gelöscht …' : 'Konto löschen'}
              </AppText>
            </Pressable>
          </>
        ) : null}
        {appVersion ? (
          <AppText style={styles.version}>
            {`Stammtischrechner · Version ${appVersion}`}
          </AppText>
        ) : null}
      </ScrollView>
    </AuthBackground>
  );
}

function SettingsList({ rows }: { rows: SettingRow[] }) {
  return (
    <View style={styles.sectionCard}>
      {rows.map((row, index) => (
        <SettingsRow
          key={row.title}
          isLast={index === rows.length - 1}
          {...row}
        />
      ))}
    </View>
  );
}

function SettingsRow({
  icon: Icon,
  isLast,
  title,
  value,
  count,
  onPress,
}: SettingRow & { isLast: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        count ? `${title}, ${count} neu` : value ? `${title}, ${value}` : title
      }
      onPress={onPress}
      style={({ pressed }) => [
        styles.settingRow,
        !isLast && styles.settingDivider,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={styles.settingIcon}>
        <AppIcon icon={Icon} size="md" color={authColors.textPrimary} />
      </View>
      <AppText numberOfLines={1} style={styles.settingTitle}>
        {title}
      </AppText>
      {count ? (
        <View style={styles.count}>
          <AppText style={styles.countText}>{count}</AppText>
        </View>
      ) : null}
      {value ? (
        <AppText
          style={[styles.value, value === 'fehlt' && styles.valueMissing]}
        >
          {value}
        </AppText>
      ) : null}
      <AppIcon icon={ChevronRight} size="sm" color={authColors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  content: {
    gap: authSpacing.lg,
    paddingBottom: 120,
    paddingHorizontal: authSpacing.xl,
  },
  profileHeader: {
    alignItems: 'center',
    backgroundColor: 'rgba(13, 27, 19, 0.82)',
    borderColor: authColors.borderGold,
    borderRadius: authRadius.xl,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.md,
    minHeight: 104,
    overflow: 'hidden',
    padding: authSpacing.lg,
    shadowColor: authColors.gold,
    shadowOffset: { height: 16, width: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 26,
  },
  profileCard: {
    alignItems: 'stretch',
    flexDirection: 'column',
  },
  guestCard: {
    alignItems: 'stretch',
    flexDirection: 'column',
  },
  guestRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: authSpacing.md,
  },
  avatarButton: {
    borderRadius: authRadius.pill,
  },
  // The glow is centred on the 64px avatar itself, not on the card, so it
  // stays concentric whatever the card's padding or height.
  avatarWrap: {
    alignItems: 'center',
    height: 64,
    justifyContent: 'center',
    width: 64,
  },
  avatarGlow: {
    borderRadius: authRadius.pill,
    height: 84,
    left: -10,
    opacity: 0.16,
    position: 'absolute',
    top: -10,
    width: 84,
  },
  profileCopy: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    color: authColors.textPrimary,
    fontSize: authTypography.subtitle,
    fontWeight: '900',
  },
  email: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
    marginTop: authSpacing.xs,
  },
  sectionCard: {
    backgroundColor: 'rgba(13, 27, 19, 0.72)',
    borderColor: authColors.borderSoft,
    borderRadius: authRadius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: authColors.shadow,
    shadowOffset: { height: 14, width: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 22,
  },
  settingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: authSpacing.md,
    minHeight: 56,
    paddingHorizontal: authSpacing.lg,
    paddingVertical: authSpacing.md,
  },
  settingDivider: {
    borderBottomColor: 'rgba(245, 245, 245, 0.06)',
    borderBottomWidth: 1,
  },
  rowPressed: {
    backgroundColor: 'rgba(245, 245, 245, 0.035)',
    transform: [{ scale: 0.992 }],
  },
  settingIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 245, 245, 0.06)',
    borderRadius: authRadius.md,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  settingTitle: {
    color: authColors.textPrimary,
    flex: 1,
    fontSize: authTypography.body,
    fontWeight: '600',
  },
  value: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
  },
  valueMissing: {
    color: authColors.goldHighlight,
  },
  count: {
    alignItems: 'center',
    backgroundColor: authColors.goldHighlight,
    borderRadius: authRadius.pill,
    minWidth: 22,
    paddingHorizontal: 6,
  },
  countText: {
    color: authColors.onGold,
    fontSize: authTypography.caption,
    fontWeight: '800',
  },
  logout: {
    alignItems: 'center',
    borderColor: 'rgba(248, 113, 113, 0.4)',
    borderRadius: authRadius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.sm,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: authSpacing.md,
  },
  deleteLink: {
    alignItems: 'center',
    alignSelf: 'center',
    justifyContent: 'center',
    marginTop: -authSpacing.sm,
    minHeight: 44,
    paddingHorizontal: authSpacing.md,
  },
  deleteLinkText: {
    color: authColors.errorText,
    fontSize: authTypography.caption,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  version: {
    color: authColors.textMuted,
    fontSize: authTypography.caption,
    marginTop: -authSpacing.sm,
    textAlign: 'center',
  },
  logoutText: {
    color: authColors.error,
    fontSize: authTypography.body,
    fontWeight: '900',
  },
  pressed: {
    opacity: 0.72,
  },
});
