import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useRef, useState } from 'react';

import { appAlert } from '../lib/appAlert';
import type { AppStackParamList } from '../navigation/types';
import { openSharedTable } from '../services/shared/sharedTables';
import { useGameStore } from '../store/gameStore';
import { isWattenTable } from '../utils/tableMode';

/**
 * Loads a shared table from the server, then opens it. `openingId` names the
 * table being loaded, so its row can show that something is happening.
 */
export function useOpenSharedTable(
  navigation: Pick<
    NativeStackNavigationProp<AppStackParamList>,
    'isFocused' | 'navigate'
  >,
) {
  const [openingId, setOpeningId] = useState<string | null>(null);
  const busy = useRef(false);

  const openShared = useCallback(
    async (tableId: string) => {
      if (busy.current) return;
      busy.current = true;
      setOpeningId(tableId);
      try {
        await openSharedTable(tableId);
        // Whoever went elsewhere in the meantime is not pulled back.
        if (!navigation.isFocused()) return;
        const { activeGame, currentTable } = useGameStore.getState();
        if (activeGame && currentTable?.id === tableId)
          navigation.navigate(
            isWattenTable(currentTable) ? 'WattenGame' : 'ActiveGame',
          );
        else navigation.navigate('Settlement', { tableId });
      } catch (reason) {
        appAlert(
          'Tisch nicht geöffnet',
          reason instanceof Error
            ? reason.message
            : 'Bitte versuch es noch einmal.',
        );
      } finally {
        busy.current = false;
        setOpeningId(null);
      }
    },
    [navigation],
  );

  return { openingId, openShared };
}
