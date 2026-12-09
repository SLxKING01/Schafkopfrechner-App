import { create } from 'zustand';

import type { StatisticsMode } from '../utils/statistics';

type GameModeStore = {
  /**
   * The game chosen on the start screen. Dashboard, Statistik and Tische show
   * only this game's tables and figures.
   */
  game: StatisticsMode;
  setGame: (game: StatisticsMode) => void;
};

export const useGameModeStore = create<GameModeStore>()((set) => ({
  game: 'schafkopf',
  setGame: (game) => set({ game }),
}));
