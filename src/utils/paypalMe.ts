import { toSafeCents } from './accounting';

const handlePattern = /^[A-Za-z0-9]{1,20}$/;

/**
 * Accepts what people actually paste: the bare name, the short link with or
 * without `www.`, and the `paypal.com/paypalme/…` link the PayPal app shares.
 * Only the handle is kept; payment links are always rebuilt on paypal.me, so a
 * trailing amount, query or fragment is ignored. Other hosts never match.
 */
const linkPattern =
  /^(?:https:\/\/)?(?:www\.)?(?:paypal\.me|paypal\.com\/paypalme)\/([A-Za-z0-9]{1,20})(?:\/[^/?#\s]*)?\/?(?:[?#]\S*)?$/i;

export function paypalMeHandle(input: string) {
  const value = input.trim();
  if (handlePattern.test(value)) return value;
  return linkPattern.exec(value)?.[1] ?? null;
}

export function paypalMePaymentURL(handle: string, amount: number) {
  const cents = toSafeCents(amount);
  if (!handlePattern.test(handle) || cents === null || cents <= 0) return null;
  return `https://paypal.me/${handle}/${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}EUR`;
}
