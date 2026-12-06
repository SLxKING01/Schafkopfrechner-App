import { realtimeTopic } from '../lib/realtimeTopic';

it('gives every subscription its own topic', () => {
  const first = realtimeTopic('settlement-signal:a:b');
  const second = realtimeTopic('settlement-signal:a:b');
  expect(first).not.toBe(second);
  expect(first.startsWith('settlement-signal:a:b:')).toBe(true);
});
