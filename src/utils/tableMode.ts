/**
 * Forward protection for tables written by newer app versions.
 *
 * A table may carry a `mode` (for example a later Watten mode). This version
 * only understands Schafkopf. A table of any other mode is kept unchanged in
 * the stored and synced state, but it is never shown, opened or written here.
 */
export const SCHAFKOPF_TABLE_MODE = 'schafkopf';

export const UNSUPPORTED_TABLE_MESSAGE =
  'Dieser Tisch braucht eine neuere Version der App. Bitte aktualisiere die App, um ihn zu öffnen.';

/** Tables without a mode predate modes and are Schafkopf tables. */
export function isSupportedTable(table: { mode?: unknown }): boolean {
  return table.mode === undefined || table.mode === SCHAFKOPF_TABLE_MODE;
}

/** Archived or parked tables this version can show and open. */
export function supportedGameDays<T extends { table: { mode?: unknown } }>(
  days: T[],
): T[] {
  return days.every((day) => isSupportedTable(day.table))
    ? days
    : days.filter((day) => isSupportedTable(day.table));
}
