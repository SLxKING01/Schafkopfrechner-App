import {
  Easing,
  FadeIn,
  FadeInDown,
  ReduceMotion,
} from 'react-native-reanimated';

const easeOut = Easing.bezier(0.23, 1, 0.32, 1);

// Shared, delay-free entrances keep frequently used forms responsive.
export const formEntering = FadeIn.duration(240)
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);

export const selectionEntering = FadeIn.duration(140)
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);

// Staggered list entrances: each element follows the previous one by
// LIST_STAGGER_MS, rises 10 px and fades in over LIST_DURATION_MS. Past
// LIST_MAX_STEPS the delay stops growing, so long lists don't keep waiting.
// With reduced motion the system skips the animation entirely.
const LIST_STAGGER_MS = 140;
const LIST_DURATION_MS = 1040;
const LIST_MAX_STEPS = 8;

const listEntrances = Array.from({ length: LIST_MAX_STEPS + 1 }, (_, step) =>
  FadeInDown.duration(LIST_DURATION_MS)
    .delay(step * LIST_STAGGER_MS)
    .easing(easeOut)
    .withInitialValues({ transform: [{ translateY: 10 }] })
    .reduceMotion(ReduceMotion.System),
);

export function listEntering(index: number) {
  return listEntrances[Math.min(Math.max(index, 0), LIST_MAX_STEPS)];
}

/**
 * Hands out list entrances in render order: call it once per element, top to
 * bottom. Entrances only play when an element mounts, so re-renders and data
 * refreshes leave visible rows alone.
 */
export function createListStagger() {
  let step = 0;
  return () => listEntering(step++);
}
