import { act } from 'react';

import { ProfileScreen } from '../screens/app/ProfileScreen';
import { readFriends } from '../services/friends/friends';
import { useAuthStore } from '../store/authStore';
import { resetFriendsSession } from '../store/friendsStore';

const renderer = jest.requireActual('react-test-renderer');
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useScrollToTop: jest.fn(),
  useFocusEffect: (effect: () => void) =>
    jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('../lib/supabase', () => ({
  supabase: { rpc: jest.fn(async () => ({ data: null, error: null })) },
}));
jest.mock('../store/profileStore', () => ({ refreshOwnProfile: jest.fn() }));
jest.mock('../hooks/useOwnProfile', () => ({
  useOwnProfile: () => ({ profile: null, displayName: 'Lena' }),
}));
jest.mock('../services/auth/deleteAccount', () => ({}));
jest.mock('../services/auth/signOutAccount', () => ({}));
jest.mock('../services/friends/friends', () => ({
  ...jest.requireActual('../services/friends/friends'),
  readFriends: jest.fn(),
}));
jest.mock('../services/friends/friendStorage', () => ({
  readFriendOperation: jest.fn(async () => null),
}));
jest.mock('../components/profile/ProfileAvatar', () => ({
  ProfileAvatar: () => null,
}));
jest.mock('../components/auth/AuthBackground', () => ({
  AuthBackground: jest.requireActual('react-native').View,
}));

const actor = '00000000-0000-4000-8000-000000000001';

it('loads the number of open friend requests itself', async () => {
  useAuthStore.setState({
    user: { id: actor, email: 'lena@example.com' } as never,
  });
  resetFriendsSession(actor);
  jest.mocked(readFriends).mockResolvedValue({
    userId: actor,
    version: 1,
    code: 'AAAA2222BBBB',
    friends: [],
    incoming: [{}, {}],
    outgoing: [],
    blocked: [],
  } as never);
  let view: ReturnType<typeof renderer.create>;
  await act(async () => {
    view = renderer.create(<ProfileScreen />);
  });
  expect(readFriends).toHaveBeenCalledWith(actor);
  const row = view.root.findAll(
    (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
      node.props.accessibilityLabel?.startsWith('Freunde') &&
      typeof node.props.onPress === 'function',
  )[0];
  expect(row.props.accessibilityLabel).toContain('2');
  await act(async () => view.unmount());
});
