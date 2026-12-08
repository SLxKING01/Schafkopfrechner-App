import { LinearGradient } from 'expo-linear-gradient';
import { ChevronRight, Trophy } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { CardSuitIcon } from '../../components/game/CardSuitIcon';
import {
  type FanCard,
  PlayingCardFan,
} from '../../components/home/PlayingCardFan';
import { ProfileAvatar } from '../../components/profile/ProfileAvatar';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppLogo } from '../../components/ui/AppLogo';
import { AppText } from '../../components/ui/AppText';
import { useOwnProfile } from '../../hooks/useOwnProfile';
import type { AppStackScreenProps } from '../../navigation/types';
import { useGameStore } from '../../store/gameStore';
import {
  authColors as c,
  authControlSizes,
  authInteraction,
  authRadius,
  authShadows,
  authSpacing as space,
  authTextStyles,
  authTypography,
} from '../../theme';
import type { GameTable } from '../../types/game';
import { isWattenTable } from '../../utils/tableMode';

const OBER: FanCard[] = [
  { suit: 'schellen', rank: 'O' },
  { suit: 'herz', rank: 'O' },
  { suit: 'gras', rank: 'O' },
  { suit: 'eichel', rank: 'O' },
];

const WATTEN: FanCard[] = [
  { suit: 'eichel', rank: '7' },
  { suit: 'schellen', rank: '7' },
  { suit: 'herz', rank: 'K' },
];

/** Darker end of the gold button gradient, as on the gold action buttons. */
const GOLD_DEEP = '#B88920';

function Backdrop() {
  return (
    <View style={s.patternSuit}>
      <CardSuitIcon suit="herz" color="rgba(217, 164, 65, 0.06)" size={132} />
    </View>
  );
}

function ComingSoonCard({
  title,
  caption,
  art,
}: {
  title: string;
  caption: string;
  art: ReactNode;
}) {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityState={{ disabled: true }}
      accessibilityLabel={`${title}, bald verfügbar`}
      style={[s.card, s.cardSoon]}
    >
      <View style={s.soonArt} pointerEvents="none">
        {art}
      </View>
      <View style={s.chip}>
        <AppText style={s.chipText}>Bald verfügbar</AppText>
      </View>
      <View style={s.copy}>
        <AppText style={s.soonTitle}>{title}</AppText>
        <AppText style={s.soonCaption}>{caption}</AppText>
      </View>
    </View>
  );
}

/** A running Watten table on this device, open or parked. */
function hasRunningWattenTable(state: {
  currentTable: GameTable | null;
  activeGame: boolean;
  archivedGameDays: { table: GameTable }[];
}) {
  return (
    (state.activeGame &&
      !!state.currentTable &&
      isWattenTable(state.currentTable)) ||
    state.archivedGameDays.some(
      ({ table }) => table.isActive && isWattenTable(table),
    )
  );
}

function ModeCard({
  title,
  caption,
  hint,
  onPress,
  children,
}: {
  title: string;
  caption: string;
  hint: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        s.card,
        s.cardActive,
        pressed && s.pressed,
        pressed && !reduceMotion && s.pressedScale,
      ]}
    >
      {children}
      <View style={s.footer}>
        <View style={s.copy}>
          <AppText style={s.activeTitle}>{title}</AppText>
          <AppText style={s.activeCaption}>{caption}</AppText>
        </View>
        <LinearGradient
          colors={[c.goldHighlight, c.gold, GOLD_DEEP]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={s.go}
        >
          <AppIcon
            icon={ChevronRight}
            size="lg"
            weight="strong"
            color={c.onGold}
          />
        </LinearGradient>
      </View>
    </Pressable>
  );
}

/** Start screen: choose between Schafkopf, Watten and the modes that follow later. */
export function ModeSelectScreen({
  navigation,
}: AppStackScreenProps<'ModeSelect'>) {
  const { displayName, profile } = useOwnProfile();
  return (
    <AuthBackground withEdgeBorder={false} backgroundPattern={<Backdrop />}>
      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Profil öffnen"
            onPress={() =>
              navigation.navigate('AppTabs', { screen: 'Profile' })
            }
            style={({ pressed }) => [
              s.avatar,
              pressed && authInteraction.pressed,
            ]}
          >
            {profile ? (
              <ProfileAvatar
                profile={profile}
                name={displayName}
                size={authControlSizes.touch - 2}
              />
            ) : (
              <AppText style={s.avatarText}>
                {displayName.charAt(0).toUpperCase()}
              </AppText>
            )}
          </Pressable>
        </View>

        <View style={s.hero}>
          <AppLogo />
          <AppText accessibilityRole="header" style={s.title}>
            Stammtischrechner
          </AppText>
          <AppText style={s.subtitle}>
            Gemeinsam spielen. Einfach abrechnen.
          </AppText>
        </View>

        <View style={s.modes}>
          <ModeCard
            title="Schafkopfen"
            caption="Sauspiel, Solo, Wenz und Ramsch"
            hint="Öffnet das Schafkopf-Menü"
            onPress={() =>
              navigation.navigate('AppTabs', { screen: 'Dashboard' })
            }
          >
            <View style={s.oberFan}>
              <PlayingCardFan
                cards={OBER}
                angles={[-24, -8, 8, 24]}
                accessibilityLabel="Die vier Ober"
              />
            </View>
          </ModeCard>
          <ModeCard
            title="Watten"
            caption="Zwei gegen zwei"
            hint="Öffnet einen laufenden Watten-Tisch oder legt einen neuen an"
            onPress={() =>
              hasRunningWattenTable(useGameStore.getState())
                ? navigation.navigate('AppTabs', { screen: 'GameLobby' })
                : navigation.navigate('CreateTable', { mode: 'watten' })
            }
          >
            <View style={s.wattenFan}>
              <PlayingCardFan
                cards={WATTEN}
                angles={[-16, 0, 16]}
                accessibilityLabel="Eichel-Sieben, Schellen-Sieben und Herz-König"
              />
            </View>
          </ModeCard>
          <ComingSoonCard
            title="Turniermodus"
            caption="Mehrere Tische, eine Wertung"
            art={
              <View style={s.trophy}>
                <AppIcon icon={Trophy} size="hero" color={c.gold} />
              </View>
            }
          />
        </View>
      </ScrollView>
    </AuthBackground>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: space.xl, paddingBottom: space.xxxl },
  patternSuit: {
    position: 'absolute',
    right: -22,
    top: 72,
    transform: [{ rotate: '14deg' }],
  },
  topBar: {
    alignItems: 'flex-end',
    paddingTop: space.sm,
    minHeight: authControlSizes.touch,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    width: authControlSizes.touch,
    height: authControlSizes.touch,
    borderRadius: authRadius.pill,
    borderColor: c.gold,
    borderWidth: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    overflow: 'hidden',
  },
  avatarText: {
    color: c.gold,
    fontSize: authTypography.subhead,
    fontWeight: '600',
  },
  hero: { alignItems: 'center' },
  title: {
    ...authTextStyles.pageTitle,
    marginTop: space.xl,
    textAlign: 'center',
  },
  subtitle: {
    color: c.textMuted,
    fontSize: authTypography.body,
    lineHeight: 23,
    marginTop: space.sm,
    textAlign: 'center',
  },
  modes: { gap: space.lg, marginTop: space.xxl },
  card: {
    borderRadius: authRadius.lg,
    borderCurve: 'continuous',
    padding: space.lgPlus,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  cardActive: {
    minHeight: 216,
    backgroundColor: c.tableCard,
    borderColor: c.borderGold,
    borderWidth: 1,
    ...authShadows.gold,
  },
  cardSoon: {
    minHeight: 132,
    gap: space.md,
    backgroundColor: c.surface,
    borderColor: c.borderSoft,
    borderWidth: StyleSheet.hairlineWidth,
    ...authShadows.card,
  },
  pressed: { opacity: 0.88 },
  pressedScale: { transform: [{ scale: 0.985 }] },
  oberFan: { marginLeft: 50, marginTop: 2 },
  wattenFan: { marginLeft: 70, marginTop: 2 },
  footer: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  copy: { flex: 1, minWidth: 0, gap: space.xs },
  activeTitle: { ...authTextStyles.title },
  activeCaption: { ...authTextStyles.caption, color: c.textMutedGreen },
  go: {
    width: authControlSizes.field,
    height: authControlSizes.field,
    borderRadius: authRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soonArt: { position: 'absolute', right: 56, top: 24, opacity: 0.55 },
  trophy: {
    position: 'absolute',
    right: -40,
    top: 20,
    opacity: 0.18,
    transform: [{ scale: 3.2 }, { rotate: '10deg' }],
  },
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: space.xs,
    borderRadius: authRadius.pill,
    backgroundColor: c.control,
    borderColor: c.controlBorder,
    borderWidth: 1,
  },
  chipText: {
    ...authTextStyles.tiny,
    color: c.textMutedGreen,
    fontWeight: '600',
  },
  soonTitle: { ...authTextStyles.metric, color: c.textMuted },
  soonCaption: { ...authTextStyles.caption, color: c.textFaint },
});
