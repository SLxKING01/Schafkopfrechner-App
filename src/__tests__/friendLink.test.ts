import {
  FRIEND_LINK_WEB_ORIGIN,
  friendLink,
  parseFriendLink,
} from '../utils/friendLink';
import { extractFriendCode } from '../utils/friends';

it('builds a web link that carries the formatted code', () => {
  expect(friendLink('8kt9qfatffwp')).toBe(
    `${FRIEND_LINK_WEB_ORIGIN}/freund/8KT9-QFAT-FFWP`,
  );
});

it('reads the code from web and app links', () => {
  expect(parseFriendLink(friendLink('8KT9QFATFFWP'))).toBe('8KT9QFATFFWP');
  expect(
    parseFriendLink(`${FRIEND_LINK_WEB_ORIGIN}/freund/8kt9qfatffwp/`),
  ).toBe('8KT9QFATFFWP');
  expect(parseFriendLink('stammtischrechner://freund/8KT9-QFAT-FFWP')).toBe(
    '8KT9QFATFFWP',
  );
});

it('ignores other links and invalid codes', () => {
  for (const url of [
    null,
    '',
    'kein link',
    'stammtischrechner://spiel-eintragen',
    'stammtischrechner://freund/8KT9-QFAT',
    'stammtischrechner://freund/8KT9-QFAT-FFWP/mehr',
    `${FRIEND_LINK_WEB_ORIGIN}/freund/IIII-OOOO-1111`,
    'https://example.com/freund/8KT9-QFAT-FFWP',
    `${FRIEND_LINK_WEB_ORIGIN}/freund/%E0%A4%A`,
  ])
    expect(parseFriendLink(url)).toBeNull();
});

it('finds the code when the whole shared message is pasted', () => {
  const message = `Füg mich im Stammtischrechner als Freund hinzu:\n${friendLink(
    '8KT9QFATFFWP',
  )}\n\nOder gib den Code ein: 8KT9-QFAT-FFWP`;
  expect(extractFriendCode(message)).toBe('8KT9-QFAT-FFWP');
});
