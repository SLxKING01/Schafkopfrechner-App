import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
} from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import {
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

/** Scrolled less than this from the top, the tab bar stays full size. */
const TOP_ZONE = 24;
/** Ignores tiny finger jitter before deciding a direction. */
const MIN_STEP = 6;
const DURATION = 280;

type TabBarScroll = {
  /** 0 = full pill, 1 = compact pill */
  compact: SharedValue<number>;
  setCompact: (compact: boolean) => void;
};

const TabBarScrollContext = createContext<TabBarScroll | null>(null);

export function TabBarScrollProvider({ children }: { children: ReactNode }) {
  const compact = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  const current = useRef(false);
  const setCompact = useCallback(
    (next: boolean) => {
      // With reduced motion the bar simply stays as it is.
      const target = next && !reduceMotion;
      if (current.current === target) return;
      current.current = target;
      compact.set(withTiming(target ? 1 : 0, { duration: DURATION }));
    },
    [compact, reduceMotion],
  );
  const value = useMemo(() => ({ compact, setCompact }), [compact, setCompact]);
  return (
    <TabBarScrollContext.Provider value={value}>
      {children}
    </TabBarScrollContext.Provider>
  );
}

export function useTabBarCompact() {
  return useContext(TabBarScrollContext);
}

/**
 * Lets a tab screen's list shrink the tab bar while scrolling down and
 * grow it again on the way up or near the top. Outside the tabs (and in
 * tests) the handlers do nothing.
 */
export function useTabBarScroll() {
  const context = useContext(TabBarScrollContext);
  const setCompact = context?.setCompact;
  const last = useRef(0);

  const onScrollOffset = useCallback(
    (y: number, max = Number.POSITIVE_INFINITY) => {
      if (!setCompact) return;
      const step = y - last.current;
      // Rubber-banding past the end must not count as scrolling up.
      if (y > max - 4 && step < 0) return;
      if (y < TOP_ZONE) {
        last.current = y;
        setCompact(false);
        return;
      }
      // Slow scrolling adds up until it is a clear direction.
      if (Math.abs(step) < MIN_STEP) return;
      last.current = y;
      setCompact(step > 0);
    },
    [setCompact],
  );

  const onScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      onScrollOffset(
        nativeEvent.contentOffset.y,
        nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height,
      );
    },
    [onScrollOffset],
  );

  return { onScroll, onScrollOffset, scrollEventThrottle: 16 };
}
