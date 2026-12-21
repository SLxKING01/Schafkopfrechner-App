import type { NavigationProp } from '@react-navigation/native';
import { useNavigation, useScrollToTop } from '@react-navigation/native';
import {
  ChevronRight,
  MailOpen,
  Plus,
  ReceiptText,
  Spade,
} from 'lucide-react-native';
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { GoldButton } from '../../components/auth/GoldButton';
import { DashboardHeader } from '../../components/dashboard/DashboardHeader';
import { DashboardSheet } from '../../components/dashboard/DashboardSheet';
import { DashboardTotals } from '../../components/dashboard/DashboardTotals';
import { SchafkopfBackdrop } from '../../components/dashboard/SchafkopfBackdrop';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { useGameOverview } from '../../hooks/useGameOverview';
import { useOverviewNavigation } from '../../hooks/useOverviewNavigation';
import { useOwnProfile } from '../../hooks/useOwnProfile';
import { useReceivedInvitations } from '../../hooks/useReceivedInvitations';
import { useTabBarScroll } from '../../navigation/tabBarScroll';
import type { AuthStackParamList } from '../../navigation/types';
import { useSharedTableStatus } from '../../services/shared/sharedTables';
import { useAuthStore } from '../../store/authStore';
import { useGameModeStore } from '../../store/gameModeStore';
import { useGameStore } from '../../store/gameStore';
import {
  authColors as c,
  authControlSizes,
  authInteraction,
  authSpacing as space,
  authTextStyles,
} from '../../theme';
import { createListStagger } from '../../theme/motion';
import { dashboardPersonal } from '../../utils/dashboardPersonal';
import { formatOverviewMoney } from '../../utils/gameOverview';
import {
  limitedTableIds,
  MAX_RUNNING_TABLES,
  tableGame,
} from '../../utils/runningTables';
import { isWattenTable } from '../../utils/tableMode';

const RECENT_TABLES = 3;

/** Watten books one round per Partie. */
function playedCount(n: number, watten: boolean) {
  return watten ? count(n, 'Partie', 'Partien') : count(n, 'Spiel', 'Spiele');
}
function count(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function DashboardScreen() {
  const tabBarScroll = useTabBarScroll();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scrollRef);
  const user = useAuthStore((s) => s.user);
  const navigation = useNavigation();
  // Only the game chosen on the start screen.
  const game = useGameModeStore((s) => s.game);
  const watten = game === 'watten';
  const overview = useGameOverview(game);
  const players = useGameStore((s) => s.players);
  const currentTable = useGameStore((s) => s.currentTable);
  const activeGame = useGameStore((s) => s.activeGame);
  const archivedGameDays = useGameStore((s) => s.archivedGameDays);
  const settlements = useGameStore((s) => s.settlements);
  const sharedTables = useSharedTableStatus((s) =>
    s.tablesUserId === user?.id ? s.tables : null,
  );
  const {
    openTarget,
    openShared,
    openModes,
    openProfile,
    openStatistics,
    openTables,
    openInvitations,
    createTable,
  } = useOverviewNavigation();
  const invitations = useReceivedInvitations();
  const [sheet, setSheet] = useState<'payments' | null>(null);
  const tables = overview.statisticsTables;
  const personal = useMemo(
    () => dashboardPersonal(tables, user?.id),
    [tables, user?.id],
  );
  const { displayName: username } = useOwnProfile();
  const signedIn = !!user?.id;
  const payments = overview.payments;
  const activeTable = overview.activeTable;
  const activeRounds =
    tables.find((t) => t.target.kind === 'active')?.rounds.length ?? 0;
  const parkedTables = overview.runningTables.filter(
    (running) => running.target.kind === 'running',
  );
  // Running shared tables of this game that are not on this device yet.
  const remoteTables = useMemo(
    () =>
      (sharedTables ?? []).filter(
        (remote) =>
          remote.active &&
          tableGame(remote) === game &&
          !overview.runningTables.some(
            (running) => running.table.id === remote.id,
          ),
      ),
    [game, overview.runningTables, sharedTables],
  );
  // Each game has its own limit, shared tables included.
  const canStartTable =
    limitedTableIds(
      { currentTable, activeGame, archivedGameDays, settlements },
      sharedTables ?? [],
      game,
    ).size < MAX_RUNNING_TABLES;
  const unpaid = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        target: (typeof payments)[number]['target'];
        count: number;
        total: number;
      }
    >();
    for (const p of payments) {
      const key = JSON.stringify(p.target);
      const entry = map.get(key);
      if (entry) entry.count++;
      else
        map.set(key, {
          name: p.tableName,
          target: p.target,
          count: 1,
          total: p.tablePayments,
        });
    }
    return [...map.entries()];
  }, [payments]);
  // What is still open for this account: positive means money to receive.
  const userId = user?.id;
  const ownOpen = useMemo(() => {
    let cents = 0;
    const payees = new Set<string>();
    if (userId)
      for (const p of payments) {
        if (p.toUserId === userId) cents += p.amountCents;
        if (p.fromUserId === userId) {
          cents -= p.amountCents;
          payees.add(p.to);
        }
      }
    return { cents, payee: payees.size === 1 ? [...payees][0] : undefined };
  }, [payments, userId]);
  const openPayments = unpaid.reduce((sum, [, p]) => sum + p.count, 0);
  const single = unpaid.length === 1 ? unpaid[0][1] : undefined;
  const recent = useMemo(() => {
    const last = (rounds: { createdAt: string }[]) =>
      rounds.reduce((max, r) => Math.max(max, Date.parse(r.createdAt) || 0), 0);
    return tables
      .filter((t) => t.target.kind !== 'active' && t.target.kind !== 'running')
      .map((t) => ({
        table: t,
        last: last(t.rounds),
        open: unpaid.find(([key]) => key === JSON.stringify(t.target))?.[1]
          .count,
      }))
      .sort((a, b) => b.last - a.last)
      .slice(0, RECENT_TABLES);
  }, [tables, unpaid]);
  const openLogin = () =>
    (navigation as unknown as NavigationProp<AuthStackParamList>).navigate(
      'Login',
    );
  // Entrances play top to bottom, in the order the elements render.
  const enter = createListStagger();
  return (
    <AuthBackground
      backgroundPattern={<SchafkopfBackdrop />}
      withEdgeBorder={false}
    >
      <ScrollView
        ref={scrollRef}
        onScroll={tabBarScroll.onScroll}
        scrollEventThrottle={tabBarScroll.scrollEventThrottle}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={enter()}>
          <DashboardHeader
            username={username}
            gameLabel={watten ? 'Watten' : 'Schafkopf'}
            onProfile={openProfile}
            onModes={openModes}
          />
        </Animated.View>
        <Animated.View entering={enter()} style={s.totals}>
          <DashboardTotals
            balance={personal.summary.balance}
            count={personal.summary.count}
            wins={personal.summary.wins}
            known={signedIn}
            countLabel={watten ? 'Partien gesamt' : undefined}
            caption={
              signedIn
                ? personal.summary.count
                  ? 'Über deine verknüpften Spielerkonten'
                  : watten
                    ? 'Deine Bilanz beginnt mit der ersten Partie'
                    : 'Deine Bilanz beginnt mit dem ersten Spiel'
                : 'Melde dich an, um deine Bilanz zu speichern.'
            }
            onPress={openStatistics}
            captionAction={
              signedIn ? undefined : (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Anmelden"
                  onPress={openLogin}
                  hitSlop={8}
                  style={({ pressed }) => [
                    s.loginLink,
                    pressed && authInteraction.pressed,
                  ]}
                >
                  <AppText style={s.loginText}>Anmelden</AppText>
                </Pressable>
              )
            }
          />
        </Animated.View>

        {invitations.length ? (
          <Animated.View entering={enter()} style={s.section}>
            <AppText accessibilityRole="header" style={s.sectionLabel}>
              Einladungen
            </AppText>
            {invitations.slice(0, 3).map((invitation) => (
              <Animated.View key={invitation.id} entering={enter()}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Einladung von ${invitation.sender.displayName} zu ${invitation.tableName} ansehen`}
                  onPress={openInvitations}
                  style={({ pressed }) => [
                    s.row,
                    pressed && authInteraction.pressed,
                  ]}
                >
                  <AppIcon icon={MailOpen} size="lg" color={c.gold} />
                  <View style={s.rowCopy}>
                    <AppText style={s.rowTitle} numberOfLines={1}>
                      {`${invitation.sender.displayName} lädt dich ein`}
                    </AppText>
                    <AppText style={s.small} numberOfLines={1}>
                      {`${invitation.tableName} · Platz ${invitation.playerName}`}
                    </AppText>
                  </View>
                  <AppIcon
                    icon={ChevronRight}
                    size="lg"
                    color={c.textMutedGreen}
                  />
                </Pressable>
              </Animated.View>
            ))}
          </Animated.View>
        ) : null}

        {activeTable || parkedTables.length || remoteTables.length ? (
          <Animated.View entering={enter()} style={s.section}>
            <AppText accessibilityRole="header" style={s.sectionLabel}>
              Läuft gerade
            </AppText>
            {activeTable ? (
              <>
                <View style={s.activeCopy}>
                  <AppText style={s.activeTitle} numberOfLines={2}>
                    {activeTable.name}
                  </AppText>
                  <AppText style={s.small}>
                    {playedCount(activeRounds, isWattenTable(activeTable))} ·{' '}
                    {count(players.length, 'Spieler', 'Spieler')}
                  </AppText>
                </View>
                <GoldButton
                  title="Weiterspielen"
                  accessibilityLabel={`Weiterspielen an ${activeTable.name}`}
                  onPress={() => openTarget({ kind: 'active' })}
                />
              </>
            ) : null}
            {parkedTables.map(({ table, rounds, players: seats, target }) => (
              <Animated.View key={table.id} entering={enter()}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Weiterspielen an ${table.name}`}
                  onPress={() => openTarget(target)}
                  style={({ pressed }) => [
                    s.row,
                    pressed && authInteraction.pressed,
                  ]}
                >
                  <AppIcon icon={Spade} size="lg" color={c.gold} />
                  <View style={s.rowCopy}>
                    <AppText style={s.rowTitle} numberOfLines={1}>
                      {table.name}
                    </AppText>
                    <AppText style={s.small}>
                      {playedCount(rounds, isWattenTable(table))} ·{' '}
                      {count(seats, 'Spieler', 'Spieler')}
                    </AppText>
                  </View>
                  <AppIcon
                    icon={ChevronRight}
                    size="lg"
                    color={c.textMutedGreen}
                  />
                </Pressable>
              </Animated.View>
            ))}
            {remoteTables.map((remote) => (
              <Animated.View key={remote.id} entering={enter()}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Weiterspielen an ${remote.name}`}
                  onPress={() => openShared(remote.id)}
                  style={({ pressed }) => [
                    s.row,
                    pressed && authInteraction.pressed,
                  ]}
                >
                  <AppIcon icon={Spade} size="lg" color={c.gold} />
                  <View style={s.rowCopy}>
                    <AppText style={s.rowTitle} numberOfLines={1}>
                      {remote.name}
                    </AppText>
                    <AppText style={s.small}>
                      {`Gemeinsamer Tisch · ${count(remote.players.length, 'Spieler', 'Spieler')}`}
                    </AppText>
                  </View>
                  <AppIcon
                    icon={ChevronRight}
                    size="lg"
                    color={c.textMutedGreen}
                  />
                </Pressable>
              </Animated.View>
            ))}
            {canStartTable ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Neuer Tisch"
                onPress={createTable}
                style={({ pressed }) => [
                  s.row,
                  pressed && authInteraction.pressed,
                ]}
              >
                <AppIcon icon={Plus} size="lg" color={c.textSecondary} />
                <AppText style={s.secondary}>Neuer Tisch</AppText>
              </Pressable>
            ) : null}
          </Animated.View>
        ) : (
          <Animated.View entering={enter()} style={s.section}>
            <GoldButton title="Neuer Tisch" onPress={createTable} />
          </Animated.View>
        )}

        {unpaid.length ? (
          <Animated.View entering={enter()} style={s.section}>
            <AppText accessibilityRole="header" style={s.sectionLabel}>
              Abrechnungen
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Offene Abrechnungen öffnen"
              onPress={() =>
                unpaid.length === 1
                  ? openTarget(unpaid[0][1].target)
                  : setSheet('payments')
              }
              style={({ pressed }) => [
                s.row,
                pressed && authInteraction.pressed,
              ]}
            >
              <AppIcon icon={ReceiptText} size="xl" color={c.gold} />
              <View style={s.rowCopy}>
                <AppText style={s.rowTitle} numberOfLines={1}>
                  {single ? single.name : `${unpaid.length} Tische noch offen`}
                </AppText>
                <AppText style={s.small}>
                  {single && single.total > single.count
                    ? `${single.count} von ${single.total} Zahlungen offen`
                    : `${count(openPayments, 'Zahlung', 'Zahlungen')} offen`}
                </AppText>
                {ownOpen.cents !== 0 ? (
                  <AppText
                    style={[
                      s.ownOpen,
                      ownOpen.cents > 0 ? s.ownReceive : s.ownPay,
                    ]}
                  >
                    {ownOpen.cents > 0
                      ? `Du bekommst noch ${formatOverviewMoney(ownOpen.cents)}`
                      : `Du zahlst noch ${formatOverviewMoney(-ownOpen.cents)}${
                          ownOpen.payee ? ` an ${ownOpen.payee}` : ''
                        }`}
                  </AppText>
                ) : null}
                {single && single.total >= 2 ? (
                  <View style={s.progress}>
                    {Array.from({ length: single.total }, (_, index) => (
                      <View
                        key={index}
                        style={[
                          s.progressStep,
                          index < single.total - single.count &&
                            s.progressStepDone,
                        ]}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
              <AppIcon icon={ChevronRight} size="lg" color={c.textMutedGreen} />
            </Pressable>
          </Animated.View>
        ) : null}

        {recent.length ? (
          <Animated.View entering={enter()} style={s.section}>
            <AppText accessibilityRole="header" style={s.sectionLabel}>
              Letzte Tische
            </AppText>
            {recent.map(({ table, open }) => (
              <Animated.View key={table.id} entering={enter()}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${table.name} öffnen`}
                  onPress={() => openTarget(table.target)}
                  style={({ pressed }) => [
                    s.row,
                    pressed && authInteraction.pressed,
                  ]}
                >
                  <AppIcon icon={Spade} size="lg" color={c.textMutedGreen} />
                  <View style={s.rowCopy}>
                    <AppText style={s.rowTitle} numberOfLines={1}>
                      {table.name}
                    </AppText>
                    <AppText style={s.small}>
                      {playedCount(
                        table.rounds.length,
                        table.mode === 'watten',
                      )}{' '}
                      ·{' '}
                      {table.target.kind === 'legacy'
                        ? 'frühere App-Version'
                        : table.target.kind === 'exited'
                          ? 'kein Zugriff mehr'
                          : open
                            ? `${count(open, 'Zahlung', 'Zahlungen')} offen`
                            : 'abgerechnet'}
                    </AppText>
                  </View>
                  <AppIcon
                    icon={ChevronRight}
                    size="lg"
                    color={c.textMutedGreen}
                  />
                </Pressable>
              </Animated.View>
            ))}
          </Animated.View>
        ) : null}

        <Animated.View entering={enter()}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Alle Tische ansehen"
            onPress={openTables}
            style={({ pressed }) => [
              s.allTables,
              pressed && authInteraction.pressed,
            ]}
          >
            <AppText style={s.secondary}>Alle Tische ansehen</AppText>
            <AppIcon icon={ChevronRight} size="lg" color={c.textSecondary} />
          </Pressable>
        </Animated.View>
        {sheet === 'payments' ? (
          <DashboardSheet
            title="Offene Abrechnungen"
            onClose={() => setSheet(null)}
          >
            {unpaid.map(([id, p]) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={`Abrechnung ${p.name} öffnen`}
                onPress={() => {
                  setSheet(null);
                  openTarget(p.target);
                }}
                style={({ pressed }) => [
                  s.pickerRow,
                  pressed && authInteraction.pressed,
                ]}
              >
                <View style={s.rowCopy}>
                  <AppText style={s.rowTitle}>{p.name}</AppText>
                  <AppText style={s.small}>
                    {p.count} offene {p.count === 1 ? 'Zahlung' : 'Zahlungen'}
                  </AppText>
                </View>
                <AppIcon
                  icon={ChevronRight}
                  size="lg"
                  color={c.textMutedGreen}
                />
              </Pressable>
            ))}
          </DashboardSheet>
        ) : null}
      </ScrollView>
    </AuthBackground>
  );
}
const s = StyleSheet.create({
  content: { paddingHorizontal: space.xl, paddingBottom: 120 },
  totals: {
    marginTop: space.xxl,
    paddingBottom: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.borderSoft,
  },
  loginLink: {
    alignSelf: 'center',
    minHeight: authControlSizes.touch,
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  loginText: {
    ...authTextStyles.label,
    color: c.gold,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  section: {
    gap: space.sm,
    paddingVertical: space.xl,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.borderSoft,
  },
  sectionLabel: {
    ...authTextStyles.caption,
    color: c.textMutedGreen,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  activeCopy: { gap: space.xs, paddingBottom: space.sm },
  activeTitle: { ...authTextStyles.subtitle, color: c.textPrimary },
  secondary: { ...authTextStyles.body, color: c.textSecondary, flexShrink: 1 },
  small: { ...authTextStyles.caption, color: c.textSecondary },
  ownOpen: { ...authTextStyles.caption, fontWeight: '700', marginTop: 2 },
  ownReceive: { color: c.accentGreen },
  ownPay: { color: c.error },
  progress: { flexDirection: 'row', gap: 4, marginTop: space.xs },
  progressStep: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(245,245,245,0.12)',
  },
  progressStepDone: { backgroundColor: c.accentGreen },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: authControlSizes.touch + space.sm,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: {
    ...authTextStyles.body,
    fontWeight: '600',
    color: c.textPrimary,
  },
  allTables: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    minHeight: authControlSizes.touch,
    paddingVertical: space.md,
    marginTop: space.sm,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    minHeight: authControlSizes.touch,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.borderSoft,
  },
});
