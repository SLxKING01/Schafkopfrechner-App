import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';

import { listTableInvitations } from '../services/shared/tableInvitations';
import { useAuthStore } from '../store/authStore';
import type { TableInvitation } from '../types/tableInvitation';

/** Open invitations to the signed-in account, refreshed whenever the screen gains focus. */
export function useReceivedInvitations(): TableInvitation[] {
  const userId = useAuthStore((state) => state.user?.id);
  const [received, setReceived] = useState<TableInvitation[]>([]);
  useFocusEffect(
    useCallback(() => {
      setReceived([]);
      if (!userId) return;
      let cancelled = false;
      listTableInvitations(userId)
        .then((state) => {
          if (!cancelled && useAuthStore.getState().user?.id === userId)
            setReceived(
              state.invitations.filter(
                (invitation) =>
                  invitation.available && invitation.recipient.id === userId,
              ),
            );
        })
        // Only a hint; the invitations page shows load errors.
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [userId]),
  );
  return received;
}
