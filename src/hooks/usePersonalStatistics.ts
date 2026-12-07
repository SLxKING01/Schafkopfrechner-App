import { useMemo } from 'react';

import { useAuthStore } from '../store/authStore';
import { dashboardPersonal } from '../utils/dashboardPersonal';
import type { StatisticsRound } from '../utils/statistics';
import { useGameOverview } from './useGameOverview';
import { useOverviewNavigation } from './useOverviewNavigation';

export const statisticsPeriods = [
  { id: 'month', label: '30 Tage', title: 'Letzte 30 Tage' },
  { id: 'all', label: 'Gesamter Zeitraum', title: 'Gesamter Zeitraum' },
] as const;

export type StatisticsPeriod = (typeof statisticsPeriods)[number]['id'];

/** The signed-in player's (or guest's) own games in the chosen period. */
export function usePersonalStatistics(period: StatisticsPeriod) {
  const userId = useAuthStore((s) => s.user?.id);
  const overview = useGameOverview();
  const { openStatisticsRound } = useOverviewNavigation();
  const tables = overview.statisticsTables;
  const personal = useMemo(
    () => dashboardPersonal(tables, userId),
    [tables, userId],
  );
  const since = new Date(overview.asOf);
  since.setDate(since.getDate() - 29);
  const cutoff = since.getTime();
  const entries = useMemo(
    () =>
      personal.entries.filter(
        ({ round }) =>
          period === 'all' || Date.parse(round.createdAt) >= cutoff,
      ),
    [cutoff, period, personal.entries],
  );
  function openRound(round: StatisticsRound) {
    const source = tables.find((item) => item.id === round.tableKey);
    if (source) openStatisticsRound(source, round);
  }
  return { userId, tables, personal, entries, openRound };
}
