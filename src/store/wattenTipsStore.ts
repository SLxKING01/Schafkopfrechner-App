import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type WattenTipsStore = {
  /** The double tap (+2) is explained once, on the first counting screen. */
  doubleTapExplained: boolean;
  hydrated: boolean;
  markDoubleTapExplained: () => void;
};

export const useWattenTipsStore = create<WattenTipsStore>()(
  persist(
    (set) => ({
      doubleTapExplained: false,
      hydrated: false,
      markDoubleTapExplained: () => set({ doubleTapExplained: true }),
    }),
    {
      name: 'schafkopfrechner-watten-tips',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ doubleTapExplained }) => ({
        doubleTapExplained,
      }),
      onRehydrateStorage: () => () =>
        useWattenTipsStore.setState({ hydrated: true }),
    },
  ),
);
