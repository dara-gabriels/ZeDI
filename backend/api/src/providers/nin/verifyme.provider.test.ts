import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VerifyMeNinProvider } from './verifyme.provider';

function makeConfig() {
  const values: Record<string, string> = {
    VERIFYME_SECRET_KEY: 'test-secret',
    VERIFYME_BASE_URL: 'https://vapi.verifyme.ng',
  };
  return { get: vi.fn((key: string, fallback?: string) => values[key] ?? fallback) };
}

describe('VerifyMeNinProvider', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts to the documented endpoint with the NIN in the path', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'success',
        data: { nin: 10000000001, firstname: 'John', lastname: 'Doe', middlename: 'Jane', phone: '08066676673', birthdate: '04-04-1944' },
      }),
    });
    const provider = new VerifyMeNinProvider(makeConfig() as never);
    await provider.verify('10000000001');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://vapi.verifyme.ng/v1/verifications/identities/nin/10000000001',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('maps a matched response to NinLookupResult correctly', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'success',
        data: { nin: 10000000001, firstname: 'John', lastname: 'Doe', middlename: 'Jane', phone: '08066676673', birthdate: '04-04-1944' },
      }),
    });
    const provider = new VerifyMeNinProvider(makeConfig() as never);
    const result = await provider.verify('10000000001');
    expect(result.valid).toBe(true);
    expect(result.firstName).toBe('John');
    expect(result.lastName).toBe('Doe');
    expect(result.dateOfBirth).toBe('04-04-1944');
  });

  it('reports invalid when the API returns no matching NIN data', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', data: {} }),
    });
    const provider = new VerifyMeNinProvider(makeConfig() as never);
    const result = await provider.verify('00000000000');
    expect(result.valid).toBe(false);
  });

  it('throws on HTTP-level failure (retryable by the failover wrapper)', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    const provider = new VerifyMeNinProvider(makeConfig() as never);
    await expect(provider.verify('10000000001')).rejects.toThrow(/500/);
  });
});
