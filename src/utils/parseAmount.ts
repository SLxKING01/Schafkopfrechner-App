/**
 * Reads a euro amount the way people type it at the table and returns whole
 * cents, or null when it cannot be read without guessing.
 *
 * Accepted: "2,5", "2.50", "2,50 €", "€ 2,50", "2 EUR", "1,-", "1.234,50",
 * "1.234", "1,234.50", "50 ct", "+2,50". Rejected: negative amounts (signs are
 * chosen separately), more than two decimals ("2,505" is not rounded away
 * silently), letters and anything else ambiguous.
 */
export function parseAmountCents(input: string): number | null {
  let value = input
    .trim()
    .replace(/[\s  ]+/g, '')
    .replace(/^\+/, '');
  if (!value) return null;

  let centsUnit = false;
  const cents = value.match(/^(.*?)(?:ct|cent|cents)\.?$/i);
  if (cents) {
    centsUnit = true;
    value = cents[1];
  } else {
    value = value
      .replace(/^(?:€|eur|euro)/i, '')
      .replace(/(?:€|eur|euro)$/i, '');
  }
  // "1,-" and "1,--" mean whole euros.
  value = value.replace(/[,.]-{1,2}$/, '');
  if (!value) return null;

  if (centsUnit) return /^\d+$/.test(value) ? safe(BigInt(value)) : null;

  let euros: string;
  let fraction = '';
  const lastComma = value.lastIndexOf(',');
  const lastDot = value.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // Both separators: the last one is the decimal mark, the other groups thousands.
    const decimal = lastComma > lastDot ? ',' : '.';
    const grouping = decimal === ',' ? '.' : ',';
    const [whole, rest, ...extra] = value.split(decimal);
    if (extra.length || rest === undefined) return null;
    if (!isGrouped(whole, grouping)) return null;
    euros = whole.split(grouping).join('');
    fraction = rest;
  } else if (lastComma >= 0 || lastDot >= 0) {
    const mark = lastComma >= 0 ? ',' : '.';
    const parts = value.split(mark);
    if (
      mark === '.' &&
      parts.length > 1 &&
      isGrouped(value, '.') &&
      parts.at(-1)!.length === 3
    ) {
      // "1.234" is German thousands grouping, not 1,234 euros.
      euros = parts.join('');
    } else {
      if (parts.length !== 2) return null;
      [euros, fraction] = parts;
    }
  } else {
    euros = value;
  }

  if (!/^\d*$/.test(euros) || !/^\d{0,2}$/.test(fraction)) return null;
  if (!euros && !fraction) return null;
  return safe(
    BigInt(euros || '0') * 100n + BigInt(fraction.padEnd(2, '0') || '0'),
  );
}

function isGrouped(value: string, separator: string) {
  const groups = value.split(separator);
  if (groups.length === 1) return /^\d+$/.test(value);
  return (
    /^\d{1,3}$/.test(groups[0]) &&
    groups.slice(1).every((group) => /^\d{3}$/.test(group))
  );
}

function safe(cents: bigint) {
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}
