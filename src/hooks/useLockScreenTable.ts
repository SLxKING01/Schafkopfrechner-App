import { requireOptionalNativeModule } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useMemo, useRef } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import {
  type LockScreenSummary,
  lockScreenSummary,
  lockScreenTapURL,
  sameLockScreenSummary,
} from '../utils/lockScreenSummary';
import type { LockScreenProps } from '../widgets/lockScreenTheme';
import { lockScreenTheme } from '../widgets/lockScreenTheme';
import { useAccountProfiles } from './useAccountProfiles';

const NOTIFICATION_ID = 'running-table';

/** Live Activities and custom notifications need a native build with expo-widgets. */
export function lockScreenSupported() {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient)
    return false;
  return !!requireOptionalNativeModule('ExpoWidgets');
}

let permissionAsked = false;
async function notificationsAllowed() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (await PermissionsAndroid.check(permission)) return true;
  // Ask once per app start, when the first table runs; a "no" is respected.
  if (permissionAsked) return false;
  permissionAsked = true;
  return (
    (await PermissionsAndroid.request(permission)) ===
    PermissionsAndroid.RESULTS.GRANTED
  );
}

/** The activity this app run started; its tap target cannot be changed. */
let started: { id: string; url: string | undefined } | null = null;

async function showOnIOS(props: LockScreenProps | null) {
  const { default: activity } = await import('../widgets/TableLiveActivity');
  const [first, ...extra] = activity.getInstances();
  let running: typeof first | undefined = first;
  // Only one table runs at a time; leftovers (e.g. after a crash) go away.
  await Promise.all(extra.map((instance) => instance.end('immediate')));
  const url = props ? lockScreenTapURL(props) : undefined;
  // One from an earlier app run, or one for the other game, gets the right
  // tap target by starting anew.
  if (
    running &&
    (!props || running.getId() !== started?.id || started.url !== url)
  ) {
    await running.end('immediate');
    running = undefined;
  }
  if (!props) {
    started = null;
    return;
  }
  if (running) await running.update(props);
  else started = { id: activity.start(props, url).getId(), url };
}

async function showOnAndroid(props: LockScreenProps | null) {
  const { default: notification } =
    await import('../widgets/TableNotification');
  if (!props) {
    await notification.cancelAll();
    return;
  }
  if (!(await notificationsAllowed())) return;
  // Posting with the same id replaces the notification in place.
  await notification.post(props, {
    id: NOTIFICATION_ID,
    ongoing: true,
    alertOnlyOnce: true,
    title: props.tableName,
    text: props.detail,
    color: lockScreenTheme.gold,
    url: lockScreenTapURL(props),
  });
}

/**
 * Shows the running table on the lock screen: a Live Activity on iOS, an
 * ongoing notification on Android. It appears while a table runs, follows
 * every saved round and disappears when the evening ends or the table is left.
 */
export function useLockScreenTable() {
  const supported = useMemo(() => lockScreenSupported(), []);
  const userId = useAuthStore((state) => state.user?.id);
  const hydrated = useGameStore((state) => state.hydrated);
  const activeGame = useGameStore((state) => state.activeGame);
  const currentTable = useGameStore((state) => state.currentTable);
  const players = useGameStore((state) => state.players);
  const rounds = useGameStore((state) => state.rounds);
  const balances = useGameStore((state) => state.balances);
  const profiles = useAccountProfiles(
    supported ? players.flatMap((p) => (p.userId ? [p.userId] : [])) : [],
  );
  const displayNames = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(profiles).map(([id, card]) => [id, card.displayName]),
      ),
    [profiles],
  );
  const summary = useMemo(
    () =>
      supported
        ? lockScreenSummary(
            { activeGame, currentTable, players, rounds, balances },
            userId,
            displayNames,
          )
        : null,
    [
      supported,
      activeGame,
      currentTable,
      players,
      rounds,
      balances,
      userId,
      displayNames,
    ],
  );

  const shown = useRef<LockScreenSummary | null | undefined>(undefined);
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    // Before the saved game is loaded, "no table" would end a valid activity.
    if (!supported || !hydrated) return;
    // undefined = not synced yet: an activity left from a previous launch
    // is updated or ended on the first pass.
    if (
      shown.current !== undefined &&
      sameLockScreenSummary(shown.current, summary)
    )
      return;
    shown.current = summary;
    const props = summary ? { ...summary, theme: lockScreenTheme } : null;
    // One native call at a time, in order, so a fast undo cannot overtake.
    queue.current = queue.current
      .then(() =>
        Platform.OS === 'ios' ? showOnIOS(props) : showOnAndroid(props),
      )
      .catch((error: unknown) =>
        console.warn('Sperrbildschirm-Anzeige nicht aktualisiert.', error),
      );
  }, [supported, hydrated, summary]);
}
