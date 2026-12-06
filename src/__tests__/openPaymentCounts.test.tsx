import { act, create } from 'react-test-renderer';

import { useOpenPaymentCounts } from '../hooks/useOpenPaymentCounts';

const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

function Probe({ userId, out }: { userId?: string; out: object[] }) {
  out.push(useOpenPaymentCounts(userId, 0));
  return null;
}

it('takes open payment counts per table from the server', async () => {
  mockRpc.mockResolvedValue({
    data: [{ tableId: 'closed', open: 3 }],
    error: null,
  });
  const out: object[] = [];
  await act(async () => {
    create(<Probe userId="me" out={out} />);
  });
  expect(mockRpc).toHaveBeenCalledWith('sk_read_open_payment_counts');
  expect(out.at(-1)).toEqual({ closed: 3 });
});

it('keeps the local count when the server call fails', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
  const out: object[] = [];
  await act(async () => {
    create(<Probe userId="me" out={out} />);
  });
  expect(out.at(-1)).toEqual({});
});

it('asks nothing without an account', async () => {
  mockRpc.mockClear();
  const out: object[] = [];
  await act(async () => {
    create(<Probe out={out} />);
  });
  expect(mockRpc).not.toHaveBeenCalled();
});
