import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SendchampProvider } from './sendchamp.provider';

function makeConfig() {
  const values: Record<string, string> = {
    SENDCHAMP_ACCESS_KEY: 'test-key',
    SENDCHAMP_SENDER_NAME: 'ZeDI',
  };
  return { get: vi.fn((key: string, fallback?: string) => values[key] ?? fallback) };
}

describe('SendchampProvider', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes a local-format phone number to international format', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', data: { id: 'sc-1' } }),
    });
    const provider = new SendchampProvider(makeConfig() as never);
    await provider.sendOtp('08011111111', '123456');
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.to).toEqual(['2348011111111']);
  });

  it('includes the code in the message and posts to the documented endpoint', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', data: { id: 'sc-1' } }),
    });
    const provider = new SendchampProvider(makeConfig() as never);
    await provider.sendOtp('2348011111111', '654321');
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.sendchamp.com/api/v1/sms/send');
    const body = JSON.parse((options as RequestInit).body as string);
    expect(body.message).toContain('654321');
    expect(body.route).toBe('international');
  });

  it('returns the provider reference on success', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'success', data: { id: 'sc-ref-123' } }),
    });
    const provider = new SendchampProvider(makeConfig() as never);
    const result = await provider.sendOtp('2348011111111', '123456');
    expect(result.reference).toBe('sc-ref-123');
  });

  it('throws on HTTP-level failure', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 502, text: async () => 'bad gateway' });
    const provider = new SendchampProvider(makeConfig() as never);
    await expect(provider.sendOtp('2348011111111', '123456')).rejects.toThrow(/502/);
  });

  it('throws when the API returns a non-success status', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'error', code: 'invalid_sender' }),
    });
    const provider = new SendchampProvider(makeConfig() as never);
    await expect(provider.sendOtp('2348011111111', '123456')).rejects.toThrow(/invalid_sender/);
  });
});
