import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

let mockRandomIdCounter = 0;

jest.mock('expo-crypto', () => ({
  randomUUID: () => {
    mockRandomIdCounter += 1;
    return `test-id-${mockRandomIdCounter}`;
  },
}));

// Gesture handler needs native/worklet runtimes Jest lacks; the sheet's
// content and its close action are what the tests look at.
jest.mock('./src/components/ui/SwipeDownToClose', () => ({
  SwipeDownToClose: ({ children }: { children: unknown }) => children,
}));
