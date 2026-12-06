let counter = 0;

/**
 * A channel topic of its own for each subscription. supabase.channel()
 * returns the existing channel for a topic it still knows, and removeChannel()
 * only drops it asynchronously: a screen that subscribes again right away (a
 * second instance in the stack, or an effect that re-runs) would get the old,
 * already subscribed channel, and adding callbacks to it throws.
 */
export function realtimeTopic(base: string): string {
  counter += 1;
  return `${base}:${counter}`;
}
