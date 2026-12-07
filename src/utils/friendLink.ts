import { Platform } from 'react-native';

import {
  formatFriendCode,
  normalizeFriendCode,
  validFriendCode,
} from './friends';

/** Web version of the app; its single-page fallback serves /freund/… too. */
export const FRIEND_LINK_WEB_ORIGIN =
  'https://stammtischrechner-web.simon-loessl.workers.dev';
const APP_SCHEME = 'stammtischrechner:';
const FRIEND_PATH = 'freund';

/** Link that opens the app (or the web version) with the code filled in. */
export function friendLink(code: string) {
  return `${FRIEND_LINK_WEB_ORIGIN}/${FRIEND_PATH}/${formatFriendCode(code)}`;
}

/**
 * Reads the friend code from a friend link:
 * https://stammtischrechner-web…/freund/XXXX-XXXX-XXXX or
 * stammtischrechner://freund/XXXX-XXXX-XXXX. Anything else gives null.
 */
export function parseFriendLink(raw: string | null | undefined) {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  let path: string;
  if (url.protocol === APP_SCHEME) {
    // stammtischrechner://freund/CODE: "freund" is the host, CODE the path.
    path = `${url.host}${url.pathname}`;
  } else if (
    url.origin === FRIEND_LINK_WEB_ORIGIN ||
    // The web version also reads its own address (e.g. a local preview).
    (Platform.OS === 'web' && url.origin === window.location.origin)
  ) {
    path = url.pathname;
  } else {
    return null;
  }
  const parts = path.split('/').filter(Boolean);
  if (parts.length !== 2 || parts[0].toLowerCase() !== FRIEND_PATH) return null;
  let code: string;
  try {
    code = decodeURIComponent(parts[1]);
  } catch {
    return null;
  }
  return validFriendCode(code) ? normalizeFriendCode(code) : null;
}
