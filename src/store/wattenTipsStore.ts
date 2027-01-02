import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type WattenTipsStore = {
  /** The double tap (+2) is explained once, on the first counting screen. */
  doubleTapExplained: boolean;
  hydrated: boolean;
  /** Columns show the running total; off: the points of each game. */
  sumPoints: boolean;
  markDoubleTapExplained: () => void;
  setSumPoints: (sumPoints: boolean) => void;
};

export const useWattenTipsStore = create<WattenTipsStore>()(
  persist(
    (set) => ({
      doubleTapExplained: false,
      hydrated: false,
      sumPoints: true,
      markDoubleTapExplained: () => set({ doubleTapExplained: true }),
      setSumPoints: (sumPoints) => set({ sumPoints }),
    }),
    {
      name: 'schafkopfrechner-watten-tips',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ doubleTapExplained, sumPoints }) => ({
        doubleTapExplained,
        sumPoints,
      }),
      onRehydrateStorage: () => () =>
        useWattenTipsStore.setState({ hydrated: true }),
    },
  ),
);
