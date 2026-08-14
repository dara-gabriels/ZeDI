import { describe, it, expect, vi } from 'vitest';
import { FailoverTransferProvider } from './failover-transfer.provider';
import type { TransferAdapter, TransferResult } from './transfer.adapter';

function makeAdapter(behavior: 'success' | 'failed' | 'throws', result?: Partial<TransferResult>) {
  return {
    initiate: vi.fn().mockImplementation(async () => {
      if (behavior === 'throws') throw new Error('network error');
      if (behavior === 'failed') {
        return { providerRef: 'ref', status: 'failed', message: 'invalid account', ...result } as TransferResult;
      }
      return { providerRef: 'ref', status: 'success', ...result } as TransferResult;
    }),
  } satisfies TransferAdapter;
}

const REQ = {
  amountKobo: BigInt(10_000_00),
  accountNumber: '0123456789',
  bankCode: '058',
  accountName: 'Test User',
  narration: 'test',
  reference: 'ref-1',
};

describe('FailoverTransferProvider', () => {
  it('returns the primary result directly when the primary succeeds', async () => {
    const primary = makeAdapter('success');
    const secondary = makeAdapter('success');
    const provider = new FailoverTransferProvider(primary as never, secondary as never);
    const result = await provider.initiate(REQ);
    expect(result.status).toBe('success');
    expect(secondary.initiate).not.toHaveBeenCalled();
  });

  it('does NOT fall back when the primary returns a clean failed result (business rejection)', async () => {
    // This is the important negative case: a business rejection (bad account
    // number) should not be retried against a second provider — it would
    // fail identically there too, and silently double-attempting isn't safe.
    const primary = makeAdapter('failed');
    const secondary = makeAdapter('success');
    const provider = new FailoverTransferProvider(primary as never, secondary as never);
    const result = await provider.initiate(REQ);
    expect(result.status).toBe('failed');
    expect(secondary.initiate).not.toHaveBeenCalled();
  });

  it('falls back to the secondary when the primary throws', async () => {
    const primary = makeAdapter('throws');
    const secondary = makeAdapter('success');
    const provider = new FailoverTransferProvider(primary as never, secondary as never);
    const result = await provider.initiate(REQ);
    expect(result.status).toBe('success');
    expect(secondary.initiate).toHaveBeenCalledWith(REQ);
  });

  it('propagates the original primary error when both providers throw', async () => {
    const primary = makeAdapter('throws');
    const secondary = { initiate: vi.fn().mockRejectedValue(new Error('korapay also down')) };
    const provider = new FailoverTransferProvider(primary as never, secondary as never);
    await expect(provider.initiate(REQ)).rejects.toThrow('network error');
  });
});
