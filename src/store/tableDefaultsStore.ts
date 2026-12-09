import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  createDefaultTableSettings,
  normalizeTableSettings,
} from '../constants/tableSettings';
import { isValidWattenSettings } from '../storage/validateWatten';
import type { TableSettings, WattenSettings } from '../types/game';
import { createWattenSettings } from '../utils/watten';

/** Rules every brand-new table starts with. Players are never part of it. */
export type TableDefaults = {
  schafkopf: TableSettings;
  watten: WattenSettings;
};

export function appTableDefaults(): TableDefaults {
  return {
    schafkopf: createDefaultTableSettings(),
    watten: createWattenSettings(),
  };
}

/**
 * Reads saved defaults defensively: anything missing (e.g. a rule added in a
 * later app version) or broken falls back to the app's own default.
 */
export function resolveTableDefaults(stored: unknown): TableDefaults {
  const fallback = appTableDefaults();
  if (!stored || typeof stored !== 'object') return fallback;
  const { schafkopf, watten } = stored as Partial<
    Record<keyof TableDefaults, unknown>
  >;
  let rules = fallback.schafkopf;
  if (schafkopf && typeof schafkopf === 'object') {
    const saved = schafkopf as Partial<TableSettings>;
    const { watten: _ignored, ...normalized } = normalizeTableSettings({
      ...fallback.schafkopf,
      ...saved,
      gameRules: { ...fallback.schafkopf.gameRules, ...saved.gameRules },
      stockStakeConfigured: true,
    });
    rules = normalized;
  }
  return {
    schafkopf: rules,
    watten: isValidWattenSettings(watten) ? watten : fallback.watten,
  };
}

/** A copied table keeps its own rules; otherwise the saved defaults apply. */
export function initialTableSettings(
  template: TableSettings | null | undefined,
  defaults: TableDefaults,
): { schafkopf: TableSettings; watten: WattenSettings } {
  if (template) {
    const { watten, ...schafkopf } = template;
    return { schafkopf, watten: watten ?? defaults.watten };
  }
  return defaults;
}

type TableDefaultsStore = {
  /** Saved defaults as stored; read them through resolveTableDefaults. */
  saved: unknown;
  /** Each game keeps its own defaults; saving one leaves the other alone. */
  save: <G extends keyof TableDefaults>(
    game: G,
    defaults: TableDefaults[G],
  ) => void;
  reset: (game: keyof TableDefaults) => void;
};

const savedParts = (saved: unknown) =>
  saved && typeof saved === 'object'
    ? (saved as Partial<Record<keyof TableDefaults, unknown>>)
    : {};

export const useTableDefaultsStore = create<TableDefaultsStore>()(
  persist(
    (set) => ({
      saved: null,
      save: (game, defaults) =>
        set(({ saved }) => ({
          saved: { ...savedParts(saved), [game]: defaults },
        })),
      reset: (game) =>
        set(({ saved }) => {
          const { [game]: _removed, ...rest } = savedParts(saved);
          return { saved: Object.keys(rest).length ? rest : null };
        }),
    }),
    {
      name: 'schafkopfrechner-table-defaults',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ saved }) => ({ saved }),
    },
  ),
);

export const currentTableDefaults = () =>
  resolveTableDefaults(useTableDefaultsStore.getState().saved);
