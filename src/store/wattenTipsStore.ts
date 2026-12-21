import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type WattenTipsStore = {
  /** The double tap (+2) is explained once, on the first counting screen. */
  doubleTapExplained: boolean;
  hydrated: boolean;
  /** Big score "0 : 3" instead of the beer-mat columns, chosen in the menu. */
  bigScore: boolean;
  markDoubleTapExplained: () => void;
  setBigScore: (bigScore: boolean) => void;
};

export const useWattenTipsStore = create<WattenTipsStore>()(
  persist(
    (set) => ({
      doubleTapExplained: false,
      hydrated: false,
      bigScore: false,
      markDoubleTapExplained: () => set({ doubleTapExplained: true }),
      setBigScore: (bigScore) => set({ bigScore }),
    }),
    {
      name: 'schafkopfrechner-watten-tips',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ doubleTapExplained, bigScore }) => ({
        doubleTapExplained,
        bigScore,
      }),
      onRehydrateStorage: () => () =>
        useWattenTipsStore.setState({ hydrated: true }),
    },
  ),
);
