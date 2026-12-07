import { create } from 'zustand';

import { reliableStorage } from '../storage/reliableStorage';

const storageKey = 'schafkopfrechner-table-visibility';
type HiddenTables = Record<string, string[]>;
type TableNames = Record<string, Record<string, string>>;
type PinnedTables = Record<string, string[]>;
type Saved = {
  hiddenByScope: HiddenTables;
  namesByScope: TableNames;
  pinnedByScope: PinnedTables;
};
type TableVisibilityState = Saved & {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  hideTable: (scope: string, tableId: string) => Promise<void>;
  /** Overview label for a table on this device; an empty name removes it. */
  renameTable: (scope: string, tableId: string, name: string) => Promise<void>;
  togglePinned: (scope: string, tableId: string) => Promise<void>;
};

/** Personal overview preference; shared results and payment history stay intact. */
export function createTableVisibilityStore() {
  let hydration: Promise<void> | undefined;
  let writes: Promise<void> = Promise.resolve();
  return create<TableVisibilityState>()((set, get) => {
    function save(change: (current: Saved) => Saved | null, failure: string) {
      const operation = writes
        .catch(() => undefined)
        .then(async () => {
          await get().hydrate();
          const { hiddenByScope, namesByScope, pinnedByScope } = get();
          const next = change({ hiddenByScope, namesByScope, pinnedByScope });
          if (!next) return;
          await reliableStorage.setItem(
            storageKey,
            JSON.stringify({ schemaVersion: 2, ...next }),
          );
          if (!(await reliableStorage.confirmWrite(storageKey)))
            throw new Error(failure);
          set(next);
        });
      writes = operation;
      return operation;
    }
    return {
      hiddenByScope: {},
      namesByScope: {},
      pinnedByScope: {},
      hydrated: false,
      hydrate: () => {
        hydration ??= (async () => {
          const raw = await reliableStorage.getItem(storageKey);
          const saved = raw ? (JSON.parse(raw) as Partial<Saved>) : {};
          set({
            hiddenByScope: saved.hiddenByScope ?? {},
            namesByScope: saved.namesByScope ?? {},
            pinnedByScope: saved.pinnedByScope ?? {},
            hydrated: true,
          });
        })();
        return hydration;
      },
      hideTable: (scope, tableId) =>
        save((current) => {
          const ids = current.hiddenByScope[scope] ?? [];
          if (ids.includes(tableId)) return null;
          return {
            ...current,
            hiddenByScope: {
              ...current.hiddenByScope,
              [scope]: [...ids, tableId],
            },
          };
        }, 'Der Tisch konnte nicht dauerhaft aus der Übersicht entfernt werden. Bitte erneut versuchen.'),
      renameTable: (scope, tableId, name) =>
        save((current) => {
          const names = { ...current.namesByScope[scope] };
          const trimmed = name.trim();
          if ((names[tableId] ?? '') === trimmed) return null;
          if (trimmed) names[tableId] = trimmed;
          else delete names[tableId];
          return {
            ...current,
            namesByScope: { ...current.namesByScope, [scope]: names },
          };
        }, 'Der neue Name konnte nicht gespeichert werden. Bitte erneut versuchen.'),
      togglePinned: (scope, tableId) =>
        save((current) => {
          const ids = current.pinnedByScope[scope] ?? [];
          return {
            ...current,
            pinnedByScope: {
              ...current.pinnedByScope,
              [scope]: ids.includes(tableId)
                ? ids.filter((id) => id !== tableId)
                : [...ids, tableId],
            },
          };
        }, 'Das Anpinnen konnte nicht gespeichert werden. Bitte erneut versuchen.'),
    };
  });
}

export const useTableVisibilityStore = createTableVisibilityStore();
