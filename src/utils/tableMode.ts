/**
 * Table modes and forward protection for tables written by newer app versions.
 *
 * A table may carry a `mode`. This version knows Schafkopf (no mode or
 * 'schafkopf') and Watten. A table of any other mode is kept unchanged in the
 * stored and synced state, but it is never shown, opened or written here.
 */
export const SCHAFKOPF_TABLE_MODE = 'schafkopf';
export const WATTEN_MODE = 'watten';

export const UNSUPPORTED_TABLE_MESSAGE =
  'Dieser Tisch braucht eine neuere Version der App. Bitte aktualisiere die App, um ihn zu öffnen.';

/** Tables without a mode predate modes and are Schafkopf tables. */
export function isSchafkopfTable(table: { mode?: unknown }): boolean {
  return table.mode === undefined || table.mode === SCHAFKOPF_TABLE_MODE;
}

export function isWattenTable(table: { mode?: unknown }): boolean {
  return table.mode === WATTEN_MODE;
}

/** Tables this version can show and open. */
export function isSupportedTable(table: { mode?: unknown }): boolean {
  return isSchafkopfTable(table) || isWattenTable(table);
}

/** Archived or parked tables this version can show and open. */
export function supportedGameDays<T extends { table: { mode?: unknown } }>(
  days: T[],
): T[] {
  return days.every((day) => isSupportedTable(day.table))
    ? days
    : days.filter((day) => isSupportedTable(day.table));
}
