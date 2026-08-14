import { describe, it, expect, vi } from 'vitest';
import { FailoverBillsProvider } from './failover-bills.provider';
import type { BillsAdapter, BillPaymentRequest, BillPaymentResult } from './bills.adapter';

function makeAdapter(behavior: 'success' | 'failed' | 'throws') {
  return {
    validateCustomer: vi.fn(),
    pay: vi.fn().mockImplementation(async () => {
      if (behavior === 'throws') throw new Error('provider down');
      if (behavior === 'failed') return { providerRef: 'ref', status: 'failed', message: 'rejected' } as BillPaymentResult;
      return { providerRef: 'ref', status: 'success' } as BillPaymentResult;
    }),
  } satisfies BillsAdapter;
}

const AIRTIME_REQ: BillPaymentRequest = {
  category: 'airtime',
  billerCode: 'MTN',
  customerId: '08011111111',
  amountKobo: BigInt(50_000),
  description: 'Airtime',
  reference: 'ref-1',
};

const ELECTRICITY_REQ: BillPaymentRequest = {
  ...AIRTIME_REQ,
  category: 'electricity',
  billerCode: 'IKEDC_PREPAID',
};

describe('FailoverBillsProvider', () => {
  it('falls back to VTpass when the primary throws for a safe category (airtime)', async () => {
    const primary = makeAdapter('throws');
    const secondary = makeAdapter('success');
    const provider = new FailoverBillsProvider(primary as never, secondary as never);
    const result = await provider.pay(AIRTIME_REQ);
    expect(result.status).toBe('success');
    expect(secondary.pay).toHaveBeenCalled();
  });

  it('does NOT fall back for electricity even when the primary throws (unverified serviceID mapping)', async () => {
    const primary = makeAdapter('throws');
    const secondary = makeAdapter('success');
    const provider = new FailoverBillsProvider(primary as never, secondary as never);
    await expect(provider.pay(ELECTRICITY_REQ)).rejects.toThrow('provider down');
    expect(secondary.pay).not.toHaveBeenCalled();
  });

  it('does not fall back on a clean failed result, even for a safe category', async () => {
    const primary = makeAdapter('failed');
    const secondary = makeAdapter('success');
    const provider = new FailoverBillsProvider(primary as never, secondary as never);
    const result = await provider.pay(AIRTIME_REQ);
    expect(result.status).toBe('failed');
    expect(secondary.pay).not.toHaveBeenCalled();
  });

  it('propagates the primary error when both providers throw for a safe category', async () => {
    const primary = makeAdapter('throws');
    const secondary = { pay: vi.fn().mockRejectedValue(new Error('vtpass also down')) };
    const provider = new FailoverBillsProvider(primary as never, secondary as never);
    await expect(provider.pay(AIRTIME_REQ)).rejects.toThrow('provider down');
  });

  it('applies the same category scoping to validateCustomer', async () => {
    const primary = { validateCustomer: vi.fn().mockRejectedValue(new Error('down')), pay: vi.fn() };
    const secondary = { validateCustomer: vi.fn().mockResolvedValue({ customerName: 'Jane' }), pay: vi.fn() };
    const provider = new FailoverBillsProvider(primary as never, secondary as never);
    const result = await provider.validateCustomer('data', 'GLO', '08011111111');
    expect(result.customerName).toBe('Jane');
  });
});
