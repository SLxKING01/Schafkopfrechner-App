import { Plus, UserPlus, X } from 'lucide-react-native';
import {
  type ComponentRef,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { GoldButton } from '../../components/auth/GoldButton';
import { AnimalAvatar } from '../../components/game/AnimalAvatar';
import { FriendPickerSheet } from '../../components/game/FriendPickerSheet';
import { TableLimitLock } from '../../components/game/TableLimitLock';
import { TableSettingsEditor } from '../../components/game/TableSettingsEditor';
import { AppButton } from '../../components/ui/AppButton';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { Notice } from '../../components/ui/Notice';
import { PageHeader, RoundIconButton } from '../../components/ui/PageHeader';
import { PROFILE_ACCENTS } from '../../constants/profileCustomization';
import { useFriendProfiles } from '../../hooks/useFriendProfiles';
import { useOwnProfile } from '../../hooks/useOwnProfile';
import { appAlert } from '../../lib/appAlert';
import type { AppStackScreenProps } from '../../navigation/types';
import { createLocalPlayer } from '../../services/game/addPlayer';
import { inviteSeatedFriends } from '../../services/shared/inviteSeatedFriends';
import {
  openSharedTable,
  useSharedTableStatus,
} from '../../services/shared/sharedTables';
import { useAuthStore } from '../../store/authStore';
import { useGameStore } from '../../store/gameStore';
import {
  currentTableDefaults,
  initialTableSettings,
} from '../../store/tableDefaultsStore';
import { authColors as c, authTextStyles } from '../../theme';
import { formEntering, selectionEntering } from '../../theme/motion';
import { authControlSizes, authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import type {
  Player,
  TableSettings,
  WattenEntryMode,
  WattenSettings,
} from '../../types/game';
import type { AnimalAvatarId, FriendProfile } from '../../types/profile';
import {
  canStartAnotherTable,
  limitedTableIds,
  MAX_RUNNING_TABLES,
  runningTableLimitMessage,
} from '../../utils/runningTables';
import { WATTEN_PLAYER_COUNT } from '../../utils/watten';

type CreateTableScreenProps = AppStackScreenProps<'CreateTable'>;

type TablePlayer = Player & {
  accentColor: string;
  animalId: AnimalAvatarId;
  friendId?: string;
  isSelf?: boolean;
};

const maxSchafkopfPlayers = 5;
type GameMode = 'schafkopf' | 'watten';
const GAME_MODES: [GameMode, string][] = [
  ['schafkopf', 'Schafkopf'],
  ['watten', 'Watten'],
];
const ENTRY_MODES: [WattenEntryMode, string, string][] = [
  ['teams', 'Jedes Team', 'Jedes Team trägt an seinem Ende des Handys ein.'],
  ['single', 'Einer für beide', 'Eine Person trägt für beide Teams ein.'],
];

const manualAnimals: AnimalAvatarId[] = [
  'bear',
  'owl',
  'wolf',
  'deer',
  'raccoon',
  'rabbit',
  'boar',
  'fox',
];
const manualAccents = [
  '#B8923C',
  '#4B6478',
  '#A6524B',
  '#8B6742',
  '#3F6B48',
  '#6E5A8A',
];

/** Picks an avatar and colour that nobody at the table uses yet. */
function nextAppearance(players: TablePlayer[]) {
  const animal =
    manualAnimals.find((id) => !players.some((p) => p.animalId === id)) ??
    manualAnimals[players.length % manualAnimals.length];
  const accent =
    manualAccents.find(
      (color) => !players.some((p) => p.accentColor === color),
    ) ?? manualAccents[players.length % manualAccents.length];
  return { animalId: animal, accentColor: accent };
}

function todayName() {
  return `Tisch vom ${new Date().toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })}`;
}

export function CreateTableScreen({
  navigation,
  route,
}: CreateTableScreenProps) {
  const insets = useSafeAreaInsets();
  const playerInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const user = useAuthStore((state) => state.user);
  const currentTable = useGameStore((state) => state.currentTable);
  const activeGame = useGameStore((state) => state.activeGame);
  const archivedGameDays = useGameStore((state) => state.archivedGameDays);
  const sharedTables = useSharedTableStatus((state) =>
    state.tablesUserId === user?.id ? state.tables : null,
  );
  const { profile, displayName } = useOwnProfile();
  const { accounts, error: friendsError } = useFriendProfiles();
  const userId = user?.id;
  const friendProfiles = useMemo(
    () => (userId ? accounts.filter((a) => a.id !== userId) : []),
    [accounts, userId],
  );
  const templateId = route?.params?.templateTableId;
  const template = useMemo(() => {
    if (!templateId) return null;
    const state = useGameStore.getState();
    const day = state.archivedGameDays.find((d) => d.table.id === templateId);
    if (day) return { players: day.players, settings: day.table.settings };
    if (state.currentTable?.id === templateId)
      return {
        players: state.players,
        settings: state.currentTable.settings,
      };
    return null;
  }, [templateId]);

  // Coming from the Watten card (or a Watten template) the game is fixed.
  const [wattenOnly] = useState(
    () => route?.params?.mode === 'watten' || !!template?.settings.watten,
  );
  const [gameMode, setGameMode] = useState<GameMode>(
    wattenOnly ? 'watten' : 'schafkopf',
  );
  const watten = gameMode === 'watten';
  const settlements = useGameStore((state) => state.settlements);
  // Each game has its own limit.
  const runningCount = useMemo(
    () =>
      limitedTableIds(
        { currentTable, activeGame, archivedGameDays, settlements },
        sharedTables ?? [],
        gameMode,
      ).size,
    [
      activeGame,
      archivedGameDays,
      currentTable,
      gameMode,
      settlements,
      sharedTables,
    ],
  );
  const limitReached = runningCount >= MAX_RUNNING_TABLES;
  const limitMessage = runningTableLimitMessage(gameMode);
  const maxPlayers = watten ? WATTEN_PLAYER_COUNT : maxSchafkopfPlayers;
  const [tableName, setTableName] = useState(todayName);
  const [playerName, setPlayerName] = useState('');
  const [players, setPlayers] = useState<TablePlayer[]>(() => {
    const self: TablePlayer = {
      ...createLocalPlayer(displayName),
      accentColor: PROFILE_ACCENTS[profile?.accentId ?? 'forestGreen'],
      animalId: profile?.animalId ?? 'fox',
      isSelf: true,
      ...(user?.id ? { userId: user.id } : { guestSelf: true }),
    };
    const list: TablePlayer[] = [self];
    for (const player of template?.players ?? []) {
      const isSelf = user?.id
        ? player.userId === user.id
        : player.name.trim().toLowerCase() === displayName.trim().toLowerCase();
      if (isSelf || list.length >= maxSchafkopfPlayers) continue;
      list.push({
        ...createLocalPlayer(player.name),
        ...(player.userId
          ? { userId: player.userId, isLocal: player.isLocal }
          : {}),
        ...nextAppearance(list),
      });
    }
    return list;
  });
  const [friendPickerVisible, setFriendPickerVisible] = useState(false);
  // Copy → that table's rules; new table → the saved defaults (#87).
  const [initial] = useState(() =>
    initialTableSettings(template?.settings, currentTableDefaults()),
  );
  const [tableSettings, setTableSettings] = useState<TableSettings>(
    initial.schafkopf,
  );
  // Watten rules live apart, so switching the game keeps both drafts.
  const [wattenSettings, setWattenSettings] = useState<WattenSettings>(
    initial.watten,
  );
  const editorSettings = useMemo(
    () =>
      watten ? { ...tableSettings, watten: wattenSettings } : tableSettings,
    [tableSettings, watten, wattenSettings],
  );
  const changeSettings = useCallback(
    ({ watten: nextWatten, ...settings }: TableSettings) => {
      if (nextWatten) setWattenSettings(nextWatten);
      else setTableSettings(settings);
    },
    [],
  );
  const [focusedInput, setFocusedInput] = useState<'table' | 'player' | null>(
    null,
  );
  const [error, setError] = useState('');
  const createTable = useGameStore((state) => state.createTable);

  const hasReachedMaxPlayers = players.length >= maxPlayers;
  const canAddPlayer = playerName.trim().length > 0 && !hasReachedMaxPlayers;
  const canCreateTable =
    !limitReached &&
    tableName.trim().length > 0 &&
    (watten ? players.length === WATTEN_PLAYER_COUNT : players.length >= 2);
  const selectedFriendIds = useMemo(
    () =>
      players
        .map((player) => player.friendId)
        .filter((friendId): friendId is string => Boolean(friendId)),
    [players],
  );

  function addPlayer() {
    const nextName = playerName.trim();
    if (!nextName || hasReachedMaxPlayers) return;
    if (
      players.some(
        (player) => player.name.trim().toLowerCase() === nextName.toLowerCase(),
      )
    ) {
      setError(`${nextName} sitzt schon am Tisch.`);
      return;
    }
    setError('');
    setPlayers((current) => [
      ...current,
      { ...createLocalPlayer(nextName), ...nextAppearance(current) },
    ]);
    setPlayerName('');
    playerInputRef.current?.focus();
  }

  const toggleFriend = useCallback(
    (friend: FriendProfile) => {
      setPlayers((current) => {
        const existing = current.find(
          (player) => player.friendId === friend.id,
        );
        if (existing) return current.filter((p) => p.id !== existing.id);
        const existsByName = current.some(
          (player) =>
            player.name.trim().toLowerCase() ===
            friend.username.trim().toLowerCase(),
        );
        if (existsByName || current.length >= maxPlayers) return current;
        return [
          ...current,
          {
            ...createLocalPlayer(friend.username),
            accentColor: friend.accentColor,
            animalId: friend.avatarId,
            friendId: friend.id,
          },
        ];
      });
    },
    [maxPlayers],
  );

  function removePlayer(id: string) {
    setPlayers((current) => current.filter((player) => player.id !== id));
  }

  async function startGame() {
    setError('');
    const didCreate = await createTable(
      tableName,
      players.map(({ isSelf: _self, ...player }) => player),
      editorSettings,
    );
    if (!didCreate) {
      setError(
        !canStartAnotherTable(
          useGameStore.getState(),
          sharedTables ?? [],
          gameMode,
        )
          ? limitMessage
          : watten
            ? 'Bitte gib einen Tischnamen ein und setze genau vier Spieler an den Tisch.'
            : 'Bitte gib einen Tischnamen ein und setze mindestens zwei Spieler an den Tisch.',
      );
      return;
    }
    navigation.replace(watten ? 'WattenGame' : 'ActiveGame');
    const actor = user?.id;
    const tableId = useGameStore.getState().currentTable?.id;
    const seats = players.flatMap((player) =>
      player.friendId
        ? [
            {
              playerId: player.id,
              friendId: player.friendId,
              name: player.name,
            },
          ]
        : [],
    );
    if (actor && tableId && seats.length)
      void inviteSeatedFriends(actor, tableId, seats).then((failed) => {
        if (failed.length && useAuthStore.getState().user?.id === actor)
          appAlert(
            'Einladung nicht verschickt',
            `${failed.join(', ')} ${failed.length === 1 ? 'hat' : 'haben'} keine Einladung bekommen. Erneut senden unter „Freunde einladen“.`,
          );
      });
  }

  function closeCreateTable() {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate('AppTabs', { screen: 'GameLobby' });
  }

  return (
    <AuthBackground>
      <KeyboardAvoidingView
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : Platform.OS === 'android'
              ? 'height'
              : undefined
        }
        style={styles.keyboardRoot}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <PageHeader
            title="Neuer Tisch"
            subtitle={
              template ? 'Mit Spielern und Tarifen als Vorlage' : undefined
            }
            action={
              <RoundIconButton
                accessibilityLabel="Neuer Tisch schließen"
                onPress={closeCreateTable}
              >
                <AppIcon icon={X} weight="strong" color={c.goldHighlight} />
              </RoundIconButton>
            }
          />

          {limitReached ? (
            <TableLimitLock
              game={gameMode}
              onOpenTable={(isWatten) =>
                navigation.navigate(isWatten ? 'WattenGame' : 'ActiveGame')
              }
              onOpenSettlement={(tableId) =>
                navigation.navigate('Settlement', { tableId })
              }
              onOpenShared={(tableId) =>
                void openSharedTable(tableId)
                  .then(() => {
                    const state = useGameStore.getState();
                    if (state.activeGame && state.currentTable?.id === tableId)
                      navigation.navigate(
                        state.currentTable.watten ? 'WattenGame' : 'ActiveGame',
                      );
                    else navigation.navigate('Settlement', { tableId });
                  })
                  .catch((reason: Error) =>
                    appAlert('Tisch nicht geöffnet', reason.message),
                  )
              }
            />
          ) : (
            <>
              <Animated.View entering={formEntering} style={styles.card}>
                {wattenOnly ? null : (
                  <View style={styles.fieldGroup}>
                    <AppText style={styles.label}>Spiel</AppText>
                    <View style={styles.modes}>
                      {GAME_MODES.map(([id, label]) => (
                        <Pressable
                          key={id}
                          accessibilityRole="radio"
                          accessibilityLabel={label}
                          accessibilityState={{ checked: gameMode === id }}
                          onPress={() => {
                            setGameMode(id);
                            setError('');
                          }}
                          style={[
                            styles.mode,
                            gameMode === id && styles.modeActive,
                          ]}
                        >
                          <AppText
                            style={[
                              styles.modeText,
                              gameMode === id && styles.modeTextActive,
                            ]}
                          >
                            {label}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
                <View style={styles.fieldGroup}>
                  <AppText style={styles.label}>Tischname</AppText>
                  <TextInput
                    accessibilityLabel="Tischname"
                    autoCapitalize="words"
                    keyboardAppearance="dark"
                    onBlur={() => setFocusedInput(null)}
                    onChangeText={setTableName}
                    onFocus={() => setFocusedInput('table')}
                    placeholder="z. B. Freitag Stammtisch"
                    placeholderTextColor={c.textSecondary}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => playerInputRef.current?.focus()}
                    selectionColor={c.gold}
                    style={[
                      styles.input,
                      focusedInput === 'table' && styles.inputFocused,
                    ]}
                    value={tableName}
                  />
                </View>

                <View style={styles.playerHeader}>
                  <AppText style={styles.sectionTitle}>Spieler</AppText>
                  <AppText style={styles.playerCount}>
                    {players.length} / {maxPlayers}
                  </AppText>
                </View>

                <View style={styles.addPlayerRow}>
                  <TextInput
                    ref={playerInputRef}
                    accessibilityLabel="Spielername"
                    autoCapitalize="words"
                    editable={!hasReachedMaxPlayers}
                    keyboardAppearance="dark"
                    onBlur={() => setFocusedInput(null)}
                    onChangeText={(value) => {
                      setPlayerName(value);
                      if (error) setError('');
                    }}
                    onFocus={() => setFocusedInput('player')}
                    onSubmitEditing={canAddPlayer ? addPlayer : undefined}
                    placeholder={
                      hasReachedMaxPlayers ? 'Tisch ist voll' : 'Spielername'
                    }
                    placeholderTextColor={c.textSecondary}
                    returnKeyType="next"
                    submitBehavior="submit"
                    selectionColor={c.gold}
                    style={[
                      styles.input,
                      styles.playerInput,
                      focusedInput === 'player' && styles.inputFocused,
                    ]}
                    value={playerName}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Spielplatz am Tisch hinzufügen"
                    accessibilityState={{ disabled: !canAddPlayer }}
                    disabled={!canAddPlayer}
                    onPress={addPlayer}
                    style={({ pressed }) => [
                      styles.addButton,
                      !canAddPlayer && styles.disabled,
                      pressed && canAddPlayer && styles.pressed,
                    ]}
                  >
                    <AppIcon
                      icon={Plus}
                      size="sm"
                      weight="strong"
                      color={c.goldHighlight}
                    />
                    <AppText style={styles.addButtonText}>Hinzufügen</AppText>
                  </Pressable>
                </View>

                {user?.id ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Freunde hinzufügen"
                    onPress={() => setFriendPickerVisible(true)}
                    style={({ pressed }) => [
                      styles.friendsButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <AppIcon
                      icon={UserPlus}
                      size="sm"
                      color={c.goldHighlight}
                    />
                    <AppText style={styles.friendsButtonText}>
                      Freunde hinzufügen
                    </AppText>
                  </Pressable>
                ) : null}

                <View style={styles.playerChips}>
                  {players.map((player) => (
                    <Animated.View key={player.id} entering={selectionEntering}>
                      <PlayerPill
                        player={player}
                        onRemove={
                          player.isSelf
                            ? undefined
                            : () => removePlayer(player.id)
                        }
                      />
                    </Animated.View>
                  ))}
                </View>
                {watten && players.length !== WATTEN_PLAYER_COUNT ? (
                  <AppText style={styles.hint}>
                    Watten spielen genau vier Spieler, zwei gegen zwei.
                  </AppText>
                ) : !watten && players.length < 2 ? (
                  <AppText style={styles.hint}>
                    Ab zwei Spielern kann es losgehen.
                  </AppText>
                ) : null}
                {error ? <Notice>{error}</Notice> : null}
                {friendsError && user?.id ? (
                  <Notice>{friendsError}</Notice>
                ) : null}
              </Animated.View>

              <Animated.View entering={formEntering} style={styles.card}>
                <AppText style={styles.sectionTitle}>Regeln & Tarife</AppText>
                {watten ? (
                  <View style={styles.fieldGroup}>
                    <AppText style={styles.label}>
                      Wer trägt die Punkte ein?
                    </AppText>
                    <View style={styles.modes} accessibilityRole="radiogroup">
                      {ENTRY_MODES.map(([id, label]) => {
                        const checked =
                          (wattenSettings.entry ?? 'teams') === id;
                        return (
                          <Pressable
                            key={id}
                            accessibilityRole="radio"
                            accessibilityLabel={label}
                            accessibilityState={{ checked }}
                            onPress={() =>
                              setWattenSettings((current) => ({
                                ...current,
                                entry: id,
                              }))
                            }
                            style={[styles.mode, checked && styles.modeActive]}
                          >
                            <AppText
                              style={[
                                styles.modeText,
                                checked && styles.modeTextActive,
                              ]}
                            >
                              {label}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    <AppText style={styles.hint}>
                      {
                        ENTRY_MODES.find(
                          ([id]) => id === (wattenSettings.entry ?? 'teams'),
                        )?.[2]
                      }{' '}
                      Im Tisch-Menü lässt sich das jederzeit umstellen.
                    </AppText>
                  </View>
                ) : null}
                <TableSettingsEditor
                  settings={editorSettings}
                  onChange={changeSettings}
                />
              </Animated.View>

              <AppText style={styles.hint}>
                {activeGame
                  ? `Der laufende Tisch bleibt unter „Tische“ erhalten. Bis zu ${MAX_RUNNING_TABLES} Tische je Spiel können gleichzeitig laufen.`
                  : `Bis zu ${MAX_RUNNING_TABLES} Tische je Spiel können gleichzeitig laufen.`}
              </AppText>
            </>
          )}
        </ScrollView>

        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, authSpacing.md) },
          ]}
        >
          <View style={styles.bottomButtons}>
            <AppButton
              title={limitReached ? 'Zurück' : 'Abbrechen'}
              variant="secondary"
              onPress={closeCreateTable}
              style={styles.cancel}
            />
            {limitReached ? null : (
              <GoldButton
                title="Tisch starten"
                disabled={!canCreateTable}
                onPress={() => void startGame()}
                style={styles.start}
              />
            )}
          </View>
        </View>
      </KeyboardAvoidingView>

      <FriendPickerSheet
        visible={friendPickerVisible}
        onClose={() => setFriendPickerVisible(false)}
        onToggleFriend={toggleFriend}
        friends={friendProfiles}
        selectedFriendIds={selectedFriendIds}
        maxPlayersReached={hasReachedMaxPlayers}
      />
    </AuthBackground>
  );
}

function PlayerPill({
  player,
  onRemove,
}: {
  player: TablePlayer;
  onRemove?: () => void;
}) {
  const label = player.isSelf ? `${player.name} (du)` : player.name;
  return (
    <View style={styles.playerPill}>
      <AnimalAvatar
        accentColor={player.accentColor}
        animalId={player.animalId}
        size={30}
      />
      <Text numberOfLines={1} style={styles.playerName}>
        {label}
      </Text>
      {onRemove ? (
        <Pressable
          accessibilityLabel={`${player.name} entfernen`}
          accessibilityRole="button"
          hitSlop={8}
          onPress={onRemove}
          style={({ pressed }) => [
            styles.removeButton,
            pressed && styles.pressed,
          ]}
        >
          <AppIcon icon={X} size="xs" weight="strong" color={c.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  keyboardRoot: { flex: 1 },
  content: {
    gap: authSpacing.lg,
    paddingBottom: authSpacing.xl,
    paddingHorizontal: authSpacing.xl,
  },
  card: {
    backgroundColor: c.surfaceElevated,
    borderColor: c.borderSoft,
    borderRadius: authRadius.lg,
    borderWidth: 1,
    gap: authSpacing.md,
    padding: authSpacing.lg,
  },
  fieldGroup: { gap: authSpacing.sm },
  label: {
    ...authTextStyles.caption,
    color: c.textMutedGreen,
    fontWeight: '700',
  },
  input: {
    backgroundColor: c.inputFill,
    borderColor: c.inputBorder,
    borderRadius: authRadius.sm,
    borderWidth: 1,
    color: c.textPrimary,
    fontSize: authTypography.body,
    fontWeight: '600',
    minHeight: authControlSizes.field,
    paddingHorizontal: authSpacing.md,
  },
  inputFocused: { borderColor: c.inputFocused },
  playerHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: authSpacing.xs,
  },
  sectionTitle: {
    ...authTextStyles.subhead,
    color: c.textPrimary,
    fontWeight: '700',
  },
  playerCount: { ...authTextStyles.caption, color: c.textSecondary },
  addPlayerRow: { flexDirection: 'row', gap: authSpacing.sm },
  playerInput: { flex: 1, minWidth: 0 },
  addButton: {
    alignItems: 'center',
    borderColor: c.borderGold,
    borderRadius: authRadius.sm,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 0,
    gap: 4,
    minHeight: authControlSizes.field,
    paddingHorizontal: authSpacing.md,
  },
  addButtonText: {
    color: c.goldHighlight,
    fontSize: authTypography.label,
    fontWeight: '700',
  },
  friendsButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: authSpacing.sm,
    minHeight: authControlSizes.touch,
  },
  friendsButtonText: {
    color: c.goldHighlight,
    fontSize: authTypography.label,
    fontWeight: '700',
  },
  playerChips: { flexDirection: 'row', flexWrap: 'wrap', gap: authSpacing.sm },
  playerPill: {
    alignItems: 'center',
    backgroundColor: c.control,
    borderColor: c.controlBorder,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.sm,
    maxWidth: 240,
    minHeight: 40,
    paddingLeft: 5,
    paddingRight: authSpacing.md,
  },
  playerName: {
    color: c.textPrimary,
    flexShrink: 1,
    fontSize: authTypography.label,
    fontWeight: '600',
  },
  removeButton: { marginLeft: 2, padding: 2 },
  hint: { ...authTextStyles.caption, color: c.textSecondary },
  modes: { flexDirection: 'row', gap: authSpacing.sm },
  mode: {
    alignItems: 'center',
    borderColor: c.borderSoft,
    borderRadius: authRadius.md,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: authControlSizes.touch,
  },
  modeActive: {
    backgroundColor: c.selectedSurface,
    borderColor: c.goldHighlight,
  },
  modeText: { color: c.textSecondary, fontSize: authTypography.label },
  modeTextActive: { color: c.goldHighlight, fontWeight: '700' },
  bottomBar: {
    backgroundColor: c.background,
    borderTopColor: c.borderSoft,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: authSpacing.sm,
    paddingHorizontal: authSpacing.xl,
    paddingTop: authSpacing.md,
  },
  bottomButtons: { flexDirection: 'row', gap: authSpacing.md },
  cancel: { flex: 1, minHeight: 56 },
  start: { flex: 2 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
});
