import {
  Check,
  ChevronRight,
  Handshake,
  Share2,
  Trophy,
} from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { GoldButton } from '../../components/auth/GoldButton';
import { EmptyGameState } from '../../components/game/EmptyGameState';
import { InterimPaymentsPanel } from '../../components/game/InterimPaymentsPanel';
import { RoundHistoryModal } from '../../components/game/RoundHistoryView';
import {
  SettlementCard,
  type SettlementCardAction,
} from '../../components/game/SettlementCard';
import { SettlementShare } from '../../components/game/SettlementShare';
import {
  Money,
  StatHeading,
  StatNote,
  StatPanel,
} from '../../components/statistics/StatisticsPanels';
import { AppButton } from '../../components/ui/AppButton';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { PageHeader } from '../../components/ui/PageHeader';
import { appAlert } from '../../lib/appAlert';
import type { AppStackScreenProps } from '../../navigation/types';
import {
  allowedPaymentActions,
  paymentActionLabels,
  paymentState,
  useSettlementEvents,
} from '../../services/shared/settlementEvents';
import { useAuthStore } from '../../store/authStore';
import { useGameStore } from '../../store/gameStore';
import { authColors } from '../../theme/colors';
import { authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import { getStockBalanceCents } from '../../utils/accounting';
import { formatRoundGameType } from '../../utils/cardSuits';
import {
  isCarriedPayment,
  outstandingBalances,
} from '../../utils/interimPayments';
import { paypalMePaymentURL } from '../../utils/paypalMe';
import { createStatisticsTable } from '../../utils/statistics';
import { tableAccess } from '../../utils/tableAccess';

type SettlementScreenProps = AppStackScreenProps<'Settlement'>;

function formatAmount(amount: number) {
  return `${amount.toFixed(2).replace('.', ',')} €`;
}

export function SettlementScreen({ navigation, route }: SettlementScreenProps) {
  const [expandedTableId, setExpandedTableId] = useState<string | null>(null);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [paypalErrorId, setPaypalErrorId] = useState<string>();
  const [openPaymentId, setOpenPaymentId] = useState<string>();
  const [doneExpanded, setDoneExpanded] = useState(false);
  const currentTable = useGameStore((state) => state.currentTable);
  const actorId = useAuthStore((state) => state.user?.id);
  const currentPlayers = useGameStore((state) => state.players);
  const currentSettlements = useGameStore((state) => state.settlements);
  const currentRounds = useGameStore((state) => state.rounds);
  const currentBalances = useGameStore((state) => state.balances);
  const archivedGameDays = useGameStore((state) => state.archivedGameDays);
  const activeGame = useGameStore((state) => state.activeGame);
  const markSettlementPaid = useGameStore((state) => state.markSettlementPaid);
  const tableId = route?.params?.tableId ?? currentTable?.id;
  const archived = archivedGameDays.find((day) => day.table.id === tableId);
  const table =
    archived?.table ?? (currentTable?.id === tableId ? currentTable : null);
  const players = archived?.players ?? currentPlayers;
  const settlements = archived?.settlements ?? currentSettlements;
  const rounds = archived?.rounds ?? currentRounds;
  const balances = archived?.balances ?? currentBalances;
  const shared = !!table?.shared;
  const journal = useSettlementEvents(
    table && !table.isActive && shared && table.shared?.userId === actorId
      ? table.id
      : undefined,
    actorId,
  );
  const payments = settlements.map((payment) => {
    const status = paymentState(payment, journal.events ?? []);
    const target = journal.links?.find((link) => link.paymentId === payment.id);
    const payer = players.find(({ id }) => id === payment.fromPlayerId);
    const recipient = players.find(({ id }) => id === payment.toPlayerId);
    const paypalURL =
      target &&
      actorId &&
      payer?.userId === actorId &&
      recipient?.userId === target.recipientId &&
      target.amount === payment.amount &&
      !status.confirmed &&
      !status.reported
        ? paypalMePaymentURL(target.handle, target.amount)
        : null;
    return { payment, status, paypalURL };
  });
  const playerNameById = new Map(
    players.map((player) => [player.id, player.name]),
  );
  const getPlayerName = (id: string) => playerNameById.get(id) ?? 'Unbekannt';
  function startNewTable() {
    navigation.navigate('CreateTable');
  }

  function openLobby() {
    navigation.navigate('AppTabs', { screen: 'GameLobby' });
  }

  function goBack() {
    if (navigation.canGoBack()) navigation.goBack();
    else openLobby();
  }

  if (!table) {
    return (
      <AuthBackground>
        <View style={styles.content}>
          <EmptyGameState
            icon={Handshake}
            title="Abrechnung nicht gefunden"
            message="Öffne einen abgeschlossenen Spielabend über deine Tische."
          />
          <GoldButton
            title="Zur Tischübersicht"
            onPress={() =>
              navigation.navigate('AppTabs', { screen: 'GameLobby' })
            }
          />
        </View>
      </AuthBackground>
    );
  }

  const displayedBalances = outstandingBalances(
    balances,
    table.interimPayments,
  );
  const selected =
    table && route?.params?.roundId
      ? createStatisticsTable(
          `table:${table.id}`,
          table.name,
          players,
          rounds,
          { kind: 'archive', tableId: table.id },
          'id',
        ).rounds.find((r) => r.id === route.params?.roundId)
      : undefined;
  const autoDate = /^Tisch vom (\d{2}\.\d{2}\.\d{4})$/.exec(table.name)?.[1];
  const me = actorId
    ? players.find((player) => player.userId === actorId)
    : undefined;
  // "Du zahlst …" only when everyone joined with an account: otherwise one
  // phone books for several people, and a list of equals reads better.
  const personal = shared && !!me && players.every((player) => !!player.userId);
  const isMine = (payment: (typeof payments)[number]['payment']) =>
    !!me && (payment.fromPlayerId === me.id || payment.toPlayerId === me.id);
  const openList = payments.filter(({ status }) => !status.confirmed);
  const doneList = payments.filter(({ status }) => status.confirmed);
  const mine = personal
    ? openList.filter(({ payment }) => isMine(payment))
    : [];
  const others = personal
    ? openList.filter(({ payment }) => !isMine(payment))
    : openList;
  // The end of the evening is what people remember: who won it, and that
  // everything is paid.
  const closed = !table.isActive;
  const allPaid = closed && payments.length > 0 && openList.length === 0;
  const topCents = Math.max(
    0,
    ...balances.map((balance) => Math.round(balance.amount * 100)),
  );
  const winners =
    closed && topCents > 0
      ? players.filter(
          (player) =>
            Math.round(
              (balances.find((b) => b.playerId === player.id)?.amount ?? 0) *
                100,
            ) === topCents,
        )
      : [];
  const winnerLine =
    winners.length > 0 ? (
      <View
        accessible
        accessibilityLabel={`${winners.map((w) => w.name).join(' und ')} ${
          winners.length === 1 ? 'gewinnt' : 'gewinnen'
        } den Abend mit plus ${formatAmount(topCents / 100)}`}
        style={styles.winner}
      >
        <View style={styles.winnerIcon}>
          <AppIcon icon={Trophy} size="md" color={authColors.goldHighlight} />
        </View>
        <View style={styles.winnerCopy}>
          <AppText style={styles.winnerName} numberOfLines={2}>
            {winners.map((w) => w.name).join(' und ')}{' '}
            {winners.length === 1 ? 'gewinnt' : 'gewinnen'}
          </AppText>
          <AppText style={styles.winnerMeta}>
            {rounds.length} {rounds.length === 1 ? 'Spiel' : 'Spiele'} ·{' '}
            {players.length} Spieler
          </AppText>
        </View>
        <AppText style={styles.winnerAmount}>
          +{formatAmount(topCents / 100)}
        </AppText>
      </View>
    ) : null;
  // How far the evening is settled: closer to the end, more reason to finish.
  const openCents = openList.reduce(
    (sum, { payment }) => sum + Math.round(payment.amount * 100),
    0,
  );
  const statusKnown = !shared || !!journal.events;
  const progress =
    closed && statusKnown && !allPaid && payments.length >= 2 ? (
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${doneList.length} von ${payments.length} Zahlungen bezahlt, noch ${formatAmount(openCents / 100)} offen`}
        accessibilityValue={{
          min: 0,
          max: payments.length,
          now: doneList.length,
        }}
        style={styles.progress}
      >
        <View style={styles.progressTop}>
          <AppText style={styles.progressTitle}>
            {doneList.length} von {payments.length} bezahlt
          </AppText>
          <AppText style={styles.progressMeta}>
            noch {formatAmount(openCents / 100)} offen
          </AppText>
        </View>
        <View style={styles.progressBar}>
          {payments.map(({ payment }, index) => (
            <View
              key={payment.id}
              style={[
                styles.progressStep,
                index < doneList.length && styles.progressStepDone,
              ]}
            />
          ))}
        </View>
        {openList.length === 1 ? (
          <AppText style={styles.progressHint}>
            Noch eine Zahlung, dann ist der Abend abgeschlossen.
          </AppText>
        ) : null}
      </View>
    ) : null;

  function renderPayment(
    { payment: settlement, status, paypalURL }: (typeof payments)[number],
    tone: 'default' | 'mine' | 'other',
  ) {
    if (!table) return null;
    const from = getPlayerName(settlement.fromPlayerId);
    const to = getPlayerName(settlement.toPlayerId);
    const loaded = !!journal.events;
    const actions: SettlementCardAction[] = [];
    if (shared && loaded) {
      if (paypalURL)
        actions.push({
          label: 'Mit PayPal',
          primary: true,
          onPress: async () => {
            setPaypalErrorId(undefined);
            try {
              if (Platform.OS === 'web') window.location.assign(paypalURL);
              else await Linking.openURL(paypalURL);
            } catch {
              setPaypalErrorId(settlement.id);
            }
          },
        });
      for (const action of allowedPaymentActions(
        settlement,
        status,
        players,
        table,
        actorId,
      ))
        actions.push({
          label: paymentActionLabels[action],
          disabled: journal.busy,
          onPress: () => {
            void journal
              .record(settlement.id, action)
              .catch(() =>
                appAlert(
                  'Zahlung nicht aktualisiert',
                  'Der aktuelle Stand wird neu geladen.',
                ),
              );
          },
        });
    }
    // Someone else's payment, or one already settled, keeps its buttons
    // behind a tap.
    const tucked = (personal && tone !== 'mine') || status.confirmed;
    const history = status.history.map((event) => (
      <AppText key={event.id} style={styles.history}>
        {event.actor_name}
        {event.delegated ? ` für ${event.player_name}` : ''}
        {' · '}
        {
          {
            report: 'Zahlung gemeldet',
            confirm: 'Eingang bestätigt',
            undo_report: 'Meldung zurückgenommen',
            undo_confirm: 'Bestätigung zurückgenommen',
          }[event.action]
        }
        {' · '}
        {new Date(event.occurred_at).toLocaleString('de-DE')}
      </AppText>
    ));
    const expandable =
      shared && (history.length > 0 || (tucked && actions.length > 0));
    const expanded = openPaymentId === settlement.id;
    const meFrom = !!me && settlement.fromPlayerId === me.id;
    return (
      <SettlementCard
        key={settlement.id}
        amount={formatAmount(settlement.amount)}
        from={from}
        to={to}
        title={
          tone === 'mine'
            ? meFrom
              ? `Du zahlst ${to}`
              : `${from} zahlt dir`
            : undefined
        }
        tone={tone}
        isPaid={status.confirmed}
        tag={
          !shared || status.confirmed
            ? undefined
            : !loaded && !settlement.isPaid
              ? 'Status wird geprüft'
              : status.reported
                ? `Gemeldet · wartet auf ${me && settlement.toPlayerId === me.id ? 'dich' : to}`
                : undefined
        }
        actions={!tucked || expanded ? actions : []}
        details={history.length > 0 ? history : undefined}
        expanded={expanded}
        onToggle={
          expandable
            ? () => setOpenPaymentId(expanded ? undefined : settlement.id)
            : undefined
        }
        onMarkPaid={
          !shared &&
          tableAccess(table, actorId).canManage &&
          !isCarriedPayment(table, settlement.id)
            ? () =>
                markSettlementPaid(settlement.id, !settlement.isPaid, table.id)
            : undefined
        }
      >
        {paypalErrorId === settlement.id ? (
          <AppText accessibilityRole="alert" style={styles.subtitle}>
            PayPal konnte nicht geöffnet werden. Bitte versuche es erneut.
          </AppText>
        ) : null}
      </SettlementCard>
    );
  }

  return (
    <AuthBackground>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <PageHeader
          onBack={goBack}
          kicker={table.isActive ? 'Zwischenabrechnung' : 'Abrechnung'}
          title={autoDate ?? table.name}
          subtitle={`${
            !autoDate && archived?.completedAt
              ? `${new Date(archived.completedAt).toLocaleDateString('de-DE')} · `
              : ''
          }${players.length} Spieler`}
        />
        {selected ? (
          <StatPanel>
            <StatHeading>
              {formatRoundGameType(selected.type, selected.suit)}
            </StatHeading>
            <StatNote>
              Ausgewähltes Spiel ·{' '}
              {new Date(selected.createdAt).toLocaleString('de-DE')}
            </StatNote>
            {players
              .filter((p) => selected.participants.includes(p.id))
              .map((p) => (
                <View
                  key={p.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <AppText>{p.name}</AppText>
                  <Money value={selected.deltas[p.id] ?? 0} />
                </View>
              ))}
            <StatNote>
              Reines Spielergebnis ohne Stock. Abgeschlossene Tische werden hier
              nur angezeigt.
            </StatNote>
          </StatPanel>
        ) : null}
        {allPaid ? (
          <View accessible style={styles.allPaid}>
            <View style={styles.allPaidCheck}>
              <AppIcon icon={Check} size="lg" color={authColors.background} />
            </View>
            <AppText accessibilityRole="header" style={styles.allPaidTitle}>
              Alles bezahlt
            </AppText>
            <AppText style={styles.allPaidText}>
              Der Abend ist abgeschlossen.
            </AppText>
          </View>
        ) : null}
        {winnerLine}
        {progress}
        {table.isActive ? (
          <>
            <AppText accessibilityRole="header" style={styles.sectionTitle}>
              Bezahlen und weiterspielen
            </AppText>
            <InterimPaymentsPanel
              table={table}
              players={players}
              balances={balances}
              plan={settlements}
              stockCents={getStockBalanceCents(rounds)}
            />
          </>
        ) : settlements.length === 0 ? (
          <EmptyGameState
            icon={Handshake}
            title="Keine Zahlungen nötig"
            message="Alle Spieler sind bereits ausgeglichen."
          />
        ) : (
          <View style={styles.payments}>
            {shared && !journal.events ? (
              <AppText style={styles.subtitle}>
                {journal.error ?? 'Zahlungsstatus werden geladen …'}
              </AppText>
            ) : null}
            {mine.length > 0 ? (
              <PaymentGroup
                label={mine.length === 1 ? 'Deine Zahlung' : 'Deine Zahlungen'}
              >
                {mine.map((p) => renderPayment(p, 'mine'))}
              </PaymentGroup>
            ) : null}
            {others.length > 0 ? (
              <PaymentGroup label={mine.length > 0 ? 'Andere' : undefined}>
                {others.map((p) =>
                  renderPayment(p, personal ? 'other' : 'default'),
                )}
              </PaymentGroup>
            ) : null}
            {doneList.length > 0 && openList.length > 0 ? (
              <PaymentGroup label="Erledigt">
                {doneList.map((p) => renderPayment(p, 'default'))}
              </PaymentGroup>
            ) : null}
            {allPaid ? (
              <View style={styles.group}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Erledigte Zahlungen anzeigen"
                  accessibilityState={{ expanded: doneExpanded }}
                  onPress={() => setDoneExpanded(!doneExpanded)}
                  style={styles.link}
                >
                  <AppText style={styles.linkText}>
                    {doneList.length}{' '}
                    {doneList.length === 1 ? 'Zahlung' : 'Zahlungen'} erledigt
                  </AppText>
                  <AppText style={styles.linkIcon}>
                    {doneExpanded ? '−' : '+'}
                  </AppText>
                </Pressable>
                {doneExpanded
                  ? doneList.map((p) => renderPayment(p, 'default'))
                  : null}
              </View>
            ) : null}
          </View>
        )}
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Endstände anzeigen"
            accessibilityState={{ expanded: expandedTableId === table.id }}
            onPress={() =>
              setExpandedTableId(expandedTableId === table.id ? null : table.id)
            }
            style={styles.link}
          >
            <AppText style={styles.linkText}>
              {table.isActive ? 'Noch offene Beträge' : 'Endstände'}
            </AppText>
            <AppText style={styles.linkIcon}>
              {expandedTableId === table.id ? '−' : '+'}
            </AppText>
          </Pressable>
          {expandedTableId === table.id
            ? players.map((player) => {
                const amount =
                  displayedBalances.find(
                    (balance) => balance.playerId === player.id,
                  )?.amount ?? 0;
                return (
                  <View key={player.id} style={styles.balanceRow}>
                    <AppText selectable style={styles.balanceName}>
                      {player.name}
                    </AppText>
                    <AppText selectable style={styles.balanceAmount}>
                      {amount > 0 ? '+' : ''}
                      {formatAmount(amount)}
                    </AppText>
                  </View>
                );
              })
            : null}
          {!table.isActive &&
          table.interimPayments?.some((p) => !p.voidedAt) ? (
            <View style={styles.interim}>
              <AppText style={styles.groupLabel}>
                Bereits während des Abends bezahlt
              </AppText>
              {table.interimPayments
                .filter((p) => !p.voidedAt)
                .map((p) => (
                  <AppText key={p.id} style={styles.subtitle}>
                    {getPlayerName(p.fromPlayerId)} →{' '}
                    {getPlayerName(p.toPlayerId)} · {formatAmount(p.amount)}
                  </AppText>
                ))}
            </View>
          ) : null}
          <LinkRow
            label="Tischstatistik"
            accessibilityLabel="Tischstatistik öffnen"
            onPress={() =>
              navigation.navigate('TableStatistics', {
                tableKey: `table:${table.id}`,
              })
            }
          />
          <LinkRow
            label="Änderungsverlauf"
            accessibilityLabel="Änderungsverlauf des Tisches"
            onPress={() => setHistoryVisible(true)}
          />
          {shared && tableAccess(table, actorId).canManage ? (
            <LinkRow
              label="Tischzugriffe verwalten"
              onPress={() =>
                navigation.navigate('TableInvitations', { tableId: table.id })
              }
            />
          ) : null}
        </View>
        {!!table.settlementRevisions?.length && (
          <StatPanel>
            <StatHeading>Frühere Abrechnungsversionen</StatHeading>
            {table.settlementRevisions.map((revision) => (
              <View key={revision.id} style={styles.stack}>
                <AppText>
                  {revision.actor.name} ·{' '}
                  {new Date(revision.occurredAt).toLocaleString('de-DE')}
                </AppText>
                {revision.settlements.map((payment) => (
                  <AppText key={payment.id}>
                    {getPlayerName(payment.fromPlayerId)} an{' '}
                    {getPlayerName(payment.toPlayerId)}:{' '}
                    {formatAmount(payment.amount)}
                    {revision.carriedPaymentIds.includes(payment.id)
                      ? ' · bestätigt übernommen'
                      : ''}
                  </AppText>
                ))}
              </View>
            ))}
          </StatPanel>
        )}
        <View style={styles.actions}>
          {closed ? (
            <>
              {/* Sending the result to the group is how the evening ends. */}
              <SettlementShare
                table={table}
                players={players}
                balances={balances}
                settlements={payments.map(({ payment, status }) => ({
                  ...payment,
                  isPaid: status.confirmed,
                }))}
                completedAt={archived?.completedAt ?? null}
                renderTrigger={(open) => (
                  <GoldButton
                    title="Abrechnung teilen"
                    icon={
                      <AppIcon
                        icon={Share2}
                        size="sm"
                        color={authColors.onGold}
                      />
                    }
                    onPress={open}
                  />
                )}
              />
              {activeGame ? (
                <AppButton
                  title="Aktuellen Tisch öffnen"
                  variant="secondary"
                  onPress={() => navigation.navigate('ActiveGame')}
                />
              ) : (
                <AppButton
                  title="Neuen Tisch starten"
                  variant="secondary"
                  onPress={startNewTable}
                />
              )}
            </>
          ) : activeGame ? (
            <GoldButton
              title="Aktuellen Tisch öffnen"
              onPress={() => navigation.navigate('ActiveGame')}
            />
          ) : (
            <GoldButton title="Neuen Tisch starten" onPress={startNewTable} />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zur Tischübersicht"
            onPress={openLobby}
            style={({ pressed }) => [
              styles.textButton,
              pressed && styles.pressed,
            ]}
          >
            <AppText style={styles.textButtonLabel}>Zur Tischübersicht</AppText>
          </Pressable>
        </View>
      </ScrollView>
      {historyVisible ? (
        <RoundHistoryModal
          table={table}
          rounds={rounds}
          players={players}
          onClose={() => setHistoryVisible(false)}
        />
      ) : null}
    </AuthBackground>
  );
}

function PaymentGroup({
  label,
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.group}>
      {label ? (
        <AppText accessibilityRole="header" style={styles.groupLabel}>
          {label}
        </AppText>
      ) : null}
      {children}
    </View>
  );
}

function LinkRow({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <AppText style={styles.linkText}>{label}</AppText>
      <AppIcon icon={ChevronRight} size="sm" color={authColors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  payments: { gap: authSpacing.lg },
  group: { gap: authSpacing.sm },
  groupLabel: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginLeft: 2,
    textTransform: 'uppercase',
  },
  history: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
    lineHeight: 18,
  },
  link: {
    alignItems: 'center',
    borderBottomColor: authColors.borderSoft,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: authSpacing.md,
    justifyContent: 'space-between',
    minHeight: 48,
  },
  linkText: {
    color: authColors.textPrimary,
    flex: 1,
    fontSize: authTypography.body,
  },
  linkIcon: {
    color: authColors.textSecondary,
    fontSize: authTypography.subhead,
  },
  interim: { gap: authSpacing.xs, paddingVertical: authSpacing.md },
  sectionTitle: {
    color: authColors.textPrimary,
    fontSize: authTypography.subhead,
    fontWeight: '700',
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(245,245,245,0.12)',
  },
  balanceName: { color: authColors.textPrimary, flex: 1 },
  balanceAmount: {
    color: authColors.goldHighlight,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  content: {
    gap: authSpacing.xl,
    paddingBottom: 120,
    paddingHorizontal: authSpacing.xl,
    paddingTop: authSpacing.xl,
  },
  subtitle: {
    color: authColors.textSecondary,
    fontSize: authTypography.body,
    lineHeight: 23,
  },
  stack: {
    gap: authSpacing.md,
  },
  actions: { gap: authSpacing.sm },
  textButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  textButtonLabel: {
    color: authColors.goldHighlight,
    fontSize: authTypography.body,
    fontWeight: '700',
  },
  pressed: { opacity: 0.8 },
  winner: {
    alignItems: 'center',
    backgroundColor: 'rgba(212,175,55,0.12)',
    borderColor: authColors.borderGold,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.md,
    paddingHorizontal: authSpacing.lg,
    paddingVertical: authSpacing.md,
  },
  winnerIcon: {
    alignItems: 'center',
    backgroundColor: authColors.selectedSurface,
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  winnerCopy: { flex: 1, minWidth: 0 },
  winnerName: {
    color: authColors.textPrimary,
    fontSize: authTypography.body,
    fontWeight: '800',
  },
  winnerMeta: {
    color: authColors.textMutedGreen,
    fontSize: authTypography.caption,
    marginTop: 2,
  },
  winnerAmount: {
    color: authColors.accentGreen,
    fontSize: authTypography.subhead,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  allPaid: {
    alignItems: 'center',
    backgroundColor: 'rgba(107,163,110,0.10)',
    borderColor: 'rgba(107,163,110,0.35)',
    borderRadius: 20,
    borderWidth: 1,
    gap: authSpacing.xs,
    paddingHorizontal: authSpacing.lg,
    paddingVertical: authSpacing.xl,
  },
  allPaidCheck: {
    alignItems: 'center',
    backgroundColor: authColors.accentGreen,
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    marginBottom: authSpacing.sm,
    width: 56,
  },
  allPaidTitle: {
    color: authColors.textPrimary,
    fontSize: authTypography.subtitle,
    fontWeight: '800',
  },
  allPaidText: {
    color: authColors.textMutedGreen,
    fontSize: authTypography.body,
  },
  progress: { gap: authSpacing.sm },
  progressTop: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: authSpacing.sm,
    justifyContent: 'space-between',
  },
  progressTitle: {
    color: authColors.textPrimary,
    fontSize: authTypography.body,
    fontWeight: '800',
  },
  progressMeta: {
    color: authColors.textMutedGreen,
    fontSize: authTypography.caption,
    fontVariant: ['tabular-nums'],
  },
  progressBar: { flexDirection: 'row', gap: authSpacing.xs },
  progressStep: {
    backgroundColor: 'rgba(245,245,245,0.12)',
    borderRadius: 4,
    flex: 1,
    height: 8,
  },
  progressStepDone: { backgroundColor: authColors.accentGreen },
  progressHint: {
    color: authColors.textSecondary,
    fontSize: authTypography.caption,
  },
});
