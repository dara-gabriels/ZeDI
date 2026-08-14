import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VTpassBillsProvider, BillCategoryUnsupportedError } from './vtpass-bills.provider';
import type { BillPaymentRequest } from './bills.adapter';

function makeConfig(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    VTPASS_API_KEY: 'test-key',
    VTPASS_SECRET_KEY: 'test-secret',
    VTPASS_PUBLIC_KEY: 'test-public',
    ...overrides,
  };
  return { get: vi.fn((key: string, fallback?: string) => values[key] ?? fallback) };
}

const BASE_REQ: BillPaymentRequest = {
  category: 'airtime',
  billerCode: 'MTN',
  customerId: '08011111111',
  amountKobo: BigInt(50_000),
  description: 'Airtime top-up',
  reference: 'ref-1',
};

describe('VTpassBillsProvider', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves the verified airtime serviceID and posts to /pay', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: '000',
        response_description: 'TRANSACTION SUCCESSFUL',
        content: { transactions: { transactionId: 'tx-vt-1', status: 'delivered' } },
      }),
    });
    const provider = new VTpassBillsProvider(makeConfig() as never);
    const result = await provider.pay(BASE_REQ);

    expect(result).toEqual({ providerRef: 'tx-vt-1', status: 'success' });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain('/pay');
    const body = JSON.parse((options as RequestInit).body as string);
    expect(body.serviceID).toBe('mtn'); // verified against VTpass's MTN Airtime VTU API docs
  });

  it('resolves data serviceID and includes variation_code from planCode', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: '000',
        response_description: 'TRANSACTION SUCCESSFUL',
        content: { transactions: { transactionId: 'tx-vt-2', status: 'delivered' } },
      }),
    });
    const provider = new VTpassBillsProvider(makeConfig() as never);
    await provider.pay({ ...BASE_REQ, category: 'data', billerCode: 'GLO', planCode: 'glo-1gb-1000' });

    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.serviceID).toBe('glo-data');
    expect(body.variation_code).toBe('glo-1gb-1000');
  });

  it('throws BillCategoryUnsupportedError for electricity (unmapped by design)', async () => {
    const provider = new VTpassBillsProvider(makeConfig() as never);
    await expect(
      provider.pay({ ...BASE_REQ, category: 'electricity', billerCode: 'IKEDC_PREPAID' }),
    ).rejects.toThrow(BillCategoryUnsupportedError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws BillCategoryUnsupportedError for streaming (unmapped by design)', async () => {
    const provider = new VTpassBillsProvider(makeConfig() as never);
    await expect(
      provider.pay({ ...BASE_REQ, category: 'streaming', billerCode: 'NETFLIX' }),
    ).rejects.toThrow(BillCategoryUnsupportedError);
  });

  it('returns a clean failed result (not a throw) when VTpass rejects the request', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '022', response_description: 'INVALID SERVICE ID' }),
    });
    const provider = new VTpassBillsProvider(makeConfig() as never);
    const result = await provider.pay(BASE_REQ);
    expect(result.status).toBe('failed');
    expect(result.message).toBe('INVALID SERVICE ID');
  });

  it('throws on HTTP-level failure (retryable by the failover wrapper)', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({}) });
    const provider = new VTpassBillsProvider(makeConfig() as never);
    await expect(provider.pay(BASE_REQ)).rejects.toThrow(/503/);
  });

  it('maps "delivered" status to success and anything else to pending', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: '000',
        content: { transactions: { transactionId: 'tx-vt-3', status: 'initiated' } },
      }),
    });
    const provider = new VTpassBillsProvider(makeConfig() as never);
    const result = await provider.pay(BASE_REQ);
    expect(result.status).toBe('pending');
  });
});
