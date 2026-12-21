import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { appAlert } from '../lib/appAlert';
import type { AppStackParamList } from '../navigation/types';
import { openSharedTable } from '../services/shared/sharedTables';
import { useGameModeStore } from '../store/gameModeStore';
import { useGameStore } from '../store/gameStore';
import type { OverviewTarget } from '../utils/gameOverview';
import type { StatisticsRound, StatisticsTable } from '../utils/statistics';
import { isWattenTable } from '../utils/tableMode';

export function useOverviewNavigation() {
  const navigation =
    useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  // Opening a parked table parks the open one in its place.
  const resume = (tableId: string, roundId?: string) => {
    if (useGameStore.getState().resumeTable(tableId))
      navigation.navigate('ActiveGame', roundId ? { roundId } : undefined);
    else navigation.navigate('AppTabs', { screen: 'GameLobby' });
  };
  return {
    /** Back to the start screen with the mode selection. */
    openModes: () => navigation.popTo('ModeSelect'),
    openProfile: () => navigation.navigate('AppTabs', { screen: 'Profile' }),
    openTableStatistics: (tableKey: string) =>
      navigation.navigate('TableStatistics', { tableKey }),
    openStatisticsGameType: (gameType: string, period: 'month' | 'all') =>
      navigation.navigate('StatisticsGameType', { gameType, period }),
    openStatisticsPositions: (period: 'month' | 'all') =>
      navigation.navigate('StatisticsPositions', { period }),
    openStatisticsRound: (table: StatisticsTable, round: StatisticsRound) => {
      if (table.target.kind === 'active')
        navigation.navigate('ActiveGame', { roundId: round.id });
      else if (table.target.kind === 'running')
        resume(table.target.tableId, round.id);
      else if (table.target.kind === 'exited')
        navigation.navigate('PersonalSettlements');
      else if (table.target.kind === 'archive')
        navigation.navigate('Settlement', {
          tableId: table.target.tableId,
          roundId: round.id,
        });
      else
        navigation.navigate('MatchDayDetails', {
          matchDayId: table.target.matchDayId,
        });
    },
    openTarget: (target: OverviewTarget) => {
      if (target.kind === 'active') navigation.navigate('ActiveGame');
      else if (target.kind === 'running') resume(target.tableId);
      else if (target.kind === 'exited')
        navigation.navigate('PersonalSettlements');
      else if (target.kind === 'archive')
        navigation.navigate('Settlement', { tableId: target.tableId });
      else
        navigation.navigate('MatchDayDetails', {
          matchDayId: target.matchDayId,
        });
    },
    /** A shared table known only from the server: load it, then open it. */
    openShared: (tableId: string) =>
      void openSharedTable(tableId)
        .then(() => {
          const state = useGameStore.getState();
          if (!state.activeGame || state.currentTable?.id !== tableId)
            navigation.navigate('Settlement', { tableId });
          else
            navigation.navigate(
              isWattenTable(state.currentTable) ? 'WattenGame' : 'ActiveGame',
            );
        })
        .catch((reason: Error) =>
          appAlert('Tisch nicht geöffnet', reason.message),
        ),
    openTables: () => navigation.navigate('AppTabs', { screen: 'GameLobby' }),
    openStatistics: () =>
      navigation.navigate('AppTabs', { screen: 'Statistics' }),
    /** A new table of the game chosen on the start screen. */
    createTable: () =>
      useGameModeStore.getState().game === 'watten'
        ? navigation.navigate('CreateTable', { mode: 'watten' })
        : navigation.navigate('CreateTable'),
    openInvitations: () => navigation.navigate('TableInvitations'),
  };
}
