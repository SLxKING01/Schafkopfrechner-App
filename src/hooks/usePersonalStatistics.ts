import { useMemo } from 'react';

import { useAuthStore } from '../store/authStore';
import { dashboardPersonal } from '../utils/dashboardPersonal';
import type {
  StatisticsEntry,
  StatisticsMode,
  StatisticsRound,
} from '../utils/statistics';
import { isWattenRound } from '../utils/wattenStatistics';
import { useGameOverview } from './useGameOverview';
import { useOverviewNavigation } from './useOverviewNavigation';

export const statisticsPeriods = [
  { id: 'month', label: '30 Tage', title: 'Letzte 30 Tage' },
  { id: 'all', label: 'Gesamter Zeitraum', title: 'Gesamter Zeitraum' },
] as const;

export type StatisticsPeriod = (typeof statisticsPeriods)[number]['id'];

export const statisticsGames = [
  { id: 'schafkopf', label: 'Schafkopf' },
  { id: 'watten', label: 'Watten' },
] as const satisfies readonly { id: StatisticsMode; label: string }[];

/**
 * The signed-in player's (or guest's) own games in the chosen period, of one
 * game only: Schafkopf figures never count Watten Partien and vice versa.
 */
export function usePersonalStatistics(
  period: StatisticsPeriod,
  game: StatisticsMode = 'schafkopf',
) {
  const userId = useAuthStore((s) => s.user?.id);
  const overview = useGameOverview(game);
  const { openStatisticsRound } = useOverviewNavigation();
  const tables = overview.statisticsTables;
  const personal = useMemo(
    () => dashboardPersonal(tables, userId),
    [tables, userId],
  );
  const since = new Date(overview.asOf);
  since.setDate(since.getDate() - 29);
  const cutoff = since.getTime();
  /** All of the player's games of each kind, regardless of the period. */
  const counts = useMemo(() => {
    const watten = personal.entries.filter(({ round }) =>
      isWattenRound(round),
    ).length;
    return { schafkopf: personal.entries.length - watten, watten };
  }, [personal.entries]);
  /** Each game's entries in the period. */
  const byGame = useMemo(() => {
    const out: Record<StatisticsMode, StatisticsEntry[]> = {
      schafkopf: [],
      watten: [],
    };
    for (const entry of personal.entries)
      if (period === 'all' || Date.parse(entry.round.createdAt) >= cutoff)
        out[isWattenRound(entry.round) ? 'watten' : 'schafkopf'].push(entry);
    return out;
  }, [cutoff, period, personal.entries]);
  const entries = byGame[game];
  function openRound(round: StatisticsRound) {
    const source = tables.find((item) => item.id === round.tableKey);
    if (source) openStatisticsRound(source, round);
  }
  return { userId, tables, personal, counts, byGame, entries, openRound };
}
