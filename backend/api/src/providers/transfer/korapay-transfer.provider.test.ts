import { describe, it, expect, vi } from 'vitest';
import { KorapayTransferProvider } from './korapay-transfer.provider';

function makeKorapay(response: { status: 'success' | 'pending' | 'failed'; reference: string; providerRef?: string; message?: string }) {
  return { initiateTransfer: vi.fn().mockResolvedValue(response) };
}

const REQ = {
  amountKobo: BigInt(10_000_00),
  accountNumber: '0123456789',
  bankCode: '058',
  accountName: 'Test User',
  narration: 'test transfer',
  reference: 'ref-1',
};

describe('KorapayTransferProvider', () => {
  it('maps TransferRequest fields to KorapayProvider.initiateTransfer request shape', async () => {
    const korapay = makeKorapay({ status: 'success', reference: 'ref-1', providerRef: 'kp_123' });
    const provider = new KorapayTransferProvider(korapay as never);
    await provider.initiate(REQ);
    expect(korapay.initiateTransfer).toHaveBeenCalledWith({
      amount: 1_000_000, // Number(amountKobo)
      recipientAccount: '0123456789',
      recipientBankCode: '058',
      recipientName: 'Test User',
      narration: 'test transfer',
      reference: 'ref-1',
    });
  });

  it('maps the response back to the shared TransferResult shape', async () => {
    const korapay = makeKorapay({ status: 'success', reference: 'ref-1', providerRef: 'kp_123' });
    const provider = new KorapayTransferProvider(korapay as never);
    const result = await provider.initiate(REQ);
    expect(result).toEqual({ providerRef: 'kp_123', status: 'success', message: undefined });
  });

  it('falls back to the reference when providerRef is absent', async () => {
    const korapay = makeKorapay({ status: 'failed', reference: 'ref-1', message: 'invalid account' });
    const provider = new KorapayTransferProvider(korapay as never);
    const result = await provider.initiate(REQ);
    expect(result.providerRef).toBe('ref-1');
    expect(result.status).toBe('failed');
    expect(result.message).toBe('invalid account');
  });
});
