import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type GestureTipStore = {
  /**
   * The hidden gestures of the player list (hold a name for actions, drag
   * the handle to reorder) are explained until they were used once or the
   * tip was closed. Remembered per device.
   */
  playerGesturesKnown: boolean;
  hydrated: boolean;
  markPlayerGesturesKnown: () => void;
};

export const useGestureTipStore = create<GestureTipStore>()(
  persist(
    (set, get) => ({
      playerGesturesKnown: false,
      hydrated: false,
      markPlayerGesturesKnown: () => {
        if (!get().playerGesturesKnown) set({ playerGesturesKnown: true });
      },
    }),
    {
      name: 'schafkopfrechner-gesture-tips',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ playerGesturesKnown }) => ({ playerGesturesKnown }),
      onRehydrateStorage: () => () =>
        useGestureTipStore.setState({ hydrated: true }),
    },
  ),
);
