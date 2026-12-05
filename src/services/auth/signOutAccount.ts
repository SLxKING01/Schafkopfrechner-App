import { useAuthStore } from '../../store/authStore';
import { resetFriendsSession } from '../../store/friendsStore';
import { useGameStore } from '../../store/gameStore';
import { useProfileStore } from '../../store/profileStore';
import { resetLocalGameData } from '../sync/resetLocalGameData';
import { localDataBackedUp, syncGameState } from '../sync/syncGameState';

/**
 * Before signing out: whether all local game data of the signed-in account is
 * in its cloud backup. Tries one sync first when the backup is behind.
 */
export async function localDataSafeForSignOut() {
  const actor = useAuthStore.getState().user?.id;
  if (!actor) return true;
  if (localDataBackedUp(actor)) return true;
  if (!useGameStore.getState().currentTable?.shared)
    await syncGameState().catch(() => undefined);
  return localDataBackedUp(actor);
}

/**
 * Signs out and removes the account's tables, players and profile from this
 * device, so the next account starts empty. Guest data is never removed here.
 */
export async function signOutAccount() {
  const actor = useAuthStore.getState().user?.id;
  const result = await useAuthStore.getState().signOut();
  if (result.error || !actor) return result;
  await resetLocalGameData();
  resetFriendsSession();
  useProfileStore.setState({
    ownerId: null,
    profile: null,
    loading: false,
    error: null,
  });
  return result;
}
